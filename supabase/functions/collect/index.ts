// Etapa 14 — Edge Function "collect": medição de uso sem cookies e sem identificar pessoas.
//
// * Pública (verify_jwt = false no deploy): o site e o app enviam lotes de eventos.
// * Aceita só origens do Guia Saúde, corpo de até 8 KB e até 20 eventos por lote.
// * O IP NÃO é gravado nem registrado em log. É usado apenas, em memória e transformado
//   em resumo (hash) com um sal que muda a cada hora, para limitar envios em excesso.
// * Só os campos permitidos seguem para o banco (analytics_ingest, chave de serviço).
// * Responde 204 sempre que a origem é válida, para não revelar regras ao cliente.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { cleanBatch, MAX_BODY_BYTES, originAllowed } from "./sanitize.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const LIMIT_PER_MINUTE = 120;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const buckets = new Map<string, { minute: number; count: number }>();
let salt = { hour: -1, value: "" };

function cors(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && originAllowed(origin) ? origin : "https://www.guiasaude.app.br",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

async function overLimit(req: Request, events: number): Promise<boolean> {
  const hour = Math.floor(Date.now() / 3_600_000);
  if (salt.hour !== hour) {
    salt = { hour, value: crypto.randomUUID() };
    buckets.clear();
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salt.value + ip));
  const key = Array.from(new Uint8Array(digest).slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
  const minute = Math.floor(Date.now() / 60_000);
  const bucket = buckets.get(key);
  if (!bucket || bucket.minute !== minute) {
    buckets.set(key, { minute, count: events });
    return false;
  }
  bucket.count += events;
  return bucket.count > LIMIT_PER_MINUTE;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: cors(origin) });
  if (!originAllowed(origin)) return new Response(null, { status: 403, headers: cors(origin) });
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return new Response(null, { status: 413, headers: cors(origin) });

  const events = cleanBatch(await req.text());
  if (events.length && !(await overLimit(req, events.length))) {
    const { error } = await admin.rpc("analytics_ingest", { p_events: events });
    if (error) console.error("analytics_ingest falhou:", error.code);
  }
  return new Response(null, { status: 204, headers: cors(origin) });
});

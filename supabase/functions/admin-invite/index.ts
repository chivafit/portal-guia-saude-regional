// Etapa 8 — Edge Function "admin-invite": convite seguro de usuários.
//
// * Exige JWT válido (verify_jwt = true no deploy).
// * A permissão do convidante é verificada NO BANCO com o token dele
//   (rpc can_invite: users.invite + hierarquia de papéis + MFA quando exigido).
// * Só então usa a chave de serviço — que existe apenas no ambiente da Edge
//   Function (SUPABASE_SERVICE_ROLE_KEY, injetada pelo Supabase), nunca no frontend.
// * O convite é enviado pelo Supabase Auth (link de uso único); o convidado define
//   a própria senha. Nenhuma senha é criada aqui.
// * Registro administrativo + papel + vínculo via service_register_invitation,
//   que revalida as regras e grava a auditoria. Se o registro falhar, o usuário
//   recém-convidado é removido (compensação), evitando conta órfã.
import { createClient } from "npm:@supabase/supabase-js@2.119.2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const DEFAULT_SITE = Deno.env.get("GUIA_SITE_URL") ?? "https://www.guiasaude.app.br";

const ALLOWED_ORIGINS = [
  /^https:\/\/(www\.)?guiasaude\.app\.br$/,
  /^https:\/\/portal-guia-saude-regional-[a-z0-9-]+-analizai\.vercel\.app$/,
  /^http:\/\/localhost:\d+$/,
];
const ROLES = ["superadmin", "admin", "editor", "commercial", "professional", "organization", "advertiser"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MAX_INVITES_PER_HOUR = 20;

function cors(origin: string | null) {
  const allowed = origin && ALLOWED_ORIGINS.some((pattern) => pattern.test(origin)) ? origin : "https://www.guiasaude.app.br";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function reply(origin: string | null, status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
}

const optionalUuid = (value: unknown) => (typeof value === "string" && UUID.test(value) ? value : null);

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "Método não permitido." });

  const authorization = req.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(origin, 401, { error: "Faça login para convidar usuários." });

  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return reply(origin, 400, { error: "Requisição inválida." });
  }
  const email = String(input.email ?? "").trim().toLowerCase();
  const role = String(input.role ?? "");
  const note = typeof input.note === "string" ? input.note.slice(0, 500) : null;
  if (!EMAIL.test(email) || email.length > 254) return reply(origin, 400, { error: "Informe um e-mail válido." });
  if (!ROLES.includes(role)) return reply(origin, 400, { error: "Papel inválido." });

  // 1) Permissão do convidante, verificada no banco com o token dele.
  const userClient = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: who, error: whoError } = await userClient.auth.getUser();
  if (whoError || !who?.user) return reply(origin, 401, { error: "Sessão inválida ou expirada. Entre novamente." });
  const { data: allowed, error: allowedError } = await userClient.rpc("can_invite", { p_role: role });
  if (allowedError || allowed !== true) return reply(origin, 403, { error: "Você não tem permissão para convidar com este papel." });

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

  // 2) Limite simples contra abuso.
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin.from("user_invitations").select("id", { count: "exact", head: true })
    .eq("invited_by", who.user.id).gte("created_at", since);
  if ((count ?? 0) >= MAX_INVITES_PER_HOUR) return reply(origin, 429, { error: "Limite de convites por hora atingido. Tente mais tarde." });

  // 3) Convite pelo Supabase Auth (o convidado define a própria senha).
  const startedAt = Date.now();
  const site = origin && ALLOWED_ORIGINS.some((pattern) => pattern.test(origin)) ? origin : DEFAULT_SITE;
  const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${site}/confirmar-email/`,
  });
  if (inviteError || !invited?.user) {
    const already = /already|registered|exists/i.test(inviteError?.message ?? "");
    return reply(origin, already ? 409 : 502, {
      error: already
        ? "Já existe uma conta com este e-mail. Conceda o papel pela área administrativa."
        : "Não foi possível enviar o convite agora. Verifique a configuração de e-mail do Supabase.",
    });
  }

  // Conta que já existia sem confirmação (ex.: cadastro antigo): não recebe papel por convite
  // e nunca é apagada aqui. O papel deve ser concedido pela administração depois de verificada.
  const createdAt = Date.parse(invited.user.created_at ?? "");
  if (!Number.isFinite(createdAt) || createdAt < startedAt - 60_000) {
    return reply(origin, 409, { error: "Já existe uma conta com este e-mail. Conceda o papel pela área administrativa." });
  }

  // 4) Registro administrativo, papel, vínculo e auditoria (regras revalidadas no banco).
  const { data: invitationId, error: registerError } = await admin.rpc("service_register_invitation", {
    p_invited_by: who.user.id,
    p_email: email,
    p_role: role,
    p_user: invited.user.id,
    p_city: optionalUuid(input.cityId),
    p_professional: optionalUuid(input.professionalId),
    p_organization: optionalUuid(input.organizationId),
    p_advertiser: optionalUuid(input.advertiserId),
    p_note: note,
  });
  if (registerError) {
    await admin.auth.admin.deleteUser(invited.user.id);
    return reply(origin, 403, { error: "Convite cancelado: as regras de permissão não foram atendidas." });
  }

  return reply(origin, 200, { ok: true, invitationId, message: "Convite enviado. A pessoa receberá um e-mail para definir a senha." });
});

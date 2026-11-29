// Garante que o build tem a chave PÚBLICA do Supabase vinda do ambiente (ela não fica
// no código-fonte) e que nenhuma chave privilegiada foi configurada por engano.
import { readFileSync } from "node:fs";
import { classifySupabaseKey } from "../lib/supabase/key-guard.mjs";

const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const fail = (message) => {
  console.error(`\n✘ ${message}\n`);
  process.exit(1);
};
if (process.env.VERCEL_ENV === "production") {
  const catalog = JSON.parse(readFileSync(new URL("../lib/source/snapshot.json", import.meta.url), "utf8"));
  const editorial = JSON.parse(readFileSync(new URL("../lib/data/public-editorial-metadata.json", import.meta.url), "utf8"));
  if (Object.keys(catalog).length || editorial !== null) {
    fail("Snapshots da Etapa 10 são exclusivos da homologação.");
  }
}
const kind = classifySupabaseKey(key);
if (kind === "privileged") fail("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contém uma chave PRIVILEGIADA (sb_secret ou JWT com papel diferente de anon). Use somente a chave pública.");
if (kind === "invalid") fail("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY não é uma chave pública válida do Supabase (sb_publishable_… ou JWT anon).");
if (kind === "empty") {
  if (process.env.ALLOW_MISSING_PUBLIC_ENV === "1") {
    console.warn("→ Aviso: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ausente (permitido por ALLOW_MISSING_PUBLIC_ENV=1). Login e painel não funcionarão neste build.");
  } else {
    fail("Defina NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (chave pública do Supabase). Na Vercel: Settings → Environment Variables. Localmente e nos apps: arquivo .env.local (ver .env.example).");
  }
} else {
  console.log(`→ Chave pública do Supabase configurada (${kind === "publishable" ? "publishable" : "anon legada — temporária"}).`);
}

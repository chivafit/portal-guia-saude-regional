// Garante que o build tem a chave PÚBLICA do Supabase vinda do ambiente (ela não fica
// no código-fonte) e que nenhuma chave privilegiada foi configurada por engano.
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const fail = (message) => {
  console.error(`\n✘ ${message}\n`);
  process.exit(1);
};
if (/^sb_secret_/.test(key) || /service_role|c2VydmljZV9yb2xl/.test(key)) {
  fail("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contém uma chave PRIVILEGIADA. Use somente a chave pública (publishable/anon).");
}
if (!key) {
  if (process.env.ALLOW_MISSING_PUBLIC_ENV === "1") {
    console.warn("→ Aviso: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ausente (permitido por ALLOW_MISSING_PUBLIC_ENV=1). Login e painel não funcionarão neste build.");
  } else {
    fail("Defina NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (chave pública do Supabase). Na Vercel: Settings → Environment Variables. Localmente e nos apps: arquivo .env.local (ver .env.example).");
  }
} else {
  console.log(`→ Chave pública do Supabase configurada (${key.startsWith("sb_publishable_") ? "publishable" : "anon legada — temporária"}).`);
}

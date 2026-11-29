// Configuração PÚBLICA do Supabase para o navegador.
// A chave "publishable" é projetada para ficar no frontend: sozinha ela só dá o
// acesso que as políticas RLS permitem ao visitante anônimo. Chaves secretas
// (sb_secret_… / service_role) NUNCA entram aqui nem no bundle — ver
// docs/auth/etapa8-autenticacao.md e tests/auth-config.test.mjs.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mzhoocsabzcfrcyuhjoa.supabase.co";
// A chave pública NÃO fica no código-fonte (etapa 10): vem da variável de ambiente
// NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (Vercel: Production/Preview; apps e builds
// locais: arquivo .env.local, fora do Git). Ver .env.example e scripts/check-public-env.mjs.
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

if (/^sb_secret_/.test(SUPABASE_PUBLISHABLE_KEY) || /service_role/.test(SUPABASE_PUBLISHABLE_KEY) || /c2VydmljZV9yb2xl/.test(SUPABASE_PUBLISHABLE_KEY)) {
  throw new Error("Chave secreta configurada no frontend. Use apenas a chave publishable.");
}

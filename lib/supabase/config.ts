// Configuração PÚBLICA do Supabase para o navegador.
// A chave "publishable" é projetada para ficar no frontend: sozinha ela só dá o
// acesso que as políticas RLS permitem ao visitante anônimo. Chaves secretas
// (sb_secret_… / service_role) NUNCA entram aqui nem no bundle — ver
// docs/auth/etapa8-autenticacao.md e tests/auth-config.test.mjs.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://mzhoocsabzcfrcyuhjoa.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  // Chave anônima (papel `anon`, protegida por RLS). A publishable anterior
  // (sb_publishable_uQDT…) deixou de estar registrada no projeto em 2026-11-29.
  // A Vercel usa a variável de ambiente; este padrão vale para os builds dos apps.
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im16aG9vY3NhYnpjZnJjeXVoam9hIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU3OTEwNTYsImV4cCI6MjExMTM2NzA1Nn0.UfolNmlqiYBHHnEGd09dS_kU1hqgNPxIyM3VFOxoWvQ";

if (/^sb_secret_/.test(SUPABASE_PUBLISHABLE_KEY) || /service_role/.test(SUPABASE_PUBLISHABLE_KEY)) {
  throw new Error("Chave secreta configurada no frontend. Use apenas a chave publishable.");
}

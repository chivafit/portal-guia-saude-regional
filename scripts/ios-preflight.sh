#!/usr/bin/env bash
# Confere o Mac antes de gerar o app iOS do Guia Saúde (não altera nada).
# Uso, na pasta do projeto:
#   bash scripts/ios-preflight.sh
set -u
ok=0; fail=0
pass() { printf '  ✅ %s\n' "$1"; ok=$((ok+1)); }
miss() { printf '  ❌ %s\n     → %s\n' "$1" "$2"; fail=$((fail+1)); }

echo "Guia Saúde — conferência do Mac para o iOS"

[ "$(uname)" = "Darwin" ] && pass "macOS" || miss "Não é um Mac" "A compilação iOS só funciona no macOS."

if command -v xcodebuild >/dev/null 2>&1; then
  pass "Xcode: $(xcodebuild -version 2>/dev/null | head -1)"
  xcode-select -p >/dev/null 2>&1 && pass "Ferramentas de linha de comando do Xcode" || miss "Ferramentas de linha de comando" "Rode: xcode-select --install"
else
  miss "Xcode não encontrado" "Instale o Xcode pela App Store do Mac e abra-o uma vez para aceitar a licença."
fi

if command -v node >/dev/null 2>&1; then
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" = "24" ] && pass "Node $(node -v)" || miss "Node $(node -v)" "Instale o Node 24 (https://nodejs.org, versão 24 LTS)."
else
  miss "Node não encontrado" "Instale o Node 24 (https://nodejs.org, versão 24 LTS)."
fi

[ -f package.json ] && grep -q '"guia-saude-portal"' package.json && pass "Pasta do projeto" || miss "Pasta do projeto" "Rode o script dentro da pasta portal-guia-saude-regional."

if [ -f .env.local ] && grep -q '^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_' .env.local; then
  pass ".env.local com a chave pública do Supabase"
else
  miss ".env.local sem NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" "Copie .env.example para .env.local e cole a chave sb_publishable_… (Supabase → Settings → API Keys)."
fi
if [ -f .env.local ] && grep -Eq 'sb_secret_|service_role' .env.local; then
  miss "Chave privilegiada no .env.local" "Remova a chave sb_secret_/service_role: o app só pode levar a chave pública."
fi

[ -d node_modules ] && pass "Dependências instaladas" || miss "Dependências" "Rode: npm ci"

if [ -f ios/App/App/App.entitlements ]; then pass "Links do site (Associated Domains) configurados no projeto"; fi

echo
echo "Resultado: $ok ok, $fail pendência(s)."
[ "$fail" -eq 0 ] && echo "Pronto. Próximo passo: npm run app:ios (ver docs/ios-mac.md)." || exit 1

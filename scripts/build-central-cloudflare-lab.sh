#!/usr/bin/env bash
set -euo pipefail

if [[ "${CF_PAGES:-}" != 1 || "${CF_PAGES_BRANCH:-}" != codex/central-publicacao-hospedada ]]; then
  echo "Este build é exclusivo da branch de laboratório do Cloudflare Pages." >&2
  exit 2
fi

export NEXT_TELEMETRY_DISABLED=1
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
unset NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY

npx --no-install next build --webpack
node --import tsx scripts/export-app-data.ts

for route in admin painel api atualizar-fotos confirmar-email login minha-conta recuperar-senha redefinir-senha aceitar-convite configurar-mfa CNAME; do
  rm -rf -- "out/$route"
done
printf '/*\n  X-Robots-Tag: noindex, nofollow\n' > out/_headers
printf 'User-agent: *\nDisallow: /\n' > out/robots.txt
test -s out/index.html
test -s out/sitemap.xml
node -e 'for (const name of ["profiles","podcasts","podcast-youtube"]) JSON.parse(require("node:fs").readFileSync("out/app-data/"+name+".json"))'

# Identifica o artefato hospedado sem expor configuração ou credenciais.
node --input-type=module <<'JS'
import { writeFileSync } from 'node:fs';
const revision = process.env.CF_PAGES_COMMIT_SHA;
if (!revision || !/^[a-f0-9]{40}$/.test(revision)) throw Error('Revisão do build indisponível.');
writeFileSync('out/__central-lab-version.json', JSON.stringify({ revision }) + '\n');
JS

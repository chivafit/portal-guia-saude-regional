#!/usr/bin/env bash
set -euo pipefail

# This command belongs to a non-production branch of the dedicated Pages project.
if [[ "${CF_PAGES:-}" != 1 || "${CF_PAGES_BRANCH:-}" != codex/central-catalog-hook ||
      ! "${CF_PAGES_URL:-}" =~ ^https://[a-f0-9]+\.portal-guia-saude-regional\.pages\.dev$ ]]; then
  echo "Este build é exclusivo do Preview Cloudflare de laboratório." >&2
  exit 2
fi
job="$(node scripts/central-build-job.mjs pending)"
read -r digest job_id <<< "$job"
export CENTRAL_REVIEWED_CATALOG_SHA256="$digest" CENTRAL_REVIEWED_CATALOG_BUILD=1
revision="$(git rev-parse HEAD)"
if [[ -n "${CF_PAGES_COMMIT_SHA:-}" && "$CF_PAGES_COMMIT_SHA" != "$revision" ]]; then
  echo "A revisão informada pelo Pages não corresponde ao código compilado." >&2
  exit 2
fi
export CENTRAL_REVIEWED_CODE_SHA="$revision" VERCEL_ENV=preview
export ALLOW_MISSING_PUBLIC_ENV=1 APPLY_PUBLIC_SITE=1
unset CENTRAL_REVIEWED_CATALOG_FILE SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY

if bash scripts/build-reviewed-catalog.sh; then
  for route in admin painel api atualizar-fotos confirmar-email login minha-conta recuperar-senha redefinir-senha aceitar-convite configurar-mfa CNAME; do
    rm -rf -- "out/$route"
  done
  printf '/*\n  X-Robots-Tag: noindex, nofollow\n' > out/_headers
  printf 'User-agent: *\nDisallow: /\n' > out/robots.txt
  # This receipt describes successful compilation, not activation by Cloudflare.
  node scripts/central-build-job.mjs complete "$digest" "$job_id" ready
else
  node scripts/central-build-job.mjs complete "$digest" "$job_id" failed
  exit 1
fi

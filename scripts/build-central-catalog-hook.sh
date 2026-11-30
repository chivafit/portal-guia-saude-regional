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
export CENTRAL_REVIEWED_CODE_SHA="${CF_PAGES_COMMIT_SHA:-}" VERCEL_ENV=preview
unset CENTRAL_REVIEWED_CATALOG_FILE SUPABASE_SERVICE_ROLE_KEY SUPABASE_SECRET_KEY

if bash scripts/build-reviewed-catalog.sh; then
  # This receipt describes successful compilation, not activation by Cloudflare.
  node scripts/central-build-job.mjs complete "$digest" "$job_id" ready
else
  node scripts/central-build-job.mjs complete "$digest" "$job_id" failed
  exit 1
fi

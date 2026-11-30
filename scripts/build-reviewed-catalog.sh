#!/usr/bin/env bash
set -euo pipefail

if [[ "${VERCEL_ENV:-}" != preview || "${CENTRAL_REVIEWED_CATALOG_BUILD:-}" != 1 ]]; then
  echo "O catálogo revisado só pode ser usado em um Preview explicitamente autorizado." >&2
  exit 2
fi
if ! node --input-type=module -e 'import {readFileSync} from "node:fs"; const value=JSON.parse(readFileSync("lib/source/snapshot.json")); process.exitCode=JSON.stringify(value)==="{}"?0:1'; then
  echo "O snapshot de trabalho já foi alterado." >&2
  exit 2
fi

backup="$(mktemp)"
cp lib/source/snapshot.json "$backup"
trap 'cp "$backup" lib/source/snapshot.json; rm -f -- "$backup"' EXIT
node scripts/install-reviewed-catalog.mjs
npm run build:pages
node --input-type=module <<'JS'
import { writeFileSync } from "node:fs";
const commit = process.env.CENTRAL_REVIEWED_CODE_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA;
if (process.env.VERCEL_GIT_COMMIT_SHA && process.env.VERCEL_GIT_COMMIT_SHA !== commit) {
  throw new Error("O commit do build difere do commit revisado.");
}
const sha256 = process.env.CENTRAL_REVIEWED_CATALOG_SHA256;
if (!/^[0-9a-f]{40}$/.test(commit ?? "") || !/^[0-9a-f]{64}$/.test(sha256 ?? "")) {
  throw new Error("O build não pôde identificar o commit e o catálogo revisado.");
}
writeFileSync("out/__central-reviewed-catalog.json", JSON.stringify({ commit, sha256 }) + "\n");
JS

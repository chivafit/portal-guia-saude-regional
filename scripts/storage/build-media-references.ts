// Etapa 7 — gera o payload que aponta os cadastros para os arquivos no Storage,
// a partir do manifesto da migração (docs/storage/media-manifest.json).
//
// Uso:
//   node --import tsx scripts/storage/build-media-references.ts             # só itens validados
//   node --import tsx scripts/storage/build-media-references.ts --preview   # inclui planejados (teste)
//
// Saída (out/storage/):
//   media-references.sql           → select etl.apply_media_references('<payload>'::jsonb);
//   media-references-rollback.sql  → select etl.rollback_media_references(<objetos deste payload>);
// As funções estão em supabase/migrations/20261128201000_media_references_functions.sql
// 20261128202000_media_rollback_scoped.sql e 20261128203000_media_references_url_from_manifest.sql
// (a URL usada é a publicUrl validada do manifesto, campo "u"):
// só atualizam a coluna se ela ainda tiver o caminho original, não tocam nos
// snapshots JSONB, slugs ou URLs canônicas, e podem ser reexecutadas.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ManifestEntry } from "./migrate-media";

const root = path.resolve(import.meta.dirname, "../..");
const preview = process.argv.includes("--preview");
const manifestPath = preview ? path.join(root, "out/storage/media-manifest.json") : path.join(root, "docs/storage/media-manifest.json");
if (!existsSync(manifestPath)) throw new Error(`Manifesto não encontrado: ${manifestPath}. Rode scripts/storage/migrate-media.ts antes.`);
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as ManifestEntry[];

const roles: Record<string, [string, string]> = {
  "professional:photo": ["professional", "photo"],
  "organization:logo": ["organization", "logo"],
  "organization:cover": ["organization", "cover"],
  "article:cover": ["article", "cover"],
  "magazine:cover": ["magazine", "cover"],
  "podcast-guest:image": ["podcast", "guest-image"],
};

const ready = manifest.filter((entry) => entry.sha256 && (preview || (entry.validatedAt && ["uploaded", "skipped-identical"].includes(entry.status))));
const payload = ready.flatMap((entry) => {
  // Imagens de podcast sem cadastro vinculado entram no catálogo pelo nome do arquivo.
  const entity = entry.entity ?? (entry.bucket === "podcast-media" ? `podcast-guest:${entry.key.split("/")[0]}:image` : "");
  const [kind, slug, role] = entity.split(":");
  const map = roles[`${kind}:${role}`];
  if (!map || !slug) return [];
  return [{ t: map[0], s: slug, r: map[1], src: entry.source, b: entry.bucket, k: entry.key, m: entry.mime, n: entry.bytes, w: entry.width ?? null, h: entry.height ?? null, sha: entry.sha256, ssha: entry.sourceSha256, u: entry.publicUrl }];
});
const json = JSON.stringify(payload);
if (json.includes("$media$")) throw new Error("Delimitador $media$ encontrado nos dados");

const outDir = path.join(root, "out/storage");
await mkdir(outDir, { recursive: true });
const suffix = preview ? ".preview" : "";
await writeFile(path.join(outDir, `media-references-payload${suffix}.json`), json);
await writeFile(path.join(outDir, `media-references${suffix}.sql`), `select * from etl.apply_media_references($media$${json}$media$::jsonb);\n`);
// Rollback limitado exatamente aos objetos deste payload (não toca no resto do catálogo).
const scope = JSON.stringify(payload.map((item) => `${item.b}/${item.k}`));
await writeFile(path.join(outDir, `media-references-rollback${suffix}.sql`), `select * from etl.rollback_media_references($media$${scope}$media$::jsonb);\n`);
const columnUpdates = payload.filter((item) => item.t !== "podcast").length;
console.log(`${preview ? "PREVIEW" : "Validados"}: ${payload.length} itens para o catálogo, ${columnUpdates} colunas de cadastro → out/storage/media-references${suffix}.sql (${(json.length / 1024).toFixed(1)} KB)`);

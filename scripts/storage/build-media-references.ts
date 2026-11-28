// Etapa 7 — gera o SQL que aponta os cadastros para os arquivos no Storage e o
// SQL de rollback, a partir do manifesto da migração.
//
// Uso:
//   node --import tsx scripts/storage/build-media-references.ts             # só itens validados
//   node --import tsx scripts/storage/build-media-references.ts --preview   # inclui planejados (teste)
//
// Regras:
// * Só entram itens enviados e validados (validatedAt) — a não ser em --preview,
//   que serve apenas para testar o SQL em transação com rollback.
// * Cada atualização só acontece se a coluna ainda tiver o caminho original
//   (WHERE coluna = caminho_original): reexecutar não muda nada e edições manuais
//   posteriores não são sobrescritas.
// * O caminho original fica em media_assets.source_path e nos snapshots JSONB
//   (public_profile, public_record, public_article, public_edition), que NÃO são
//   alterados — são o registro de origem para rollback e auditoria.
// * Slugs e URLs canônicas das páginas não são tocados.
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ManifestEntry } from "./migrate-media";

const root = path.resolve(import.meta.dirname, "../..");
const preview = process.argv.includes("--preview");
const manifestPath = path.join(root, "out/storage/media-manifest.json");
if (!existsSync(manifestPath)) throw new Error("Rode scripts/storage/migrate-media.ts antes.");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as ManifestEntry[];

const target: Record<string, { table: string; column: string; type: string; role: string } | undefined> = {
  "professional:photo": { table: "professionals", column: "photo_url", type: "professional", role: "photo" },
  "organization:logo": { table: "organizations", column: "logo_url", type: "organization", role: "logo" },
  "organization:cover": { table: "organizations", column: "cover_image_url", type: "organization", role: "cover" },
  "article:cover": { table: "articles", column: "cover_url", type: "article", role: "cover" },
  "magazine:cover": { table: "magazines", column: "cover_url", type: "magazine", role: "cover" },
  "podcast-guest:image": { table: "", column: "", type: "podcast", role: "guest-image" },
};
const q = (value: string | number | undefined | null) => value === undefined || value === null ? "null" : typeof value === "number" ? String(value) : `'${value.replace(/'/g, "''")}'`;

const ready = manifest.filter((entry) => entry.sha256 && (preview || (entry.validatedAt && ["uploaded", "skipped-identical"].includes(entry.status))));
const apply: string[] = ["-- Gerado por scripts/storage/build-media-references.ts", `-- ${preview ? "PREVIEW (não aplicar)" : "Itens validados no Storage"}: ${ready.length}`, "begin;"];
const rollback: string[] = ["-- Rollback: volta as colunas para os caminhos originais do portal.", "begin;"];

for (const entry of ready) {
  // Imagens de podcast sem cadastro vinculado entram no catálogo pelo nome do arquivo.
  const entity = entry.entity ?? (entry.bucket === "podcast-media" ? `podcast-guest:${entry.key.split("/")[0]}:image` : "");
  const [kind, slug, role] = entity.split(":");
  const map = target[`${kind}:${role}`];
  if (!map || !slug) continue;
  apply.push(
    `insert into public.media_assets (entity_type, entity_slug, role, source_path, bucket, object_path, public_url, mime_type, bytes, width, height, sha256, source_sha256, status)
values (${q(map.type)}, ${q(slug)}, ${q(map.role)}, ${q(entry.source)}, ${q(entry.bucket)}, ${q(entry.key)}, ${q(entry.publicUrl)}, ${q(entry.mime)}, ${entry.bytes}, ${q(entry.width)}, ${q(entry.height)}, ${q(entry.sha256)}, ${q(entry.sourceSha256)}, 'approved')
on conflict (bucket, object_path) do update set public_url = excluded.public_url, mime_type = excluded.mime_type, bytes = excluded.bytes, width = excluded.width, height = excluded.height, sha256 = excluded.sha256, source_sha256 = excluded.source_sha256, updated_at = now();`,
  );
  if (map.table) {
    apply.push(`update public.${map.table} set ${map.column} = ${q(entry.publicUrl)} where slug = ${q(slug)} and ${map.column} = ${q(entry.source)};`);
    rollback.push(`update public.${map.table} set ${map.column} = ${q(entry.source)} where slug = ${q(slug)} and ${map.column} = ${q(entry.publicUrl)};`);
  }
}
rollback.push(`update public.media_assets set status = 'archived', updated_at = now() where source_path is not null and status = 'approved';`);
apply.push("commit;");
rollback.push("commit;");

const outDir = path.join(root, "out/storage");
await mkdir(outDir, { recursive: true });
const suffix = preview ? ".preview" : "";
await writeFile(path.join(outDir, `media-references${suffix}.sql`), apply.join("\n") + "\n");
await writeFile(path.join(outDir, `media-references-rollback${suffix}.sql`), rollback.join("\n") + "\n");
console.log(`${preview ? "PREVIEW" : "Validados"}: ${ready.length} itens → out/storage/media-references${suffix}.sql (+ rollback)`);

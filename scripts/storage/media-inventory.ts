// Etapa 7 — inventário de mídia (somente leitura).
// Percorre os arquivos versionados em public/, calcula tamanho, formato,
// dimensões e SHA-256, encontra quem usa cada arquivo (cadastros e código),
// propõe o destino no Supabase Storage e aponta duplicados, órfãos e
// referências quebradas.
// Uso: node --import tsx scripts/storage/media-inventory.ts
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { organizations, articles, magazineEditions, articleImage } from "../../lib/data";
import { publishedOrganizations } from "../../lib/public-directory";
import { publicProfessionals } from "../../lib/public-directory";
import { podcastProfessionalImageMap } from "../../lib/podcast-guests";

const root = path.resolve(import.meta.dirname, "../..");
const publicDir = path.join(root, "public");

export type Destination = { bucket: string; key: string; convert: "webp" | "keep" } | null;
export type InventoryItem = {
  path: string; // caminho público, ex.: /professionals/x.jpg
  bytes: number;
  format: string;
  width?: number;
  height?: number;
  hasAlpha?: boolean;
  sha256: string;
  kind: string;
  entity?: string;
  referencedBy: string[];
  destination: Destination;
  decision: string;
};

// --- cadastros que apontam para cada arquivo -------------------------------
const owners = new Map<string, string[]>();
function own(file: string | undefined, entity: string) {
  if (!file || !file.startsWith("/")) return;
  owners.set(file, [...(owners.get(file) ?? []), entity]);
}
const published = await publishedOrganizations(organizations);
for (const org of published) {
  own(org.logoUrl, `organization:${org.slug}:logo`);
  own(org.coverImageUrl, `organization:${org.slug}:cover`);
}
for (const pro of publicProfessionals) own(pro.imageUrl, `professional:${pro.slug}:photo`);
for (const art of articles) own(articleImage(art), `article:${art.slug}:cover`);
for (const ed of magazineEditions) {
  own(ed.coverUrl, `magazine:${ed.slug}:cover`);
  own(ed.pdfUrl, `magazine:${ed.slug}:pdf`);
}
for (const [slug, image] of Object.entries(podcastProfessionalImageMap)) own(image, `podcast-guest:${slug}:image`);
const flipbookDirs = new Map(magazineEditions.filter((ed) => ed.flipbook).map((ed) => [ed.flipbook!.dir, ed]));

// --- corpus de código para achar referências literais ----------------------
const sourceRoots = ["app", "components", "lib", "scripts", "public/sw.js", "next.config.ts", "capacitor.config.ts"];
const corpusFiles: string[] = [];
function walk(target: string) {
  const full = path.join(root, target);
  if (!existsSync(full)) return;
  if (statSync(full).isFile()) return void corpusFiles.push(target);
  for (const entry of readdirSync(full)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const child = path.join(target, entry);
    if (statSync(path.join(root, child)).isDirectory()) walk(child);
    else if (/\.(tsx?|mjs|js|css|json|html)$/.test(entry) && !child.includes("professional-image-manifest")) corpusFiles.push(child);
  }
}
sourceRoots.forEach(walk);
const corpus = corpusFiles.map((file) => ({ file, text: readFileSync(path.join(root, file), "utf8") }));
function codeRefs(publicPath: string) {
  return corpus.filter(({ text }) => text.includes(publicPath)).map(({ file }) => file);
}

// --- classificação e destino ----------------------------------------------
function classify(p: string, entity: string[] | undefined): Pick<InventoryItem, "kind" | "entity" | "destination" | "decision"> {
  const ext = path.extname(p).slice(1).toLowerCase();
  const raster = ["jpg", "jpeg", "png"].includes(ext);
  const first = entity?.[0];
  const slugOf = (e?: string) => e?.split(":")[1];
  if (/^\/revista\/(flip-\d{4}|destaque-piumhi)\//.test(p)) {
    const dir = p.split("/").slice(0, 3).join("/");
    const ed = flipbookDirs.get(dir);
    return { kind: "magazine-flipbook-page", entity: ed ? `magazine:${ed.slug}:pages` : undefined, destination: null, decision: "manter na Vercel (editorial pesado, servido pela CDN estática; não copiar)" };
  }
  if (first?.startsWith("organization:") && p.startsWith("/placeholders/")) return { kind: "placeholder", destination: null, decision: "manter na Vercel (placeholder compartilhado)" };
  if (p.startsWith("/placeholders/")) return { kind: "placeholder", destination: null, decision: "manter na Vercel (placeholder compartilhado)" };
  if (first?.startsWith("professional:")) return { kind: "professional-photo", entity: first, destination: { bucket: "professional-photos", key: `${slugOf(first)}/profile.webp`, convert: "webp" }, decision: "migrar (imagem administrável)" };
  if (first?.startsWith("organization:")) {
    const role = first.endsWith(":logo") ? "logo" : "cover";
    const keep = ext === "svg";
    return { kind: `organization-${role}`, entity: first, destination: { bucket: "organization-media", key: `${slugOf(first)}/${role}.${keep ? "svg" : "webp"}`, convert: keep ? "keep" : "webp" }, decision: keep ? "migrar preservando SVG" : "migrar (imagem administrável)" };
  }
  if (first?.startsWith("article:")) return { kind: "article-cover", entity: first, destination: { bucket: "article-media", key: `${slugOf(first)}/cover.webp`, convert: raster ? "webp" : "keep" }, decision: "migrar (imagem administrável)" };
  if (first?.startsWith("magazine:") && first.endsWith(":cover")) return { kind: "magazine-cover", entity: first, destination: { bucket: "magazine-media", key: `${slugOf(first)}/cover.webp`, convert: ext === "webp" ? "keep" : "webp" }, decision: "migrar (capa administrável)" };
  if (p.startsWith("/podcast/")) {
    const stem = path.basename(p, path.extname(p));
    if (!entity?.length && !codeRefs(p).length) return { kind: "podcast-image-unlinked", destination: null, decision: "não migrar: sem referência no portal (manter no GitHub)" };
    return { kind: "podcast-image", entity: first, destination: { bucket: "podcast-media", key: `${stem}/cover.webp`, convert: "webp" }, decision: "migrar (imagem de convidado/episódio)" };
  }
  if (p.startsWith("/professionals/")) return { kind: "professional-photo-unlinked", destination: null, decision: "não migrar: sem perfil público associado" };
  if (p.startsWith("/materias/")) return { kind: "article-cover-unlinked", destination: null, decision: "não migrar: sem matéria associada" };
  if (/^\/revista\/capas\//.test(p)) return { kind: "magazine-cover-unlinked", destination: null, decision: "não migrar: sem edição associada" };
  if (ext === "pdf") return { kind: "site-document", destination: null, decision: "manter na Vercel (material institucional)" };
  return { kind: "site-asset", destination: null, decision: "manter na Vercel (interface, marca, ícones, banners)" };
}

// --- varredura ----------------------------------------------------------------
const tracked = execFileSync("git", ["ls-files", "public"], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
const items: InventoryItem[] = [];
for (const rel of tracked) {
  const full = path.join(root, rel);
  if (!existsSync(full)) continue;
  const publicPath = "/" + path.relative(publicDir, full).split(path.sep).join("/");
  const buffer = readFileSync(full);
  const ext = path.extname(rel).slice(1).toLowerCase();
  let meta: Metadata | undefined;
  if (["jpg", "jpeg", "png", "webp", "avif", "gif"].includes(ext)) meta = await sharp(buffer).metadata().catch(() => undefined);
  const entity = owners.get(publicPath);
  const flipDir = publicPath.split("/").slice(0, 3).join("/");
  const refs = [...(entity ?? []), ...codeRefs(publicPath), ...(flipbookDirs.has(flipDir) ? [`flipbook:${flipDir}`] : [])];
  if (publicPath.startsWith("/materias/") && entity?.length) refs.push("lib/data.ts:articleImage");
  items.push({
    path: publicPath,
    bytes: buffer.length,
    format: ext,
    width: meta?.width,
    height: meta?.height,
    hasAlpha: meta?.hasAlpha,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    referencedBy: [...new Set(refs)],
    ...classify(publicPath, entity),
  });
}

// --- duplicados, órfãos e referências quebradas ----------------------------
const bySha = new Map<string, InventoryItem[]>();
for (const item of items) bySha.set(item.sha256, [...(bySha.get(item.sha256) ?? []), item]);
const duplicates = [...bySha.values()].filter((group) => group.length > 1).map((group) => ({ sha256: group[0].sha256, bytes: group[0].bytes, paths: group.map((item) => item.path) }));
const orphans = items.filter((item) => item.referencedBy.length === 0).map((item) => ({ path: item.path, bytes: item.bytes }));
const known = new Set(items.map((item) => item.path));
const generated = (p: string) => p.startsWith("/professionals/optimized/") || p.startsWith("/app-data/");
const brokenRefs: { ref: string; file: string }[] = [];
const refPattern = /["'`(](\/(?:[\w.-]+\/)*[\w.-]+\.(?:png|jpe?g|webp|avif|svg|pdf|gif))(?=["'`)?#])/g;
for (const { file, text } of corpus) {
  for (const match of text.matchAll(refPattern)) {
    const ref = match[1];
    if (known.has(ref) || generated(ref) || ref.startsWith("//")) continue;
    if (!existsSync(path.join(publicDir, ref))) brokenRefs.push({ ref, file });
  }
}
// Referências vindas dos cadastros (inclui as que não aparecem literalmente no código).
for (const [ref, ents] of owners) if (!known.has(ref) && !existsSync(path.join(publicDir, ref))) brokenRefs.push({ ref, file: ents.join(",") });

// --- resumo ------------------------------------------------------------------
const sum = (list: InventoryItem[]) => list.reduce((total, item) => total + item.bytes, 0);
const byKind: Record<string, { files: number; bytes: number }> = {};
for (const item of items) {
  byKind[item.kind] ??= { files: 0, bytes: 0 };
  byKind[item.kind].files += 1;
  byKind[item.kind].bytes += item.bytes;
}
const toMigrate = items.filter((item) => item.destination);
const destCollisions = [...new Map(toMigrate.map((item) => [`${item.destination!.bucket}/${item.destination!.key}`, toMigrate.filter((other) => other.destination!.bucket === item.destination!.bucket && other.destination!.key === item.destination!.key).map((other) => other.path)])).entries()].filter(([, paths]) => paths.length > 1);

const summary = {
  generatedAt: new Date().toISOString(),
  trackedFiles: items.length,
  totalBytes: sum(items),
  byKind,
  migrate: { files: toMigrate.length, bytes: sum(toMigrate) },
  keepOnVercel: { files: items.length - toMigrate.length, bytes: sum(items) - sum(toMigrate) },
  duplicates,
  orphans,
  brokenRefs,
  destinationCollisions: destCollisions,
  buildArtifactsNotVersioned: "public/professionals/optimized/* (gerado por optimize:professional-images no build)",
};

const outDir = path.join(root, "docs/storage");
await mkdir(outDir, { recursive: true });
const csvEscape = (value: unknown) => {
  const text = value === undefined || value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const header = ["path", "bytes", "format", "width", "height", "alpha", "sha256", "kind", "entity", "bucket", "key", "convert", "decision", "referenced_by"];
const csv = [header.join(","), ...items.map((item) => [item.path, item.bytes, item.format, item.width, item.height, item.hasAlpha, item.sha256, item.kind, item.entity, item.destination?.bucket, item.destination?.key, item.destination?.convert, item.decision, item.referencedBy.join(" | ")].map(csvEscape).join(","))].join("\n");
await writeFile(path.join(outDir, "media-inventory.csv"), csv + "\n");
await writeFile(path.join(outDir, "media-inventory-summary.json"), JSON.stringify(summary, null, 2) + "\n");
await mkdir(path.join(root, "out/storage"), { recursive: true });
await writeFile(path.join(root, "out/storage/media-inventory.json"), JSON.stringify(items));

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
console.log(`Arquivos versionados em public/: ${items.length} (${mb(summary.totalBytes)})`);
for (const [kind, info] of Object.entries(byKind).sort((a, b) => b[1].bytes - a[1].bytes)) console.log(`  ${kind.padEnd(30)} ${String(info.files).padStart(4)}  ${mb(info.bytes)}`);
console.log(`Migrar para o Storage: ${toMigrate.length} arquivos (${mb(summary.migrate.bytes)})`);
console.log(`Manter na Vercel: ${summary.keepOnVercel.files} arquivos (${mb(summary.keepOnVercel.bytes)})`);
console.log(`Duplicados (sha256): ${duplicates.length} grupos`);
console.log(`Órfãos (sem referência): ${orphans.length}`);
console.log(`Referências quebradas: ${brokenRefs.length}`);
console.log(`Colisões de destino: ${destCollisions.length}`);

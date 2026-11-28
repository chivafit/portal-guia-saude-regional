// Etapa 7 — migração de mídia para o Supabase Storage.
//
// Uso:
//   node --import tsx scripts/storage/migrate-media.ts            # dry-run (padrão)
//   node --import tsx scripts/storage/migrate-media.ts --apply    # envia ao Storage
//   opções: --only=<bucket>  --overwrite  --limit=<n>
//
// Requisitos para --apply (nunca versionar a chave):
//   SUPABASE_URL=https://<ref>.supabase.co
//   SUPABASE_SECRET_KEY=<chave secreta>   (ou injetada pelo proxy do ambiente)
//
// Garantias:
// * Gera o inventário antes (scripts/storage/media-inventory.ts).
// * Otimiza sem ampliar imagens; preserva SVG (com verificação de conteúdo ativo)
//   e mantém WebP já otimizados quando a reconversão não ajuda.
// * Idempotente: antes de enviar, baixa o objeto existente e compara SHA-256.
//   Igual → pula. Diferente → não sobrescreve (a menos que --overwrite).
// * Retomável: o manifesto é gravado após cada arquivo; itens já validados são pulados.
// * Valida cada envio baixando a URL pública e conferindo o SHA-256.
// * Nunca apaga arquivos do repositório.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile, appendFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import type { InventoryItem } from "./media-inventory";

const root = path.resolve(import.meta.dirname, "../..");
const args = new Map(process.argv.slice(2).map((arg) => { const [k, v] = arg.replace(/^--/, "").split("="); return [k, v ?? "true"]; }));
const APPLY = args.has("apply");
const OVERWRITE = args.has("overwrite");
const ONLY = args.get("only");
const LIMIT = args.has("limit") ? Number(args.get("limit")) : Infinity;
const SUPABASE_URL = (process.env.SUPABASE_URL ?? "https://mzhoocsabzcfrcyuhjoa.supabase.co").replace(/\/$/, "");
const SECRET = process.env.SUPABASE_SECRET_KEY;
const CACHE_SECONDS = 86400; // 1 dia: substituições futuras aparecem no mesmo dia.

const outDir = path.join(root, "out/storage");
const optimizedDir = path.join(outDir, "optimized");
const manifestPath = path.join(outDir, "media-manifest.json");
const errorLog = path.join(outDir, "media-errors.log");

// Limites de referência por tipo (não amplia imagens menores).
const RULES: Record<string, { width: number; height?: number; quality: number }> = {
  "professional-photo": { width: 800, height: 800, quality: 82 },
  "organization-logo": { width: 600, height: 600, quality: 90 },
  "organization-cover": { width: 1600, quality: 80 },
  "article-cover": { width: 1600, quality: 80 },
  "magazine-cover": { width: 1200, quality: 82 },
  "podcast-image": { width: 1280, quality: 80 },
};
const MIME: Record<string, string> = { webp: "image/webp", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", pdf: "application/pdf" };

export type ManifestEntry = {
  source: string;
  sourceSha256: string;
  sourceBytes: number;
  bucket: string;
  key: string;
  publicUrl: string;
  mime: string;
  bytes: number;
  width?: number;
  height?: number;
  sha256: string;
  entity?: string;
  status: "planned" | "uploaded" | "skipped-identical" | "conflict" | "error";
  validatedAt?: string;
  note?: string;
};

const sha256 = (buffer: Buffer) => createHash("sha256").update(buffer).digest("hex");
const publicUrl = (bucket: string, key: string) => `${SUPABASE_URL}/storage/v1/object/public/${bucket}/${key}`;

function assertSafeSvg(buffer: Buffer, source: string) {
  const text = buffer.toString("utf8");
  if (/<script|\son\w+\s*=|javascript:|<foreignObject|<iframe|<embed|<object/i.test(text)) {
    throw new Error(`SVG com conteúdo ativo recusado: ${source}`);
  }
}

async function optimize(item: InventoryItem, buffer: Buffer) {
  const dest = item.destination!;
  if (dest.convert === "keep") {
    if (item.format === "svg") assertSafeSvg(buffer, item.path);
    const rule = RULES[item.kind];
    // WebP já otimizado e dentro do limite: mantém os bytes originais.
    if (item.format !== "webp" || !rule || (item.width ?? 0) <= rule.width) {
      return { buffer, mime: MIME[item.format] ?? "application/octet-stream", width: item.width, height: item.height, note: "original preservado" };
    }
  }
  const rule = RULES[item.kind] ?? { width: 1600, quality: 80 };
  const pipeline = sharp(buffer, { failOn: "error" }).rotate().resize({ width: rule.width, height: rule.height, fit: "inside", withoutEnlargement: true });
  const output = await pipeline.webp({ quality: rule.quality, alphaQuality: 100, effort: 5 }).toBuffer({ resolveWithObject: true });
  // Se a reconversão de um WebP não reduzir o arquivo, mantém o original.
  if (item.format === "webp" && output.data.length >= buffer.length) {
    return { buffer, mime: "image/webp", width: item.width, height: item.height, note: "original preservado (reconversão não reduzia)" };
  }
  return { buffer: output.data, mime: "image/webp", width: output.info.width, height: output.info.height, note: `${item.format}→webp ${item.width}x${item.height}→${output.info.width}x${output.info.height}` };
}

function headers(extra: Record<string, string> = {}) {
  if (!SECRET) throw new Error("Defina SUPABASE_SECRET_KEY (ou use o proxy do ambiente) para --apply.");
  return { apikey: SECRET, ...extra };
}

async function remoteSha(bucket: string, key: string) {
  const response = await fetch(`${publicUrl(bucket, key)}?check=${Date.now()}`, { cache: "no-store" });
  if (response.status === 400 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Falha ao consultar ${bucket}/${key}: HTTP ${response.status}`);
  return sha256(Buffer.from(await response.arrayBuffer()));
}

async function upload(entry: ManifestEntry, body: Buffer, upsert: boolean) {
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${entry.bucket}/${entry.key}`, {
    method: "POST",
    headers: headers({ "content-type": entry.mime, "cache-control": `max-age=${CACHE_SECONDS}`, "x-upsert": upsert ? "true" : "false" }),
    body: new Uint8Array(body),
  });
  if (!response.ok) throw new Error(`Upload ${entry.bucket}/${entry.key}: HTTP ${response.status} ${await response.text()}`);
}

async function listRemote(bucket: string, prefix = ""): Promise<string[]> {
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/list/${bucket}`, {
    method: "POST",
    headers: headers({ "content-type": "application/json" }),
    body: JSON.stringify({ prefix, limit: 1000, offset: 0 }),
  });
  if (!response.ok) throw new Error(`Listagem ${bucket}: HTTP ${response.status}`);
  const rows = (await response.json()) as { name: string; id: string | null }[];
  const names: string[] = [];
  for (const row of rows) {
    const full = prefix ? `${prefix}/${row.name}` : row.name;
    if (row.id === null) names.push(...(await listRemote(bucket, full)));
    else names.push(full);
  }
  return names;
}

// --- execução -------------------------------------------------------------------
execFileSync(process.execPath, ["--import", "tsx", path.join(root, "scripts/storage/media-inventory.ts")], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
const inventory = JSON.parse(readFileSync(path.join(outDir, "media-inventory.json"), "utf8")) as InventoryItem[];
const previous: ManifestEntry[] = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : [];
const done = new Map(previous.filter((entry) => entry.validatedAt && entry.status !== "error").map((entry) => [`${entry.bucket}/${entry.key}`, entry]));
const manifest = new Map(previous.map((entry) => [`${entry.bucket}/${entry.key}`, entry]));

await mkdir(optimizedDir, { recursive: true });
const candidates = inventory.filter((item) => item.destination && (!ONLY || item.destination.bucket === ONLY)).slice(0, LIMIT);
const totals = { sourceBytes: 0, bytes: 0, uploaded: 0, identical: 0, conflicts: 0, errors: 0, resumed: 0 };

for (const item of candidates) {
  const dest = item.destination!;
  const id = `${dest.bucket}/${dest.key}`;
  try {
    const source = readFileSync(path.join(root, "public", item.path));
    if (sha256(source) !== item.sha256) throw new Error("Arquivo mudou desde o inventário");
    const result = await optimize(item, source);
    const entry: ManifestEntry = {
      source: item.path, sourceSha256: item.sha256, sourceBytes: item.bytes,
      bucket: dest.bucket, key: dest.key, publicUrl: publicUrl(dest.bucket, dest.key),
      mime: result.mime, bytes: result.buffer.length, width: result.width, height: result.height,
      sha256: sha256(result.buffer), entity: item.entity, status: "planned", note: result.note,
    };
    totals.sourceBytes += item.bytes;
    totals.bytes += entry.bytes;
    await mkdir(path.dirname(path.join(optimizedDir, id)), { recursive: true });
    await writeFile(path.join(optimizedDir, id), result.buffer);

    if (APPLY) {
      // Sempre confere o objeto no projeto configurado agora (mesmo para itens já
      // validados antes): se foi apagado ou substituído, ou se SUPABASE_URL mudou,
      // o item é reenviado ou reportado como conflito — nunca reaproveitado às cegas.
      const existing = await remoteSha(dest.bucket, dest.key);
      const prior = done.get(id);
      if (prior && prior.sha256 === entry.sha256 && prior.publicUrl === entry.publicUrl && existing === entry.sha256) {
        totals.resumed += 1;
        manifest.set(id, prior);
        await writeFile(manifestPath, JSON.stringify([...manifest.values()], null, 1));
        continue;
      }
      if (existing === entry.sha256) {
        entry.status = "skipped-identical";
        totals.identical += 1;
      } else if (existing && !OVERWRITE) {
        entry.status = "conflict";
        entry.note = `objeto remoto diferente (sha ${existing.slice(0, 12)}); não sobrescrito`;
        totals.conflicts += 1;
      } else {
        await upload(entry, result.buffer, Boolean(existing));
        const check = await remoteSha(dest.bucket, dest.key);
        if (check !== entry.sha256) throw new Error(`Validação falhou para ${id}: sha remoto ${check}`);
        entry.status = "uploaded";
        totals.uploaded += 1;
      }
      if (entry.status !== "conflict") entry.validatedAt = new Date().toISOString();
    }
    manifest.set(id, entry);
  } catch (error) {
    totals.errors += 1;
    const message = error instanceof Error ? error.message : String(error);
    manifest.set(id, { ...(manifest.get(id) ?? {}), source: item.path, sourceSha256: item.sha256, sourceBytes: item.bytes, bucket: dest.bucket, key: dest.key, publicUrl: publicUrl(dest.bucket, dest.key), mime: "", bytes: 0, sha256: "", status: "error", note: message } as ManifestEntry);
    await appendFile(errorLog, `${new Date().toISOString()} ${id} ${message}\n`);
  }
  await writeFile(manifestPath, JSON.stringify([...manifest.values()], null, 1));
}

// Órfãos remotos: objetos nos buckets que não estão no manifesto.
const remoteOrphans: string[] = [];
if (APPLY) {
  const expected = new Set([...manifest.keys()]);
  for (const bucket of [...new Set(candidates.map((item) => item.destination!.bucket))]) {
    for (const name of await listRemote(bucket)) if (!expected.has(`${bucket}/${name}`)) remoteOrphans.push(`${bucket}/${name}`);
  }
}

const entries = [...manifest.values()];
await writeFile(manifestPath, JSON.stringify(entries, null, 1));
await mkdir(path.join(root, "docs/storage"), { recursive: true });
if (APPLY) await writeFile(path.join(root, "docs/storage/media-manifest.json"), JSON.stringify(entries.map(({ source, sourceSha256, sourceBytes, bucket, key, publicUrl: url, mime, bytes, width, height, sha256: sha, entity, status, validatedAt }) => ({ source, sourceSha256, sourceBytes, bucket, key, publicUrl: url, mime, bytes, width, height, sha256: sha, entity, status, validatedAt })), null, 1) + "\n");

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;
console.log(`${APPLY ? "APLICAÇÃO" : "DRY-RUN"} — ${candidates.length} arquivos`);
console.log(`Volume: ${mb(totals.sourceBytes)} → ${mb(totals.bytes)} após otimização (${(100 - (totals.bytes / Math.max(totals.sourceBytes, 1)) * 100).toFixed(1)}% menor)`);
const perBucket: Record<string, { files: number; before: number; after: number }> = {};
for (const item of candidates) {
  const entry = manifest.get(`${item.destination!.bucket}/${item.destination!.key}`);
  const bucket = item.destination!.bucket;
  perBucket[bucket] ??= { files: 0, before: 0, after: 0 };
  perBucket[bucket].files += 1;
  perBucket[bucket].before += item.bytes;
  perBucket[bucket].after += entry?.bytes ?? 0;
}
for (const [bucket, info] of Object.entries(perBucket)) console.log(`  ${bucket.padEnd(22)} ${String(info.files).padStart(3)}  ${mb(info.before)} → ${mb(info.after)}`);
if (APPLY) console.log(`Enviados: ${totals.uploaded} · idênticos (pulados): ${totals.identical} · retomados: ${totals.resumed} · conflitos: ${totals.conflicts} · erros: ${totals.errors} · órfãos remotos: ${remoteOrphans.length}`);
else console.log(`Erros: ${totals.errors}. Arquivos otimizados para conferência em out/storage/optimized/. Nada foi enviado.`);
if (remoteOrphans.length) console.log("Órfãos remotos:", remoteOrphans);
if (totals.errors) process.exitCode = 1;

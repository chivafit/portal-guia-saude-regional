// Envio de arquivos do painel para o Supabase Storage + registro em `media_assets`.
// Usa a sessão de quem está logado (as políticas de Storage decidem o que é permitido);
// nenhuma chave privilegiada é usada no navegador. Arquivos nunca são apagados daqui.
import { getSupabase } from "@/lib/supabase/client";

export const BUCKET_RULES: Record<string, { mimes: string[]; maxBytes: number }> = {
  "professional-photos": { mimes: ["image/webp", "image/jpeg", "image/png", "image/avif"], maxBytes: 5 * 1024 * 1024 },
  "organization-media": { mimes: ["image/webp", "image/jpeg", "image/png", "image/avif", "image/svg+xml"], maxBytes: 5 * 1024 * 1024 },
  "article-media": { mimes: ["image/webp", "image/jpeg", "image/png", "image/avif"], maxBytes: 10 * 1024 * 1024 },
  "magazine-media": { mimes: ["image/webp", "image/jpeg", "image/png", "image/avif", "application/pdf"], maxBytes: 50 * 1024 * 1024 },
  "podcast-media": { mimes: ["image/webp", "image/jpeg", "image/png", "image/avif"], maxBytes: 10 * 1024 * 1024 },
};

export type MediaAsset = {
  id: string; entity_type: string; entity_slug: string; role: string; bucket: string; object_path: string; public_url: string | null;
  mime_type: string; bytes: number; width: number | null; height: number | null; sha256: string; status: string;
  alt_text: string | null; notes: string | null; replaced_by: string | null; created_at: string; updated_at: string;
};

const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif", "image/svg+xml": "svg", "application/pdf": "pdf" };

export function validateFile(file: File, bucket: string): string | null {
  const rules = BUCKET_RULES[bucket];
  if (!rules) return "Destino de arquivo inválido.";
  if (!rules.mimes.includes(file.type)) return `Formato não aceito aqui. Use: ${rules.mimes.map((mime) => EXT[mime]).join(", ")}.`;
  if (file.size > rules.maxBytes) return `Arquivo maior que ${Math.round(rules.maxBytes / 1024 / 1024)} MB.`;
  if (file.size === 0) return "Arquivo vazio.";
  return null;
}

export async function sha256Hex(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function imageSize(file: File): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith("image/")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      resolve(null);
      URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}

/** Arquivo idêntico já aprovado (só aprovados são reaproveitados). Um idêntico rejeitado bloqueia o envio. */
export async function findDuplicate(hash: string): Promise<MediaAsset | null> {
  const { data } = await getSupabase().from("media_assets").select("*").eq("sha256", hash).in("status", ["approved", "rejected"]).limit(5);
  const rows = (data ?? []) as MediaAsset[];
  const approved = rows.find((row) => row.status === "approved");
  if (approved) return approved;
  if (rows.some((row) => row.status === "rejected")) throw new Error("Este arquivo foi rejeitado na moderação e não pode ser usado.");
  return null;
}

export async function uploadAsset({ file, bucket, entityType, entitySlug, role, altText }: {
  file: File; bucket: string; entityType: string; entitySlug: string; role: string; altText?: string;
}): Promise<{ asset: MediaAsset; duplicate: boolean }> {
  const problem = validateFile(file, bucket);
  if (problem) throw new Error(problem);
  const hash = await sha256Hex(file);
  const existing = await findDuplicate(hash);
  if (existing) return { asset: existing, duplicate: true };
  const size = await imageSize(file);
  const folder = (entitySlug || "geral").replace(/[^a-z0-9-]/g, "-").slice(0, 120) || "geral";
  const path = `${folder}/${role}-${Date.now()}-${hash.slice(0, 8)}.${EXT[file.type] ?? "bin"}`;
  const supabase = getSupabase();
  const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
  if (uploadError) throw uploadError;
  const publicUrl = supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const { data, error } = await supabase.from("media_assets").insert({
    entity_type: entityType, entity_slug: folder, role, bucket, object_path: path, public_url: publicUrl, mime_type: file.type,
    bytes: file.size, width: size?.width ?? null, height: size?.height ?? null, sha256: hash, status: "approved", alt_text: altText || null,
  }).select("*").single();
  if (error) throw error;
  return { asset: data as MediaAsset, duplicate: false };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

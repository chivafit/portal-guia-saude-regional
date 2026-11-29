// Classifica uma chave do Supabase SEM confiar em busca de texto no token codificado:
// o payload de um JWT é decodificado e o papel é conferido explicitamente.
// Usado pelo build (scripts/check-public-env.mjs) e pelo frontend (lib/supabase/config.ts).

function decodeBase64Url(part) {
  const base64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
  if (typeof atob === "function") {
    const binary = atob(base64);
    return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  }
  return Buffer.from(base64, "base64").toString("utf8");
}

/** "publishable" | "anon" (JWT legado com role anon) | "privileged" | "empty" | "invalid" */
export function classifySupabaseKey(key) {
  const value = (key ?? "").trim();
  if (!value) return "empty";
  if (/^sb_secret_/i.test(value)) return "privileged";
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return "publishable";
  const parts = value.split(".");
  if (parts.length === 3) {
    try {
      const payload = JSON.parse(decodeBase64Url(parts[1]));
      if (payload && payload.role === "anon") return "anon";
      return "privileged";
    } catch {
      return "invalid";
    }
  }
  return "invalid";
}

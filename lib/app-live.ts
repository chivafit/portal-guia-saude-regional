// Etapa 15: dados vivos no aplicativo. O app traz o catálogo no pacote (funciona sem internet)
// e, quando o site publicou uma versão mais nova, passa a usar a do site.
// O site não usa nada disto: as páginas já são geradas a cada publicação.
import type { Organization, Professional } from "./data";

export const LIVE_BASE = "https://www.guiasaude.app.br"; // "www": o domínio sem www redireciona sem CORS.
export const BUILT_AT = process.env.NEXT_PUBLIC_BUILD_TIME ?? "";
const MAX_AGE_MS = 60 * 60 * 1000;

export type LiveCatalog = { generatedAt: string; professionals: Professional[]; organizations: Organization[] };

type Cached<T> = T & { fetchedAt: number };

function readCache<T>(key: string): Cached<T> | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Cached<T>) : null;
  } catch {
    return null;
  }
}

/** Só aceita um arquivo publicado depois do build do app e com o formato esperado. */
export function isNewer(data: { generatedAt?: unknown } | null | undefined, builtAt = BUILT_AT): boolean {
  return typeof data?.generatedAt === "string" && data.generatedAt > builtAt;
}

export function validCatalog(data: unknown): data is LiveCatalog {
  const value = data as Partial<LiveCatalog> | null;
  return !!value && typeof value.generatedAt === "string" && Array.isArray(value.professionals) && Array.isArray(value.organizations)
    && value.professionals.every((item) => typeof item?.slug === "string" && typeof item?.name === "string")
    && value.organizations.every((item) => typeof item?.slug === "string" && typeof item?.name === "string");
}

export async function isNativeApp(): Promise<boolean> {
  try {
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Lê um arquivo de /app-data/ com cache de 1 hora no aparelho.
 * `onData` é chamado com o cache (se houver) e depois com a versão baixada.
 */
export async function loadLive<T extends { generatedAt: string }>(file: string, valid: (data: unknown) => data is T, onData: (data: T) => void) {
  const key = `guia-saude:live:${file}`;
  const cached = readCache<T>(key);
  if (cached && valid(cached)) onData(cached);
  if (cached && Date.now() - cached.fetchedAt < MAX_AGE_MS) return;
  try {
    const response = await fetch(`${LIVE_BASE}/app-data/${file}`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) return;
    const data: unknown = await response.json();
    if (!valid(data)) return;
    try {
      localStorage.setItem(key, JSON.stringify({ ...data, fetchedAt: Date.now() }));
    } catch {
      /* sem espaço: segue com os dados em memória */
    }
    onData(data);
  } catch {
    /* sem internet: mantém o pacote ou o cache */
  }
}

/** Fotos novas não existem no pacote do app: aponta para o site. */
export function liveImage(url: string | undefined): string | undefined {
  return url && url.startsWith("/") ? `${LIVE_BASE}${url}` : url;
}

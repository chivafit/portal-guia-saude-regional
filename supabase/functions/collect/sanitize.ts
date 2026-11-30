// Regras do coletor (sem APIs do Deno, para poder testar no Node).
// Só passam os campos permitidos; qualquer outro (IP, user agent, identificadores) é descartado.

export const KINDS = ["view", "contact_click", "search", "lead", "app_open", "vital"] as const;
export const PAGE_TYPES = ["home", "professional", "organization", "article", "podcast", "magazine", "anuncie", "search", "city", "content", "other"] as const;
export const CHANNELS = ["phone", "whatsapp", "map", "site", "email"] as const;
export const METRICS = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const;
export const MAX_EVENTS = 20;
export const MAX_BODY_BYTES = 8192;

export type CleanEvent = {
  kind: string; page_type: string; slug?: string; channel?: string; term?: string;
  results?: number; metric?: string; value?: number; source: "web" | "app";
};

const SLUG = /^[a-z0-9][a-z0-9-]{0,159}$/;
const pick = <T extends string>(list: readonly T[], value: unknown): T | undefined =>
  typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : undefined;

export function cleanEvent(raw: unknown): CleanEvent | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const input = raw as Record<string, unknown>;
  const kind = pick(KINDS, input.kind);
  if (!kind) return null;
  const event: CleanEvent = { kind, page_type: pick(PAGE_TYPES, input.page_type) ?? "other", source: input.source === "app" ? "app" : "web" };
  if (typeof input.slug === "string" && SLUG.test(input.slug)) event.slug = input.slug;
  if (kind === "contact_click") {
    const channel = pick(CHANNELS, input.channel);
    if (!channel) return null;
    event.channel = channel;
  }
  if (kind === "search") {
    if (typeof input.term === "string") event.term = input.term.slice(0, 120);
    if (Number.isInteger(input.results) && (input.results as number) >= 0 && (input.results as number) <= 100000) event.results = input.results as number;
  }
  if (kind === "vital") {
    const metric = pick(METRICS, input.metric);
    const value = typeof input.value === "number" && Number.isFinite(input.value) && input.value >= 0 && input.value < 600000 ? Math.round(input.value * 1000) / 1000 : undefined;
    if (!metric || value === undefined) return null;
    event.metric = metric;
    event.value = value;
  }
  return event;
}

/** Lê o corpo (JSON ou texto do sendBeacon) e devolve até MAX_EVENTS eventos limpos. */
export function cleanBatch(body: string): CleanEvent[] {
  if (!body || body.length > MAX_BODY_BYTES) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return [];
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { events?: unknown })?.events;
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_EVENTS).map(cleanEvent).filter((item): item is CleanEvent => item !== null);
}

export const ALLOWED_ORIGINS = [
  /^https:\/\/(www\.)?guiasaude\.app\.br$/,
  /^https:\/\/portal-guia-saude-regional-[a-z0-9-]+-analizai\.vercel\.app$/,
  /^capacitor:\/\/localhost$/,
  /^https?:\/\/localhost(:\d+)?$/,
];

export const originAllowed = (origin: string | null) => !!origin && ALLOWED_ORIGINS.some((pattern) => pattern.test(origin));

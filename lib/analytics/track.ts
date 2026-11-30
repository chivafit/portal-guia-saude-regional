// Etapa 14: medição de uso própria, sem cookies e sem identificador de visitante.
// * Só envia quando NEXT_PUBLIC_ANALYTICS_URL está definida no build (desligado por padrão).
// * Respeita "não rastrear" (Do Not Track e Global Privacy Control).
// * Nada é guardado no navegador: os eventos ficam numa fila em memória e saem em lote.
// * Não carrega o cliente do Supabase: um envio simples (sendBeacon) para a Edge Function.

export type PageType = "home" | "professional" | "organization" | "article" | "podcast" | "magazine" | "anuncie" | "search" | "city" | "content" | "other";
export type Channel = "phone" | "whatsapp" | "map" | "site" | "email";
export type AnalyticsEvent = {
  kind: "view" | "contact_click" | "search" | "lead" | "app_open" | "vital";
  page_type: PageType; slug?: string; channel?: Channel; term?: string; results?: number;
  metric?: string; value?: number; source?: "web" | "app";
};

const ENDPOINT = process.env.NEXT_PUBLIC_ANALYTICS_URL ?? "";
const SLUG = /^[a-z0-9][a-z0-9-]{0,159}$/;

type NavigatorLike = { doNotTrack?: string | null; globalPrivacyControl?: boolean };

export function trackingAllowed(endpoint: string, nav: NavigatorLike | undefined): boolean {
  if (!endpoint || !nav) return false;
  return !(nav.globalPrivacyControl === true || nav.doNotTrack === "1" || nav.doNotTrack === "yes");
}

/** Tipo de página e slug a partir do endereço (sem consulta nem fragmento). */
export function pageContext(pathname: string): { page_type: PageType; slug?: string } {
  const parts = pathname.split("?")[0].split("#")[0].split("/").filter(Boolean);
  const slug = parts[1] && SLUG.test(parts[1]) ? parts[1] : undefined;
  switch (parts[0]) {
    case undefined: return { page_type: "home" };
    case "profissionais": return slug ? { page_type: "professional", slug } : { page_type: "search" };
    case "empresas": return slug ? { page_type: "organization", slug } : { page_type: "search" };
    case "materias": return slug ? { page_type: "article", slug } : { page_type: "content" };
    case "podcast": return slug ? { page_type: "podcast", slug } : { page_type: "content" };
    case "revista": return slug ? { page_type: "magazine", slug } : { page_type: "content" };
    case "cidades": return slug ? { page_type: "city", slug } : { page_type: "other" };
    case "anuncie": return { page_type: "anuncie" };
    case "buscar": return { page_type: "search" };
    default: return { page_type: "other" };
  }
}

/** Canal de contato de um link, ou undefined se não for contato. */
export function contactChannel(href: string): Channel | undefined {
  const value = href.trim().toLowerCase();
  if (value.startsWith("tel:")) return "phone";
  if (value.startsWith("mailto:")) return "email";
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)\//.test(value) || value.startsWith("whatsapp:")) return "whatsapp";
  if (/^https?:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.|maps\.app\.goo\.gl|goo\.gl\/maps|waze\.com)/.test(value) || value.startsWith("geo:")) return "map";
  return undefined;
}

/** Páginas que contam visualização (as privadas e o painel não contam). */
export function countsView(pathname: string): boolean {
  return !/^\/(admin|painel|minha-conta|login|recuperar-senha|redefinir-senha|confirmar-email|aceitar-convite|configurar-mfa|atualizar-fotos)(\/|$)/.test(pathname);
}

const queue: AnalyticsEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

function flush() {
  clearTimeout(timer);
  timer = undefined;
  if (!queue.length) return;
  const events = queue.splice(0, 20);
  const body = JSON.stringify({ events });
  try {
    // text/plain evita a consulta prévia de CORS; o coletor lê o texto como JSON.
    const sent = typeof navigator.sendBeacon === "function" && navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }));
    if (!sent) void fetch(ENDPOINT, { method: "POST", body, keepalive: true, credentials: "omit", headers: { "content-type": "text/plain" } }).catch(() => {});
  } catch {
    /* a medição nunca atrapalha a navegação */
  }
  if (queue.length) flush();
}

let listening = false;
export function track(event: AnalyticsEvent) {
  if (typeof window === "undefined" || !trackingAllowed(ENDPOINT, navigator as NavigatorLike)) return;
  queue.push({ source: document.documentElement.dataset.app === "1" ? "app" : "web", ...event });
  if (queue.length >= 20) return flush();
  if (!listening) {
    listening = true;
    addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  }
  if (!timer) timer = setTimeout(flush, 5000);
}

export const analyticsConfigured = () => Boolean(ENDPOINT);

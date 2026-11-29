// Sanitização do HTML do editor de matérias (lista de permissões, sem dependências e
// sem DOM — roda igual no navegador e nos testes). O banco ainda recusa scripts e
// manipuladores de evento (articles_body_html_safe_check), e a etapa 10 deve sanitizar
// de novo ao exibir no portal.

const ALLOWED_TAGS = new Set(["p", "br", "strong", "b", "em", "i", "u", "h2", "h3", "h4", "ul", "ol", "li", "a", "blockquote", "img", "hr"]);
const VOID_TAGS = new Set(["br", "img", "hr"]);
const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "title"]),
  img: new Set(["src", "alt", "width", "height"]),
};
const DROP_WITH_CONTENT = /<\s*(script|style|iframe|object|embed|noscript|template|svg|math|form|select|textarea|title|head)\b[\s\S]*?<\s*\/\s*\1\s*>/gi;
const DANGEROUS_OPEN = /<\s*(script|style|iframe|object|embed|noscript|template|svg|math|form|select|textarea|title|head)\b[^>]*>/gi;

const ENTITY_MAP: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " " };

export function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
    }
    return ENTITY_MAP[code.toLowerCase()] ?? match;
  });
}

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function escapeText(value: string): string {
  // Mantém entidades já válidas; escapa o resto.
  return value.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** URL segura: http(s), mailto, tel ou caminho interno. Devolve "" quando recusada. */
export function safeUrl(raw: string, kind: "href" | "src"): string {
  const value = decodeEntities(raw).replace(/[\u0000- \u007f-\u009f]/g, "");
  if (!value) return "";
  if (value.startsWith("//")) return "";
  if (value.startsWith("/") || value.startsWith("#")) return kind === "src" && value.startsWith("#") ? "" : value;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(value)?.[1]?.toLowerCase();
  if (!scheme) return kind === "href" && !value.includes(":") ? value : "";
  const allowed = kind === "href" ? ["http", "https", "mailto", "tel"] : ["https"];
  return allowed.includes(scheme) ? value : "";
}

const ATTR_RE = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*("[^"]*"|'[^']*'|[^\s"'=<>`]+))?/g;

function cleanAttributes(tag: string, raw: string): string {
  const allowed = ALLOWED_ATTRS[tag];
  if (!allowed) return "";
  const out: string[] = [];
  for (const match of raw.matchAll(ATTR_RE)) {
    const name = match[1].toLowerCase();
    if (!allowed.has(name)) continue;
    let value = match[2] ?? "";
    if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    if (name === "href" || name === "src") {
      value = safeUrl(value, name);
      if (!value) continue;
    } else if (name === "width" || name === "height") {
      if (!/^\d{1,4}$/.test(value)) continue;
    } else {
      value = decodeEntities(value).slice(0, 300);
    }
    out.push(`${name}="${escapeHtml(value)}"`);
  }
  if (tag === "a" && out.some((attr) => attr.startsWith("href=\"http"))) out.push("rel=\"noopener noreferrer\"");
  if (tag === "img" && !out.some((attr) => attr.startsWith("src="))) return "\u0000drop";
  return out.length ? ` ${out.join(" ")}` : "";
}

/** Devolve HTML contendo só as marcas e atributos permitidos. */
export function sanitizeHtml(input: string): string {
  if (!input) return "";
  const source = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "")
    .replace(DROP_WITH_CONTENT, "")
    .replace(DANGEROUS_OPEN, "");
  let out = "";
  const TOKEN = /<\/?\s*[a-zA-Z][^>]*>|[^<]+|</g;
  for (const match of source.matchAll(TOKEN)) {
    const token = match[0];
    if (token === "<") {
      out += "&lt;";
      continue;
    }
    if (!token.startsWith("<")) {
      out += escapeText(token);
      continue;
    }
    const tag = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9]*)([\s\S]*?)\/?\s*>$/.exec(token);
    if (!tag) continue;
    const closing = tag[1] === "/";
    let name = tag[2].toLowerCase();
    if (name === "b") name = "strong";
    if (name === "i") name = "em";
    if (!ALLOWED_TAGS.has(name)) continue;
    if (closing) {
      if (!VOID_TAGS.has(name)) out += `</${name}>`;
      continue;
    }
    const attrs = cleanAttributes(name, tag[3] ?? "");
    if (attrs === "\u0000drop") continue;
    out += VOID_TAGS.has(name) ? `<${name}${attrs} />` : `<${name}${attrs}>`;
  }
  return out.trim();
}

/** Texto simples a partir do HTML (mantém parágrafos), para a coluna `body`. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\s*li[^>]*>/gi, "• ")
      .replace(/<\s*\/\s*(p|h[1-6]|li|blockquote|ul|ol)\s*>/gi, "\n\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** HTML inicial a partir de texto simples (parágrafos separados por linha em branco). */
export function textToHtml(text: string): string {
  if (!text) return "";
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
    .join("");
}

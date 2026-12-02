// Rótulos, datas, slugs e CSV do painel administrativo.

export type EditorialStatus = "draft" | "in_review" | "approved" | "published" | "archived";

export const EDITORIAL_STATUS: Record<EditorialStatus, { label: string; tone: string; hint: string }> = {
  draft: { label: "Rascunho", tone: "neutral", hint: "Salvo no banco, em edição." },
  in_review: { label: "Em revisão", tone: "info", hint: "Aguardando revisão da equipe." },
  approved: { label: "Aprovado", tone: "ok", hint: "Aprovado, ainda não marcado para publicação." },
  published: { label: "Pronto para o portal", tone: "primary", hint: "Marcado como publicado no banco. A exibição no site público depende da integração da etapa 10." },
  archived: { label: "Arquivado", tone: "muted", hint: "Fora de circulação. Pode ser restaurado." },
};

export const REQUEST_STATUS: Record<string, { label: string; tone: string }> = {
  pending: { label: "Pendente", tone: "warn" },
  in_review: { label: "Em análise", tone: "info" },
  awaiting_info: { label: "Aguardando informações", tone: "warn" },
  approved: { label: "Aprovada", tone: "ok" },
  rejected: { label: "Rejeitada", tone: "danger" },
  completed: { label: "Concluída", tone: "primary" },
  cancelled: { label: "Cancelada", tone: "muted" },
};

export const ROLE_LABELS: Record<string, string> = {
  superadmin: "Superadministrador",
  admin: "Administrador",
  editor: "Editor",
  commercial: "Comercial",
  professional: "Profissional de saúde",
  organization: "Estabelecimento",
  advertiser: "Anunciante",
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });
const dateTimeFormatter = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00-03:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

/** Valor para <input type="datetime-local"> no fuso de Brasília. */
export function toLocalInput(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Converte o valor de <input type="datetime-local"> (Brasília, UTC−3) em ISO. */
export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const date = new Date(`${value}:00-03:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " e ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 120)
    .replace(/-+$/g, "");
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && Boolean(url.hostname.includes("."));
  } catch {
    return false;
  }
}

export function isYoutubeUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && /^(www\.|m\.)?(youtube\.com|youtu\.be)$/.test(url.hostname);
  } catch {
    return false;
  }
}

export function isEmail(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) && value.length <= 254;
}

/** Célula de CSV protegida contra injeção de fórmulas em planilhas. */
export function csvCell(value: unknown): string {
  let text: string;
  if (value === null || value === undefined) text = "";
  else if (Array.isArray(value)) text = value.join(", ");
  else if (typeof value === "object") text = JSON.stringify(value);
  else text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, "\"\"")}"` : text;
}

/** CSV com separador ";" e BOM (abre corretamente no Excel em português). */
export function toCsv(rows: Record<string, unknown>[], columns: { key: string; label: string }[]): string {
  const head = columns.map((column) => csvCell(column.label)).join(";");
  const body = rows.map((row) => columns.map((column) => csvCell(row[column.key])).join(";"));
  return `﻿${[head, ...body].join("\r\n")}\r\n`;
}

export function downloadText(filename: string, content: string, type = "text/csv;charset=utf-8") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Termo de busca seguro para filtros `or()` do PostgREST. */
export function searchTerm(value: string): string {
  return value.replace(/[,()*%\\:"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
/** Valor em reais (pt-BR). */
export function formatMoney(value: number | null | undefined): string {
  return value === null || value === undefined || Number.isNaN(value) ? "—" : BRL.format(value);
}

/** Formats integer cents with the shared Brazilian currency formatter. */
export function formatCents(value: number | null | undefined): string {
  return value === null || value === undefined || !Number.isSafeInteger(value) ? "—" : formatMoney(value / 100);
}

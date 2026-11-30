// Etapa 13: utilidades da área do titular (profissional, estabelecimento, anunciante).
// Só exibição: a segurança está no banco (RLS e funções my_contracts / my_payments).
import type { Access, LinkedEntity } from "./access";

export type TargetType = "professional" | "organization" | "advertiser";
export type Target = { type: TargetType; entity: LinkedEntity };

export const TARGET_LABEL: Record<TargetType, string> = {
  professional: "Perfil profissional", organization: "Estabelecimento", advertiser: "Cadastro comercial",
};
export const REQUEST_STATUS: Record<string, string> = {
  pending: "Em análise", approved: "Aprovada", rejected: "Recusada", cancelled: "Cancelada",
};
export const CONTRACT_STATUS: Record<string, string> = {
  active: "Vigente", suspended: "Suspenso", cancelled: "Cancelado", ended: "Encerrado",
};
export const PAYMENT_STATUS: Record<string, string> = {
  pending: "Pendente", paid: "Pago", cancelled: "Cancelado", refunded: "Estornado",
};
export const CYCLE: Record<string, string> = { monthly: "mensal", yearly: "anual", one_time: "avulso" };

export function targetsOf(access: Access): Target[] {
  return [
    ...access.professionals.map((entity) => ({ type: "professional" as const, entity })),
    ...access.organizations.map((entity) => ({ type: "organization" as const, entity })),
    ...access.advertisers.map((entity) => ({ type: "advertiser" as const, entity })),
  ];
}

export const targetKey = (target: Target) => `${target.type}:${target.entity.id}`;

/** Campos que o titular pode pedir para alterar (nada é gravado no cadastro sem a equipe). */
export const REQUEST_FIELDS = [
  { key: "phone", label: "Telefone", max: 40, kind: "tel" },
  { key: "whatsapp", label: "WhatsApp", max: 40, kind: "tel" },
  { key: "address", label: "Endereço de atendimento", max: 240, kind: "text" },
  { key: "hours", label: "Horário de atendimento", max: 160, kind: "text" },
  { key: "insurance", label: "Convênios aceitos", max: 400, kind: "text" },
  { key: "summary", label: "Resumo profissional", max: 1200, kind: "long" },
  { key: "services", label: "Serviços e procedimentos", max: 1200, kind: "long" },
  { key: "note", label: "Outras alterações", max: 1500, kind: "long" },
] as const;

export type RequestFieldKey = (typeof REQUEST_FIELDS)[number]["key"];

/** Monta o objeto de alterações só com os campos preenchidos, respeitando os limites. */
export function buildChanges(values: Partial<Record<RequestFieldKey, string>>): Record<string, string> {
  const changes: Record<string, string> = {};
  for (const field of REQUEST_FIELDS) {
    const value = (values[field.key] ?? "").trim();
    if (value) changes[field.key] = value.slice(0, field.max);
  }
  return changes;
}

/** Perfil publicado, como o app recebe em /app-data/profiles.json. */
export type PublishedProfile = {
  hasRealPhoto?: boolean; registration?: string; primaryPhone?: string; primaryWhats?: string;
  summary?: string; services?: string[]; insuranceInfo?: string; locations?: { address?: string }[];
};

const pending = /(a validar|aguardando validação|pendente|em revisão|a confirmar)/i;
const filled = (value?: string) => Boolean(value && value.trim() && !pending.test(value));

/** O que falta no perfil publicado (mesmos critérios da matriz de qualidade). */
export function profileGaps(profile: PublishedProfile | undefined): string[] {
  if (!profile) return ["O perfil ainda não está publicado no guia."];
  const gaps: string[] = [];
  if (!filled(profile.primaryPhone) && !filled(profile.primaryWhats)) gaps.push("Telefone ou WhatsApp de contato");
  if (!filled(profile.registration)) gaps.push("Registro no conselho profissional");
  if (!profile.locations?.some((location) => filled(location.address))) gaps.push("Endereço de atendimento");
  if (!profile.hasRealPhoto) gaps.push("Foto do profissional");
  if (!filled(profile.summary)) gaps.push("Resumo profissional");
  if (!profile.services?.length) gaps.push("Serviços e procedimentos");
  return gaps;
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;

/** Valida a foto antes do envio (o bucket repete a regra no servidor). */
export function checkPhoto(file: { type: string; size: number }): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "Envie uma imagem JPG, PNG ou WebP.";
  if (file.size > PHOTO_MAX_BYTES) return "A imagem passa de 5 MB. Reduza o tamanho e tente de novo.";
  if (file.size === 0) return "O arquivo está vazio.";
  return null;
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Caminho na pasta privada do usuário: <uid>/<tipo>-<id>-<data>.<ext>. */
export function submissionPath(userId: string, target: Target, type: string, now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\..+$/, "");
  return `${userId}/${target.type}-${target.entity.id}-${stamp}.${EXT[type] ?? "bin"}`;
}

export const money = (value: number | string | null | undefined) =>
  value == null ? "—" : Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Datas "aaaa-mm-dd" do banco em dd/mm/aaaa, sem deslocamento de fuso. */
export function dateBR(value: string | null | undefined): string {
  if (!value) return "—";
  const [y, m, d] = value.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : value;
}

export type MyContract = {
  id: string; advertiser_id: string; title: string | null; status: string; billing_cycle: string; amount: number | string;
  starts_on: string; ends_on: string | null; auto_renew: boolean; advertiser_name: string;
  plan_name: string | null; promotion_name: string | null; promotion_kind: string | null;
  founder: boolean | null; benefits: string[];
};
export type MyPayment = {
  id: string; contract_id: string; advertiser_name: string; contract_label: string | null; due_date: string; amount: number | string;
  status: string; paid_at: string | null; method: string | null; refunded: number | string;
};

/** Situação exibida ao titular: pendente vencido aparece como "Em atraso". */
export function paymentLabel(payment: MyPayment, today: string): string {
  if (payment.status === "pending" && payment.due_date < today) return "Em atraso";
  if (payment.status === "paid" && Number(payment.refunded) > 0) return "Pago (estorno parcial)";
  return PAYMENT_STATUS[payment.status] ?? payment.status;
}

/* ----------------------------------------------- relatório (etapa 14) */

export type MetricRow = {
  month: string; name: string; page_type: string; slug: string;
  views: number | null; phone: number | null; whatsapp: number | null; map: number | null; other_contacts: number | null;
};

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const monthLabel = (value: string) => {
  const [year, month] = value.split("-");
  return `${MONTHS[Number(month) - 1] ?? month}/${year}`;
};
const n = (value: number | null) => value ?? 0;

/** CSV simples (separador ";", como o Excel em português espera). */
export function metricsCsv(rows: MetricRow[]): string {
  const head = ["Mês", "Cadastro", "Visualizações", "Telefone", "WhatsApp", "Mapa", "Outros contatos"];
  const quote = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
  return [head, ...rows.map((row) => [monthLabel(row.month), row.name, n(row.views), n(row.phone), n(row.whatsapp), n(row.map), n(row.other_contacts)])]
    .map((line) => line.map(quote).join(";")).join("\r\n");
}


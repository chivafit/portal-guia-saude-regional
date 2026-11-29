export const APPROVED_CATALOG = [
  { name: "Gratuito", audience: "professional", monthly: 0, yearly: 0 },
  { name: "Essencial", audience: "professional", monthly: 4990, yearly: 49900 },
  { name: "Destaque", audience: "professional", monthly: 9990, yearly: 99900 },
  { name: "Premium", audience: "professional", monthly: 19990, yearly: 199900 },
  { name: "Empresa Essencial", audience: "organization", monthly: 14990, yearly: null },
  { name: "Empresa Destaque", audience: "organization", monthly: 29990, yearly: null },
  { name: "Empresa Premium", audience: "organization", monthly: 49990, yearly: null },
] as const;

export const FOUNDER_OFFER = { monthly: 6990, months: 12, capacity: 30, basePlan: "Destaque" } as const;
export const SPONSOR_MINIMUM = 99000;
export function catalogMoney(cents: number | null) {
  return cents === null ? "Sob consulta" : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

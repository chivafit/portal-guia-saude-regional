"use client";
import { APPROVED_CATALOG, FOUNDER_OFFER, SPONSOR_MINIMUM, catalogMoney } from "@/lib/admin/approved-commercial-catalog";
import { Card } from "./ui";

export function ApprovedCatalog() {
  return <Card title="Catálogo comercial aprovado">
    <p>Referência para cadastrar planos em rascunho. Estes valores não alteram contratos nem ativam vendas.</p>
    <div style={{ overflowX: "auto" }}>
      <table className="ga-table"><thead><tr><th>Plano</th><th>Mensal</th><th>Anual</th></tr></thead>
      <tbody>{APPROVED_CATALOG.map(plan => <tr key={plan.name}><td>{plan.name}</td><td>{catalogMoney(plan.monthly)}</td><td>{catalogMoney(plan.yearly)}</td></tr>)}</tbody></table>
    </div>
    <p>Fundadores: {catalogMoney(FOUNDER_OFFER.monthly)}/mês por {FOUNDER_OFFER.months} meses, limitado a {FOUNDER_OFFER.capacity} contratos. Patrocínio institucional a partir de {catalogMoney(SPONSOR_MINIMUM)}.</p>
    <p>O programa Fundadores é uma condição promocional do plano Destaque, não um plano permanente.</p>
  </Card>;
}

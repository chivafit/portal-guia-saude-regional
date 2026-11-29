"use client";

// Módulo financeiro: visão consolidada (MRR/ARR a partir de contratos reais) e atalhos
// de contrato. Não há cobrança automática; tudo é lançado manualmente pela equipe.
import Link from "next/link";
import { FinanceControls } from "./FinanceControls";
import { Download, Plus, RotateCw } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { AD_CHANNEL, BILLING_CYCLE, CONTRACT_STATUS, PAYMENT_METHOD, PAYMENT_STATUS } from "@/lib/admin/resources";
import { downloadText, formatDate, formatMoney, toCsv } from "@/lib/admin/format";
import { useAdmin } from "./AdminShell";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, Stat, must, useQuery } from "./ui";

type Row = Record<string, unknown>;
const label = (options: { value: string; label: string }[], value: unknown) => options.find((option) => option.value === value)?.label ?? String(value ?? "—");

type Summary = {
  today: string; mrr: number; arr: number; active_contracts: number; one_time_this_month: number;
  received_this_month: number; received_this_year: number; refunded_this_month?: number; refunded_this_year?: number; overdue_total: number;
  overdue: { id: string; contract_id: string; advertiser: string; due_date: string; amount: number; days: number }[];
  renewals: { id: string; advertiser: string; ends_on: string; auto_renew: boolean; amount: number; billing_cycle: string }[];
  by_plan: { plan: string; contracts: number; mrr: number }[];
  recent_payments: { id: string; advertiser: string; amount: number; status: string; date: string; method: string | null; contract_id: string }[];
  inventory: { id: string; name: string; channel: string; capacity: number; in_use_today: number }[];
};

function csvButton(name: string, rows: Row[], columns: { key: string; label: string }[]) {
  return rows.length ? <Button size="sm" variant="ghost" onClick={() => downloadText(`${name}.csv`, toCsv(rows, columns))}><Download size={14} aria-hidden="true" />CSV</Button> : null;
}

export function FinanceScreen() {
  const { can } = useAdmin();
  const { data, error, loading, reload } = useQuery("finance", async () => must<Summary>(await getSupabase().rpc("admin_finance_summary")));
  const manage = can("commercial.manage");
  if (loading && !data) return <><PageHeader title="Financeiro" /><Skeleton rows={10} /></>;
  if (error || !data) return <><PageHeader title="Financeiro" /><ErrorState message={error ?? "Sem dados."} onRetry={reload} /></>;
  const days = (date: string) => Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${data.today}T12:00:00`).getTime()) / 86400000);
  return (
    <>
      <PageHeader eyebrow="Comercial" title="Financeiro"
        description="Calculado somente a partir dos contratos e pagamentos registrados no painel. Sem cobrança automática e sem valores estimados."
        actions={<>
          <Button onClick={reload} loading={loading}><RotateCw size={16} aria-hidden="true" />Atualizar</Button>
          {manage ? <>
          <Link className="ga-button is-ghost" href="/admin/pagamentos/?novo=1"><Plus size={16} aria-hidden="true" />Lançar pagamento</Link>
          <Link className="ga-button is-primary" href="/admin/contratos/?novo=1"><Plus size={16} aria-hidden="true" />Novo contrato</Link>
        </> : null}</>} />
      <p className="ga-muted" role="status">{loading ? "Atualizando indicadores…" : `Data de referência: ${formatDate(data.today)}`}</p>
      <h2 className="ga-subtitle">Receita recorrente</h2>
      <div className="ga-stats ga-stats-two">
        <Stat label="Receita recorrente mensal (MRR)" value={formatMoney(data.mrr)} hint={`${data.active_contracts} contrato(s) vigente(s)`} href={manage ? "/admin/contratos/" : undefined} />
        <Stat label="Receita recorrente anual (ARR)" value={formatMoney(data.arr)} hint="MRR × 12" />
      </div>
      <h2 className="ga-subtitle">Recebimentos e pendências</h2>
      <div className="ga-stats ga-stats-three">
        <Stat label="Recebido líquido no mês" value={formatMoney(data.received_this_month)} hint={`No ano: ${formatMoney(data.received_this_year)} · Estornos no mês: ${formatMoney(data.refunded_this_month ?? 0)}`} href={manage ? "/admin/pagamentos/?status=paid" : undefined} />
        <Stat label="Em atraso" value={formatMoney(data.overdue_total)} hint={`${data.overdue.length} pagamento(s) pendente(s) vencido(s)`} />
        <Stat label="Avulsos no mês" value={formatMoney(data.one_time_this_month)} hint="Contratos avulsos iniciados no mês" />
      </div>
      {data.active_contracts === 0 && data.recent_payments.length === 0 ? (
        <p className="ga-note">Ainda não há contratos nem pagamentos registrados. Os indicadores começam a aparecer quando a equipe cadastrar o primeiro contrato real.</p>
      ) : null}
      <div className="ga-grid-2">
        <Card title="Inadimplência" actions={csvButton("inadimplencia", data.overdue, [{ key: "advertiser", label: "Anunciante" }, { key: "due_date", label: "Vencimento" }, { key: "amount", label: "Valor" }, { key: "days", label: "Dias em atraso" }])}>
          {data.overdue.length ? (
            <table className="ga-table is-compact">
              <thead><tr><th scope="col">Anunciante</th><th scope="col">Vencimento</th><th scope="col">Valor</th><th scope="col">Atraso</th></tr></thead>
              <tbody>{data.overdue.map((item) => (
                <tr key={item.id}><td>{manage ? <Link href={`/admin/pagamentos/?id=${item.id}`}>{item.advertiser}</Link> : item.advertiser}</td>
                  <td>{formatDate(item.due_date)}</td><td>{formatMoney(item.amount)}</td><td><Badge tone="danger">{item.days} dia(s)</Badge></td></tr>
              ))}</tbody>
            </table>
          ) : <EmptyState title="Nenhum pagamento em atraso." />}
        </Card>
        <Card title="Renovações (vencidos há 30 dias até os próximos 60)" actions={csvButton("renovacoes", data.renewals, [{ key: "advertiser", label: "Anunciante" }, { key: "ends_on", label: "Término" }, { key: "amount", label: "Valor" }, { key: "billing_cycle", label: "Ciclo" }])}>
          {data.renewals.length ? (
            <table className="ga-table is-compact">
              <thead><tr><th scope="col">Anunciante</th><th scope="col">Término</th><th scope="col">Valor</th><th scope="col">Renovação</th></tr></thead>
              <tbody>{data.renewals.map((item) => {
                const left = days(item.ends_on);
                return (
                  <tr key={item.id}><td>{manage ? <Link href={`/admin/contratos/?id=${item.id}`}>{item.advertiser}</Link> : item.advertiser}</td>
                    <td>{formatDate(item.ends_on)} <Badge tone={left < 0 ? "danger" : left <= 15 ? "warn" : "neutral"}>{left < 0 ? `vencido há ${-left} dia(s)` : `em ${left} dia(s)`}</Badge></td>
                    <td>{formatMoney(item.amount)} · {label(BILLING_CYCLE, item.billing_cycle)}</td>
                    <td>{item.auto_renew ? <Badge tone="info">Prevista</Badge> : <Badge tone="muted">A negociar</Badge>}</td></tr>
                );
              })}</tbody>
            </table>
          ) : <EmptyState title="Nenhum contrato vencendo." />}
        </Card>
        <Card title="Receita recorrente por plano" actions={csvButton("mrr-por-plano", data.by_plan, [{ key: "plan", label: "Plano" }, { key: "contracts", label: "Contratos" }, { key: "mrr", label: "MRR" }])}>
          {data.by_plan.length ? (
            <table className="ga-table is-compact">
              <thead><tr><th scope="col">Plano</th><th scope="col">Contratos</th><th scope="col">MRR</th></tr></thead>
              <tbody>{data.by_plan.map((item) => <tr key={item.plan}><td>{item.plan}</td><td>{item.contracts}</td><td>{formatMoney(item.mrr)}</td></tr>)}</tbody>
            </table>
          ) : <EmptyState title="Sem contratos vigentes." />}
        </Card>
        <Card title="Espaços publicitários ocupados hoje">
          {data.inventory.length ? (
            <table className="ga-table is-compact">
              <thead><tr><th scope="col">Espaço</th><th scope="col">Canal</th><th scope="col">Ocupação</th></tr></thead>
              <tbody>{data.inventory.map((item) => (
                <tr key={item.id}><td>{manage ? <Link href={`/admin/veiculacoes/?inventory_id=${item.id}`}>{item.name}</Link> : item.name}</td>
                  <td>{label(AD_CHANNEL, item.channel)}</td>
                  <td><Badge tone={item.in_use_today >= item.capacity ? "warn" : "ok"}>{item.in_use_today} de {item.capacity}</Badge>{item.capacity > 0 ? <div className="ga-occupancy"><progress max={item.capacity} value={Math.max(0, Math.min(item.in_use_today, item.capacity))} aria-label={`Ocupação de ${item.name}`} /><small>{Math.round(item.in_use_today / item.capacity * 100)}%</small></div> : null}</td></tr>
              ))}</tbody>
            </table>
          ) : <EmptyState title="Nenhum espaço publicitário ativo cadastrado." />}
        </Card>
      </div>
      {can("finance.manage") ? <FinanceControls payments={data.recent_payments.filter((item) => item.status === "paid")} onSaved={reload} /> : null}
      <Card title="Histórico financeiro recente" actions={csvButton("historico-financeiro", data.recent_payments, [{ key: "date", label: "Data" }, { key: "advertiser", label: "Anunciante" }, { key: "amount", label: "Valor" }, { key: "status", label: "Situação" }, { key: "method", label: "Forma" }])}>
        {data.recent_payments.length ? (
          <table className="ga-table is-compact">
            <thead><tr><th scope="col">Data</th><th scope="col">Anunciante</th><th scope="col">Valor</th><th scope="col">Situação</th><th scope="col">Forma</th></tr></thead>
            <tbody>{data.recent_payments.map((item) => (
              <tr key={item.id}><td>{formatDate(item.date)}</td><td>{manage ? <Link href={`/admin/pagamentos/?id=${item.id}`}>{item.advertiser}</Link> : item.advertiser}</td>
                <td>{formatMoney(item.amount)}</td><td>{label(PAYMENT_STATUS, item.status)}</td><td>{item.method ? label(PAYMENT_METHOD, item.method) : "—"}</td></tr>
            ))}</tbody>
          </table>
        ) : <EmptyState title="Nenhum pagamento registrado." />}
      </Card>
    </>
  );
}

/** Próximo vencimento (+1 mês ou +1 ano), limitado ao último dia do mês de destino (31/01 → 28/02; 29/02 → 28/02). */
export function addPeriod(date: string, cycle: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const targetYear = cycle === "yearly" ? year + 1 : month === 12 ? year + 1 : year;
  const targetMonth = cycle === "yearly" ? month : month === 12 ? 1 : month + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

function shiftDays(date: string, days: number): string {
  return new Date(new Date(`${date}T12:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
}

/** Painel abaixo do contrato: pagamentos, veiculações, lançar pagamento e renovar. */
export function ContractExtras({ id }: { id: string }) {
  const { can } = useAdmin();
  const { data, error, loading, reload } = useQuery(`contract-extras:${id}`, async () => {
    const supabase = getSupabase();
    const [contract, payments, bookings] = await Promise.all([
      supabase.from("commercial_contracts").select("id, advertiser_id, plan_id, promotion_id, professional_id, organization_id, billing_cycle, amount, starts_on, ends_on, auto_renew, status").eq("id", id).single(),
      supabase.from("commercial_payments").select("id, due_date, amount, status, paid_at").eq("contract_id", id).order("due_date", { ascending: false }),
      supabase.from("ad_bookings").select("id, starts_on, ends_on, quantity, status, inventory:ad_inventory(name)").eq("contract_id", id).order("starts_on", { ascending: false }),
    ]);
    return { contract: must<Row>(contract), payments: must<Row[]>(payments), bookings: must<Row[]>(bookings) };
  });
  if (loading && !data) return <Skeleton rows={4} />;
  if (error || !data) return <ErrorState message={error ?? "Sem dados."} onRetry={reload} />;
  const c = data.contract;
  const cycle = String(c.billing_cycle);
  const lastDue = data.payments[0]?.due_date as string | undefined;
  const nextDue = lastDue ? addPeriod(lastDue, cycle) : String(c.starts_on);
  const paymentHref = `/admin/pagamentos/?novo=1&contract_id=${id}&amount=${c.amount}&due_date=${nextDue}`;
  const renewParams = new URLSearchParams({ novo: "1", renewed_from: id, billing_cycle: cycle, amount: String(c.amount), auto_renew: String(c.auto_renew) });
  for (const key of ["advertiser_id", "plan_id", "promotion_id", "professional_id", "organization_id"]) if (c[key]) renewParams.set(key, String(c[key]));
  if (c.ends_on) {
    // Nova vigência: do dia seguinte ao término, com a mesma duração do contrato atual.
    const start = shiftDays(String(c.ends_on), 1);
    renewParams.set("starts_on", start);
    const length = Math.round((new Date(`${c.ends_on}T12:00:00Z`).getTime() - new Date(`${c.starts_on}T12:00:00Z`).getTime()) / 86400000);
    renewParams.set("ends_on", shiftDays(start, length));
  }
  const total = data.payments.filter((item) => item.status === "paid").reduce((sum, item) => sum + Number(item.amount), 0);
  return (
    <div className="ga-grid-2">
      <Card title="Pagamentos deste contrato" actions={can("commercial.manage") ? <Link className="ga-button is-sm is-secondary" href={paymentHref}><Plus size={14} aria-hidden="true" />Lançar pagamento</Link> : null}>
        {data.payments.length ? (
          <>
            <table className="ga-table is-compact">
              <thead><tr><th scope="col">Vencimento</th><th scope="col">Valor</th><th scope="col">Situação</th><th scope="col">Pago em</th></tr></thead>
              <tbody>{data.payments.map((item) => {
                const overdue = item.status === "pending" && String(item.due_date) < new Date().toISOString().slice(0, 10);
                return (
                  <tr key={String(item.id)}><td><Link href={`/admin/pagamentos/?id=${item.id}`}>{formatDate(String(item.due_date))}</Link></td><td>{formatMoney(Number(item.amount))}</td>
                    <td>{overdue ? <Badge tone="danger">Em atraso</Badge> : label(PAYMENT_STATUS, item.status)}</td><td>{item.paid_at ? formatDate(String(item.paid_at)) : "—"}</td></tr>
                );
              })}</tbody>
            </table>
            <p className="ga-muted">Total bruto das baixas: {formatMoney(total)}</p>
          </>
        ) : <EmptyState title="Nenhum pagamento lançado." />}
      </Card>
      <Card title="Renovação e veiculações" actions={can("commercial.manage") ? <Link className="ga-button is-sm is-secondary" href={`/admin/contratos/?${renewParams.toString()}`}><RotateCw size={14} aria-hidden="true" />Renovar contrato</Link> : null}>
        <p className="ga-muted">Renovar cria um novo contrato em rascunho, com os mesmos dados e a vigência seguinte. O contrato atual não é alterado: encerre-o quando o novo entrar em vigor.</p>
        {data.bookings.length ? (
          <ul className="ga-plain-list">{data.bookings.map((item) => (
            <li key={String(item.id)}><Link href={`/admin/veiculacoes/?id=${item.id}`}>{String((item.inventory as Row | null)?.name ?? "Espaço")}</Link> · {formatDate(String(item.starts_on))} a {formatDate(String(item.ends_on))} · {String(item.quantity)} un.</li>
          ))}</ul>
        ) : <EmptyState title="Nenhuma veiculação vinculada." />}
        {can("commercial.manage") ? <Link href={`/admin/veiculacoes/?novo=1&contract_id=${id}&advertiser_id=${c.advertiser_id}`}>Reservar espaço publicitário</Link> : null}
      </Card>
    </div>
  );
}

/** Contratos de um anunciante (abaixo do cadastro do anunciante). */
export function AdvertiserContracts({ id }: { id: string }) {
  const { data, error, loading, reload } = useQuery(`advertiser-contracts:${id}`, async () =>
    must<Row[]>(await getSupabase().from("commercial_contracts").select("id, title, status, amount, billing_cycle, starts_on, ends_on").eq("advertiser_id", id).order("starts_on", { ascending: false })));
  if (loading && !data) return <Skeleton rows={3} />;
  if (error || !data) return <ErrorState message={error ?? "Sem dados."} onRetry={reload} />;
  return (
    <Card title="Contratos" actions={<Link className="ga-button is-sm is-secondary" href={`/admin/contratos/?novo=1&advertiser_id=${id}`}><Plus size={14} aria-hidden="true" />Novo contrato</Link>}>
      {data.length ? (
        <div className="ga-table-wrap"><table className="ga-table is-compact" aria-label="Contratos do anunciante"><thead><tr><th scope="col">Contrato</th><th scope="col">Valor</th><th scope="col">Ciclo</th><th scope="col">Situação</th><th scope="col">Vigência</th></tr></thead><tbody>{data.map((item) => (
          <tr key={String(item.id)}><td><Link className="ga-row-link" href={`/admin/contratos/?id=${item.id}`}>{String(item.title)}</Link></td><td>{formatMoney(Number(item.amount))}</td><td>{label(BILLING_CYCLE, item.billing_cycle)}</td><td><Badge tone={item.status === "active" ? "ok" : item.status === "suspended" ? "warn" : "neutral"}>{label(CONTRACT_STATUS, item.status)}</Badge></td><td>{formatDate(String(item.starts_on))}{item.ends_on ? ` a ${formatDate(String(item.ends_on))}` : ""}</td></tr>
        ))}</tbody></table></div>
      ) : <EmptyState title="Nenhum contrato registrado para este anunciante." />}
    </Card>
  );
}

/** Benefícios configuráveis de um plano. */
export function PlanBenefits({ id }: { id: string }) {
  const { data, error, loading, reload } = useQuery(`plan-benefits:${id}`, async () =>
    must<Row[]>(await getSupabase().from("plan_benefits").select("id, label, quantity, active").eq("plan_id", id).order("sort_order", { ascending: true, nullsFirst: false })));
  if (loading && !data) return <Skeleton rows={3} />;
  if (error || !data) return <ErrorState message={error ?? "Sem dados."} onRetry={reload} />;
  return (
    <Card title="Benefícios configurados" actions={<Link className="ga-button is-sm is-secondary" href={`/admin/beneficios/?novo=1&plan_id=${id}`}><Plus size={14} aria-hidden="true" />Adicionar benefício</Link>}>
      {data.length ? (
        <div className="ga-table-wrap"><table className="ga-table is-compact" aria-label="Benefícios do plano"><thead><tr><th scope="col">Benefício</th><th scope="col">Quantidade</th><th scope="col">Situação</th></tr></thead><tbody>{data.map((item) => (
          <tr key={String(item.id)}><td><Link className="ga-row-link" href={`/admin/beneficios/?id=${item.id}`}>{String(item.label)}</Link></td><td>{item.quantity == null ? "—" : String(item.quantity)}</td><td><Badge tone={item.active ? "ok" : "neutral"}>{item.active ? "Ativo" : "Inativo"}</Badge></td></tr>
        ))}</tbody></table></div>
      ) : <EmptyState title="Nenhum benefício configurado." />}
    </Card>
  );
}

"use client";
import { useMemo, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { formatCents } from "@/lib/admin/format";
import { calculateGoalProgress, parseGoalTargetCents } from "@/lib/admin/commercial-goals";
import { Card, Stat, useQuery } from "./ui";

type Goal = { id: string; period_start: string; scope: "collective" | "individual"; responsible_name: string | null; indicator: string; target_cents: number };
type FinanceSummary = { mrr?: number; arr?: number; received_this_month?: number; overdue_total?: number };
type GoalChange = { id: number; goal_id: string; action: string; changed_at: string; changed_by: string | null; old_period_start: string | null; new_period_start: string; old_scope: string | null; new_scope: string; old_responsible_name: string | null; new_responsible_name: string | null; old_target_cents: number | null; new_target_cents: number; old_indicator: string | null; new_indicator: string };
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const saoPauloMonth = () => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).formatToParts(new Date());
  return (parts.find((part) => part.type === "year")?.value ?? "") + "-" + (parts.find((part) => part.type === "month")?.value ?? "");
};

export function CommercialGoals() {
  const [period, setPeriod] = useState("");
  const [scope, setScope] = useState<"collective" | "individual">("collective");
  const [indicator, setIndicator] = useState("mrr");
  const [responsible, setResponsible] = useState("");
  const [target, setTarget] = useState("");
  const [message, setMessage] = useState("");
  const goals = useQuery("commercial-goals", async () => {
    const result = await getSupabase().from("crm_commercial_goals").select("id,period_start,scope,responsible_name,indicator,target_cents").order("period_start", { ascending: true });
    if (result.error) throw result.error;
    return result.data as Goal[];
  });
  const periods = useMemo(() => Array.from(new Set((goals.data ?? []).map((goal) => goal.period_start.slice(0, 7)))), [goals.data]);
  const selectedMonth = period || periods[0] || "";
  const selectedPeriod = selectedMonth ? selectedMonth + "-01" : "";
  const visible = (goals.data ?? []).filter((goal) => goal.period_start === selectedPeriod);
  const currentMonth = saoPauloMonth();
  const actuals = useQuery(selectedMonth === currentMonth ? "commercial-goal-actuals:" + currentMonth : null, async () => {
    const result = await getSupabase().rpc("admin_finance_summary");
    if (result.error) throw result.error;
    return result.data as FinanceSummary;
  });
  const visibleIds = visible.map((goal) => goal.id);
  const history = useQuery(selectedPeriod && visibleIds.length ? "commercial-goal-history:" + selectedPeriod + ":" + visibleIds.join(",") : null, async () => {
    const result = await getSupabase().from("crm_commercial_goal_history").select("id,goal_id,action,changed_at,changed_by,old_period_start,new_period_start,old_scope,new_scope,old_responsible_name,new_responsible_name,old_target_cents,new_target_cents,old_indicator,new_indicator").in("goal_id", visibleIds).order("changed_at", { ascending: false }).limit(50);
    if (result.error) throw result.error;
    return result.data as GoalChange[];
  });
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cents = parseGoalTargetCents(target);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || cents === null || (scope === "individual" && !responsible.trim())) {
      setMessage("Confira o mês, o valor e o responsável da meta individual.");
      return;
    }
    const result = await getSupabase().from("crm_commercial_goals").upsert({ period_start: period + "-01", scope, responsible_name: scope === "individual" ? responsible.trim() : null, indicator, target_cents: cents }, { onConflict: "period_start,scope,responsible_name,indicator" }).select("id").single();
    if (result.error) { setMessage("Não foi possível salvar. Confira sua permissão comercial."); return; }
    setMessage("Meta salva. A alteração foi registrada no histórico.");
    setTarget("");
    goals.reload(); history.reload();
  }
  function editGoal(goal: Goal) {
    setPeriod(goal.period_start.slice(0, 7)); setScope(goal.scope); setIndicator(goal.indicator);
    setResponsible(goal.responsible_name ?? ""); setTarget((goal.target_cents / 100).toFixed(2)); setMessage("");
  }
  return <Card title="Metas comerciais · planejamento persistido">
    {goals.loading ? <p role="status">Carregando metas…</p> : goals.error ? <p role="alert">Metas indisponíveis. Verifique a migration e sua permissão comercial.</p> : <>
      <label>Período cadastrado <select aria-label="Período das metas" value={selectedMonth} onChange={(event) => setPeriod(event.target.value)}><option value="">Selecione</option>{periods.map((value) => <option key={value} value={value}>{monthName.format(new Date(value + "-01T00:00:00Z"))}</option>)}</select></label>
      {visible.map((goal) => {
        const raw = selectedMonth !== currentMonth || actuals.error ? null : goal.indicator === "mrr" ? actuals.data?.mrr : goal.indicator === "arr" ? actuals.data?.arr : goal.indicator === "received" ? actuals.data?.received_this_month : goal.indicator === "delinquency" ? actuals.data?.overdue_total : null;
        const realized = typeof raw === "number" && Number.isFinite(raw) ? Math.round(raw * 100) : null;
        const progress = calculateGoalProgress(goal.target_cents, realized);
        const attainment = progress?.attainmentPercent ?? null;
        const remaining = progress?.remainingCents ?? null;
        return <section key={goal.id} aria-label={"Meta " + (goal.scope === "collective" ? "coletiva" : "de " + goal.responsible_name) + " " + goal.indicator.toUpperCase()}>
          <div className="ga-stats ga-stats-three"><Stat label={"Meta " + (goal.scope === "collective" ? "coletiva" : goal.responsible_name) + " · " + goal.indicator.toUpperCase()} value={formatCents(goal.target_cents)} /><Stat label="Realizado no período" value={actuals.loading && selectedMonth === currentMonth ? "Carregando…" : formatCents(realized)} /><Stat label="Atingimento" value={attainment === null ? "—" : attainment.toFixed(1) + "%"} /></div>
          <p>Restante para a meta: {formatCents(remaining)}.</p>
        </section>;
      })}
      {visible.length === 0 ? <p>Nenhuma meta cadastrada para este período.</p> : <div style={{ overflowX: "auto" }}><table className="ga-table"><thead><tr><th>Escopo</th><th>Indicador</th><th>Responsável</th><th>Meta</th><th>Ação</th></tr></thead><tbody>{visible.map((goal) => <tr key={goal.id}><td>{goal.scope === "collective" ? "Coletiva" : "Individual"}</td><td>{goal.indicator.toUpperCase()}</td><td>{goal.responsible_name ?? "Equipe"}</td><td>{formatCents(goal.target_cents)}</td><td><button type="button" onClick={() => editGoal(goal)}>Editar</button></td></tr>)}</tbody></table></div>}
      <p className="ga-muted">MRR e ARR são fotografias dos contratos ativos no momento da consulta. Recebido soma pagamentos pagos por data de baixa no mês atual. Inadimplência soma parcelas pendentes vencidas. Meses históricos e renovação por competência permanecem indisponíveis. O valor potencial do funil não é receita.</p>
      <form onSubmit={save}>
        <h3>Cadastrar ou editar meta</h3>
        <label>Mês <input type="month" required value={period} onChange={(event) => setPeriod(event.target.value)} /></label>
        <label>Escopo <select value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}><option value="collective">Coletiva</option><option value="individual">Individual</option></select></label>
        {scope === "individual" && <label>Responsável comercial <input required maxLength={160} value={responsible} onChange={(event) => setResponsible(event.target.value)} /></label>}
        <label>Indicador <select value={indicator} onChange={(event) => setIndicator(event.target.value)}><option value="mrr">MRR</option><option value="arr">ARR</option><option value="received">Recebido</option><option value="delinquency">Inadimplência</option><option value="renewal">Renovações (realizado indisponível)</option></select></label>
        <label>Valor em reais <input required type="number" min="0" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
        <button className="ga-button is-primary" type="submit">Salvar meta</button>
      </form>
      {message && <p role="status">{message}</p>}
      <h3>Histórico de alterações do período</h3>
      {history.loading ? <p role="status">Carregando histórico…</p> : history.error ? <p role="alert">Não foi possível carregar o histórico.</p> : (history.data?.length ?? 0) === 0 ? <p>Sem alterações neste período.</p> : <ul>{history.data?.map((item) => <li key={item.id}>{new Date(item.changed_at).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })} · {item.action === "insert" ? "Criada" : "Alterada"} por {item.changed_by ?? "sistema"} · {item.old_indicator ?? "—"} → {item.new_indicator} · {item.old_responsible_name ?? "Equipe"} → {item.new_responsible_name ?? "Equipe"} · {formatCents(item.old_target_cents)} → {formatCents(item.new_target_cents)}</li>)}</ul>}
    </>}
  </Card>;
}

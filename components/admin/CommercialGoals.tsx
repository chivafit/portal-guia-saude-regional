"use client";
import { useMemo, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { formatCents } from "@/lib/admin/format";
import { calculateGoalProgress } from "@/lib/admin/commercial-goals";
import { Card, Stat, useQuery } from "./ui";

type Goal = { id: string; period_start: string; scope: "collective" | "individual"; responsible_name: string | null; indicator: string; target_cents: number };
type FinanceSummary = { mrr?: number; arr?: number; received_this_month?: number; overdue_total?: number };
type GoalChange = { id: number; action: string; changed_at: string; responsible_name: string | null; old_target_cents: number | null; new_target_cents: number };
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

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
  const periods = useMemo(() => Array.from(new Set((goals.data ?? []).map((goal) => goal.period_start))), [goals.data]);
  const selectedPeriod = period || periods[0] || "";
  const visible = (goals.data ?? []).filter((goal) => goal.period_start === selectedPeriod);
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  const actuals = useQuery(selectedPeriod === currentMonth ? `commercial-goal-actuals:${currentMonth}` : null, async () => {
    const result = await getSupabase().rpc("admin_finance_summary");
    if (result.error) throw result.error;
    return result.data as FinanceSummary;
  });
  const history = useQuery(selectedPeriod ? `commercial-goal-history:${selectedPeriod}` : null, async () => {
    const result = await getSupabase().from("crm_commercial_goal_history").select("id,action,changed_at,responsible_name,old_target_cents,new_target_cents,goal:crm_commercial_goals!inner(period_start)").eq("goal.period_start", selectedPeriod).order("changed_at", { ascending: false }).limit(50);
    if (result.error) throw result.error;
    return result.data as unknown as GoalChange[];
  });
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = period ? `${period.slice(0, 7)}-01` : "";
    const cents = Math.round(Number(target) * 100);
    if (!/^\d{4}-\d{2}-01$/.test(start) || !Number.isSafeInteger(cents) || cents < 0 || cents > 2147483647 || (scope === "individual" && !responsible.trim())) {
      setMessage("Confira o mês, o valor e o responsável da meta individual.");
      return;
    }
    const result = await getSupabase().from("crm_commercial_goals").upsert({ period_start: start, scope, responsible_name: scope === "individual" ? responsible.trim() : null, indicator, target_cents: cents }, { onConflict: "period_start,scope,responsible_name,indicator" }).select("id").single();
    if (result.error) { setMessage("Não foi possível salvar. Confira sua permissão comercial."); return; }
    setPeriod(start); setMessage("Meta salva. A alteração foi registrada no histórico."); setTarget("");
    goals.reload(); history.reload();
  }
  function editGoal(goal: Goal) { setPeriod(goal.period_start.slice(0, 7)); setScope(goal.scope); setIndicator(goal.indicator); setResponsible(goal.responsible_name ?? ""); setTarget((goal.target_cents / 100).toFixed(2)); setMessage(""); }
  return <Card title="Metas comerciais · planejamento persistido">
    {goals.loading ? <p role="status">Carregando metas…</p> : goals.error ? <p role="alert">Metas indisponíveis. Verifique a migration e sua permissão comercial.</p> : <>
      <label>Período cadastrado <select aria-label="Período das metas" value={selectedPeriod} onChange={(event) => setPeriod(event.target.value)}><option value="">Selecione</option>{periods.map((value) => <option key={value} value={value}>{monthName.format(new Date(`${value}T00:00:00Z`))}</option>)}</select></label>
      {visible.map((goal) => {
        const raw = selectedPeriod !== currentMonth || actuals.error ? null : goal.indicator === "mrr" ? actuals.data?.mrr : goal.indicator === "arr" ? actuals.data?.arr : goal.indicator === "received" ? actuals.data?.received_this_month : goal.indicator === "delinquency" ? actuals.data?.overdue_total : null;
        const realized = typeof raw === "number" && Number.isFinite(raw) ? Math.round(raw * 100) : null;
        const progress = calculateGoalProgress(goal.target_cents, realized);
        const attainment = progress?.attainmentPercent ?? null;
        const remaining = progress?.remainingCents ?? null;
        return <section key={goal.id} aria-label={`${goal.scope === "collective" ? "Meta coletiva" : `Meta de ${goal.responsible_name}`} ${goal.indicator.toUpperCase()}`}>
          <div className="ga-stats ga-stats-three"><Stat label={`Meta ${goal.scope === "collective" ? "coletiva" : goal.responsible_name} · ${goal.indicator.toUpperCase()}`} value={formatCents(goal.target_cents)} /><Stat label="Realizado no período" value={actuals.loading && selectedPeriod === currentMonth ? "Carregando…" : formatCents(realized)} /><Stat label="Atingimento" value={attainment === null ? "—" : `${attainment.toFixed(1)}%`} /></div>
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
        <label>Indicador <select value={indicator} onChange={(event) => setIndicator(event.target.value)}><option value="mrr">MRR</option><option value="arr">ARR</option><option value="received">Recebido</option><option value="delinquency">Inadimplência</option><option value="renewal">Renovações</option></select></label>
        <label>Valor em reais <input required type="number" min="0" step="0.01" value={target} onChange={(event) => setTarget(event.target.value)} /></label>
        <button className="ga-button is-primary" type="submit">Salvar meta</button>
      </form>
      {message && <p role="status">{message}</p>}
      <h3>Histórico de alterações do período</h3>
      {history.loading ? <p role="status">Carregando histórico…</p> : history.error ? <p role="alert">Não foi possível carregar o histórico.</p> : (history.data?.length ?? 0) === 0 ? <p>Sem alterações neste período.</p> : <ul>{history.data?.map((item) => <li key={item.id}>{new Date(item.changed_at).toLocaleString("pt-BR")} · {item.action === "insert" ? "Criada" : "Alterada"} · {formatCents(item.old_target_cents)} → {formatCents(item.new_target_cents)}</li>)}</ul>}
    </>}
  </Card>;
}

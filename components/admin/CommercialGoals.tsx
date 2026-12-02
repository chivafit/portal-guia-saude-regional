"use client";
import { useMemo, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { formatCents } from "@/lib/admin/format";
import { Card, Stat, useQuery } from "./ui";

type Goal = { id: string; period_start: string; scope: "collective" | "individual"; responsible_name: string | null; indicator: string; target_cents: number };
const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

export function CommercialGoals() {
  const [period, setPeriod] = useState("");
  const goals = useQuery("commercial-goals", async () => {
    const result = await getSupabase().from("crm_commercial_goals").select("id,period_start,scope,responsible_name,indicator,target_cents").order("period_start", { ascending: true });
    if (result.error) throw result.error;
    return result.data as Goal[];
  });
  const periods = useMemo(() => Array.from(new Set((goals.data ?? []).map((goal) => goal.period_start))), [goals.data]);
  const selectedPeriod = period || periods[0] || "";
  const visible = (goals.data ?? []).filter((goal) => goal.period_start === selectedPeriod);
  return <Card title="Metas comerciais · planejamento persistido">
    {goals.loading ? <p role="status">Carregando metas…</p> : goals.error ? <p role="alert">Metas indisponíveis. Verifique a migration e sua permissão comercial.</p> : periods.length === 0 ? <p>Nenhuma meta cadastrada.</p> : <>
      <label>Período <select aria-label="Período das metas" value={selectedPeriod} onChange={(event) => setPeriod(event.target.value)}>{periods.map((value) => <option key={value} value={value}>{monthName.format(new Date(`${value}T00:00:00Z`))}</option>)}</select></label>
      <div className="ga-stats ga-stats-three">{visible.filter((goal) => goal.scope === "collective" && goal.indicator === "mrr").map((goal) => <Stat key={goal.id} label="Meta coletiva de MRR" value={formatCents(goal.target_cents)} />)}</div>
      {visible.length === 0 ? <p>Sem metas para este período.</p> : <div style={{ overflowX: "auto" }}><table className="ga-table"><thead><tr><th>Escopo</th><th>Indicador</th><th>Responsável</th><th>Meta</th></tr></thead><tbody>{visible.map((goal) => <tr key={goal.id}><td>{goal.scope === "collective" ? "Coletiva" : "Individual"}</td><td>{goal.indicator.toUpperCase()}</td><td>{goal.responsible_name ?? "Equipe"}</td><td>{formatCents(goal.target_cents)}</td></tr>)}</tbody></table></div>}
      <p className="ga-muted">Meta potencial não representa receita. Os valores realizados ainda serão apresentados quando a apuração histórica por competência estiver validada.</p>
    </>}
  </Card>;
}

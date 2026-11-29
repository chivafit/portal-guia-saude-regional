export type MetricOpportunity = { id:string; stage:string; amount_cents:number|null; follow_up_on:string|null };
export function crmMetrics<T extends MetricOpportunity>(rows: readonly T[], today:string) {
  const open=rows.filter(r=>r.stage!=="won"&&r.stage!=="lost");
  const won=rows.filter(r=>r.stage==="won");
  const lost=rows.filter(r=>r.stage==="lost");
  const agenda=open.filter(r=>r.follow_up_on!==null).sort((a,b)=>a.follow_up_on!.localeCompare(b.follow_up_on!));
  return { open:open.length, won:won.length, lost:lost.length,
    pipelineCents:open.reduce((sum,r)=>sum+(r.amount_cents??0),0),
    wonCents:won.reduce((sum,r)=>sum+(r.amount_cents??0),0),
    conversion:won.length+lost.length===0?null:100*won.length/(won.length+lost.length),
    overdue:agenda.filter(r=>r.follow_up_on!<today).length,
    today:agenda.filter(r=>r.follow_up_on===today).length, agenda };
}
export function brazilDate(now=new Date()) {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  return ["year","month","day"].map(k=>parts.find(p=>p.type===k)?.value).join("-");
}

"use client";
import { CommercialGoals } from "./CommercialGoals";
import { DirectoryProspects } from "./DirectoryProspects";
import { CommercialProposal } from "./CommercialProposal";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { crmMetrics, brazilDate } from "@/lib/admin/crm-metrics";
import { Card, Stat, Pagination, useQuery } from "./ui";

const stages = [["prospecting","Prospecção"],["contacted","Contato realizado"],["proposal","Proposta enviada"],["negotiation","Negociação"],["won","Fechado"],["lost","Perdido"]] as const;
import { APPROVED_CATALOG } from '@/lib/admin/approved-commercial-catalog';
import { readCrmPortfolio } from "@/lib/admin/crm-pagination";
type Opportunity = { id:string; name:string; contact:string|null; stage:string; plan_name:string|null; amount_cents:number|null; next_action:string|null; follow_up_on:string|null; owner_name:string|null; advertiser_id:string|null; contract_id:string|null };
type Contact = {id:string; opportunity_id:string; note:string; created_at:string};
async function load() {
  const db=getSupabase();
  const advertisers:{id:string;name:string}[]=[];
  const contracts:{id:string;advertiser_id:string}[]=[];
  const size=200;
  const portfolio = await readCrmPortfolio<Opportunity & { created_at: string }>((after, limit) => {
    const query = db.from("crm_opportunities")
      .select("id,name,contact,stage,plan_name,amount_cents,next_action,follow_up_on,owner_name,advertiser_id,contract_id,created_at")
      .order("id").limit(limit);
    return after === null ? query : query.gt("id", after);
  });
  const opportunities = portfolio.sort((a, b) =>
    Date.parse(b.created_at) - Date.parse(a.created_at) || a.id.localeCompare(b.id));
  for(let offset=0;;offset+=size){
    const r=await db.from("advertisers").select("id,name").order("name").order("id").range(offset,offset+size-1);
    if(r.error)throw r.error;
    advertisers.push(...r.data);
    if(r.data.length<size)break;
  }
  for(let offset=0;;offset+=size){
    const r=await db.from("commercial_contracts").select("id,advertiser_id").order("id").range(offset,offset+size-1);
    if(r.error)throw r.error;
    contracts.push(...r.data);
    if(r.data.length<size)break;
  }
  return {opportunities,advertisers,contracts};
}
export function CommercialPipeline() {
  const {data,loading,error,reload}=useQuery("crm-pipeline",load);
  const founders=useQuery("crm-founder-summary",async()=>{const r=await getSupabase().rpc("crm_founder_summary");if(r.error)throw r.error;return r.data as {capacity:number;reserved:number;available:number;active:number};});
  const [ownerFilter,setOwnerFilter]=useState("");
  const [name,setName]=useState("");
  const [contact,setContact]=useState("");
  const [selected,setSelected]=useState("");
  const [note,setNote]=useState("");
  const [historyPage,setHistoryPage]=useState(0);
  const history=useQuery(selected?`crm-history:${selected}:${historyPage}`:null,async()=>{
    const result=await getSupabase().from("crm_contacts").select("id,opportunity_id,note,created_at",{count:"exact"}).eq("opportunity_id",selected).order("created_at",{ascending:false}).order("id",{ascending:false}).range(historyPage*20,historyPage*20+19);
    if(result.error)throw result.error;
    return {rows:result.data as Contact[],total:result.count??0};
  });
  const [edit,setEdit]=useState<Opportunity|null>(null);
  const [amount,setAmount]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function mutate(operation:()=>PromiseLike<{error:{message:string}|null}>) {
    setBusy(true);setMessage("");
    try {const result=await operation();if(result.error) throw result.error;reload();return true;}
    catch {setMessage("Não foi possível salvar. Verifique as permissões e tente novamente.");return false;}
    finally {setBusy(false);}
  }
  const today=brazilDate();
  const visible=(data?.opportunities??[]).filter(o=>!ownerFilter||o.owner_name===ownerFilter);
  const metrics=data?crmMetrics(visible,today):null;
  const money=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  function openDetails(o:Opportunity){setSelected(o.id);setHistoryPage(0);setNote("");setEdit({...o});setAmount(o.amount_cents===null?"":String(o.amount_cents/100));}
  return <><CommercialGoals/><Card title="Programa Fundadores">{founders.loading?<p>Carregando vagas…</p>:founders.error||!founders.data?<p>Resumo indisponível. <button onClick={founders.reload}>Tentar novamente</button></p>:<><div className="ga-stats ga-stats-three"><Stat label="Vagas reservadas" value={founders.data.reserved}/><Stat label="Vagas disponíveis" value={founders.data.available}/><Stat label="Anunciantes ativos" value={founders.data.active}/></div><p>R$ 69,90 mensais por 12 meses. Reservas canceladas não liberam vaga automaticamente.</p><button onClick={founders.reload}>Atualizar vagas</button></>}</Card><DirectoryProspects onAdded={reload}/><Card title="Funil de oportunidades">
    {loading ? <p>Carregando oportunidades…</p> : error || !data ? <><p>Funil indisponível. A estrutura do CRM precisa estar homologada no banco.</p><button type="button" onClick={reload}>Tentar novamente</button></> : <>
      <label>Responsável comercial <select value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)}><option value="">Todos</option>{Array.from(new Set(data.opportunities.map(o=>o.owner_name).filter((x):x is string=>!!x))).sort().map(x=><option key={x}>{x}</option>)}</select></label>{metrics && <><div className="ga-stats ga-stats-three"><Stat label="Oportunidades abertas" value={metrics.open}/><Stat label="Valor potencial em aberto" value={money(metrics.pipelineCents)}/><Stat label="Fechadas (ganhas)" value={metrics.won}/><Stat label="Conversão entre encerradas" value={metrics.conversion===null?"—":metrics.conversion.toFixed(1)+"%"}/><Stat label="Retornos atrasados" value={metrics.overdue}/><Stat label="Retornos hoje" value={metrics.today}/></div><p className="ga-muted">Indicadores da carteira carregada, respeitando o filtro de responsável. Valor potencial não é receita. Conversão = ganhas / (ganhas + perdidas).</p><h3>Agenda de retornos</h3>{metrics.agenda.length===0?<p>Nenhum retorno agendado.</p>:<div style={{overflowX:"auto"}}><table className="ga-table"><thead><tr><th>Data</th><th>Oportunidade</th><th>Responsável</th><th>Próxima ação</th><th>Situação</th></tr></thead><tbody>{metrics.agenda.map(o=><tr key={o.id}><td>{o.follow_up_on!.split("-").reverse().join("/")}</td><td><button type="button" onClick={()=>openDetails(o)}>{o.name}</button></td><td>{o.owner_name||"—"}</td><td>{o.next_action||"—"}</td><td>{o.follow_up_on!<today?"Atrasado":o.follow_up_on===today?"Hoje":"Agendado"}</td></tr>)}</tbody></table></div>}</>}
      <form onSubmit={async e=>{e.preventDefault();if(await mutate(()=>getSupabase().from("crm_opportunities").insert({name:name.trim(),contact:contact.trim()||null}))){setName("");setContact("");}}}>
        <label>Nome da oportunidade <input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} /></label>
        <label>Contato <input maxLength={200} value={contact} onChange={e=>setContact(e.target.value)} /></label>
        <button className="ga-button is-primary" disabled={busy||!name.trim()}>Adicionar oportunidade</button>
      </form>
      <div className="ga-crm-board" tabIndex={0} aria-label="Etapas do funil comercial">
        {stages.map(([stage,label])=><section className="ga-crm-lane" key={stage} aria-label={label}><h3>{label} <span>{visible.filter(o=>o.stage===stage).length}</span></h3>{!visible.some(o=>o.stage===stage)&&<p className="ga-crm-empty">Nenhuma oportunidade</p>}{visible.filter(o=>o.stage===stage).map(o=><article key={o.id} className="ga-crm-card">
          <strong>{o.name}</strong><p>{o.contact}</p><p>{o.owner_name || "Sem responsável"} · {o.plan_name || "Sem plano"}</p><p>{o.amount_cents===null?"Sem valor":(o.amount_cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>{o.follow_up_on && <p>Retorno: {o.follow_up_on.split("-").reverse().join("/")}</p>}
          <label>Etapa <select disabled={busy} value={o.stage} onChange={e=>{const value=e.target.value;void mutate(()=>getSupabase().from("crm_opportunities").update({stage:value}).eq("id",o.id).select("id").single());}}>{stages.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <button type="button" onClick={()=>openDetails(o)}>Detalhes e histórico</button>
        </article>)}</section>)}
      </div>
      {selected && edit && <section><form onSubmit={async e=>{e.preventDefault();const cents=amount.trim()===""?null:Math.round(Number(amount)*100);if(cents!==null&&(!Number.isSafeInteger(cents)||cents<0||cents>2147483647)){setMessage("Valor inválido.");return;}await mutate(()=>getSupabase().from("crm_opportunities").update({owner_name:edit.owner_name||null,plan_name:edit.plan_name||null,amount_cents:cents,next_action:edit.next_action||null,follow_up_on:edit.follow_up_on||null,advertiser_id:edit.advertiser_id||null,contract_id:edit.contract_id||null}).eq("id",selected).select("id").single());}}>
<label>Responsável <input maxLength={160} value={edit.owner_name??""} onChange={e=>setEdit({...edit,owner_name:e.target.value})}/></label>
<label>Plano <select value={edit.plan_name??""} onChange={e=>setEdit({...edit,plan_name:e.target.value})}><option value="">Sem plano</option>{APPROVED_CATALOG.map(p=><option key={p.name}>{p.name}</option>)}<option>Fundadores</option><option>Patrocínio institucional</option></select></label>
<label>Valor negociado (R$) <input type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
<label>Próxima ação <input maxLength={500} value={edit.next_action??""} onChange={e=>setEdit({...edit,next_action:e.target.value})}/></label>
<label>Data de retorno <input type="date" value={edit.follow_up_on??""} onChange={e=>setEdit({...edit,follow_up_on:e.target.value})}/></label>
<label>Anunciante <select value={edit.advertiser_id??""} onChange={e=>setEdit({...edit,advertiser_id:e.target.value||null,contract_id:null})}><option value="">Sem vínculo</option>{data.advertisers.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
<label>Contrato <select value={edit.contract_id??""} onChange={e=>setEdit({...edit,contract_id:e.target.value||null})}><option value="">Sem vínculo</option>{data.contracts.filter(c=>edit.advertiser_id&&c.advertiser_id===edit.advertiser_id).map(c=><option key={c.id} value={c.id}>{c.id}</option>)}</select></label>
<button disabled={busy}>Salvar negociação</button></form>{data.opportunities.filter(o=>o.id===selected).map(o=><CommercialProposal key={o.id+":"+o.plan_name+":"+o.amount_cents} opportunityId={o.id} customer={o.name} plan={o.plan_name??""} amountCents={o.amount_cents} onContractCreated={id=>{setEdit(current=>current?.id===o.id?{...current,contract_id:id}:current);reload();}}/>)}<h3>Histórico: {data.opportunities.find(o=>o.id===selected)?.name}</h3>
        {history.loading?<p>Carregando histórico…</p>:history.error?<p role="alert">Não foi possível carregar o histórico. <button type="button" onClick={history.reload}>Tentar novamente</button></p>:<>{history.data?.rows.map(c=><p key={c.id}>{new Date(c.created_at).toLocaleString("pt-BR")} — {c.note}</p>)}<Pagination page={historyPage} pageSize={20} total={history.data?.total??0} onPage={setHistoryPage}/></>}
        <form onSubmit={async e=>{e.preventDefault();if(await mutate(()=>getSupabase().from("crm_contacts").insert({opportunity_id:selected,note:note.trim()}))){setNote("");setHistoryPage(0);history.reload();}}}>
          <label>Novo contato <textarea required maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
          <button className="ga-button" disabled={busy||!note.trim()}>Registrar contato</button>
        </form>
      </section>}
      <p>Exibindo oportunidades da carteira. Histórico paginado por oportunidade. Fechar uma oportunidade não cria contrato nem receita.</p>
    </>}
    {message && <p role="alert">{message}</p>}
  </Card></>;
}

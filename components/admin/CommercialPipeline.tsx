"use client";
import "./commercial-pipeline.css";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Card, useQuery } from "./ui";

const stages = [["prospecting","Prospecção"],["contacted","Contato realizado"],["proposal","Proposta enviada"],["negotiation","Negociação"],["won","Fechado"],["lost","Perdido"]] as const;
import { APPROVED_CATALOG } from '@/lib/admin/approved-commercial-catalog';
type Opportunity = { id:string; name:string; contact:string|null; stage:string; plan_name:string|null; amount_cents:number|null; next_action:string|null; follow_up_on:string|null; owner_name:string|null; advertiser_id:string|null; contract_id:string|null };
type Contact = {id:string; opportunity_id:string; note:string; created_at:string};
async function load() {
  const db=getSupabase();
  const [a,b,advertisers,contracts]=await Promise.all([db.from("crm_opportunities").select("id,name,contact,stage,plan_name,amount_cents,next_action,follow_up_on,owner_name,advertiser_id,contract_id").order("created_at",{ascending:false}).limit(200),db.from("crm_contacts").select("id,opportunity_id,note,created_at").order("created_at",{ascending:false}).limit(500),db.from("advertisers").select("id,name").order("name").limit(500),db.from("commercial_contracts").select("id,advertiser_id").limit(500)]);
  if(a.error) throw a.error;
  if(b.error) throw b.error;
  if(advertisers.error) throw advertisers.error;
  if(contracts.error) throw contracts.error;
  return { opportunities:a.data as Opportunity[], contacts:b.data as Contact[], advertisers:advertisers.data, contracts:contracts.data };
}
export function CommercialPipeline() {
  const {data,loading,error,reload}=useQuery("crm-pipeline",load);
  const [name,setName]=useState("");
  const [contact,setContact]=useState("");
  const [selected,setSelected]=useState("");
  const [note,setNote]=useState("");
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
  return <Card title="Funil de oportunidades">
    {loading ? <p>Carregando oportunidades…</p> : error || !data ? <><p>Funil indisponível. A estrutura do CRM precisa estar homologada no banco.</p><button type="button" onClick={reload}>Tentar novamente</button></> : <>
      <form className="ga-crm-create" onSubmit={async e=>{e.preventDefault();if(await mutate(()=>getSupabase().from("crm_opportunities").insert({name:name.trim(),contact:contact.trim()||null}))){setName("");setContact("");}}}>
        <label>Nome da oportunidade <input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} /></label>
        <label>Contato <input maxLength={200} value={contact} onChange={e=>setContact(e.target.value)} /></label>
        <button className="ga-button is-primary" disabled={busy||!name.trim()}>Adicionar oportunidade</button>
      </form>
      <div className="ga-crm-board" tabIndex={0} aria-label="Etapas do funil comercial">
        {stages.map(([stage,label])=><section className="ga-crm-lane" key={stage} aria-label={label}><h3>{label} <span>{data.opportunities.filter(o=>o.stage===stage).length}</span></h3>{!data.opportunities.some(o=>o.stage===stage)&&<p className="ga-crm-empty">Nenhuma oportunidade</p>}{data.opportunities.filter(o=>o.stage===stage).map(o=><article key={o.id} className="ga-crm-card">
          <strong>{o.name}</strong><p>{o.contact}</p><p>{o.owner_name || "Sem responsável"} · {o.plan_name || "Sem plano"}</p><p>{o.amount_cents===null?"Sem valor":(o.amount_cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>{o.follow_up_on && <p>Retorno: {o.follow_up_on.split("-").reverse().join("/")}</p>}
          <label>Etapa <select disabled={busy} value={o.stage} onChange={e=>{const value=e.target.value;void mutate(()=>getSupabase().from("crm_opportunities").update({stage:value}).eq("id",o.id).select("id").single());}}>{stages.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <button className="ga-button" type="button" onClick={()=>{setSelected(o.id);setNote("");setEdit({...o});setAmount(o.amount_cents===null?"":String(o.amount_cents/100));}}>Detalhes e histórico</button>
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
<button className="ga-button is-primary" disabled={busy}>Salvar negociação</button></form><h3>Histórico: {data.opportunities.find(o=>o.id===selected)?.name}</h3>
        {data.contacts.filter(c=>c.opportunity_id===selected).map(c=><p key={c.id}>{new Date(c.created_at).toLocaleString("pt-BR")} — {c.note}</p>)}
        <form onSubmit={async e=>{e.preventDefault();if(await mutate(()=>getSupabase().from("crm_contacts").insert({opportunity_id:selected,note:note.trim()})))setNote("");}}>
          <label>Novo contato <textarea required maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
          <button className="ga-button" disabled={busy||!note.trim()}>Registrar contato</button>
        </form>
      </section>}
      <p>Exibindo até 200 oportunidades e 500 contatos recentes. Fechar uma oportunidade não cria contrato nem receita.</p>
    </>}
    {message && <p role="alert">{message}</p>}
  </Card>;
}

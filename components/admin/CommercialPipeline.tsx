"use client";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { Card, useQuery } from "./ui";

const stages = [["prospecting","Prospecção"],["contacted","Contato realizado"],["proposal","Proposta enviada"],["negotiation","Negociação"],["won","Fechado"],["lost","Perdido"]] as const;
type Opportunity = { id:string; name:string; contact:string|null; stage:string; plan_name:string|null; amount_cents:number|null; next_action:string|null; follow_up_on:string|null };
type Contact = {id:string; opportunity_id:string; note:string; created_at:string};
async function load() {
  const db=getSupabase();
  const [a,b]=await Promise.all([db.from("crm_opportunities").select("id,name,contact,stage,plan_name,amount_cents,next_action,follow_up_on").order("created_at",{ascending:false}).limit(200),db.from("crm_contacts").select("id,opportunity_id,note,created_at").order("created_at",{ascending:false}).limit(500)]);
  if(a.error) throw a.error;
  if(b.error) throw b.error;
  return { opportunities:a.data as Opportunity[], contacts:b.data as Contact[] };
}
export function CommercialPipeline() {
  const {data,loading,error,reload}=useQuery("crm-pipeline",load);
  const [name,setName]=useState("");
  const [contact,setContact]=useState("");
  const [selected,setSelected]=useState("");
  const [note,setNote]=useState("");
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
      <form onSubmit={async e=>{e.preventDefault();if(await mutate(()=>getSupabase().from("crm_opportunities").insert({name:name.trim(),contact:contact.trim()||null}))){setName("");setContact("");}}}>
        <label>Nome da oportunidade <input required maxLength={160} value={name} onChange={e=>setName(e.target.value)} /></label>
        <label>Contato <input maxLength={200} value={contact} onChange={e=>setContact(e.target.value)} /></label>
        <button className="ga-button is-primary" disabled={busy||!name.trim()}>Adicionar oportunidade</button>
      </form>
      <div style={{display:"grid",gridTemplateColumns:"repeat(6,minmax(180px,1fr))",gap:12,overflowX:"auto",padding:"16px 0"}}>
        {stages.map(([stage,label])=><section key={stage} aria-label={label}><h3>{label}</h3>{data.opportunities.filter(o=>o.stage===stage).map(o=><article key={o.id} style={{border:"1px solid #e0e5ec",borderRadius:8,padding:12,marginBottom:8}}>
          <strong>{o.name}</strong><p>{o.contact}</p>
          <label>Etapa <select disabled={busy} value={o.stage} onChange={e=>{const value=e.target.value;void mutate(()=>getSupabase().from("crm_opportunities").update({stage:value}).eq("id",o.id).select("id").single());}}>{stages.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
          <button type="button" onClick={()=>{setSelected(o.id);setNote("");}}>Histórico</button>
        </article>)}</section>)}
      </div>
      {selected && <section><h3>Histórico: {data.opportunities.find(o=>o.id===selected)?.name}</h3>
        {data.contacts.filter(c=>c.opportunity_id===selected).map(c=><p key={c.id}>{new Date(c.created_at).toLocaleString("pt-BR")} — {c.note}</p>)}
        <form onSubmit={async e=>{e.preventDefault();if(await mutate(()=>getSupabase().from("crm_contacts").insert({opportunity_id:selected,note:note.trim()})))setNote("");}}>
          <label>Novo contato <textarea required maxLength={2000} value={note} onChange={e=>setNote(e.target.value)}/></label>
          <button disabled={busy||!note.trim()}>Registrar contato</button>
        </form>
      </section>}
      <p>Exibindo até 200 oportunidades e 500 contatos recentes. Fechar uma oportunidade não cria contrato nem receita.</p>
    </>}
    {message && <p role="alert">{message}</p>}
  </Card>;
}

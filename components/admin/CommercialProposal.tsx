"use client";
import { getSupabase } from "@/lib/supabase/client";
import { CommercialDraft } from "./CommercialDraft";
import { useQuery } from "./ui";
import { brazilDate } from "@/lib/admin/crm-metrics";
import { useState } from "react";
import { proposalHtml, validateProposal, type Proposal } from "@/lib/admin/crm-proposal";
function acceptance<T>(value: T | T[] | null): T | undefined { return (Array.isArray(value) ? value[0] : value) ?? undefined; }
export function CommercialProposal({opportunityId,customer,plan,amountCents,onContractCreated}:{opportunityId:string;customer:string;plan:string;amountCents:number|null;onContractCreated:(id:string)=>void}) {
 const [billing,setBilling]=useState("Mensal");
 const [validity,setValidity]=useState("");
 const [benefits,setBenefits]=useState("");
 const [terms,setTerms]=useState("");
 const [error,setError]=useState("");
 const [acceptId,setAcceptId]=useState("");
 const [acceptName,setAcceptName]=useState("");
 const [evidence,setEvidence]=useState("");
 const [busy,setBusy]=useState(false);
 const [saved,setSaved]=useState("");
 const {data:archive,loading,error:archiveError,reload}=useQuery("crm-proposals:"+opportunityId,async()=>{
 const result=await getSupabase().from("crm_proposals").select("id,revision,customer,plan,amount_cents,billing,validity,benefits,terms,created_at,crm_acceptances(proposal_id,accepted_by_name,recorded_at,contract_id)").eq("opportunity_id",opportunityId).order("revision",{ascending:false}).limit(100);
 if(result.error)throw result.error;return result.data;
 });
 function printProposal(value:Proposal){const win=window.open("","_blank");if(!win){setError("Permita a abertura da janela de impressão.");return;}win.opener=null;win.document.open();win.document.write(proposalHtml(value));win.document.close();}
 const p:Proposal={customer,plan,amountCents:amountCents??-1,billing,validity,benefits,terms};
 return <section><h3>Preparar proposta comercial</h3><p>Cliente: {customer} · Plano: {plan||"Não definido"}</p><p>Valor: {amountCents===null?"Não definido":(amountCents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>
 <form onSubmit={e=>{e.preventDefault();setError("");if(!validateProposal(p)){setError("Preencha plano, valor, validade e entregas.");return;}printProposal(p);}}>
 <label>Periodicidade <select value={billing} onChange={e=>setBilling(e.target.value)}><option>Mensal</option><option>Anual</option><option>Avulso</option></select></label>
 <label>Validade <input type="date" required value={validity} onChange={e=>setValidity(e.target.value)}/></label>
 <label>Entregas acordadas <textarea required maxLength={4000} value={benefits} onChange={e=>setBenefits(e.target.value)}/></label>
 <label>Condições adicionais <textarea maxLength={2000} value={terms} onChange={e=>setTerms(e.target.value)}/></label>
 <button className="ga-button is-primary" disabled={!validateProposal(p)}>Visualizar / salvar PDF</button>
 <button type="button" disabled={busy||!validateProposal(p)||validity<brazilDate()} onClick={async()=>{setBusy(true);setError("");setSaved("");try{const result=await getSupabase().from("crm_proposals").insert({opportunity_id:opportunityId,customer:p.customer,plan:p.plan,amount_cents:p.amountCents,billing:p.billing,validity:p.validity,benefits:p.benefits,terms:p.terms}).select("revision").single();if(result.error)throw result.error;setSaved("Proposta arquivada: revisão "+result.data.revision);reload();}catch{setError("Não foi possível arquivar a proposta.");}finally{setBusy(false);}}}>Arquivar nova revisão</button>
 </form>{error&&<p role="alert">{error}</p>}<p>Use a opção Salvar como PDF na impressão. A proposta não é enviada automaticamente. Arquivar cria uma revisão independente.</p>{saved&&<p role="status">{saved}</p>}<h3>Propostas arquivadas</h3>{loading?<p>Carregando…</p>:archiveError?<p>Arquivo indisponível.</p>:!archive?.length?<p>Nenhuma proposta arquivada.</p>:<ul>{archive.map(row=><li key={row.id}>Revisão {row.revision} · {row.plan} · {acceptance(row.crm_acceptances)?"Aceite registrado":row.validity<brazilDate()?"Expirada":"Vigente"} · <button type="button" onClick={()=>printProposal({customer:row.customer,plan:row.plan,amountCents:row.amount_cents,billing:row.billing,validity:row.validity,benefits:row.benefits,terms:row.terms})}>Visualizar revisão</button> {!acceptance(row.crm_acceptances)&&row.validity>=brazilDate()&&<button type="button" disabled={busy} onClick={()=>{setAcceptId(row.id);setAcceptName("");setEvidence("");}}>Registrar aceite</button>}{acceptance(row.crm_acceptances)&&<CommercialDraft proposalId={row.id} amountCents={row.amount_cents} plan={row.plan} contractId={acceptance(row.crm_acceptances)?.contract_id} onCreated={id=>{reload();onContractCreated(id);}}/>}</li>)}</ul>}{acceptId&&<form onSubmit={async e=>{e.preventDefault();setBusy(true);setError("");try{const result=await getSupabase().from("crm_acceptances").insert({proposal_id:acceptId,accepted_by_name:acceptName.trim(),evidence:evidence.trim()});if(result.error)throw result.error;setAcceptId("");setSaved("Aceite registrado.");reload();}catch{setError("Não foi possível registrar o aceite. Verifique validade e duplicidade.");}finally{setBusy(false);}}}><h3>Registrar aceite recebido</h3><p>Revisão {archive?.find(r=>r.id===acceptId)?.revision}. Registre apenas aceite efetivamente recebido. Não equivale a assinatura eletrônica.</p><label>Nome de quem aceitou <input required maxLength={160} value={acceptName} onChange={e=>setAcceptName(e.target.value)}/></label><label>Referência da evidência <textarea required maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label><button disabled={busy||!acceptName.trim()||!evidence.trim()}>Confirmar registro</button><button type="button" disabled={busy} onClick={()=>setAcceptId("")}>Cancelar</button></form>}<p>Até 100 revisões recentes.</p></section>;
}

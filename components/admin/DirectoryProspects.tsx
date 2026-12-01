"use client";
import {useState} from "react";
import {getSupabase} from "@/lib/supabase/client";
import {Card,useQuery} from "./ui";
type Prospect={kind:string;source_id:string;name:string;segment:string;featured:boolean;podcast:boolean;opportunity_id:string|null;active_contract:boolean;contract_history:boolean};
const criteria=[["relationship","Relacionamento",30],["advertising","Publicidade anterior",20],["editorial","Participação editorial",15],["potential","Potencial comercial",15],["strategic","Relevância estratégica",10],["updated_profile","Perfil atualizado",10]] as const;
type Qualification={professional_id:string|null;organization_id:string|null;owner_name:string|null;evidence:string} & Record<typeof criteria[number][0],number|null>;
function priority(q:Qualification|undefined){if(!q||criteria.some(([k])=>q[k]==null))return null;return criteria.reduce((n,[k])=>n+(q[k]??0),0);}
async function pages<T>(read: (start: number, end: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
 const size = 200;
 const result: T[] = [];
 for (let start = 0; ; start += size) {
   const page = await read(start, start + size - 1);
   if (page.error) throw page.error;
   const rows = page.data as T[];
   result.push(...rows);
   if (rows.length < size) return result;
 }
}
async function load() {
 const db = getSupabase();
 const [prospects, qualifications] = await Promise.all([
   pages<Prospect>((start, end) => db.rpc("crm_directory_prospects").order("kind").order("source_id").range(start, end)),
   pages<Qualification>((start, end) => db.from("crm_prospect_qualification")
     .select("professional_id,organization_id,owner_name,evidence,relationship,advertising,editorial,potential,strategic,updated_profile")
     .order("id").range(start, end)),
 ]);
 return { prospects, qualifications };
}
const stageLabels: Record<string,string> = {
  prospecting: "Prospecção", contacted: "Contato realizado", proposal: "Proposta enviada", negotiation: "Negociação", won: "Fechado", lost: "Perdido",
};
const stagesLabel = (stage: string) => stageLabels[stage] ?? stage;
type ReconciliationCandidate = { id:string; name:string; stage:string; created_at:string };
export function DirectoryProspects({onAdded}:{onAdded:()=>void}){
 const {data,loading,error,reload}=useQuery("crm-directory-prospects",load);
 const [search,setSearch]=useState("");const [kind,setKind]=useState("");const [signal,setSignal]=useState("");const [page,setPage]=useState(0);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 const [link,setLink]=useState<Prospect|null>(null);const [matches,setMatches]=useState<ReconciliationCandidate[]>([]);const [chosen,setChosen]=useState("");
 async function reconcile(p:Prospect){setBusy(true);setMessage("");try{const r=await getSupabase().rpc("crm_directory_reconciliation_candidates",{p_kind:p.kind,p_id:p.source_id}).order("created_at").order("id");if(r.error)throw r.error;setMatches(r.data??[]);setChosen("");setLink(p);}catch{setMessage("Não foi possível consultar oportunidades antigas.");}finally{setBusy(false);}}
 async function confirmLink(){if(!link||!chosen)return;setBusy(true);try{const r=await getSupabase().rpc("crm_link_existing_opportunity",{p_kind:link.kind,p_id:link.source_id,p_opportunity:chosen});if(r.error)throw r.error;setLink(null);reload();onAdded();setMessage("Vínculo confirmado.");}catch{setMessage("Não foi possível confirmar o vínculo.");}finally{setBusy(false);}}
 const [edit,setEdit]=useState<Prospect|null>(null);const [scores,setScores]=useState<Record<string,string>>({});const [owner,setOwner]=useState("");const [evidence,setEvidence]=useState("");const [rank,setRank]=useState("");
 const qualification=(p:Prospect)=>data?.qualifications.find(q=>p.kind==="professional"?q.professional_id===p.source_id:q.organization_id===p.source_id);
 const grade=(p:Prospect)=>{const n=priority(qualification(p));return n===null?"U":n>=75?"A":n>=50?"B":"C";};
 function open(p:Prospect){const q=qualification(p);setEdit(p);setScores(Object.fromEntries(criteria.map(([k])=>[k,q?.[k]==null?"":String(q[k])])));setOwner(q?.owner_name??"");setEvidence(q?.evidence??"");}
 async function save(){if(!edit)return;setBusy(true);try{const r=await getSupabase().rpc("crm_save_qualification",{p_kind:edit.kind,p_id:edit.source_id,p_scores:Object.fromEntries(criteria.map(([k])=>[k,scores[k]===""?null:Number(scores[k])])),p_owner:owner,p_evidence:evidence});if(r.error)throw r.error;setEdit(null);reload();setMessage("Qualificação salva.");}catch{setMessage("Não foi possível salvar a qualificação.");}finally{setBusy(false);}}
 const rows=(data?.prospects??[]).filter(p=>(!rank||grade(p)===rank)&&(!kind||p.kind===kind)&&(!signal||(signal==="editorial"?(p.featured||p.podcast):signal==="linked"?!!p.opportunity_id:signal==="customer"?p.active_contract:!p.opportunity_id&&!p.active_contract))&&(p.name+" "+p.segment).toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))).sort((a,b)=>(priority(qualification(b))??-1)-(priority(qualification(a))??-1)||Number(b.podcast)-Number(a.podcast)||Number(b.featured)-Number(a.featured)||a.name.localeCompare(b.name,"pt-BR"));
 async function add(p:Prospect){setBusy(true);setMessage("");try{const r=await getSupabase().rpc("crm_add_directory_prospect",{p_kind:p.kind,p_id:p.source_id});if(r.error)throw r.error;setMessage("Oportunidade vinculada ao funil.");reload();onAdded();}catch{setMessage("Não foi possível vincular. Confira permissões e possíveis oportunidades existentes com o mesmo nome.");}finally{setBusy(false);}}
 return <Card title="Inteligência comercial — diretório">
 <p>Qualifique os cadastros antes de oferecer planos. Destaque e podcast não comprovam contrato pago. Serviços públicos e Santa Casa ficam fora da fila automática.</p>
 {loading?<p>Carregando diretório…</p>:error?<p role="alert">Diretório comercial indisponível. Verifique a migration e as permissões. <button onClick={reload}>Tentar novamente</button></p>:<>
 <p>{data?.prospects.length??0} cadastros elegíveis · {data?.prospects.filter(p=>p.opportunity_id).length??0} vinculados ao funil</p>
 <label>Nome ou especialidade <input value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label>
 <label>Tipo <select value={kind} onChange={e=>{setKind(e.target.value);setPage(0);}}><option value="">Todos</option><option value="professional">Profissionais</option><option value="organization">Estabelecimentos</option></select></label>
 <label>Filtro <select value={signal} onChange={e=>{setSignal(e.target.value);setPage(0);}}><option value="">Todos</option><option value="editorial">Destaque ou podcast</option><option value="unlinked">A qualificar</option><option value="customer">Contrato vigente</option><option value="linked">Vinculados</option></select></label>
 <label>Prioridade <select value={rank} onChange={e=>{setRank(e.target.value);setPage(0);}}><option value="">Todas</option><option value="A">A — alta</option><option value="B">B — média</option><option value="C">C — baixa</option><option value="U">Não classificado</option></select></label>
 <div style={{overflowX:"auto"}}><table className="ga-table"><thead><tr><th>Nome</th><th>Segmento</th><th>Sinais editoriais</th><th>Histórico comercial</th><th>Prioridade</th><th>Responsável</th><th>Ação</th></tr></thead><tbody>{rows.slice(page*20,page*20+20).map(p=><tr key={p.kind+":"+p.source_id}><td>{p.name}</td><td>{p.segment}</td><td>{[p.featured?"Destaque":"",p.podcast?"Podcast":""].filter(Boolean).join(" · ")||"A verificar"}</td><td>{p.active_contract?"Contrato vigente":p.contract_history?"Histórico de contrato":"Sem vínculo identificado"}</td><td>{grade(p)==="U"?"Não classificado":grade(p)+" · "+priority(qualification(p))+"/100"} <button onClick={()=>open(p)}>Qualificar</button></td><td>{qualification(p)?.owner_name||"—"}</td><td>{p.opportunity_id?"No funil":p.active_contract?"Relacionamento":<><button disabled={busy} onClick={()=>void add(p)}>Criar oportunidade</button><button disabled={busy} onClick={()=>void reconcile(p)}>Vincular existente</button></>}</td></tr>)}</tbody></table></div>
 <p>{rows.length} resultados</p><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anterior</button> <button disabled={(page+1)*20>=rows.length} onClick={()=>setPage(p=>p+1)}>Próxima</button>
 {link&&<form onSubmit={e=>{e.preventDefault();void confirmLink();}}><h3>Reconciliar {link.name}</h3><p>Confirme a identidade antes de vincular. As sugestões usam o mesmo nome, ignorando maiúsculas e espaços nas pontas. Se houver homônimos, confira a oportunidade antes de vincular.</p><label>Oportunidade existente <select required value={chosen} onChange={e=>setChosen(e.target.value)}><option value="">Selecione</option>{matches.map(m=><option key={m.id} value={m.id}>{m.name} · {stagesLabel(m.stage)} · {new Date(m.created_at).toLocaleDateString("pt-BR",{timeZone:"America/Sao_Paulo"})} · {m.id.slice(0,8)}</option>)}</select></label>{!matches.length&&<p>Nenhuma correspondência exata encontrada.</p>}<button disabled={busy||!chosen}>Confirmar vínculo</button><button type="button" onClick={()=>setLink(null)}>Cancelar</button></form>}{edit&&<form onSubmit={e=>{e.preventDefault();void save();}}><h3>Qualificar {edit.name}</h3><p>Deixe em branco o que não foi verificado. Zero significa critério avaliado sem pontos.</p>{criteria.map(([k,label,max])=><label key={k}>{label} (0–{max}) <input type="number" min={0} max={max} step={1} value={scores[k]??""} onChange={e=>setScores({...scores,[k]:e.target.value})}/></label>)}<label>Responsável <input maxLength={160} value={owner} onChange={e=>setOwner(e.target.value)}/></label><label>Evidências e justificativa <textarea required maxLength={2000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label><button disabled={busy||!evidence.trim()}>Salvar qualificação</button><button type="button" onClick={()=>setEdit(null)}>Cancelar</button></form>}
 </>}{message&&<p role="status">{message}</p>}</Card>;
}

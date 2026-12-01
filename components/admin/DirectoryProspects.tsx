"use client";
import {useState} from "react";
import {getSupabase} from "@/lib/supabase/client";
import {Card,useQuery} from "./ui";
type Prospect={kind:string;source_id:string;name:string;segment:string;featured:boolean;podcast:boolean;opportunity_id:string|null;active_contract:boolean;contract_history:boolean};
async function load(){const r=await getSupabase().rpc("crm_directory_prospects");if(r.error)throw r.error;return r.data as Prospect[];}
export function DirectoryProspects({onAdded}:{onAdded:()=>void}){
 const {data,loading,error,reload}=useQuery("crm-directory-prospects",load);
 const [search,setSearch]=useState("");const [kind,setKind]=useState("");const [signal,setSignal]=useState("");const [page,setPage]=useState(0);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 const rows=(data??[]).filter(p=>(!kind||p.kind===kind)&&(!signal||(signal==="editorial"?(p.featured||p.podcast):signal==="linked"?!!p.opportunity_id:signal==="customer"?p.active_contract:!p.opportunity_id&&!p.active_contract))&&(p.name+" "+p.segment).toLocaleLowerCase("pt-BR").includes(search.toLocaleLowerCase("pt-BR"))).sort((a,b)=>Number(b.podcast)-Number(a.podcast)||Number(b.featured)-Number(a.featured)||a.name.localeCompare(b.name,"pt-BR"));
 async function add(p:Prospect){setBusy(true);setMessage("");try{const r=await getSupabase().rpc("crm_add_directory_prospect",{p_kind:p.kind,p_id:p.source_id});if(r.error)throw r.error;setMessage("Oportunidade vinculada ao funil.");reload();onAdded();}catch{setMessage("Não foi possível vincular. Confira permissões e possíveis oportunidades existentes com o mesmo nome.");}finally{setBusy(false);}}
 return <Card title="Inteligência comercial — diretório">
 <p>Qualifique os cadastros antes de oferecer planos. Destaque e podcast não comprovam contrato pago. Serviços públicos e Santa Casa ficam fora da fila automática.</p>
 {loading?<p>Carregando diretório…</p>:error?<p role="alert">Diretório comercial indisponível. Verifique a migration e as permissões. <button onClick={reload}>Tentar novamente</button></p>:<>
 <p>{data?.length??0} cadastros elegíveis · {data?.filter(p=>p.opportunity_id).length??0} vinculados ao funil</p>
 <label>Nome ou especialidade <input value={search} onChange={e=>{setSearch(e.target.value);setPage(0);}}/></label>
 <label>Tipo <select value={kind} onChange={e=>{setKind(e.target.value);setPage(0);}}><option value="">Todos</option><option value="professional">Profissionais</option><option value="organization">Estabelecimentos</option></select></label>
 <label>Filtro <select value={signal} onChange={e=>{setSignal(e.target.value);setPage(0);}}><option value="">Todos</option><option value="editorial">Destaque ou podcast</option><option value="unlinked">A qualificar</option><option value="customer">Contrato vigente</option><option value="linked">Vinculados</option></select></label>
 <div style={{overflowX:"auto"}}><table className="ga-table"><thead><tr><th>Nome</th><th>Segmento</th><th>Sinais editoriais</th><th>Histórico comercial</th><th>Ação</th></tr></thead><tbody>{rows.slice(page*20,page*20+20).map(p=><tr key={p.kind+":"+p.source_id}><td>{p.name}</td><td>{p.segment}</td><td>{[p.featured?"Destaque":"",p.podcast?"Podcast":""].filter(Boolean).join(" · ")||"A verificar"}</td><td>{p.active_contract?"Contrato vigente":p.contract_history?"Histórico de contrato":"Sem vínculo identificado"}</td><td>{p.opportunity_id?"No funil":p.active_contract?"Relacionamento":<button disabled={busy} onClick={()=>void add(p)}>Criar oportunidade</button>}</td></tr>)}</tbody></table></div>
 <p>{rows.length} resultados</p><button disabled={page===0} onClick={()=>setPage(p=>p-1)}>Anterior</button> <button disabled={(page+1)*20>=rows.length} onClick={()=>setPage(p=>p+1)}>Próxima</button>
 </>}{message&&<p role="status">{message}</p>}</Card>;
}

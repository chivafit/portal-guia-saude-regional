"use client";

import { whatsappLink } from "@/lib/whatsapp";
import { buildSuggestionIndex } from "@/lib/search-suggestions";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ComponentType } from "react";
import { Activity, ArrowUpRight, Baby, Bone, Brain, ChevronDown, Ellipsis, Eye, HeartPulse, MapPin, Search, Sparkles, Stethoscope, Venus } from "lucide-react";
import { MobileSearch } from "@/components/search/MobileSearch";
import { ProfessionalResultCard } from "@/components/search/ProfessionalResultCard";
import { OrganizationResultCard } from "@/components/search/OrganizationResultCard";
import busca from "./busca.module.css";
import { organizations, professions } from "@/lib/data";
import { isFeaturedProfessional } from "@/lib/featured-professionals";
import { publicProfessionals } from "@/lib/public-professionals";
import { filterOrganizations, filterProfessionals, isFeaturedOrganization } from "@/lib/search";
import { categoryOptionsFor } from "@/lib/service-taxonomy";
import { track } from "@/lib/analytics/track";
import { useLiveCatalog } from "@/lib/use-live-catalog";

const PAGE_SIZE = 18;
type SpecialtyIcon = ComponentType<{ size?: number; strokeWidth?: number }>;
const quickSpecialties: Array<{label:string; query:string; Icon:SpecialtyIcon}> = [
 {label:"Cardiologia",query:"Cardiologia",Icon:HeartPulse},{label:"Dermatologia",query:"Dermatologia",Icon:Sparkles},{label:"Ginecologia",query:"Ginecologia",Icon:Venus},{label:"Ortopedia",query:"Ortopedia",Icon:Bone},{label:"Pediatria",query:"Pediatria",Icon:Baby},{label:"Psicologia",query:"Psicologia",Icon:Brain},{label:"Odontologia",query:"Dentista",Icon:Activity},{label:"Oftalmologia",query:"Oftalmologia",Icon:Eye},{label:"Psiquiatria",query:"Psiquiatria",Icon:Brain},{label:"Pneumologia",query:"Pneumologia",Icon:Activity},{label:"Clínica médica",query:"Clínica Médica",Icon:Stethoscope},{label:"Outras especialidades",query:"",Icon:Ellipsis},
];
function param(value:string|null){return value??""}
const suggestionIndex=buildSuggestionIndex(publicProfessionals,organizations);
// Perfis que estão no pacote do app; os novos (catálogo do site) abrem em /perfil/.
const bundledSlugs=new Set(publicProfessionals.map(i=>i.slug));
const liveHref=(slug:string)=>bundledSlugs.has(slug)?undefined:`/perfil/?s=${encodeURIComponent(slug)}`;
// Estabelecimentos fora do pacote abrem a página no site.
const bundledOrgSlugs=new Set(organizations.map(i=>i.slug));
const orgSiteHref=(slug:string)=>bundledOrgSlugs.has(slug)?undefined:`https://www.guiasaude.app.br/empresas/${slug}/`;
function publicAddress(address?:string){return address&&!/endere[cç]o\s+(aguardando validação|a validar|a confirmar)/i.test(address)?address:""}
function professionLabel(item:{profession:string;name:string}){if(/^Dra\.?\s/i.test(item.name))return item.profession==="Médico"?"Médica":item.profession;if(/^Dr\.?\s/i.test(item.name))return item.profession;return({"Médico":"Medicina","Psicólogo":"Psicologia","Fonoaudiólogo":"Fonoaudiologia","Enfermeiro":"Enfermagem","Educador físico":"Educação Física"}as Record<string,string>)[item.profession]??item.profession}
function directContact(whatsapp?:string,phone?:string){const w=(whatsapp??"").replace(/\D/g,"");if(w.length>=10)return{href:whatsappLink(w,"professional"),label:"WhatsApp"};const p=(phone??"").replace(/\D/g,"");if(p.length>=10)return{href:`tel:+55${p}`,label:"Ligar"};return null}
function neighborhoodOf(org?:string){if(!org)return"";const tail=org.split(",").map(p=>p.trim()).filter(Boolean).at(-1)??"";return tail&&tail.length<=22&&!/\d/.test(tail)&&!/^piumhi(\s*[-/]\s*mg)?$/i.test(tail)?tail:""}
/** Nome curto do local de atendimento: "Clínica X — Rua Y, 10" → "Clínica X". */
function organizationLabel(org?:string){if(!org)return"";const name=org.split(/\s+[—–-]\s+|,/)[0].trim();return name.length>34?`${name.slice(0,32).trim()}…`:name}
/** Registro principal (sem RQE): "CRM-MG 44048 · RQE 1" → "CRM-MG 44048". */
function registrationSigla(reg?:string){if(!reg)return"";const s=reg.split("·")[0].trim();return /\d{3,}/.test(s)?s:""}

function SearchDirectory(){
 const params=useSearchParams(),q=param(params.get("q")),profession=param(params.get("profissao")),specialty=param(params.get("especialidade")),category=param(params.get("categoria")),typeParam=param(params.get("tipo"));
 const type=({profissionais:"profissionais",professionals:"profissionais",empresas:"servicos",services:"servicos"}[typeParam]??"todos")as"todos"|"profissionais"|"servicos";const city="Piumhi";const[visibleCount,setVisibleCount]=useState(PAGE_SIZE);const pharmacyActive=type==="servicos"&&category==="farmacias";const examsActive=type==="servicos"&&q.toLocaleLowerCase("pt-BR")==="exames";const clinicsActive=type==="servicos"&&!pharmacyActive&&!examsActive;
 // Etapa 15: no app, usa o catálogo publicado no site quando é mais novo que o pacote.
 const live=useLiveCatalog(publicProfessionals);
 const filters={query:q,city,profession,specialty,category,type};const professionalSource=live?.professionals??publicProfessionals;const organizationSource=(live?.organizations??organizations).filter(i=>i.city===city);const hasProfessionalFocus=Boolean(profession||specialty);const professionalResults=type==="servicos"?[]:filterProfessionals(professionalSource,filters);const organizationResults=type==="profissionais"||(type==="todos"&&hasProfessionalFocus)?[]:filterOrganizations(organizationSource,filters);const isLanding=!q&&!profession&&!specialty&&!category&&!params.get("bairro")&&params.get("contato")!=="1"&&params.get("destaque")!=="1"&&type==="todos";const categoryChoices=categoryOptionsFor(organizationSource).sort((a,b)=>b.count-a.count);const specialtyChoices=Array.from(new Set(filterProfessionals(professionalSource,{city}).map(i=>i.specialty).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pt-BR"));
 // Etapa 14: conta a busca quando a pessoa para de digitar (termo normalizado no servidor; sem identificar quem buscou).
 const totalResults=professionalResults.length+organizationResults.length;useEffect(()=>{if(!q.trim())return;const timer=setTimeout(()=>track({kind:"search",page_type:"search",term:q,results:totalResults}),1500);return()=>clearTimeout(timer)},[q,totalResults]);
 useEffect(()=>{const timer=window.setTimeout(()=>setVisibleCount(PAGE_SIZE),0);return()=>window.clearTimeout(timer)},[q,profession,specialty,category,type]);
 function clearFilter(key:string){const s=new URLSearchParams(params.toString());s.delete(key);s.set("cidade","piumhi");return`/buscar?${s.toString()}`}
 const[orderBy,setOrderBy]=useState("relevancia");
 const bairro=param(params.get("bairro")),onlyContact=params.get("contato")==="1",onlyFeatured=params.get("destaque")==="1";
 const bairroChoices=Array.from(new Set(filterProfessionals(professionalSource,{city}).map(i=>neighborhoodOf(i.organization)).filter(Boolean))).sort((a,b)=>a.localeCompare(b,"pt-BR"));
 const gssProfBase=professionalResults.filter(p=>(!bairro||neighborhoodOf(p.organization)===bairro)&&(!onlyContact||directContact(p.locations?.[0]?.whatsapp,p.locations?.[0]?.phone)!==null)&&(!onlyFeatured||isFeaturedProfessional(p.slug)));
 const gssProf=[...gssProfBase].sort((a,b)=>Number(isFeaturedProfessional(b.slug))-Number(isFeaturedProfessional(a.slug))||a.name.localeCompare(b.name,"pt-BR"));
 const gssVisibleProf=gssProf.slice(0,visibleCount);
 const crumbLabel=type==="profissionais"?"Profissionais em Piumhi":type==="servicos"?"Clínicas e serviços em Piumhi":"Busca em Piumhi";
 const gssCount=type==="servicos"?organizationResults.length:gssProf.length+organizationResults.length;
 const gssCountLabel=type==="servicos"?(gssCount===1?"serviço":"serviços"):organizationResults.length&&gssProf.length?(gssCount===1?"resultado":"resultados"):(gssCount===1?"profissional":"profissionais");
 const gssContext=(specialty||q)?`${specialty||q} em Piumhi`:"em Piumhi";
 const visibleOrganizations=organizationResults.slice(0,visibleCount);
 const desktop=<div className="gss"><div className="gss-inner">
   <nav className="gss-crumb"><Link href="/">Início</Link><span aria-hidden="true">/</span><span>{crumbLabel}</span></nav>
   <h1 className="gss-title">{q?`Resultados para “${q}”`:crumbLabel}</h1>
   <form className="gss-search" action="/buscar" role="search"><input type="hidden" name="cidade" value="piumhi"/>{typeParam?<input type="hidden" name="tipo" value={typeParam}/>:null}<span className="gss-search-field"><Search size={20}/><input name="q" defaultValue={q} placeholder="O que você procura?" aria-label="Buscar" autoComplete="off" enterKeyHint="search"/></span><span className="gss-search-div" aria-hidden="true"/><span className="gss-search-city"><MapPin size={17}/> Piumhi <ChevronDown size={15}/></span><button type="submit">Buscar</button></form>
   <nav className="gss-tabs" aria-label="Modalidade de busca"><Link href="/buscar?cidade=piumhi&tipo=professionals" className={type==="profissionais"?"active":""}>Profissionais</Link><Link href="/buscar?cidade=piumhi&tipo=services" className={clinicsActive?"active":""}>Clínicas</Link><Link href="/buscar?categoria=farmacias&cidade=piumhi&tipo=services" className={pharmacyActive?"active":""}>Farmácias</Link><Link href="/buscar?q=exames&cidade=piumhi&tipo=services" className={examsActive?"active":""}>Exames</Link></nav>
   <form className={busca.filters} action="/buscar" aria-label="Refinar busca"><input type="hidden" name="cidade" value="piumhi"/>{typeParam?<input type="hidden" name="tipo" value={typeParam}/>:null}{q?<input type="hidden" name="q" value={q}/>:null}
     {type!=="servicos"?<><label className={busca.select}><span>Profissão</span><select name="profissao" defaultValue={profession}><option value="">Profissão: todas</option>{professions.map(i=><option key={i}>{i}</option>)}</select><ChevronDown size={14} aria-hidden="true"/></label><label className={busca.select}><span>Especialidade</span><select name="especialidade" defaultValue={specialty}><option value="">Especialidade: todas</option>{specialtyChoices.map(i=><option key={i}>{i}</option>)}</select><ChevronDown size={14} aria-hidden="true"/></label><label className={busca.select}><span>Bairro</span><select name="bairro" defaultValue={bairro}><option value="">Bairro: todos</option>{bairroChoices.map(i=><option key={i}>{i}</option>)}</select><ChevronDown size={14} aria-hidden="true"/></label></>:null}
     {type!=="profissionais"?<label className={busca.select}><span>Tipo de serviço</span><select name="categoria" defaultValue={category}><option value="">Tipo de serviço: todos</option>{categoryChoices.map(i=><option key={i.key} value={i.key}>{i.label}</option>)}</select><ChevronDown size={14} aria-hidden="true"/></label>:null}
     {type!=="servicos"?<><label className={busca.toggle}><input type="checkbox" name="contato" value="1" defaultChecked={onlyContact}/><span>Com contato direto</span></label><label className={busca.toggle}><input type="checkbox" name="destaque" value="1" defaultChecked={onlyFeatured}/><span>Perfis em destaque</span></label></>:null}
     <button type="submit" className={busca.apply}>Aplicar</button>{(q||profession||specialty||category||bairro||onlyContact||onlyFeatured)?<Link className={busca.clear} href="/buscar?cidade=piumhi">Limpar</Link>:null}
   </form>
   <div className={busca.layout}>
     <div className="gss-results">
       <div className="gss-results-head"><p><strong>{gssCount}</strong> {gssCountLabel} <span>{specialty||q?"· ":""}{gssContext}</span></p>{type!=="servicos"?<label className="gss-sort">Ordenar: <select value={orderBy} onChange={e=>setOrderBy(e.target.value)}><option value="relevancia">Relevância</option><option value="nome">Nome (A–Z)</option></select><ChevronDown size={14}/></label>:null}</div>
       {gssCount===0?<div className="gss-empty"><span><Search size={22}/></span><h3>Nada encontrado</h3><p>Tente outro termo ou remova alguns filtros.</p><Link href="/buscar?cidade=piumhi">Limpar busca</Link></div>:null}
       {gssProf.length>0?<div className="gss-list">{gssVisibleProf.map((item,index)=>{const contact=directContact(item.locations?.[0]?.whatsapp,item.locations?.[0]?.phone);const meta=[registrationSigla(item.registration),neighborhoodOf(item.organization),organizationLabel(item.organization)].filter(Boolean);return <ProfessionalResultCard key={item.slug} slug={item.slug} name={item.name} kicker={item.specialty||professionLabel(item)} featured={isFeaturedProfessional(item.slug)} imageUrl={item.imageUrl} profession={item.profession} meta={meta} contact={contact} eager={index<2} href={liveHref(item.slug)} favorite={{slug:item.slug,name:item.name,profession:item.profession,specialty:item.specialty,city:item.city,organization:item.organization,imageUrl:item.imageUrl,...(liveHref(item.slug)?{href:liveHref(item.slug)}:{})}}/>})}</div>:null}
       {organizationResults.length>0?<div className="gss-list">{visibleOrganizations.map(item=>{const address=publicAddress(item.address);const phone=(item.phone??"").replace(/\D/g,"");const directions=item.mapUrl||(address?`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${address}, Piumhi - MG`)}`:"");return <OrganizationResultCard key={item.slug} siteHref={orgSiteHref(item.slug)} slug={item.slug} name={item.name} category={item.category} featured={isFeaturedOrganization(item.slug)} logoUrl={item.logoUrl||undefined} meta={[address,item.services.slice(0,2).join(" · ")].filter(Boolean)} phone={phone.length>=10?phone:undefined} directions={directions||undefined}/>})}</div>:null}
       <div className="gss-inclusion"><p>Não encontrou o que procura?</p><Link href={type==="servicos"?"/inclusao?tipo=organization":"/inclusao?tipo=professional"}>Solicitar inclusão <ArrowUpRight size={15}/></Link></div>
     </div>
   </div>
 </div></div>;
 return <main className={`native-search-screen${isLanding?" native-search-landing":" native-search-results"}`}>{desktop}<MobileSearch q={q} suggestions={suggestionIndex} typeParam={typeParam} type={type} profession={profession} specialty={specialty} category={category} bairro={bairro} onlyContact={onlyContact} onlyFeatured={onlyFeatured} isLanding={isLanding} professionals={gssProf} organizations={organizationResults} visibleCount={visibleCount} onMore={()=>setVisibleCount(v=>v+PAGE_SIZE)} orderBy={orderBy} onOrderBy={setOrderBy} professions={professions} specialtyChoices={specialtyChoices} categoryChoices={categoryChoices} bairroChoices={bairroChoices} quickSpecialties={quickSpecialties} clearHref={clearFilter} contactFor={(item)=>directContact(item.locations?.[0]?.whatsapp,item.locations?.[0]?.phone)} neighborhoodOf={neighborhoodOf} registrationOf={registrationSigla} isFeatured={isFeaturedProfessional} publicAddress={publicAddress}/>
 </main>
}
export default function SearchPage(){return <Suspense fallback={<main className="native-search-screen"><div className="native-search-loading">Carregando busca…</div></main>}><SearchDirectory/></Suspense>}

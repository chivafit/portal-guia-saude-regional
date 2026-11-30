export type Proposal = { customer:string; plan:string; amountCents:number; billing:string; validity:string; benefits:string; terms:string };
function validDate(value:string) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const date=new Date(value+"T00:00:00Z");
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function validateProposal(p:Proposal) {
  return Boolean(p.customer.trim() && p.plan.trim() && Number.isSafeInteger(p.amountCents) && p.amountCents>=0 && p.amountCents<=2147483647 && ["Mensal","Anual","Avulso"].includes(p.billing) && validDate(p.validity) && p.benefits.trim() && p.customer.trim().length<=160 && p.plan.trim().length<=100 && p.benefits.length<=4000 && p.terms.length<=2000);
}
const escapeHtml=(s:string)=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]??c));
export function proposalHtml(p:Proposal) {
  if(!validateProposal(p)) throw new Error("Proposta incompleta");
  const money=(p.amountCents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Proposta comercial | Guia Saúde</title><style>@page{size:A4;margin:20mm}body{font:15px system-ui,sans-serif;color:#192b45;max-width:720px;margin:40px auto;padding:24px}h1{font-size:30px}h2{font-size:18px;margin-top:28px}p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.6}.price{font-size:26px;font-weight:bold;color:#315bc2}@media print{body{margin:0;padding:0}button{display:none}}</style></head><body><button onclick="window.print()">Imprimir / salvar PDF</button><header><strong>GUIA SAÚDE</strong><h1>Proposta comercial</h1></header><p>Cliente: '+escapeHtml(p.customer)+'</p><h2>Plano</h2><p>'+escapeHtml(p.plan)+'</p><h2>Investimento</h2><p class="price">'+escapeHtml(money)+' · '+escapeHtml(p.billing)+'</p><h2>Entregas propostas</h2><p>'+escapeHtml(p.benefits)+'</p><h2>Condições</h2><p>Validade: '+escapeHtml(p.validity.split("-").reverse().join("/"))+'</p><p>'+escapeHtml(p.terms)+'</p><p>Publicidade identificada. Sujeita à disponibilidade e formalização contratual. Esta proposta não constitui contrato, cobrança ou ativação de benefícios.</p></body></html>';
}

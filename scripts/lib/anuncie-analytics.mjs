// Etapa 14: medição mínima na página estática /anuncie/ (site-publico), que não usa o
// layout do portal. Conta a visualização, o pedido de proposta (lead) e os cliques no
// WhatsApp. Mesmas regras do portal: sem cookies, sem identificador e respeitando
// "não rastrear". Só é injetado quando NEXT_PUBLIC_ANALYTICS_URL está definida no build.

export function anuncieAnalyticsSnippet(endpoint) {
  if (!/^https:\/\/[a-z0-9.-]+(\/[A-Za-z0-9/_-]*)?$/.test(endpoint ?? "")) return "";
  return `<script>(function(){var u=${JSON.stringify(endpoint)},n=navigator;if(n.globalPrivacyControl===true||n.doNotTrack==="1")return;
function s(e){try{var b=JSON.stringify({events:[e]});if(!(n.sendBeacon&&n.sendBeacon(u,new Blob([b],{type:"text/plain"}))))fetch(u,{method:"POST",body:b,keepalive:true,credentials:"omit",headers:{"content-type":"text/plain"}}).catch(function(){})}catch(x){}}
s({kind:"view",page_type:"anuncie"});
var f=document.getElementById("form-proposta");if(f)f.addEventListener("submit",function(){s({kind:"lead",page_type:"anuncie"})});
document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href]");if(a&&/^https:\\/\\/(wa\\.me|api\\.whatsapp\\.com)\\//.test(a.href))s({kind:"contact_click",page_type:"anuncie",channel:"whatsapp"})},true);
})();</script>`;
}

export function injectBeforeBodyEnd(html, snippet) {
  if (!snippet) return html;
  const index = html.lastIndexOf("</body>");
  if (index < 0) throw new Error("Página sem </body>: não foi possível injetar a medição.");
  return html.slice(0, index) + snippet + "\n" + html.slice(index);
}

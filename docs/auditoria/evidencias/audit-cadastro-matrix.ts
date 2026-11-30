// Auditoria — matriz de pendências cadastrais por registro (somente leitura).
// Fonte: export público (out/app-data/profiles.json) e diretório estático, que em 29/11/2026
// eram idênticos, campo a campo, à projeção publicada no Supabase (hash por campo).
// Uso: npm run build:pages && node --import tsx docs/auditoria/evidencias/audit-cadastro-matrix.ts docs/auditoria/matriz-cadastral.csv
import { readFileSync, writeFileSync } from "node:fs";
import { publishedOrganizations } from "../../../lib/public-directory";
import { featuredProfessionalSlugs } from "../../../lib/featured-professionals";

type Json = Record<string, unknown>;
type Finding = { tipo: "ausente" | "invalido" | "possivel_duplicidade" | "legitimo"; campo: string; detalhe: string };

const out = process.argv[2] ?? "docs/auditoria/matriz-cadastral.csv";
const profiles = Object.values(JSON.parse(readFileSync("out/app-data/profiles.json", "utf8")).profiles) as Json[];
const episodes = JSON.parse(readFileSync("out/app-data/podcasts.json", "utf8")).episodes as Json[];
const guests = new Set(episodes.flatMap((e) => (e.professionalSlugs as string[] | undefined) ?? []));
const digits = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const phoneOk = (v: unknown) => { const d = digits(v).replace(/^55/, ""); return d.length === 10 || d.length === 11; };
const REG = /^(CRM|CRO|CRP|CREFITO|CRN|CRFa|COREN|CRF|CREFONO|CRBM|CRTO|RQE|CREF)\b/i;
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^(dr|dra)\.?\s+/, "").replace(/\s+/g, " ").trim();

const rows: string[][] = [["tipo_registro", "slug", "nome", "prioridade", "criterio_prioridade", "achado", "campo", "detalhe"]];
const push = (kind: string, slug: string, name: string, prio: string, why: string, f: Finding[]) => {
  for (const x of f) rows.push([kind, slug, name, prio, why, x.tipo, x.campo, x.detalhe]);
};

// Possíveis duplicidades de profissionais: mesmo nome normalizado ou mesmo primeiro+último nome.
const byKey = new Map<string, string[]>();
for (const p of profiles) {
  const n = norm(String(p.name)).split(" ");
  const key = n[0] + " " + n[n.length - 1];
  byKey.set(key, [...(byKey.get(key) ?? []), String(p.slug)]);
}

for (const p of profiles) {
  const slug = String(p.slug); const f: Finding[] = [];
  const featured = featuredProfessionalSlugs.has(slug); const guest = guests.has(slug);
  const phone = p.primaryPhone; const whats = p.primaryWhats;
  if (!phone && !whats) f.push({ tipo: "ausente", campo: "contato", detalhe: "sem telefone e sem WhatsApp" });
  else if (phone && !phoneOk(phone)) f.push({ tipo: "invalido", campo: "telefone", detalhe: "não tem 10 ou 11 dígitos" });
  const unregulated = /psican/i.test(`${p.profession ?? ""} ${p.specialty ?? ""}`) && !/psic[oó]log/i.test(`${p.profession ?? ""}`);
  if (!p.registration && unregulated) f.push({ tipo: "legitimo", campo: "registro", detalhe: "psicanálise não tem conselho profissional próprio" });
  else if (!p.registration) f.push({ tipo: "ausente", campo: "registro", detalhe: "sem registro no conselho" });
  else if (!REG.test(String(p.registration))) f.push({ tipo: "invalido", campo: "registro", detalhe: "fora do padrão CONSELHO-UF número" });
  const locs = (p.locations as Json[] | undefined) ?? [];
  if (!locs.length) f.push({ tipo: "ausente", campo: "local", detalhe: "sem local de atendimento" });
  else if (locs.some((l) => !l.address)) f.push({ tipo: "ausente", campo: "endereco", detalhe: `${locs.filter((l) => !l.address).length} local(is) sem endereço` });
  if (!p.hasRealPhoto) f.push({ tipo: "ausente", campo: "foto", detalhe: "usa iniciais (foto só com autorização)" });
  if (String(p.summary ?? "").length < 40) f.push({ tipo: "ausente", campo: "resumo", detalhe: "resumo com menos de 40 caracteres" });
  if (!p.verified) f.push({ tipo: "ausente", campo: "verificacao", detalhe: "perfil não verificado" });
  if (phone && !whats) f.push({ tipo: "legitimo", campo: "whatsapp", detalhe: "atende só por telefone (não é erro)" });
  const n = norm(String(p.name)).split(" "); const twins = (byKey.get(n[0] + " " + n[n.length - 1]) ?? []).filter((s) => s !== slug);
  if (twins.length) f.push({ tipo: "possivel_duplicidade", campo: "nome", detalhe: `mesmo primeiro e último nome que ${twins.join(", ")} — conferir` });
  const contactGap = f.some((x) => x.tipo !== "legitimo" && ["contato", "registro", "local"].includes(x.campo));
  const prio = (featured || guest) && contactGap ? "P1" : contactGap ? "P2" : f.some((x) => x.tipo === "possivel_duplicidade" || x.tipo === "invalido") ? "P2" : "P3";
  const why = [featured && "destaque", guest && "convidado de podcast", contactGap && "falta contato/registro/local"].filter(Boolean).join("; ") || "complemento";
  push("profissional", slug, String(p.name), prio, why, f);
}

const orgs = (await publishedOrganizations()) as unknown as Json[];
const phoneGroups = new Map<string, string[]>();
for (const o of orgs) { const d = digits(o.phone); if (d) phoneGroups.set(d, [...(phoneGroups.get(d) ?? []), String(o.slug)]); }
const PUBLIC = /^(ubs|psf|caps|ceo|central-municipal|farmacia-municipal|secretaria|servico-municipal)/;
for (const o of orgs) {
  const slug = String(o.slug); const f: Finding[] = []; const isPublic = PUBLIC.test(slug);
  if (!o.phone && !o.whatsapp) f.push({ tipo: "ausente", campo: "contato", detalhe: "sem telefone e sem WhatsApp" });
  else if (o.phone && !phoneOk(o.phone)) f.push({ tipo: "invalido", campo: "telefone", detalhe: "não tem 10 ou 11 dígitos" });
  if (!o.address || !/\d/.test(String(o.address))) f.push({ tipo: "ausente", campo: "endereco", detalhe: "endereço sem número" });
  if (!o.hours) f.push({ tipo: "ausente", campo: "horario", detalhe: "sem horário" });
  const logo = String(o.logoUrl ?? "");
  if (!logo || logo.includes("placeholder")) f.push({ tipo: isPublic ? "legitimo" : "ausente", campo: "logotipo", detalhe: isPublic ? "unidade pública sem logotipo próprio" : "logotipo genérico" });
  if (!o.website) f.push({ tipo: isPublic ? "legitimo" : "ausente", campo: "site", detalhe: isPublic ? "unidade pública sem site próprio" : "sem site" });
  const same = (phoneGroups.get(digits(o.phone)) ?? []).filter((s) => s !== slug);
  if (same.length) f.push({ tipo: isPublic ? "legitimo" : "possivel_duplicidade", campo: "telefone", detalhe: `${isPublic ? "provável central compartilhada" : "mesmo telefone"} com ${same.join(", ")} — confirmar` });
  const gap = f.some((x) => x.tipo === "ausente" && ["contato", "endereco"].includes(x.campo));
  const prio = o.featured && gap ? "P1" : gap ? "P2" : f.some((x) => x.tipo === "possivel_duplicidade") ? "P2" : "P3";
  push("estabelecimento", slug, String(o.name), prio, [o.featured && "destaque", gap && "falta contato/endereço"].filter(Boolean).join("; ") || "complemento", f);
}

const csv = rows.map((r) => r.map((c) => (/[",\n;]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n") + "\n";
writeFileSync(out, csv);
const count = (pred: (r: string[]) => boolean) => rows.slice(1).filter(pred).length;
console.log(JSON.stringify({
  linhas: rows.length - 1,
  registros_com_achado: new Set(rows.slice(1).map((r) => r[0] + r[1])).size,
  por_tipo: Object.fromEntries(["ausente", "invalido", "possivel_duplicidade", "legitimo"].map((t) => [t, count((r) => r[5] === t)])),
  registros_por_prioridade: Object.fromEntries(["P1", "P2", "P3"].map((p) => [p, new Set(rows.slice(1).filter((r) => r[3] === p).map((r) => r[0] + r[1])).size])),
  duplicidades: rows.slice(1).filter((r) => r[5] === "possivel_duplicidade").map((r) => r[1] + " ~ " + r[7]),
}, null, 1));

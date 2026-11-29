// Teste ponta a ponta do painel (etapa 9) no navegador, contra o Supabase real e o
// site exportado servido localmente. Usa contas isoladas e2e9-*@teste.invalid
// (criadas e removidas pelo procedimento de testes) e dados com prefixo "QA".
//   E2E_PASSWORD=... E2E_BASE=http://localhost:4321 node tests/e2e/admin-e2e.mjs
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.env.E2E_BASE ?? "http://localhost:4321";
const PASSWORD = process.env.E2E_PASSWORD;
const SUPABASE_URL = "https://mzhoocsabzcfrcyuhjoa.supabase.co";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!KEY) throw new Error("Defina NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (chave pública do Supabase).");
const SHOTS = process.env.E2E_SHOTS ?? "";
if (!PASSWORD) throw new Error("Defina E2E_PASSWORD.");
const RUN = Date.now().toString(36);
const PRO = `QA Teste Painel ${RUN}`;
const PRO_SLUG = `qa-teste-painel-${RUN}`;

let failures = 0;
let total = 0;
const check = (name, ok, detail = "") => {
  total++;
  if (!ok) failures++;
  console.log(`${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
};
async function api(who) {
  const sb = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false } });
  const { error } = await sb.auth.signInWithPassword({ email: `e2e9-${who}@teste.invalid`, password: PASSWORD });
  if (error) throw error;
  return sb;
}

const browser = await chromium.launch();
const consoleErrors = [];

async function session(who, viewport = { width: 1366, height: 900 }) {
  const context = await browser.newContext({ viewport, acceptDownloads: true });
  const page = await context.newPage();
  page.on("console", (message) => {
    if (message.type() === "error" && !/favicon|Failed to load resource: the server responded with a status of 4\d\d/.test(message.text())) consoleErrors.push(`${who}: ${message.text()}`);
  });
  page.on("pageerror", (error) => consoleErrors.push(`${who}: ${error.message}`));
  await page.goto(`${BASE}/login/?next=%2Fadmin%2F`);
  await page.getByLabel("E-mail").fill(`e2e9-${who}@teste.invalid`);
  await page.getByLabel("Senha", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/admin\/$/, { timeout: 20000 });
  await page.locator(".ga-page-head h1").waitFor({ timeout: 20000 });
  return { context, page };
}
const toastText = async (page) => {
  await page.locator(".ga-toast").last().waitFor({ timeout: 15000 });
  return page.locator(".ga-toast").last().innerText();
};
const nav = (page) => page.locator(".ga-nav").innerText();

// ------------------------------------------------------------------ superadmin
const superadmin = await session("super");
{
  const { page } = superadmin;
  const stats = await page.locator(".ga-stats").innerText();
  check("dashboard mostra indicadores reais", /Profissionais\s*15\d/.test(stats) && /Estabelecimentos\s*6\d/.test(stats), stats.replace(/\s+/g, " ").slice(0, 120));
  check("dashboard: atividade recente e pendências", (await page.getByText("Atividade recente").count()) > 0 && (await page.getByText("Solicitações aguardando análise").count()) > 0);
  const menu = await nav(page);
  check("superadmin vê todos os grupos do menu", ["Diretório", "Conteúdo", "Utilidade pública", "Comercial", "Atendimento", "Configurações", "Auditoria"].every((item) => menu.includes(item)));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dashboard-desktop.png` });

  // busca global
  await page.getByRole("combobox", { name: "Buscar no painel" }).fill("Larissa");
  await page.locator(".ga-search-results a").first().waitFor({ timeout: 10000 });
  check("busca global encontra cadastro", (await page.locator(".ga-search-results").innerText()).includes("Larissa"));
  await page.keyboard.press("Escape");

  // lista com filtros, ordenação e paginação
  await page.goto(`${BASE}/admin/profissionais/`);
  await page.getByText("1–25 de 150").waitFor({ timeout: 15000 });
  check("lista de profissionais paginada (25 por página)", (await page.locator(".ga-table tbody tr").count()) === 25, await page.locator(".ga-pagination").innerText());
  await page.getByLabel("Especialidade").selectOption({ index: 1 });
  await page.waitForTimeout(1500);
  const filtered = await page.locator(".ga-pagination").innerText();
  check("filtro por especialidade aplicado", !/de 150$/.test(filtered.trim()), filtered);
  await page.getByLabel("Especialidade").selectOption("");
  await page.getByRole("button", { name: /^Nome/ }).click();
  await page.waitForTimeout(1200);
  check("ordenação alterna", (await page.locator("th[aria-sort]").first().getAttribute("aria-sort")) === "descending");

  // exportação CSV
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV" }).click();
  const file = await download;
  const csv = await (await file.createReadStream()).toArray().then((chunks) => Buffer.concat(chunks).toString("utf8"));
  check("exportação CSV com cabeçalho e 150 linhas", csv.startsWith("﻿ID;Nome completo") && csv.trim().split("\r\n").length === 151, `${csv.trim().split("\r\n").length - 1} linhas`);

  // cadastro de profissional
  await page.goto(`${BASE}/admin/profissionais/?novo=1`);
  await page.getByLabel("Nome completo").fill(PRO);
  check("slug gerado a partir do nome", (await page.getByLabel("Endereço (slug)").inputValue()) === PRO_SLUG);
  await page.locator("select").filter({ has: page.locator("option", { hasText: "Piumhi" }) }).first().selectOption({ label: "Piumhi" });
  await page.getByLabel("Profissão", { exact: true }).selectOption("Médico");
  await page.getByLabel("Especialidades vinculadas").fill("Cardio");
  await page.locator(".ga-ref-options button").first().click();
  await page.getByLabel("Telefone").fill("(37) 0000-0001");
  await page.getByLabel("Site").fill("exemplo sem protocolo");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  check("validação de URL bloqueia o envio", (await page.getByText("Informe um endereço completo").count()) > 0);
  await page.getByLabel("Site").fill("https://exemplo.com.br");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/profissionais\/\?id=/, { timeout: 15000 });
  const proId = new URL(page.url()).searchParams.get("id");
  await page.getByLabel("Nome completo").waitFor();
  check("profissional criado e reaberto", (await page.getByLabel("Nome completo").inputValue()) === PRO);
  await page.waitForFunction(() => !document.querySelector(".ga-chips li span")?.textContent?.includes("…"), null, { timeout: 15000 });
  check("especialidade vinculada persistida", (await page.locator(".ga-chips li").first().innerText()).toLowerCase().includes("cardio"));

  // fluxo editorial
  for (const [button, label] of [["Enviar para revisão", "Em revisão"], ["Aprovar", "Aprovado"]]) {
    await page.getByRole("button", { name: button }).click();
    const ok = await page.locator(".ga-page-head .ga-badge", { hasText: label }).first().waitFor({ timeout: 15000 }).then(() => true, () => false);
    check(`fluxo: ${button}`, ok);
  }
  // mudança controlada de slug
  await page.getByRole("button", { name: "Alterar endereço" }).click();
  await page.getByRole("button", { name: "Quero alterar" }).click();
  await page.getByLabel("Endereço (slug)").fill(`${PRO_SLUG}-b`);
  await page.getByLabel("Biografia / resumo").fill("Cadastro de teste automatizado.");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  check("alterações salvas", await page.getByText("Alterações salvas no banco de dados.").first().waitFor({ timeout: 15000 }).then(() => true, () => false));
  await page.waitForTimeout(1500);
  await page.getByRole("tab", { name: "Histórico" }).click();
  await page.getByText("Endereços anteriores").waitFor({ timeout: 10000 });
  check("histórico mostra slug anterior e alterações", (await page.locator(".ga-history").innerText()).includes(`/${PRO_SLUG} → /${PRO_SLUG}-b`));
  await page.getByRole("tab", { name: "Dados" }).click();
  await page.getByRole("button", { name: "Arquivar" }).click();
  await page.getByRole("button", { name: "Confirmar" }).click();
  check("arquivamento (sem exclusão)", await page.locator(".ga-page-head .ga-badge", { hasText: "Arquivado" }).first().waitFor({ timeout: 15000 }).then(() => true, () => false));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/editor-profissional.png`, fullPage: true });

  const db = await api("super");
  const { data: pro } = await db.from("professionals").select("slug, editorial_status, published, phone, website, public_profile, updated_by, professional_specialties(specialty_id)").eq("id", proId).single();
  check("vínculo de especialidade no banco", (pro?.professional_specialties ?? []).length === 1);
  check("persistência no banco + JSON sincronizado + não publicado", pro.slug === `${PRO_SLUG}-b` && pro.editorial_status === "archived" && pro.published === false
    && pro.public_profile.profession === "Médico" && pro.public_profile.primaryPhone === "(37) 0000-0001" && pro.public_profile.summary === "Cadastro de teste automatizado.");

  // biblioteca de mídia: envio, duplicata
  await page.goto(`${BASE}/admin/midia/`);
  await page.getByLabel("Tipo de cadastro").selectOption("professional");
  await page.getByLabel("Slug do cadastro").fill(`${PRO_SLUG}-b`);
  await page.locator(".ga-field", { has: page.locator("span", { hasText: /^Uso$/ }) }).locator("select").selectOption("photo");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR42mNk+M9Qz8DAwMDIwMAAAA1+AQEBYv/0AAAAAElFTkSuQmCC", "base64");
  await page.locator(".ga-file-button input[type=file]").setInputFiles({ name: "qa.png", mimeType: "image/png", buffer: png });
  check("upload de imagem registrado", await page.getByText("Arquivo enviado.").first().waitFor({ timeout: 20000 }).then(() => true, () => false));
  await page.waitForTimeout(1500);
  await page.locator(".ga-file-button input[type=file]").setInputFiles({ name: "qa-copia.png", mimeType: "image/png", buffer: png });
  check("duplicata detectada pelo SHA-256", await page.getByText(/já existe na biblioteca/).first().waitFor({ timeout: 20000 }).then(() => true, () => false));
  const { data: assets } = await db.from("media_assets").select("id, bucket, object_path, width, height, sha256").eq("entity_slug", `${PRO_SLUG}-b`);
  check("media_assets com dimensões e hash", assets?.length === 1 && assets[0].width === 2 && /^[0-9a-f]{64}$/.test(assets[0].sha256));
  globalThis.qaAssets = assets ?? [];

  // auditoria, usuários, permissões, configurações
  await page.goto(`${BASE}/admin/auditoria/`);
  await page.locator(".ga-table tbody tr").first().waitFor({ timeout: 15000 });
  check("auditoria lista registros", (await page.locator(".ga-table tbody tr").count()) > 5);
  await page.goto(`${BASE}/admin/usuarios/`);
  await page.getByText("e2e9-editor@teste.invalid").first().waitFor({ timeout: 15000 });
  check("usuários listados com papéis", (await page.locator(".ga-grid-2").innerText()).includes("Editor"));
  await page.goto(`${BASE}/admin/permissoes/`);
  await page.locator(".is-matrix").waitFor();
  check("matriz de permissões", (await page.locator(".is-matrix tbody tr").count()) === 25);
  await page.goto(`${BASE}/admin/qualidade/`);
  await page.getByText("Profissionais sem foto").first().waitFor();
  check("qualidade dos dados", (await page.locator(".ga-stats").innerText()).includes("Possíveis duplicatas"));
  await page.goto(`${BASE}/admin/indicadores/`);
  await page.getByText("Profissionais por cidade").waitFor();
  check("relatórios operacionais", (await page.locator("main").innerText()).includes("Estabelecimentos por categoria"));
  await page.goto(`${BASE}/admin/plantoes/`);
  await page.locator(".ga-calendar").waitFor();
  check("calendário de plantões", (await page.locator(".ga-cal-day").count()) === 42);
  await page.goto(`${BASE}/admin/destaques/`);
  await page.getByText("Destaques atuais").waitFor();
  await page.locator(".ga-table tbody tr").first().waitFor({ timeout: 15000 });
  const highlights = await page.locator(".ga-table").innerText();
  check("destaques: Drogaria Americana comercial e editoriais separados", /Drogaria Americana[\s\S]*Comercial/.test(highlights) && highlights.includes("Editorial"));
  await page.goto(`${BASE}/admin/revistas/`);
  await page.locator(".ga-table tbody tr").first().waitFor();
  check("revistas listadas (11)", (await page.locator(".ga-pagination").innerText()).includes("de 11"));
  await page.goto(`${BASE}/admin/podcasts/`);
  await page.locator(".ga-table tbody tr").first().waitFor();
  check("podcasts listados (27)", (await page.locator(".ga-pagination").innerText()).includes("de 25") || (await page.locator(".ga-pagination").innerText()).includes("de 27"));
}

// ------------------------------------------------------------------ admin
const admin = await session("admin");
{
  const { page } = admin;
  const menu = await nav(page);
  check("admin não vê Auditoria nem Anunciantes", !menu.includes("Auditoria") && !menu.includes("Anunciantes") && menu.includes("Profissionais"));
  await page.goto(`${BASE}/admin/auditoria/`);
  await page.getByText("Sem permissão para este módulo").waitFor();
  check("admin bloqueado na auditoria", true);
  await page.goto(`${BASE}/admin/solicitacoes/?tipo=inclusion`);
  await page.getByRole("button", { name: "QA Solicitação de Inclusão" }).click();
  await page.getByLabel("Nova situação").selectOption("in_review");
  await page.getByLabel(/Observação/).fill("Em análise pelo teste automatizado.");
  await page.getByRole("button", { name: "Registrar análise" }).click();
  check("solicitação analisada (sem publicar)", await page.getByText(/Nenhum dado foi publicado/).first().waitFor({ timeout: 15000 }).then(() => true, () => false));
  const db = await api("admin");
  const { data: request } = await db.from("inclusion_requests").select("status, review_note, reviewed_by").eq("payload->>name", "QA Solicitação de Inclusão").single();
  check("estado e observação persistidos", request?.status === "in_review" && request.review_note?.includes("teste automatizado") && Boolean(request.reviewed_by));

  // estabelecimento
  await page.goto(`${BASE}/admin/estabelecimentos/?novo=1`);
  await page.getByLabel("Nome", { exact: true }).fill(`QA Clínica Teste ${RUN}`);
  await page.getByLabel("Categoria", { exact: true }).fill("Clínica multiprofissional");
  await page.locator("select").filter({ has: page.locator("option", { hasText: "Piumhi" }) }).first().selectOption({ label: "Piumhi" });
  await page.getByLabel("Horários").fill("Seg a sex, 8h às 18h");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/estabelecimentos\/\?id=/, { timeout: 15000 });
  const { data: org } = await db.from("organizations").select("name, hours, editorial_status, public_record").eq("slug", `qa-clinica-teste-${RUN}`).single();
  check("estabelecimento criado como rascunho com JSON coerente", org?.editorial_status === "draft" && org.public_record?.hours === "Seg a sex, 8h às 18h");
}

// ------------------------------------------------------------------ editor
const editor = await session("editor");
{
  const { page } = editor;
  const menu = await nav(page);
  check("editor vê Conteúdo e não vê Usuários/Comercial", menu.includes("Matérias") && !menu.includes("Usuários") && !menu.includes("Anunciantes"));
  await page.goto(`${BASE}/admin/profissionais/`);
  await page.locator(".ga-table tbody tr").first().waitFor({ timeout: 15000 });
  check("editor consulta o diretório sem poder criar", (await page.getByRole("link", { name: /Novo profissional/ }).count()) === 0);
  const editorDb = await api("editor");
  const { error: editorWrite, data: editorRows } = await editorDb.from("professionals").update({ bio: "x" }).eq("slug", "dra-larissa-vaz-ginecologia-piumhi").select("id");
  check("API: editor não altera o diretório", Boolean(editorWrite) || (editorRows ?? []).length === 0);
  await page.goto(`${BASE}/admin/usuarios/`);
  await page.getByText("Sem permissão para este módulo").waitFor();
  check("editor bloqueado em usuários", true);
  await page.goto(`${BASE}/admin/materias/?novo=1`);
  await page.getByLabel("Título", { exact: true }).fill(`QA Matéria Teste ${RUN}`);
  await page.locator(".ga-rte-area").click();
  await page.keyboard.type("Primeiro parágrafo da matéria de teste.");
  // Colagem real (evento paste com HTML perigoso na área de transferência): passa pelo sanitizador.
  await page.evaluate(() => {
    const area = document.querySelector(".ga-rte-area");
    area.focus();
    const data = new DataTransfer();
    data.setData("text/html", "<p>Seguro <strong>forte</strong></p><img src=x onerror=\"window.__xss=1\"><script>window.__xss=2</script><a href=\"javascript:alert(1)\">x</a><svg onload=\"window.__xss=3\"></svg>");
    data.setData("text/plain", "Seguro forte");
    area.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/materias\/\?id=/, { timeout: 15000 });
  check("editor não tem botões de aprovar/publicar", (await page.getByRole("button", { name: "Aprovar" }).count()) === 0 && (await page.getByRole("button", { name: /pronto para o portal/ }).count()) === 0);
  const db = await api("editor");
  const { data: article } = await db.from("articles").select("id, body_html, body, editorial_status").eq("slug", `qa-materia-teste-${RUN}`).single();
  check("colagem com HTML perigoso não executa script", (await page.evaluate(() => window.__xss)) === undefined);
  await page.reload();
  await page.locator(".ga-rte-area").waitFor({ timeout: 15000 });
  await page.waitForTimeout(1000);
  check("corpo salvo sanitizado (sem XSS)", Boolean(article?.body_html?.includes("<strong>forte</strong>")) && !/onerror|<script|javascript:/i.test(article.body_html) && article.body.includes("Primeiro parágrafo"), article?.body_html);
  check("conteúdo salvo reaberto no editor não executa script", (await page.evaluate(() => window.__xss)) === undefined);
  const { error: publishError } = await db.from("articles").update({ editorial_status: "published" }).eq("id", article.id);
  check("API: editor não publica direto", Boolean(publishError));
  const { error: xssError } = await db.from("articles").update({ body_html: "<img src=x onerror=alert(1)>" }).eq("id", article.id);
  check("API: banco recusa HTML perigoso", Boolean(xssError));

  await page.goto(`${BASE}/admin/podcasts/?novo=1`);
  await page.getByLabel("Título", { exact: true }).fill("QA Podcast Teste");
  await page.getByLabel("Link do YouTube").fill("https://vimeo.com/123");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  check("podcast valida link do YouTube", (await page.getByText("Informe um link do YouTube").count()) > 0);
}

// ------------------------------------------------------------------ comercial
const commercial = await session("comercial");
{
  const { page } = commercial;
  await page.goto(`${BASE}/admin/planos/?novo=1`);
  await page.getByLabel("Nome do plano").fill(`QA Plano ${RUN}`);
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/planos\/\?id=/, { timeout: 15000 });
  await page.goto(`${BASE}/admin/anunciantes/?novo=1`);
  await page.getByLabel("Nome", { exact: true }).fill(`QA Anunciante ${RUN}`);
  await page.locator("main").getByLabel("E-mail").fill("contato@teste.invalid");
  await page.getByLabel("Plano contratado").selectOption({ label: `QA Plano ${RUN}` });
  await page.locator("main").getByLabel("Início", { exact: true }).fill("2026-12-01");
  await page.locator("main").getByLabel("Término", { exact: true }).fill("2026-11-01");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  check("período inválido recusado", (await toastText(page)).length > 0 && !page.url().includes("?id="));
  await page.locator("main").getByLabel("Término", { exact: true }).fill("2027-11-30");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/anunciantes\/\?id=/, { timeout: 15000 });
  const db = await api("comercial");
  const { data: advertiser } = await db.from("advertisers").select("name, active, plan_id, ends_on").eq("name", `QA Anunciante ${RUN}`).single();
  check("anunciante criado inativo com plano", advertiser?.active === false && Boolean(advertiser.plan_id) && advertiser.ends_on === "2027-11-30");
  const menu = await nav(page);
  check("comercial não vê Diretório nem Usuários", !menu.includes("Profissionais") && !menu.includes("Usuários") && menu.includes("Anunciantes"));
  check("comercial vê Financeiro, Contratos e Espaços", menu.includes("Financeiro") && menu.includes("Contratos") && menu.includes("Espaços publicitários"));

  // Plano com preços e benefício configurado individualmente
  const { data: plan } = await db.from("commercial_plans").select("id, status, active").eq("name", `QA Plano ${RUN}`).single();
  check("plano novo nasce como rascunho", plan?.status === "draft" && plan.active === false);
  await page.goto(`${BASE}/admin/planos/?id=${plan.id}`);
  await page.getByLabel("Preço mensal (R$)").fill("59.9");
  await page.getByLabel("Preço anual (R$)").fill("599");
  await page.getByRole("button", { name: "Salvar alterações" }).click();
  await toastText(page);
  await page.getByRole("link", { name: "Adicionar benefício" }).click();
  await page.waitForURL(/beneficios\/\?novo=1&plan_id=/);
  await page.getByLabel("Benefício", { exact: true }).fill("QA Fotos na galeria");
  await page.getByLabel("Quantidade").fill("10");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/beneficios\/\?id=/, { timeout: 15000 });
  const { data: benefit } = await db.from("plan_benefits").select("plan_id, quantity").eq("label", "QA Fotos na galeria").eq("plan_id", plan.id).single();
  const { data: priced } = await db.from("commercial_plans").select("price_monthly, price_yearly").eq("id", plan.id).single();
  check("preços mensal/anual e benefício salvos", Number(priced?.price_monthly) === 59.9 && Number(priced?.price_yearly) === 599 && benefit?.quantity === 10);

  // Contrato a partir do anunciante, pagamento manual e indicadores
  const { data: adv } = await db.from("advertisers").select("id").eq("name", `QA Anunciante ${RUN}`).single();
  await page.goto(`${BASE}/admin/anunciantes/?id=${adv.id}`);
  await page.getByRole("link", { name: "Novo contrato" }).click();
  await page.waitForURL(/contratos\/\?novo=1&advertiser_id=/);
  const past = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
  await page.getByLabel("Plano", { exact: true }).selectOption({ label: `QA Plano ${RUN}` });
  await page.locator(`option[value="${adv.id}"]`).first().waitFor({ state: "attached" });
  check("contrato pré-preenche o anunciante", (await page.getByLabel("Anunciante", { exact: true }).inputValue()) === adv.id);
  await page.getByLabel("Situação", { exact: true }).selectOption("active");
  await page.getByLabel("Valor acordado por ciclo (R$)").fill("100");
  await page.locator("main").getByLabel("Início", { exact: true }).fill(past);
  await page.locator("main").getByLabel("Término", { exact: true }).fill(new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10));
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/contratos\/\?id=/, { timeout: 15000 });
  await page.getByRole("link", { name: "Lançar pagamento" }).click();
  await page.waitForURL(/pagamentos\/\?novo=1/);
  check("pagamento pré-preenche valor e vencimento", (await page.getByLabel("Valor (R$)").inputValue()) === "100" && (await page.getByLabel("Vencimento").inputValue()) === past);
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/pagamentos\/\?id=/, { timeout: 15000 });
  await page.goto(`${BASE}/admin/financeiro/`);
  await page.getByText("Receita recorrente mensal (MRR)").waitFor();
  const finance = await page.locator("main").innerText();
  check("financeiro mostra MRR, ARR e inadimplência", /R\$\s?100,00/.test(finance) && /R\$\s?1\.200,00/.test(finance) && finance.includes(`QA Anunciante ${RUN}`));

  // Espaço publicitário com capacidade 1: segunda reserva no mesmo período é recusada
  await page.goto(`${BASE}/admin/espacos/?novo=1`);
  await page.getByLabel("Nome", { exact: true }).fill(`QA Banner ${RUN}`);
  await page.getByLabel("Canal").selectOption("portal_banner");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await page.waitForURL(/espacos\/\?id=/, { timeout: 15000 });
  const { data: slot } = await db.from("ad_inventory").select("id").eq("name", `QA Banner ${RUN}`).single();
  for (const [index, expectOk] of [[1, true], [2, false]]) {
    await page.goto(`${BASE}/admin/veiculacoes/?novo=1&inventory_id=${slot.id}&advertiser_id=${adv.id}`);
    await page.locator("main").getByLabel("Início", { exact: true }).fill("2027-03-01");
    await page.locator("main").getByLabel("Término", { exact: true }).fill("2027-03-31");
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    if (expectOk) await page.waitForURL(/veiculacoes\/\?id=/, { timeout: 15000 });
    else check(`reserva ${index} além da capacidade recusada`, (await toastText(page)).includes("Sem espaço disponível") && !page.url().includes("?id="));
  }
}

// ------------------------------------------------------------------ celular
{
  const mobile = await session("super", { width: 390, height: 844 });
  const { page } = mobile;
  check("celular: menu recolhido por padrão", !(await page.locator(".ga-sidebar").evaluate((el) => el.classList.contains("is-open"))));
  await page.getByRole("button", { name: "Abrir menu" }).click();
  check("celular: menu abre", await page.locator(".ga-sidebar").evaluate((el) => el.classList.contains("is-open")));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/menu-mobile.png` });
  await page.getByRole("button", { name: "Fechar menu" }).first().click();
  await page.waitForTimeout(400);
  check("celular: navegação do portal oculta no painel", (await page.locator("nav.app-bottom-nav").evaluate((el) => getComputedStyle(el).display)) === "none");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("celular: sem rolagem horizontal", overflow <= 1, `${overflow}px`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/dashboard-mobile.png`, fullPage: true });
  await page.goto(`${BASE}/admin/profissionais/`);
  await page.locator(".ga-table tbody tr").first().waitFor();
  const overflowList = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("celular: lista sem rolagem horizontal", overflowList <= 1, `${overflowList}px`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/lista-mobile.png` });
  await mobile.context.close();
}

// ------------------------------------------------------------------ acesso sem login
{
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${BASE}/admin/profissionais/`);
  await page.waitForURL(/\/login\/\?next=/, { timeout: 15000 });
  check("sem login: painel redireciona ao login", true);
  const anon = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false } });
  const { error: dashError } = await anon.rpc("admin_dashboard");
  const { data: plans } = await anon.from("commercial_plans").select("id");
  const { data: slugs } = await anon.from("slug_history").select("id");
  check("sem login: RPCs e tabelas do painel bloqueadas", Boolean(dashError) && !(plans ?? []).length && !(slugs ?? []).length);
  await context.close();
}

// limpeza dos arquivos enviados pelo teste (os registros saem pelo SQL de limpeza)
{
  const db = await api("super");
  for (const asset of globalThis.qaAssets ?? []) await db.storage.from(asset.bucket).remove([asset.object_path]);
}

check("sem erros no console do navegador", consoleErrors.length === 0, consoleErrors.slice(0, 5).join(" | "));
await browser.close();
console.log(`\n${total - failures}/${total} verificações aprovadas`);
if (failures) process.exit(1);

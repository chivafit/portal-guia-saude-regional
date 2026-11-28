// Teste ponta a ponta da etapa 8 contra o Supabase real, usando contas de teste
// isoladas (@teste.invalid) criadas e removidas pelo procedimento documentado em
// docs/auth/etapa8-autenticacao.md. A senha vem de E2E_PASSWORD (nunca versionada).
// Não altera conteúdo publicado: as escritas são em tabelas de solicitações e no
// bucket privado de envios, e são removidas no fim.
//   E2E_PASSWORD=... node --import tsx tests/e2e/auth-e2e.ts
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "../../lib/supabase/config";

const PASSWORD = process.env.E2E_PASSWORD ?? "";
if (!PASSWORD) throw new Error("Defina E2E_PASSWORD.");
const EMAIL = (who: string) => `e2e-${who}@teste.invalid`;
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64"));

let failures = 0;
let total = 0;
function check(name: string, ok: boolean, detail = "") {
  total++;
  if (!ok) failures++;
  console.log(`${ok ? "✔" : "✘"} ${name}${detail ? ` — ${detail}` : ""}`);
}
const client = () => createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function login(who: string) {
  const sb = client();
  const { data, error } = await sb.auth.signInWithPassword({ email: EMAIL(who), password: PASSWORD });
  if (error || !data.session) throw new Error(`login ${who}: ${error?.message}`);
  return { sb, session: data.session, uid: data.user.id };
}
async function access(sb: SupabaseClient) {
  const { data } = await sb.rpc("my_access");
  return data as { roles: { role: string }[]; permissions: string[]; professionals: { id: string }[]; status: string } | null;
}
async function invite(token: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-invite`, {
    method: "POST", headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

// ---------- Visitante (sem login) ----------
const anon = client();
{
  const { error } = await anon.rpc("my_access");
  check("anônimo não executa my_access", !!error, error?.code);
  for (const table of ["user_profiles", "user_roles", "audit_logs", "user_invitations", "profile_update_requests", "privacy_requests", "professional_memberships"]) {
    const { data, error: e } = await anon.from(table).select("*").limit(1);
    check(`anônimo não lê ${table}`, !!e || (data ?? []).length === 0, e?.code ?? `${data?.length} linhas`);
  }
  const { data: pros } = await anon.from("professionals").select("published").limit(1000);
  check("anônimo vê só profissionais publicados", (pros ?? []).every((p) => p.published === true), `${pros?.length} registros`);
  const { data: orgs } = await anon.from("organizations").select("published").limit(1000);
  check("anônimo vê só estabelecimentos publicados", (orgs ?? []).every((o) => o.published === true), `${orgs?.length} registros`);
  const { data: arts } = await anon.from("articles").select("published").limit(1000);
  check("anônimo vê só matérias publicadas", (arts ?? []).every((a) => a.published === true), `${arts?.length} registros`);
  const { error: insErr } = await anon.from("profile_update_requests").insert({ target_type: "professional", target_id: "00000000-0000-0000-0000-000000000000", changes: {} });
  check("anônimo não cria solicitação", !!insErr, insErr?.code);
  const { error: upErr } = await anon.storage.from("media-submissions").upload(`anon/${Date.now()}.png`, PNG, { contentType: "image/png" });
  check("anônimo não envia arquivo", !!upErr, upErr?.message);
  const r = await invite(SUPABASE_PUBLISHABLE_KEY, { email: EMAIL("x"), role: "editor" });
  check("anônimo não chama admin-invite", r.status === 401, String(r.status));
}

// ---------- Login ----------
{
  const { error } = await client().auth.signInWithPassword({ email: EMAIL("pro"), password: `${PASSWORD}x` });
  check("senha errada é recusada", error?.code === "invalid_credentials", error?.code);
  const { error: e2 } = await client().auth.signInWithPassword({ email: EMAIL("naoexiste"), password: PASSWORD });
  check("conta inexistente responde igual (sem revelar)", e2?.code === "invalid_credentials", e2?.code);
}

const admin = await login("admin");
const editor = await login("editor");
const commercial = await login("comercial");
const pro = await login("pro");
const none = await login("semperfil");

{
  const a = await access(admin.sb);
  check("admin: perfil e permissões", !!a?.roles.some((r) => r.role === "admin") && a.permissions.includes("users.invite") && !a.permissions.includes("users.manage_admins"));
  const e = await access(editor.sb);
  check("editor: content.manage sem content.publish", !!e?.permissions.includes("content.manage") && !e.permissions.includes("content.publish"));
  const c = await access(commercial.sb);
  check("comercial: commercial.manage sem directory.manage", !!c?.permissions.includes("commercial.manage") && !c.permissions.includes("directory.manage"));
  const p = await access(pro.sb);
  check("profissional: vínculo e permissões próprias", p?.professionals.length === 1 && p.permissions.includes("requests.create") && !p.permissions.some((x) => x.startsWith("users.")));
  const n = await access(none.sb);
  check("conta sem perfil: nenhuma permissão", n?.permissions.length === 0 && n.roles.length === 0);
}

// ---------- Escalada de privilégio ----------
{
  await pro.sb.auth.updateUser({ data: { guia_role: "admin", role: "superadmin" } });
  const p = await access(pro.sb);
  check("user_metadata adulterado não concede acesso", !p?.permissions.some((x) => x.startsWith("users.") || x === "directory.manage"));
  const { error } = await pro.sb.from("user_roles").insert({ user_id: pro.uid, role_key: "superadmin" });
  check("profissional não se autoatribui perfil", !!error, error?.code);
  const { error: e2 } = await editor.sb.rpc("admin_grant_role", { p_user: editor.uid, p_role: "admin", p_city: null, p_reason: "e2e" });
  check("editor não concede perfil", !!e2, e2?.message);
  const { error: e3 } = await admin.sb.rpc("admin_grant_role", { p_user: admin.uid, p_role: "superadmin", p_city: null, p_reason: "e2e" });
  check("admin não se torna superadmin", !!e3, e3?.message);
  const { error: e4 } = await pro.sb.from("user_profiles").update({ status: "active" }).eq("user_id", pro.uid);
  check("conta não altera o próprio status", !!e4, e4?.code);
  const { data: cv } = await admin.sb.rpc("can_invite", { p_role: "superadmin" });
  check("admin não convida superadmin", cv === false);
  const { data: cv2 } = await admin.sb.rpc("can_invite", { p_role: "editor" });
  check("admin pode convidar editor", cv2 === true);
  const r1 = await invite(editor.session.access_token, { email: EMAIL("convite"), role: "editor" });
  check("editor não envia convite (Edge Function)", r1.status === 403, String(r1.status));
  const r2 = await invite(admin.session.access_token, { email: EMAIL("convite"), role: "superadmin" });
  check("admin não convida superadmin (Edge Function)", r2.status === 403, String(r2.status));
  const r3 = await invite(admin.session.access_token, { email: "invalido", role: "editor" });
  check("convite valida e-mail", r3.status === 400, String(r3.status));
}

// ---------- Dados de terceiros ----------
{
  const { data } = await pro.sb.from("user_profiles").select("user_id");
  check("profissional lê só o próprio perfil", (data ?? []).length === 1 && data![0].user_id === pro.uid, `${data?.length}`);
  const { data: logs } = await pro.sb.from("audit_logs").select("id").limit(5);
  check("profissional não lê auditoria", (logs ?? []).length === 0);
  const { data: logsE } = await editor.sb.from("audit_logs").select("id").limit(5);
  check("editor não lê auditoria", (logsE ?? []).length === 0);
  const { data: logsA } = await admin.sb.from("audit_logs").select("id").limit(5);
  check("auditoria completa é exclusiva do superadmin", (logsA ?? []).length === 0, `${logsA?.length}`);
  const { data: roles } = await editor.sb.from("user_roles").select("user_id");
  check("editor vê só os próprios perfis", (roles ?? []).every((r) => r.user_id === editor.uid));
  const { error: delErr, count } = await admin.sb.from("audit_logs").delete({ count: "exact" }).neq("id", 0);
  check("auditoria é imutável", !!delErr || count === 0, delErr?.code ?? `count ${count}`);
}

// ---------- Solicitações e envios privados ----------
const mine = (await access(pro.sb))!.professionals[0].id;
let requestId = "";
{
  const { data, error } = await pro.sb.from("profile_update_requests").insert({ requester_id: pro.uid, target_type: "professional", target_id: mine, changes: { phone: "e2e" } }).select("id").single();
  requestId = data?.id ?? "";
  check("profissional solicita atualização do próprio cadastro", !error && !!requestId, error?.message);
  const { data: other } = await admin.sb.from("professionals").select("id").neq("id", mine).limit(1).single();
  const { error: e2 } = await pro.sb.from("profile_update_requests").insert({ requester_id: pro.uid, target_type: "professional", target_id: other!.id, changes: { phone: "e2e" } });
  check("profissional não solicita para cadastro alheio", !!e2, e2?.code);
  const { data: seen } = await editor.sb.from("profile_update_requests").select("id").eq("id", requestId);
  check("editor não vê solicitações", (seen ?? []).length === 0);
  const { error: rv } = await pro.sb.rpc("review_profile_update_request", { p_request: requestId, p_approve: true, p_note: "e2e" });
  check("profissional não aprova a própria solicitação", !!rv, rv?.message);
}
const path = `${pro.uid}/e2e-${Date.now()}.png`;
{
  const { error } = await pro.sb.storage.from("media-submissions").upload(path, PNG, { contentType: "image/png" });
  check("profissional envia arquivo para a própria área privada", !error, error?.message);
  const { error: e2 } = await pro.sb.storage.from("media-submissions").upload(`${editor.uid}/e2e.png`, PNG, { contentType: "image/png" });
  check("profissional não envia para a pasta de outra conta", !!e2, e2?.message);
  const { error: e3 } = await pro.sb.storage.from("professional-photos").upload(`e2e-${Date.now()}.png`, PNG, { contentType: "image/png" });
  check("profissional não envia para bucket público", !!e3, e3?.message);
  const { data: list } = await editor.sb.storage.from("media-submissions").list(pro.uid);
  check("editor não lista envios do profissional", (list ?? []).length === 0);
  const { error: dl } = await anon.storage.from("media-submissions").download(path);
  check("envio não é público", !!dl);
  const pub = await fetch(`${SUPABASE_URL}/storage/v1/object/public/media-submissions/${path}`);
  check("envio não abre por URL pública", pub.status >= 400, String(pub.status));
}

// ---------- Revogação imediata (sessão já emitida) ----------
{
  const { data: role } = await admin.sb.from("user_roles").select("id").eq("user_id", pro.uid).eq("status", "active").single();
  const { error } = await admin.sb.rpc("admin_revoke_role", { p_user_role_id: role!.id, p_reason: "teste e2e" });
  check("admin revoga perfil profissional", !error, error?.message);
  const p = await access(pro.sb);
  check("revogação vale na sessão já emitida", !!p && !p.permissions.includes("requests.create"), JSON.stringify(p?.permissions));
  const { error: e2 } = await pro.sb.storage.from("media-submissions").upload(`${pro.uid}/e2e-depois.png`, PNG, { contentType: "image/png" });
  check("após revogação não envia arquivo", !!e2, e2?.message);
  const { error: s } = await admin.sb.rpc("admin_set_user_status", { p_user: editor.uid, p_status: "suspended", p_reason: "teste e2e" });
  check("admin suspende conta", !s, s?.message);
  const e = await access(editor.sb);
  check("suspensão vale na sessão já emitida", !!e && e.permissions.length === 0, e?.status);
}

// ---------- Sessão ----------
{
  const { data, error } = await none.sb.auth.refreshSession();
  check("renovação de sessão funciona", !error && !!data.session && data.session.access_token !== none.session.access_token);
  const refresh = data.session!.refresh_token;
  await none.sb.auth.signOut({ scope: "global" });
  const { error: re } = await client().auth.refreshSession({ refresh_token: refresh });
  check("após sair, o token de renovação deixa de valer", !!re, re?.code);
  const { error: ue } = await client().auth.getUser(data.session!.access_token);
  check("após sair, a sessão é encerrada no servidor", !!ue, ue?.code);
}

// Limpeza do que o teste criou (o restante sai junto com as contas de teste).
// O titular não apaga envios já feitos; a remoção é do revisor (admin).
const { data: removed } = await admin.sb.storage.from("media-submissions").remove([path]);
check("revisor remove envio de teste", (removed ?? []).length === 1);
console.log(`\n${total - failures}/${total} verificações aprovadas`);
if (failures) process.exit(1);

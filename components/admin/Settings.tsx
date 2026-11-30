"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Check, Download, FileText, MailPlus, ShieldAlert, Upload, X } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { ROLE_LABELS, downloadText, formatDate, formatDateTime, isEmail, toCsv } from "@/lib/admin/format";
import { BUCKET_RULES, formatBytes, uploadAsset, type MediaAsset } from "@/lib/admin/media";
import { actionLabel } from "./ResourceViews";
import { useAdmin, useOptions } from "./AdminShell";
import { Badge, Button, Card, EmptyState, ErrorState, KeyValue, Modal, PageHeader, Pagination, Skeleton, Tabs, errorMessage, must, useConfirm, useQuery, useToast } from "./ui";

type Row = Record<string, unknown>;

/* ------------------------------------------------------------ usuários */

type AdminUser = {
  user_id: string; email: string; full_name: string | null; status: string; created_at: string; last_sign_in_at: string | null; confirmed: boolean;
  roles: { id: string; role: string; label: string; city_id: string | null }[];
  memberships: Record<"professionals" | "organizations" | "advertisers", { id: string; name: string }[]>;
};

const GRANTABLE = ["editor", "commercial", "professional", "organization", "advertiser", "admin", "superadmin"];

function InviteCard({ onDone }: { onDone: () => void }) {
  const { can } = useAdmin();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [target, setTarget] = useState("");
  const [loading, setLoading] = useState(false);
  const linkKind = role === "professional" ? "professionals" : role === "organization" ? "organizations" : role === "advertiser" ? "advertisers" : "";
  const targets = useOptions(linkKind || undefined, "name");
  const roles = GRANTABLE.filter((item) => !["admin", "superadmin"].includes(item) || can("users.manage_admins"));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isEmail(email.trim())) {
      toast("error", "Informe um e-mail válido.");
      return;
    }
    setLoading(true);
    const body: Record<string, string> = { email: email.trim().toLowerCase(), role };
    if (target && role === "professional") body.professionalId = target;
    if (target && role === "organization") body.organizationId = target;
    if (target && role === "advertiser") body.advertiserId = target;
    const { data, error } = await getSupabase().functions.invoke("admin-invite", { body });
    setLoading(false);
    if (error) {
      let message = "Não foi possível enviar o convite.";
      try {
        const parsed = await (error as { context?: Response }).context?.json();
        if (parsed?.error) message = parsed.error;
      } catch {
        /* mantém a mensagem padrão */
      }
      toast("error", message);
      return;
    }
    toast("success", data?.message ?? "Convite enviado.");
    setEmail("");
    setTarget("");
    onDone();
  }
  return (
    <Card title={<><MailPlus size={18} aria-hidden="true" /> Convidar pessoa</>}>
      <form className="ga-form-grid" onSubmit={submit} noValidate>
        <label className="ga-field"><span>E-mail</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="off" required /></label>
        <label className="ga-field"><span>Perfil de acesso</span>
          <select value={role} onChange={(event) => { setRole(event.target.value); setTarget(""); }}>{roles.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}</select>
        </label>
        {linkKind ? (
          <label className="ga-field"><span>Vincular a (opcional)</span>
            <select value={target} onChange={(event) => setTarget(event.target.value)}>
              <option value="">Sem vínculo agora</option>
              {targets.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        ) : null}
        <div className="ga-field is-wide"><Button type="submit" variant="primary" loading={loading}>Enviar convite</Button>
          <small className="ga-field-help">A pessoa recebe um link de uso único e cria a própria senha. Depende do SMTP configurado no Supabase.</small></div>
      </form>
    </Card>
  );
}

function UserCard({ user, onChanged, selfId }: { user: AdminUser; onChanged: () => void; selfId: string }) {
  const { can } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const [role, setRole] = useState("");
  const [linkKind, setLinkKind] = useState<"" | "professional" | "organization" | "advertiser">("");
  const [linkTarget, setLinkTarget] = useState("");
  const linkOptions = useOptions(linkKind ? `${linkKind}s` : undefined, "name");
  const isSelf = user.user_id === selfId;
  const run = async (promise: PromiseLike<{ error: unknown }>, ok: string) => {
    const { error } = await promise;
    if (error) toast("error", errorMessage(error));
    else { toast("success", ok); onChanged(); }
  };
  const grant = async () => {
    if (!role) return;
    if (["admin", "superadmin"].includes(role) && !(await confirm({ title: "Conceder papel administrativo?", message: `${user.email} passará a ter acesso de ${ROLE_LABELS[role]}.`, tone: "danger", confirmLabel: "Conceder", requireText: "CONCEDER" }))) return;
    await run(getSupabase().rpc("admin_grant_role", { p_user: user.user_id, p_role: role, p_city: null, p_reason: "painel administrativo" }), "Papel concedido.");
    setRole("");
  };
  const revoke = async (id: string, label: string) => {
    if (!(await confirm({ title: "Revogar acesso?", message: `Remover o papel “${label}” de ${user.email}. O efeito é imediato, inclusive em sessões abertas.`, tone: "danger", confirmLabel: "Revogar" }))) return;
    await run(getSupabase().rpc("admin_revoke_role", { p_user_role_id: id, p_reason: "painel administrativo" }), "Acesso revogado.");
  };
  const setStatus = async (status: "active" | "suspended") => {
    if (!(await confirm({ title: status === "suspended" ? "Suspender conta?" : "Reativar conta?", message: status === "suspended" ? "A conta perde todos os acessos imediatamente." : "A conta volta a ter os acessos dos papéis ativos.", tone: status === "suspended" ? "danger" : "primary", confirmLabel: "Confirmar" }))) return;
    await run(getSupabase().rpc("admin_set_user_status", { p_user: user.user_id, p_status: status, p_reason: "painel administrativo" }), status === "suspended" ? "Conta suspensa." : "Conta reativada.");
  };
  const setMembership = async (kind: string, target: string, active: boolean) => {
    await run(getSupabase().rpc("admin_set_membership", { p_kind: kind, p_user: user.user_id, p_target: target, p_active: active }), active ? "Vínculo criado." : "Vínculo removido.");
    setLinkTarget("");
  };
  const roles = GRANTABLE.filter((item) => (!["admin", "superadmin"].includes(item) || can("users.manage_admins")) && !user.roles.some((current) => current.role === item));
  const links = [
    ...user.memberships.professionals.map((item) => ({ ...item, kind: "professional", label: "Profissional" })),
    ...user.memberships.organizations.map((item) => ({ ...item, kind: "organization", label: "Estabelecimento" })),
    ...user.memberships.advertisers.map((item) => ({ ...item, kind: "advertiser", label: "Anunciante" })),
  ];
  return (
    <Card title={user.full_name || user.email} actions={user.status === "active" ? <Badge tone="ok">Ativa</Badge> : <Badge tone="danger">Suspensa</Badge>}>
      <KeyValue items={[
        { label: "E-mail", value: user.email },
        { label: "Criada em", value: formatDate(user.created_at) },
        { label: "Último acesso", value: user.last_sign_in_at ? formatDateTime(user.last_sign_in_at) : "Nunca entrou" },
        { label: "E-mail confirmado", value: user.confirmed ? "Sim" : "Não" },
      ]} />
      <h3 className="ga-subtitle">Papéis</h3>
      <ul className="ga-chips">{user.roles.length ? user.roles.map((item) => (
        <li key={item.id}><span>{item.label}{item.city_id ? " (cidade)" : ""}</span>
          {can("users.manage_roles") && !isSelf ? <button type="button" aria-label={`Revogar ${item.label}`} onClick={() => revoke(item.id, item.label)}><X size={14} aria-hidden="true" /></button> : null}</li>
      )) : <li className="ga-muted">Sem papel (visitante).</li>}</ul>
      {can("users.manage_roles") && !isSelf ? (
        <div className="ga-inline-form">
          <select aria-label="Papel a conceder" value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="">Conceder papel…</option>{roles.map((item) => <option key={item} value={item}>{ROLE_LABELS[item]}</option>)}
          </select>
          <Button size="sm" onClick={grant} disabled={!role}>Conceder</Button>
        </div>
      ) : null}
      <h3 className="ga-subtitle">Vínculos</h3>
      <ul className="ga-chips">{links.length ? links.map((item) => (
        <li key={`${item.kind}-${item.id}`}><span>{item.label}: {item.name}</span>
          {!isSelf && (can("directory.manage") || (item.kind === "advertiser" && can("commercial.manage"))) ? <button type="button" aria-label={`Remover vínculo ${item.name}`} onClick={() => setMembership(item.kind, item.id, false)}><X size={14} aria-hidden="true" /></button> : null}</li>
      )) : <li className="ga-muted">Nenhum vínculo.</li>}</ul>
      {!isSelf && (can("directory.manage") || can("commercial.manage")) ? (
        <div className="ga-inline-form">
          <select aria-label="Tipo de vínculo" value={linkKind} onChange={(event) => { setLinkKind(event.target.value as typeof linkKind); setLinkTarget(""); }}>
            <option value="">Vincular a…</option>
            {can("directory.manage") ? <><option value="professional">Profissional</option><option value="organization">Estabelecimento</option></> : null}
            {can("commercial.manage") ? <option value="advertiser">Anunciante</option> : null}
          </select>
          {linkKind ? <select aria-label="Cadastro" value={linkTarget} onChange={(event) => setLinkTarget(event.target.value)}>
            <option value="">Selecione…</option>{linkOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select> : null}
          <Button size="sm" disabled={!linkKind || !linkTarget} onClick={() => setMembership(linkKind, linkTarget, true)}>Vincular</Button>
        </div>
      ) : null}
      {can("users.manage_roles") && !isSelf ? (
        <div className="ga-row-actions">
          {user.status === "active" ? <Button size="sm" variant="danger" onClick={() => setStatus("suspended")}>Suspender conta</Button> : <Button size="sm" onClick={() => setStatus("active")}>Reativar conta</Button>}
        </div>
      ) : null}
    </Card>
  );
}

export function UsersScreen() {
  const { can, state } = useAdmin();
  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const { data, error, loading, reload } = useQuery(`users:${term}`, async () => must<AdminUser[]>(await getSupabase().rpc("admin_list_users", { p_search: term || null })));
  return (
    <>
      <PageHeader eyebrow="Configurações" title="Usuários" description="Ninguém altera os próprios papéis. Somente superadministradores concedem ou revogam acessos administrativos." />
      {can("users.invite") ? <InviteCard onDone={reload} /> : null}
      <form className="ga-toolbar" onSubmit={(event) => { event.preventDefault(); setTerm(search.trim()); }}>
        <label className="ga-filter is-search"><span className="ga-visually-hidden">Buscar usuários</span>
          <input type="search" value={search} placeholder="Buscar por e-mail ou nome…" onChange={(event) => setSearch(event.target.value)} /></label>
        <Button type="submit">Buscar</Button>
        {search || term ? <Button variant="ghost" onClick={() => { setSearch(""); setTerm(""); }}>Limpar busca</Button> : null}
      </form>
      <p className="ga-list-summary" role="status">{loading ? "Consultando usuários…" : error ? "Não foi possível consultar usuários." : data ? `${data.length.toLocaleString("pt-BR")} conta(s) encontrada(s)` : ""}</p>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <Skeleton /> : data?.length ? (
        <div className="ga-grid-2">{data.map((user) => <UserCard key={user.user_id} user={user} onChanged={reload} selfId={state.session?.user.id ?? ""} />)}</div>
      ) : <EmptyState title="Nenhuma conta encontrada.">As contas aparecem aqui após o primeiro convite aceito.</EmptyState>}
    </>
  );
}

/* --------------------------------------------------------- permissões */

export function PermissionsScreen() {
  const { data, error, loading } = useQuery("perm-matrix", async () => {
    const supabase = getSupabase();
    const [roles, permissions, links] = await Promise.all([
      supabase.from("roles").select("key, label, is_staff, rank").order("rank", { ascending: false }),
      supabase.from("permissions").select("key, description").order("key"),
      supabase.from("role_permissions").select("role_key, permission_key"),
    ]);
    return { roles: must<Row[]>(roles), permissions: must<Row[]>(permissions), links: new Set(must<Row[]>(links).map((row) => `${row.role_key}:${row.permission_key}`)) };
  });
  return (
    <>
      <PageHeader eyebrow="Configurações" title="Permissões" description="Matriz em vigor no banco de dados. Mudanças na matriz são feitas por migration revisada, nunca pela interface." />
      {error ? <ErrorState message={error} /> : loading || !data ? <Skeleton /> : (
        <div className="ga-table-wrap" tabIndex={0} role="region" aria-label="Matriz de permissões"><table className="ga-table is-matrix">
          <thead><tr><th scope="col">Permissão</th>{data.roles.map((role) => <th key={String(role.key)} scope="col">{String(role.label)}</th>)}</tr></thead>
          <tbody>{data.permissions.map((permission) => (
            <tr key={String(permission.key)}>
              <th scope="row"><code>{String(permission.key)}</code>{permission.description ? <small>{String(permission.description)}</small> : null}</th>
              {data.roles.map((role) => <td key={String(role.key)}>{data.links.has(`${role.key}:${permission.key}`) ? <Check size={16} aria-label="Sim" /> : <span className="ga-visually-hidden">Não</span>}</td>)}
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </>
  );
}

/* ----------------------------------------------------------- auditoria */

const AUDIT_PAGE = 50;

export function AuditScreen() {
  const [entity, setEntity] = useState("");
  const [page, setPage] = useState(0);
  const { data, error, loading, reload } = useQuery(`audit:${entity}:${page}`, async () => {
    let query = getSupabase().from("audit_logs").select("id, occurred_at, actor_id, actor_role, action, entity_type, entity_id, details", { count: "exact" });
    if (entity) query = query.eq("entity_type", entity);
    const result = await query.order("occurred_at", { ascending: false }).range(page * AUDIT_PAGE, page * AUDIT_PAGE + AUDIT_PAGE - 1);
    const rows = must<Row[]>(result);
    const actors = [...new Set(rows.map((row) => row.actor_id).filter(Boolean))] as string[];
    const names = actors.length ? ((await getSupabase().from("user_profiles").select("user_id, full_name").in("user_id", actors)).data ?? []) as Row[] : [];
    const byId = new Map(names.map((row) => [String(row.user_id), String(row.full_name ?? "")]));
    return { rows: rows.map((row) => ({ ...row, actor: row.actor_id ? byId.get(String(row.actor_id)) || "Equipe" : "Sistema" }) as Row), total: result.count ?? 0 };
  });
  return (
    <>
      <PageHeader eyebrow="Configurações" title="Auditoria"
        description="Registro imutável de alterações. Ninguém, nem a administração, consegue editar ou apagar estes registros."
        actions={!loading && !error && data?.rows.length ? <Button onClick={() => downloadText(`auditoria-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(data.rows, [
          { key: "occurred_at", label: "Data" }, { key: "actor", label: "Autor" }, { key: "action", label: "Ação" }, { key: "entity_type", label: "Tipo" }, { key: "entity_id", label: "Registro" }, { key: "details", label: "Detalhes" }]))}>
          <Download size={16} aria-hidden="true" />Exportar página</Button> : null} />
      <div className="ga-toolbar">
        <label className="ga-filter"><span>Tipo de registro</span>
          <select value={entity} onChange={(event) => { setEntity(event.target.value); setPage(0); }}>
            <option value="">Todos</option>
            {["professionals", "organizations", "articles", "magazines", "podcasts", "health_events", "pharmacy_shifts", "advertisers", "commercial_plans", "media_assets", "user_roles", "user_profiles", "user_invitations", "inclusion_requests", "profile_update_requests", "specialties", "cities", "auth.users"].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : data?.rows.length ? (
        <>
          <div className="ga-table-wrap"><table className="ga-table">
            <thead><tr><th scope="col">Quando</th><th scope="col">Autor</th><th scope="col">Ação</th><th scope="col">Registro</th><th scope="col">Detalhes</th></tr></thead>
            <tbody>{data.rows.map((row) => {
              const details = row.details as { changed?: string[]; values?: Record<string, { old: unknown; new: unknown }> } | null;
              return (
                <tr key={String(row.id)}>
                  <td data-label="Quando">{formatDateTime(String(row.occurred_at))}</td>
                  <td data-label="Autor">{String(row.actor)}</td>
                  <td data-label="Ação"><code>{String(row.action)}</code> <small>{actionLabel(String(row.action))}</small></td>
                  <td data-label="Registro"><small>{String(row.entity_type)} · {String(row.entity_id ?? "")}</small></td>
                  <td data-label="Detalhes"><small>{details?.values && Object.keys(details.values).length ? Object.entries(details.values).map(([key, value]) => `${key}: ${JSON.stringify(value.old)} → ${JSON.stringify(value.new)}`).join(" · ") : details?.changed?.join(", ") ?? ""}</small></td>
                </tr>
              );
            })}</tbody>
          </table></div>
          <Pagination page={page} pageSize={AUDIT_PAGE} total={data.total} onPage={setPage} />
        </>
      ) : <EmptyState title="Nenhum registro de auditoria." />}
    </>
  );
}

/* ------------------------------------------------------ configurações */

export function SettingsScreen() {
  const { access, can } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const { data, error, loading, reload } = useQuery("security-settings", async () => {
    const result = await getSupabase().from("security_settings").select("require_mfa_for_staff, updated_at").maybeSingle();
    if (result.error) throw result.error;
    return result.data as Row | null;
  });
  const toggleMfa = async (value: boolean) => {
    if (!(await confirm({ title: value ? "Exigir verificação em duas etapas da equipe?" : "Deixar de exigir verificação em duas etapas?", message: value
      ? "Contas da equipe sem MFA perderão o acesso administrativo até ativarem a verificação. Ative antes nas contas das superadministradoras."
      : "A equipe poderá administrar apenas com senha. Não recomendado.", tone: value ? "primary" : "danger", confirmLabel: "Confirmar" }))) return;
    const { error } = await getSupabase().rpc("admin_set_require_mfa", { p_required: value });
    if (error) toast("error", errorMessage(error)); else { toast("success", "Configuração salva."); reload(); }
  };
  return (
    <>
      <PageHeader eyebrow="Configurações" title="Configurações gerais" />
      <Card title={<><ShieldAlert size={18} aria-hidden="true" /> Segurança da equipe</>}>
        <KeyValue items={[
          { label: "Verificação em duas etapas obrigatória", value: loading ? "Consultando…" : error || !data ? "Não foi possível verificar" : data.require_mfa_for_staff ? <Badge tone="ok">Exigida</Badge> : <Badge tone="warn">Não exigida</Badge> },
          { label: "Sua sessão", value: access.aal === "aal2" ? <Badge tone="ok">Com verificação em duas etapas</Badge> : <Badge tone="warn">Somente senha</Badge> },
        ]} />
        {error ? <ErrorState message={error} onRetry={reload} /> : null}
        {can("security.settings") && data && !error && !loading ? (
          <div className="ga-row-actions">
            {data?.require_mfa_for_staff ? <Button variant="danger" onClick={() => toggleMfa(false)}>Deixar de exigir</Button> : <Button variant="primary" onClick={() => toggleMfa(true)} disabled={access.aal !== "aal2"}>Exigir para toda a equipe</Button>}
            {access.aal !== "aal2" ? <small className="ga-field-help">Para alterar, entre com a verificação em duas etapas ativa (<Link href="/minha-conta/">Minha conta</Link>).</small> : null}
          </div>
        ) : !can("security.settings") ? <p className="ga-note">Somente superadministradores alteram esta configuração.</p> : null}
      </Card>
      <Card title="Ambiente">
        <KeyValue items={[
          { label: "Portal", value: "https://www.guiasaude.app.br" },
          { label: "Banco de dados", value: "Supabase guia-saude (São Paulo)" },
          { label: "Cidade inicial", value: "Piumhi–MG" },
          { label: "Exibição pública dos dados do painel", value: "Pendente — integração da etapa 10" },
        ]} />
      </Card>
      <Card title="Pendências operacionais (painel do Supabase)">
        <ul className="ga-plain-list">
          <li>Configurar URL do site e URLs de redirecionamento da autenticação.</li>
          <li>Desligar o cadastro público (acesso somente por convite).</li>
          <li>Configurar SMTP próprio para que convites e recuperação de senha cheguem a qualquer e-mail.</li>
          <li>Traduzir os modelos de e-mail para o português.</li>
        </ul>
        <p className="ga-note">Detalhes em docs/auth/etapa8-autenticacao.md (seção 10).</p>
      </Card>
    </>
  );
}

/* ------------------------------------------------- biblioteca de mídia */

const ENTITY_TYPES = ["professional", "organization", "article", "magazine", "podcast", "event", "advertiser", "city", "general"];
const ROLES = ["photo", "logo", "cover", "gallery", "image", "pdf", "page", "guest-image"];
const BUCKET_FOR: Record<string, string> = { professional: "professional-photos", organization: "organization-media", advertiser: "organization-media", article: "article-media", event: "article-media", city: "article-media", general: "article-media", magazine: "magazine-media", podcast: "podcast-media" };

function AssetEditor({ asset, onClose, onSaved }: { asset: MediaAsset; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [alt, setAlt] = useState(asset.alt_text ?? "");
  const [notes, setNotes] = useState(asset.notes ?? "");
  const [busy, setBusy] = useState(false);
  const history = useQuery(`asset-history:${asset.id}`, async () => must<{ id: number; action: string; occurred_at: string; actor: string }[]>(await getSupabase().rpc("admin_entity_history", { p_table: "media_assets", p_id: asset.id })));
  const save = async (patch: Partial<MediaAsset>, ok: string) => {
    setBusy(true);
    const { error } = await getSupabase().from("media_assets").update(patch).eq("id", asset.id);
    setBusy(false);
    if (error) toast("error", errorMessage(error)); else { toast("success", ok); onSaved(); }
  };
  const replace = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { asset: created, duplicate } = await uploadAsset({ file, bucket: asset.bucket, entityType: asset.entity_type, entitySlug: asset.entity_slug, role: asset.role, altText: alt });
      if (duplicate && created.id === asset.id) throw new Error("O arquivo enviado é idêntico ao atual.");
      const { error } = await getSupabase().from("media_assets").update({ replaced_by: created.id, status: "archived" }).eq("id", asset.id);
      if (error) throw error;
      toast("success", "Substituição registrada. O arquivo anterior continua guardado (arquivado) para rollback. Atualize o cadastro que usa a imagem.");
      onSaved();
    } catch (replaceError) {
      toast("error", errorMessage(replaceError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Arquivo" open onClose={onClose} wide>
      <div className="ga-asset">
        {asset.mime_type.startsWith("image/") && asset.public_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={asset.public_url} alt={asset.alt_text ?? ""} />
        ) : <FileText size={48} aria-hidden="true" />}
        <div>
          <KeyValue items={[
            { label: "Cadastro", value: `${asset.entity_type} · ${asset.entity_slug}` },
            { label: "Uso", value: asset.role },
            { label: "Arquivo", value: <a href={asset.public_url ?? "#"} target="_blank" rel="noreferrer">{asset.bucket}/{asset.object_path}</a> },
            { label: "Tamanho", value: `${formatBytes(asset.bytes)}${asset.width ? ` · ${asset.width}×${asset.height}px` : ""}` },
            { label: "Situação", value: <Badge tone={asset.status === "approved" ? "ok" : asset.status === "pending" ? "warn" : "muted"}>{asset.status}</Badge> },
            { label: "Enviado em", value: formatDateTime(asset.created_at) },
            { label: "Impressão digital (SHA-256)", value: <code>{asset.sha256.slice(0, 16)}…</code> },
          ]} />
          <label className="ga-field"><span>Texto alternativo</span><input value={alt} maxLength={200} onChange={(event) => setAlt(event.target.value)} /></label>
          <label className="ga-field"><span>Observações</span><textarea rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          <div className="ga-row-actions">
            <Button variant="primary" loading={busy} onClick={() => save({ alt_text: alt || null, notes: notes || null }, "Informações salvas.")}>Salvar</Button>
            {asset.status === "pending" ? <>
              <Button onClick={() => save({ status: "approved" }, "Arquivo aprovado.")}>Aprovar</Button>
              <Button variant="danger" onClick={() => save({ status: "rejected" }, "Arquivo rejeitado.")}>Rejeitar</Button>
            </> : null}
            {asset.status !== "archived" ? <label className="ga-button is-secondary ga-file-button"><Upload size={14} aria-hidden="true" />Substituir arquivo
              <input type="file" accept={(BUCKET_RULES[asset.bucket]?.mimes ?? []).join(",")} onChange={(event) => replace(event.target.files?.[0])} /></label> : null}
            {asset.status !== "archived" ? <Button variant="ghost" onClick={async () => {
              if (await confirm({ title: "Arquivar arquivo?", message: "O arquivo não é apagado do Storage; apenas deixa de aparecer na biblioteca. Verifique antes se nenhum cadastro o utiliza.", confirmLabel: "Arquivar" })) save({ status: "archived" }, "Arquivo arquivado.");
            }}>Arquivar</Button> : <Button onClick={() => save({ status: "approved" }, "Arquivo restaurado.")}>Restaurar</Button>}
          </div>
        </div>
      </div>
      <h3 className="ga-subtitle">Histórico</h3>
      {history.data?.length ? <ul className="ga-plain-list">{history.data.map((event) => <li key={event.id}>{actionLabel(event.action)} · {event.actor} · {formatDateTime(event.occurred_at)}</li>)}</ul> : <p className="ga-muted">Sem alterações registradas.</p>}
    </Modal>
  );
}

function SubmissionsPanel() {
  const toast = useToast();
  const { data, error, loading, reload } = useQuery("submissions", async () => {
    const storage = getSupabase().storage.from("media-submissions");
    const folders = must<{ name: string; id: string | null }[]>(await storage.list("", { limit: 100 }));
    const files: { path: string; name: string; size: number; created_at: string }[] = [];
    for (const folder of folders.filter((item) => item.id === null)) {
      const list = must<{ name: string; metadata?: { size?: number }; created_at: string }[]>(await storage.list(folder.name, { limit: 100, sortBy: { column: "created_at", order: "desc" } }));
      files.push(...list.filter((item) => item.name !== ".emptyFolderPlaceholder").map((item) => ({ path: `${folder.name}/${item.name}`, name: item.name, size: item.metadata?.size ?? 0, created_at: item.created_at })));
    }
    return files;
  });
  const open = async (path: string) => {
    const { data: signed, error: signError } = await getSupabase().storage.from("media-submissions").createSignedUrl(path, 300);
    if (signError || !signed) toast("error", errorMessage(signError));
    else window.open(signed.signedUrl, "_blank", "noopener,noreferrer");
  };
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading && !data) return <Skeleton rows={4} />;
  return data?.length ? (
    <>
      <p className="ga-note">Arquivos enviados por profissionais, estabelecimentos e anunciantes ficam privados. Para usar um deles, baixe, revise e envie pela aba “Biblioteca” no cadastro correto.</p>
      <ul className="ga-plain-list">{data.map((file) => (
        <li key={file.path} className="ga-row-between"><span>{file.path} · {formatBytes(file.size)} · {formatDateTime(file.created_at)}</span><Button size="sm" onClick={() => open(file.path)}>Ver (link temporário)</Button></li>
      ))}</ul>
    </>
  ) : <EmptyState title="Nenhum envio aguardando moderação." />;
}

export function MediaScreen() {
  const { can } = useAdmin();
  const params = useSearchParams();
  const toast = useToast();
  const [tab, setTab] = useState("library");
  const [entity, setEntity] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [fileType, setFileType] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<MediaAsset | null>(null);
  const [upload, setUpload] = useState({ entity: "general", slug: "", role: "image" });
  const [busy, setBusy] = useState(false);
  const paramId = params.get("id");
  const { data, error, loading, reload } = useQuery(`media:${entity}:${status}:${query}:${fileType}:${page}:${paramId}`, async () => {
    let request = getSupabase().from("media_assets").select("*", { count: "exact" });
    if (paramId) request = request.eq("id", paramId);
    if (entity) request = request.eq("entity_type", entity);
    if (fileType === "image") request = request.like("mime_type", "image/%");
    if (fileType === "pdf") request = request.eq("mime_type", "application/pdf");
    if (status) request = request.eq("status", status); else request = request.neq("status", "archived");
    if (query.trim()) request = request.ilike("entity_slug", `%${query.trim().toLowerCase()}%`);
    const result = await request.order("created_at", { ascending: false }).range(page * 48, page * 48 + 47);
    const rows = must<MediaAsset[]>(result);
    const counts = new Map<string, number>();
    rows.forEach((row) => counts.set(row.sha256, (counts.get(row.sha256) ?? 0) + 1));
    return { rows, total: result.count ?? 0, duplicates: counts };
  });
  const bucket = BUCKET_FOR[upload.entity];
  const allowedUpload = can("media.manage") || (can("media.editorial") && ["article-media", "magazine-media", "podcast-media"].includes(bucket)) || (can("media.commercial") && bucket === "organization-media");
  const send = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const { duplicate } = await uploadAsset({ file, bucket, entityType: upload.entity, entitySlug: upload.slug, role: upload.role });
      toast(duplicate ? "info" : "success", duplicate ? "Arquivo idêntico já existe na biblioteca (não foi duplicado)." : "Arquivo enviado.");
      reload();
    } catch (sendError) {
      toast("error", errorMessage(sendError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageHeader eyebrow="Conteúdo" title="Biblioteca de mídia" description="Arquivos do Supabase Storage. Nada é apagado por aqui: substituições e arquivamentos mantêm o original para rollback." />
      <Tabs label="Seções da biblioteca" active={tab} onChange={setTab} tabs={[{ key: "library", label: "Arquivos" }, ...(can("submissions.review") ? [{ key: "submissions", label: "Envios para moderação" }] : [])]} />
      {tab === "submissions" ? <SubmissionsPanel /> : (
        <>
          <Card title="Enviar arquivo">
            <div className="ga-form-grid">
              <label className="ga-field"><span>Tipo de cadastro</span><select value={upload.entity} onChange={(event) => setUpload({ ...upload, entity: event.target.value })}>{ENTITY_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
              <label className="ga-field"><span>Slug do cadastro</span><input value={upload.slug} onChange={(event) => setUpload({ ...upload, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })} placeholder="ex.: drogaria-americana-piumhi" /></label>
              <label className="ga-field"><span>Uso</span><select value={upload.role} onChange={(event) => setUpload({ ...upload, role: event.target.value })}>{ROLES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
              <label className={`ga-button is-primary ga-file-button${!allowedUpload || busy ? " is-disabled" : ""}`}><Upload size={16} aria-hidden="true" />{busy ? "Enviando…" : `Enviar para ${bucket}`}
                <input type="file" disabled={!allowedUpload || busy} accept={(BUCKET_RULES[bucket]?.mimes ?? []).join(",")} onChange={(event) => send(event.target.files?.[0])} /></label>
            </div>
            {!allowedUpload ? <p className="ga-note">Seu perfil não pode enviar arquivos para {bucket}.</p> : null}
          </Card>
          <div className="ga-toolbar">
            <label className="ga-filter is-search"><span className="ga-visually-hidden">Buscar</span><input type="search" placeholder="Buscar pelo slug…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} /></label>
            <label className="ga-filter"><span>Cadastro</span><select value={entity} onChange={(event) => { setEntity(event.target.value); setPage(0); }}><option value="">Todos</option>{ENTITY_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
            <label className="ga-filter"><span>Situação</span><select value={status} onChange={(event) => { setStatus(event.target.value); setPage(0); }}><option value="">Não arquivados</option><option value="pending">Pendentes</option><option value="approved">Aprovados</option><option value="rejected">Rejeitados</option><option value="archived">Arquivados</option></select></label>
            <label className="ga-filter"><span>Tipo de arquivo</span><select value={fileType} onChange={(event) => { setFileType(event.target.value); setPage(0); }}><option value="">Todos</option><option value="image">Imagens</option><option value="pdf">PDFs</option></select></label>
            {entity || status || query || fileType ? <Button variant="ghost" onClick={() => { setEntity(""); setStatus(""); setQuery(""); setFileType(""); setPage(0); }}>Limpar filtros</Button> : null}
          </div>
          <p className="ga-list-summary" role="status">{loading ? "Atualizando arquivos…" : error ? "Não foi possível carregar os arquivos." : data ? `${data.total.toLocaleString("pt-BR")} arquivo(s) encontrado(s)` : ""}</p>
          {error ? <ErrorState message={error} onRetry={reload} /> : loading ? <Skeleton /> : data?.rows.length ? (
            <>
              <ul className="ga-media-grid">{data.rows.map((asset) => (
                <li key={asset.id}>
                  <button type="button" onClick={() => setSelected(asset)}>
                    {asset.mime_type.startsWith("image/") && asset.public_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={asset.public_url} alt={asset.alt_text ?? ""} loading="lazy" />
                    ) : <FileText size={32} aria-hidden="true" />}
                    <span>{asset.entity_slug}</span>
                    <small>{asset.role} · {asset.width && asset.height ? `${asset.width}×${asset.height} · ` : ""}{formatBytes(asset.bytes)}</small>
                    {(data.duplicates.get(asset.sha256) ?? 0) > 1 ? <Badge tone="warn">Duplicado nesta página</Badge> : null}
                    {asset.status === "pending" ? <Badge tone="warn">Pendente</Badge> : asset.status === "approved" ? <Badge tone="ok">Aprovado</Badge> : asset.status === "rejected" ? <Badge tone="danger">Rejeitado</Badge> : asset.status === "archived" ? <Badge tone="muted">Arquivado</Badge> : null}
                    {!asset.alt_text && asset.mime_type.startsWith("image/") ? <Badge tone="muted">Sem texto alternativo</Badge> : null}
                  </button>
                </li>
              ))}</ul>
              <Pagination page={page} pageSize={48} total={data.total} onPage={setPage} />
            </>
          ) : <EmptyState title="Nenhum arquivo encontrado." />}
        </>
      )}
      {selected ? <AssetEditor asset={selected} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); reload(); }} /> : null}
    </>
  );
}

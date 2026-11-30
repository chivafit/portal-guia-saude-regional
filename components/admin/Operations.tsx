"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { REQUEST_STATUS, formatDateTime } from "@/lib/admin/format";
import { useAdmin } from "./AdminShell";
import { getPath } from "./ResourceViews";
import { Badge, Button, Card, EmptyState, ErrorState, FeaturedBadge, KeyValue, PageHeader, RequestBadge, Skeleton, StatusBadge, Tabs, errorMessage, must, useConfirm, useQuery, useToast } from "./ui";

type Row = Record<string, unknown>;

/* ---------------------------------------------------- solicitações */

const REQUEST_TABS = [
  { key: "inclusion", label: "Inclusão" },
  { key: "update", label: "Atualização" },
  { key: "correction", label: "Correção cadastral" },
  { key: "commercial", label: "Comercial" },
];
const TARGET: Record<string, { table: string; path: string; label: string }> = {
  professional: { table: "professionals", path: "/admin/profissionais/", label: "Profissional" },
  organization: { table: "organizations", path: "/admin/estabelecimentos/", label: "Estabelecimento" },
  advertiser: { table: "advertisers", path: "/admin/anunciantes/", label: "Anunciante" },
};
const CHANGE_LABEL: Record<string, string> = { phone: "Telefone", whatsapp: "WhatsApp", hours: "Horário de atendimento", note: "Outras alterações (texto livre)" };

function RequestDetail({ kind, id, onChanged }: { kind: string; id: string; onChanged: () => void }) {
  const toast = useToast();
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const isUpdate = kind === "update";
  const { data, error, loading, reload } = useQuery(`request:${kind}:${id}`, async () => {
    const supabase = getSupabase();
    const request = must<Row>(await supabase.from(isUpdate ? "profile_update_requests" : "inclusion_requests").select("*").eq("id", id).single());
    let target: Row | null = null;
    if (isUpdate && TARGET[String(request.target_type)]) {
      const result = await supabase.from(TARGET[String(request.target_type)].table).select("*").eq("id", String(request.target_id)).maybeSingle();
      target = (result.data as Row | null) ?? null;
    }
    const history = await supabase.rpc("admin_entity_history", { p_table: isUpdate ? "profile_update_requests" : "inclusion_requests", p_id: id });
    return { request, target, history: (history.data ?? []) as { id: number; action: string; occurred_at: string; actor: string; details: { values?: Record<string, { old: unknown; new: unknown }> } }[] };
  });
  if (loading && !data) return <Skeleton rows={6} />;
  if (error || !data) return <ErrorState message={error ?? "Solicitação não encontrada."} onRetry={reload} />;
  const { request, target, history } = data;
  const changes = (isUpdate ? request.changes : request.payload) as Row;
  const targetInfo = TARGET[String(request.target_type)];

  async function apply() {
    if (!status) return;
    setSaving(true);
    const { error: rpcError } = await getSupabase().rpc("admin_set_request_status", { p_kind: isUpdate ? "update" : "inclusion", p_id: id, p_status: status, p_note: note || null });
    setSaving(false);
    if (rpcError) toast("error", errorMessage(rpcError));
    else {
      toast("success", `Situação alterada para “${REQUEST_STATUS[status]?.label ?? status}”. Nenhum dado foi publicado automaticamente.`);
      setStatus("");
      setNote("");
      reload();
      onChanged();
    }
  }

  return (
    <div className="ga-request-detail">
      <Card title="Solicitação" actions={<RequestBadge status={String(request.status)} />}>
        <KeyValue items={[
          { label: "Recebida em", value: formatDateTime(String(request.created_at)) },
          ...(isUpdate ? [{ label: "Cadastro", value: targetInfo ? <Link href={`${targetInfo.path}?id=${String(request.target_id)}`}>{targetInfo.label}: {String(target?.name ?? request.target_id)}</Link> : String(request.target_type) }] : []),
          { label: "Última observação", value: String(request.review_note ?? "") },
        ]} />
      </Card>
      <Card title={isUpdate ? "Comparação: dados atuais × solicitados" : "Dados enviados"}>
        {changes && Object.keys(changes).length ? (
          <table className="ga-table is-compact">
            <thead><tr><th scope="col">Campo</th>{isUpdate ? <th scope="col">Atual</th> : null}<th scope="col">{isUpdate ? "Solicitado" : "Valor"}</th></tr></thead>
            <tbody>{Object.entries(changes).map(([key, value]) => (
              <tr key={key}>
                <th scope="row">{CHANGE_LABEL[key] ?? key}</th>
                {isUpdate ? <td>{key === "note" ? "—" : String(target?.[key] ?? "—")}</td> : null}
                <td className="ga-pre">{typeof value === "object" ? JSON.stringify(value, null, 2) : String(value)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <EmptyState title="Sem dados enviados." />}
        <p className="ga-note">Aprovar não altera o cadastro. Para aplicar, abra o cadastro, edite os campos e salve — a mudança passa pelo fluxo editorial normal.</p>
        {isUpdate && targetInfo ? <Link className="ga-button" href={`${targetInfo.path}?id=${String(request.target_id)}`}><ExternalLink size={14} aria-hidden="true" />Abrir cadastro para aplicar</Link> : null}
      </Card>
      <Card title="Analisar">
        <div className="ga-form-grid">
          <label className="ga-field"><span>Nova situação</span>
            <select value={status} onChange={(event) => setStatus(event.target.value)}>
              <option value="">Selecione…</option>
              {["in_review", "awaiting_info", "approved", "rejected", "completed", "pending"].map((value) => <option key={value} value={value}>{REQUEST_STATUS[value].label}</option>)}
            </select>
          </label>
          <label className="ga-field is-wide"><span>Observação (visível para a equipe e para quem solicitou)</span>
            <textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
        </div>
        <Button variant="primary" onClick={apply} loading={saving} disabled={!status}>Registrar análise</Button>
      </Card>
      <Card title="Histórico">
        {history.length ? <ol className="ga-timeline">{history.map((event) => (
          <li key={event.id}><strong>{event.action.endsWith("insert") ? "Recebida" : "Atualizada"}</strong><span>{event.actor} · {formatDateTime(event.occurred_at)}</span>
            {event.details?.values?.status ? <small>Situação: {REQUEST_STATUS[String(event.details.values.status.old)]?.label ?? "—"} → {REQUEST_STATUS[String(event.details.values.status.new)]?.label ?? "—"}</small> : null}</li>
        ))}</ol> : <EmptyState title="Sem histórico." />}
      </Card>
    </div>
  );
}

export function RequestsScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tipo") ?? "inclusion";
  const selected = params.get("id");
  const [status, setStatus] = useState("open");
  const isUpdate = tab === "update";
  const { data, error, loading, reload } = useQuery(`requests:${tab}:${status}`, async () => {
    const supabase = getSupabase();
    let query = isUpdate
      ? supabase.from("profile_update_requests").select("id, target_type, target_id, status, created_at, review_note")
      : supabase.from("inclusion_requests").select("id, request_type, status, created_at, payload, review_note").eq("request_type", tab);
    if (status === "open") query = query.in("status", ["pending", "in_review", "awaiting_info"]);
    else if (status) query = query.eq("status", status);
    return must<Row[]>(await query.order("created_at", { ascending: false }).limit(200));
  });
  const go = (next: Record<string, string | null>) => {
    const search = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(next)) if (value === null) search.delete(key); else search.set(key, value);
    router.push(`/admin/solicitacoes/?${search.toString()}`);
  };
  return (
    <>
      <PageHeader eyebrow="Atendimento" title="Central de solicitações"
        description="Nada enviado por terceiros é publicado automaticamente. O formulário público definitivo será ligado a esta central na etapa 10." />
      <Tabs label="Tipo de solicitação" active={tab} onChange={(key) => go({ tipo: key, id: null })} tabs={REQUEST_TABS} />
      {selected ? (
        <>
          <Button variant="ghost" onClick={() => go({ id: null })}><ChevronLeft size={16} aria-hidden="true" />Voltar à lista</Button>
          <RequestDetail kind={isUpdate ? "update" : "inclusion"} id={selected} onChanged={reload} />
        </>
      ) : (
        <>
          <div className="ga-toolbar">
            <label className="ga-filter"><span>Situação</span>
              <select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="open">Em aberto</option><option value="">Todas</option>
                {Object.entries(REQUEST_STATUS).map(([key, info]) => <option key={key} value={key}>{info.label}</option>)}
              </select>
            </label>
          </div>
          {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : data?.length ? (
            <div className="ga-table-wrap"><table className="ga-table">
              <thead><tr><th scope="col">Solicitação</th><th scope="col">Recebida</th><th scope="col">Situação</th><th scope="col">Observação</th></tr></thead>
              <tbody>{data.map((row) => (
                <tr key={String(row.id)}>
                  <td data-label="Solicitação"><button type="button" className="ga-link-button" onClick={() => go({ id: String(row.id) })}>
                    {isUpdate ? `${TARGET[String(row.target_type)]?.label ?? row.target_type}` : String((row.payload as Row)?.name ?? (row.payload as Row)?.nome ?? "Solicitação")}</button></td>
                  <td data-label="Recebida">{formatDateTime(String(row.created_at))}</td>
                  <td data-label="Situação"><RequestBadge status={String(row.status)} /></td>
                  <td data-label="Observação">{String(row.review_note ?? "—")}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <EmptyState title="Nenhuma solicitação nesta lista.">Quando o formulário público for integrado (etapa 10), os pedidos aparecerão aqui.</EmptyState>}
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------- destaques */

export function HighlightsScreen() {
  const { can } = useAdmin();
  const toast = useToast();
  const confirm = useConfirm();
  const [search, setSearch] = useState("");
  const { data, error, loading, reload } = useQuery("highlights", async () => {
    const supabase = getSupabase();
    const [pros, orgs] = await Promise.all([
      supabase.from("professionals").select("id, slug, name, featured, featured_kind").eq("featured", true).order("name"),
      supabase.from("organizations").select("id, slug, name, featured, featured_kind, sponsored, relationship").eq("featured", true).order("name"),
    ]);
    return [...must<Row[]>(pros).map((row) => ({ ...row, kind: "professional" }) as Row), ...must<Row[]>(orgs).map((row) => ({ ...row, kind: "organization" }) as Row)];
  });
  const candidates = useQuery(search.trim().length >= 2 ? `hl-search:${search}` : null, async () => {
    const supabase = getSupabase();
    const like = `%${search.trim()}%`;
    const [pros, orgs] = await Promise.all([
      supabase.from("professionals").select("id, slug, name, featured, featured_kind").ilike("name", like).limit(8),
      supabase.from("organizations").select("id, slug, name, featured, featured_kind").ilike("name", like).limit(8),
    ]);
    return [...((pros.data ?? []) as Row[]).map((row) => ({ ...row, kind: "professional" }) as Row), ...((orgs.data ?? []) as Row[]).map((row) => ({ ...row, kind: "organization" }) as Row)];
  });

  async function setCommercial(row: Row, featured: boolean) {
    if (!(await confirm({ title: featured ? "Ativar destaque comercial?" : "Remover destaque comercial?", message: featured
      ? "Use somente para anunciantes com contrato ativo. Destaques editoriais não podem ser convertidos em anúncio."
      : "O registro deixa de ser destaque comercial.", confirmLabel: "Confirmar" }))) return;
    const { error: rpcError } = await getSupabase().rpc("commercial_set_highlight", { p_kind: row.kind, p_slug: row.slug, p_featured: featured, p_sponsored: false });
    if (rpcError) toast("error", errorMessage(rpcError)); else { toast("success", "Destaque comercial atualizado (salvo no banco)."); reload(); candidates.reload(); }
  }
  async function setEditorial(row: Row, featured: boolean) {
    if (!(await confirm({ title: featured ? "Ativar destaque editorial?" : "Remover destaque editorial?", message: "Destaque editorial é escolha da equipe, sem relação comercial.", confirmLabel: "Confirmar" }))) return;
    const table = row.kind === "professional" ? "professionals" : "organizations";
    const state = featured ? { featured: true, featured_kind: "editorial" } : { featured: false, featured_kind: null };
    const update = getSupabase().from(table).update(state).eq("id", row.id);
    const eligible = featured ? update.is("featured_kind", null) : update.eq("featured_kind", "editorial");
    const { data: saved, error: updateError } = await eligible.select("id, featured, featured_kind").maybeSingle();
    if (updateError) {
      toast("error", errorMessage(updateError));
    } else if (!saved || saved.id !== row.id || saved.featured !== state.featured || saved.featured_kind !== state.featured_kind) {
      toast("error", "O destaque não foi alterado. Confira o estado atual antes de tentar novamente.");
    } else {
      toast("success", featured ? "Destaque editorial ativado." : "Destaque editorial removido.");
    }
    reload();
    candidates.reload();
  }

  const actions = (row: Row) => {
    const kind = row.featured_kind as string | null;
    return (
      <div className="ga-row-actions">
        {kind === "commercial" && can("commercial.highlights") ? <Button size="sm" onClick={() => setCommercial(row, false)}>Remover comercial</Button> : null}
        {kind === "editorial" && can("directory.manage") ? <Button size="sm" onClick={() => setEditorial(row, false)}>Remover editorial</Button> : null}
        {!kind && can("directory.manage") ? <Button size="sm" onClick={() => setEditorial(row, true)}>Destaque editorial</Button> : null}
        {!kind && can("commercial.highlights") ? <Button size="sm" onClick={() => setCommercial(row, true)}>Destaque comercial</Button> : null}
      </div>
    );
  };
  return (
    <>
      <PageHeader eyebrow="Comercial" title="Destaques" description="Separe sempre o que é escolha editorial do que é contratado." />
      <Card title="Tipos de exposição">
        <dl className="ga-definitions">
          <div><dt>Cadastro gratuito</dt><dd>Presença normal no guia, sem destaque.</dd></div>
          <div><dt>Destaque editorial</dt><dd>Escolha da equipe por relevância. Não é anúncio e não pode virar destaque pago.</dd></div>
          <div><dt>Destaque comercial</dt><dd>Exposição contratada por um anunciante ativo.</dd></div>
          <div><dt>Conteúdo patrocinado</dt><dd>Conteúdo pago, sempre identificado como patrocinado.</dd></div>
          <div><dt>Anunciante ativo</dt><dd>Contrato vigente no módulo Anunciantes.</dd></div>
        </dl>
      </Card>
      <Card title="Destaques atuais">
        {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : data?.length ? (
          <div className="ga-table-wrap"><table className="ga-table">
            <thead><tr><th scope="col">Cadastro</th><th scope="col">Tipo</th><th scope="col">Destaque</th><th scope="col">Ações</th></tr></thead>
            <tbody>{data.map((row) => (
              <tr key={String(row.id)}>
                <td data-label="Cadastro"><Link href={`${row.kind === "professional" ? "/admin/profissionais/" : "/admin/estabelecimentos/"}?id=${row.id}`}>{String(row.name)}</Link></td>
                <td data-label="Tipo">{row.kind === "professional" ? "Profissional" : "Estabelecimento"}</td>
                <td data-label="Destaque"><FeaturedBadge kind={row.featured_kind as string} />{row.sponsored ? <Badge tone="warn">Patrocinado</Badge> : null}</td>
                <td data-label="Ações">{actions(row)}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <EmptyState title="Nenhum destaque ativo." />}
      </Card>
      <Card title="Adicionar destaque">
        <label className="ga-field"><span>Buscar profissional ou estabelecimento</span><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        {candidates.data?.length ? <ul className="ga-plain-list">{candidates.data.map((row) => (
          <li key={String(row.id)} className="ga-row-between"><span>{String(row.name)} <FeaturedBadge kind={row.featured_kind as string} /></span>{actions(row)}</li>
        ))}</ul> : search.trim().length >= 2 && !candidates.loading ? <EmptyState title="Nada encontrado." /> : null}
      </Card>
    </>
  );
}

/* ------------------------------------------------------- emergência */

export function EmergencyScreen() {
  const { data, error, loading, reload } = useQuery("emergency", async () => must<Row[]>(await getSupabase().from("organizations")
    .select("id, name, category, phone, hours, address, editorial_status")
    .or("category.ilike.%hospital%,category.ilike.%rede pública%,category.ilike.%serviço público%,category.ilike.%pronto%,category.ilike.%urgência%,category.ilike.%SUS%")
    .order("category").order("name")));
  return (
    <>
      <PageHeader eyebrow="Utilidade pública" title="Serviços de emergência e rede pública"
        description="Hospitais, pronto atendimento e serviços públicos do diretório. Edite cada cadastro para manter telefones e horários corretos." />
      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Skeleton /> : data?.length ? (
        <div className="ga-table-wrap"><table className="ga-table">
          <thead><tr><th scope="col">Serviço</th><th scope="col">Categoria</th><th scope="col">Telefone</th><th scope="col">Horário</th><th scope="col">Situação</th></tr></thead>
          <tbody>{data.map((row) => (
            <tr key={String(row.id)}>
              <td data-label="Serviço"><Link href={`/admin/estabelecimentos/?id=${row.id}`}>{String(row.name)}</Link></td>
              <td data-label="Categoria">{String(row.category)}</td>
              <td data-label="Telefone">{row.phone ? String(row.phone) : <Badge tone="warn">Sem telefone</Badge>}</td>
              <td data-label="Horário">{String(row.hours ?? "—")}</td>
              <td data-label="Situação"><StatusBadge status={String(row.editorial_status)} /></td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <EmptyState title="Nenhum serviço público ou de emergência cadastrado." />}
    </>
  );
}

/* --------------------------------------------------------- calendário */

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function monthDays(year: number, month: number) {
  const first = new Date(Date.UTC(year, month, 1));
  const start = new Date(first);
  start.setUTCDate(1 - first.getUTCDay());
  return Array.from({ length: 42 }, (_, index) => {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + index);
    return day;
  });
}
const dayKey = (date: Date) => date.toISOString().slice(0, 10);
const localDayKey = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(iso));

export function CalendarPanel({ table, path, titleKey, select }: { table: "pharmacy_shifts" | "health_events"; path: string; titleKey: string; select: string }) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const days = useMemo(() => monthDays(cursor.year, cursor.month), [cursor]);
  const from = days[0].toISOString();
  const to = new Date(days[41].getTime() + 86400000).toISOString();
  const { data, error, loading } = useQuery(`cal:${table}:${from}`, async () => must<Row[]>(await getSupabase().from(table).select(select)
    .lt("starts_at", to).or(`ends_at.gte.${from},and(ends_at.is.null,starts_at.gte.${from})`).neq("editorial_status", "archived").order("starts_at")));

  const overlaps = useMemo(() => {
    if (table !== "pharmacy_shifts" || !data) return [];
    const found: string[] = [];
    data.forEach((a, i) => data.slice(i + 1).forEach((b) => {
      if (a.organization_id === b.organization_id && new Date(String(a.starts_at)) < new Date(String(b.ends_at)) && new Date(String(b.starts_at)) < new Date(String(a.ends_at))) {
        found.push(`${String(getPath(a, "organization.name"))}: ${formatDateTime(String(a.starts_at))} e ${formatDateTime(String(b.starts_at))}`);
      }
    }));
    return found;
  }, [data, table]);

  const label = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(cursor.year, cursor.month, 1)));
  const move = (delta: number) => setCursor((current) => {
    const date = new Date(Date.UTC(current.year, current.month + delta, 1));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
  });
  return (
    <Card title="Calendário" actions={<div className="ga-row-actions">
      <Button size="sm" variant="ghost" onClick={() => move(-1)} aria-label="Mês anterior"><ChevronLeft size={16} aria-hidden="true" /></Button>
      <strong className="ga-month">{label}</strong>
      <Button size="sm" variant="ghost" onClick={() => move(1)} aria-label="Próximo mês"><ChevronRight size={16} aria-hidden="true" /></Button>
    </div>}>
      {error ? <ErrorState message={error} /> : null}
      {overlaps.length ? <div className="ga-error" role="alert"><AlertTriangle size={16} aria-hidden="true" /><span>Sobreposição de plantões da mesma farmácia: {overlaps.join(" · ")}</span></div> : null}
      <div className={`ga-calendar${loading ? " is-stale" : ""}`} role="grid" aria-label={`Calendário de ${label}`}>
        {WEEKDAYS.map((day) => <div key={day} className="ga-cal-head" role="columnheader">{day}</div>)}
        {days.map((day) => {
          const key = dayKey(day);
          const items = (data ?? []).filter((row) => {
            const start = localDayKey(String(row.starts_at));
            const end = row.ends_at ? localDayKey(String(row.ends_at)) : start;
            return start <= key && key <= end;
          });
          return (
            <div key={key} role="gridcell" className={`ga-cal-day${day.getUTCMonth() !== cursor.month ? " is-out" : ""}`}>
              <span className="ga-cal-num">{day.getUTCDate()}</span>
              {items.slice(0, 3).map((row) => <Link key={String(row.id)} href={`${path}?id=${row.id}`} className="ga-cal-item">{String(getPath(row, titleKey) ?? "")}</Link>)}
              {items.length > 3 ? <small>+{items.length - 3}</small> : null}
            </div>
          );
        })}
      </div>
      {!loading && !data?.length ? <p className="ga-muted">Nenhum registro neste período.</p> : null}
    </Card>
  );
}

/* ---------------------------------------------- painéis complementares */

export function CityAssociations({ id }: { id: string }) {
  const { data } = useQuery(`city-assoc:${id}`, async () => {
    const supabase = getSupabase();
    const count = async (table: string) => (await supabase.from(table).select("id", { count: "exact", head: true }).eq("city_id", id)).count ?? 0;
    const [professionals, organizations, events, advertisers] = await Promise.all([count("professionals"), count("organizations"), count("health_events"), count("advertisers")]);
    return { professionals, organizations, events, advertisers };
  });
  if (!data) return null;
  return (
    <Card title="Registros associados a esta cidade">
      <KeyValue items={[
        { label: "Profissionais", value: <Link href="/admin/profissionais/">{data.professionals}</Link> },
        { label: "Estabelecimentos", value: <Link href="/admin/estabelecimentos/">{data.organizations}</Link> },
        { label: "Eventos da agenda", value: data.events },
        { label: "Anunciantes", value: data.advertisers },
      ]} />
    </Card>
  );
}

export function ProfessionalRelated({ id }: { id: string }) {
  const { can } = useAdmin();
  const { data } = useQuery(can("content.manage") ? `pro-related:${id}` : null, async () => {
    const supabase = getSupabase();
    const [articles, podcasts] = await Promise.all([
      supabase.from("articles").select("id, title").contains("related_professionals", [id]),
      supabase.from("podcasts").select("id, title").contains("related_professionals", [id]),
    ]);
    return { articles: (articles.data ?? []) as Row[], podcasts: (podcasts.data ?? []) as Row[] };
  });
  if (!data) return null;
  return (
    <Card title="Conteúdos relacionados">
      <KeyValue items={[
        { label: "Matérias", value: data.articles.length ? data.articles.map((row, i) => <span key={String(row.id)}>{i ? " · " : ""}<Link href={`/admin/materias/?id=${row.id}`}>{String(row.title)}</Link></span>) : "" },
        { label: "Podcasts", value: data.podcasts.length ? data.podcasts.map((row, i) => <span key={String(row.id)}>{i ? " · " : ""}<Link href={`/admin/podcasts/?id=${row.id}`}>{String(row.title)}</Link></span>) : "" },
      ]} />
      <p className="ga-note">Relacione conteúdos a este profissional pelo cadastro da matéria ou do podcast.</p>
    </Card>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, ExternalLink, Plus } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { REQUEST_STATUS, downloadText, formatDate, formatDateTime, toCsv, EDITORIAL_STATUS, type EditorialStatus } from "@/lib/admin/format";
import { useAdmin } from "./AdminShell";
import { actionLabel } from "./ResourceViews";
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, RequestBadge, Skeleton, Stat, StatusBadge, Tabs, must, useQuery } from "./ui";

type Named = { id: string; name: string; slug?: string };
type Dashboard = {
  directory?: Record<string, number> & { latest: { type: string; id: string; name: string; status: string; created_at: string }[]; sample_without_photo: Named[]; sample_without_logo: Named[]; sample_without_contact: Named[] };
  content?: Record<string, number>;
  commercial?: Record<string, number>;
  requests?: { pending: number; latest: { kind: string; id: string; type: string; status: string; created_at: string; label: string }[] };
  activity: { action: string; entity_type: string; entity_id: string; occurred_at: string; actor: string }[];
};

const ENTITY_LABEL: Record<string, string> = {
  professionals: "Profissional", organizations: "Estabelecimento", specialties: "Especialidade", insurance_plans: "Convênio", cities: "Cidade",
  articles: "Matéria", magazines: "Revista", podcasts: "Podcast", health_events: "Evento", pharmacy_shifts: "Plantão", advertisers: "Anunciante",
  commercial_plans: "Plano", media_assets: "Mídia", inclusion_requests: "Solicitação", profile_update_requests: "Solicitação", user_roles: "Papel de usuário",
  user_profiles: "Conta", user_invitations: "Convite", professional_specialties: "Especialidade de profissional", organization_professionals: "Vínculo profissional",
};

function NamedList({ items, base, empty }: { items: Named[]; base: string; empty: string }) {
  if (!items.length) return <p className="ga-muted">{empty}</p>;
  return <ul className="ga-plain-list">{items.map((item) => <li key={item.id}><Link href={`${base}?id=${item.id}`}>{item.name}</Link></li>)}</ul>;
}

export function DashboardScreen() {
  const { access, can } = useAdmin();
  const { data, error, loading, reload } = useQuery("dashboard", async () => must<Dashboard>(await getSupabase().rpc("admin_dashboard")));
  if (loading && !data) return <><PageHeader title="Dashboard" /><Skeleton rows={10} /></>;
  if (error) return <><PageHeader title="Dashboard" /><ErrorState message={error} onRetry={reload} /></>;
  const d = data?.directory;
  const c = data?.content;
  const m = data?.commercial;
  const r = data?.requests;
  return (
    <>
      <PageHeader eyebrow="Visão geral" title={`Olá${access.full_name ? `, ${access.full_name.split(" ")[0]}` : ""}`}
        description="Indicadores calculados agora a partir do banco de dados. O site público ainda exibe o conteúdo atual até a integração da etapa 10."
        actions={<>
          {can("directory.manage") ? <Link className="ga-button is-primary" href="/admin/profissionais/?novo=1"><Plus size={16} aria-hidden="true" />Novo profissional</Link> : null}
          {can("content.manage") ? <Link className="ga-button" href="/admin/materias/?novo=1"><Plus size={16} aria-hidden="true" />Nova matéria</Link> : null}
        </>} />
      {d ? <section aria-label="Diretório e qualidade">
        <h2 className="ga-subtitle">Diretório e qualidade</h2>
        <div className="ga-stats">
          <Stat label="Profissionais" value={d.professionals} hint={`${d.professionals_published} prontos para o portal`} href="/admin/profissionais/" />
          <Stat label="Profissionais em revisão" value={d.professionals_in_review} hint="Em revisão ou aprovados" />
          <Stat label="Estabelecimentos" value={d.organizations} hint={`${d.organizations_published} prontos para o portal`} href="/admin/estabelecimentos/" />
          <Stat label="Especialidades" value={d.specialties} href="/admin/especialidades/" />
          <Stat label="Cadastros sem contato" value={d.incomplete} hint="Sem telefone nem WhatsApp" href="/admin/qualidade/" />
        </div>
      </section> : null}
      {c ? <section aria-label="Conteúdo editorial">
        <h2 className="ga-subtitle">Conteúdo editorial</h2>
        <div className="ga-stats">
          <Stat label="Matérias prontas" value={c.articles_published} hint={`${c.articles} cadastradas · ${c.articles_in_review} em revisão`} href="/admin/materias/" />
          <Stat label="Revistas" value={c.magazines} href="/admin/revistas/" />
          <Stat label="Podcasts prontos" value={c.podcasts_published} hint={`${c.podcasts} episódios cadastrados`} href="/admin/podcasts/" />
        </div>
      </section> : null}
      {m || r ? <section aria-label="Comercial e solicitações">
        <h2 className="ga-subtitle">Comercial e solicitações</h2>
        <div className="ga-stats">
        {m ? <Stat label="Anunciantes ativos" value={m.advertisers_active} hint={`${m.commercial_highlights} destaque(s) comercial(is) · ${m.editorial_highlights} editoriais`} href={can("commercial.manage") ? "/admin/anunciantes/" : undefined} /> : null}
        {r ? <Stat label="Solicitações pendentes" value={r.pending} href="/admin/solicitacoes/" /> : null}
        </div>
      </section> : null}
      <div className="ga-grid-2">
        {r ? (
          <Card title="Solicitações aguardando análise" actions={<Link href="/admin/solicitacoes/">Ver todas</Link>}>
            {r.latest.length ? (
              <ul className="ga-plain-list">{r.latest.map((item) => (
                <li key={item.id}><Link href={`/admin/solicitacoes/?tipo=${item.kind === "update" ? "update" : item.type}&id=${item.id}`}>{item.label}</Link> <RequestBadge status={item.status} /> <small>{formatDateTime(item.created_at)}</small></li>
              ))}</ul>
            ) : <EmptyState title="Nenhuma solicitação pendente." />}
          </Card>
        ) : null}
        <Card title="Atividade recente">
          {data?.activity.length ? (
            <ul className="ga-plain-list">{data.activity.map((item, index) => (
              <li key={index}><strong>{ENTITY_LABEL[item.entity_type] ?? item.entity_type}</strong> · {actionLabel(item.action)} <small>{item.actor} · {formatDateTime(item.occurred_at)}</small></li>
            ))}</ul>
          ) : <EmptyState title="Nenhuma atividade registrada ainda." />}
        </Card>
        {d ? <>
          <Card title="Últimos cadastros">
            <ul className="ga-plain-list">{d.latest.map((item) => (
              <li key={item.id}><Link href={`${item.type === "professional" ? "/admin/profissionais/" : "/admin/estabelecimentos/"}?id=${item.id}`}>{item.name}</Link> <StatusBadge status={item.status} /></li>
            ))}</ul>
          </Card>
          <Card title={`Perfis sem foto (${d.without_photo})`} actions={<Link href="/admin/qualidade/">Ver todos</Link>}>
            <NamedList items={d.sample_without_photo} base="/admin/profissionais/" empty="Todos os perfis têm foto." />
          </Card>
          <Card title={`Estabelecimentos sem logo (${d.without_logo})`} actions={<Link href="/admin/qualidade/">Ver todos</Link>}>
            <NamedList items={d.sample_without_logo} base="/admin/estabelecimentos/" empty="Todos têm logo." />
          </Card>
          <Card title="Profissionais sem contato" actions={<Link href="/admin/qualidade/">Ver todos</Link>}>
            <NamedList items={d.sample_without_contact} base="/admin/profissionais/" empty="Todos têm telefone ou WhatsApp." />
          </Card>
        </> : null}
      </div>
      <Card title="Atalhos">
        <div className="ga-shortcuts">
          {can("directory.manage") ? <Link href="/admin/estabelecimentos/?novo=1">Cadastrar estabelecimento</Link> : null}
          {can("content.manage") ? <Link href="/admin/podcasts/?novo=1">Cadastrar episódio</Link> : null}
          {can("content.manage") ? <Link href="/admin/agenda/?novo=1">Registrar evento</Link> : null}
          {can("directory.manage") ? <Link href="/admin/plantoes/?novo=1">Cadastrar plantão</Link> : null}
          {can(["media.manage", "media.editorial", "media.commercial"]) ? <Link href="/admin/midia/">Enviar imagens</Link> : null}
          {can("users.invite") ? <Link href="/admin/usuarios/">Convidar pessoa</Link> : null}
        </div>
      </Card>
    </>
  );
}

/* ------------------------------------------------------- qualidade */

type Quality = Record<string, unknown> & { pending_requests: number };
const QUALITY_GROUPS: { key: string; label: string; base: string }[] = [
  { key: "professionals_without_photo", label: "Profissionais sem foto", base: "/admin/profissionais/" },
  { key: "organizations_without_logo", label: "Estabelecimentos sem logo", base: "/admin/estabelecimentos/" },
  { key: "professionals_without_phone", label: "Profissionais sem telefone/WhatsApp", base: "/admin/profissionais/" },
  { key: "organizations_without_phone", label: "Estabelecimentos sem telefone/WhatsApp", base: "/admin/estabelecimentos/" },
  { key: "professionals_without_address", label: "Profissionais sem endereço", base: "/admin/profissionais/" },
  { key: "organizations_without_address", label: "Estabelecimentos sem endereço", base: "/admin/estabelecimentos/" },
  { key: "professionals_without_registration", label: "Profissionais sem registro profissional", base: "/admin/profissionais/" },
  { key: "professionals_without_description", label: "Profissionais sem descrição", base: "/admin/profissionais/" },
  { key: "organizations_without_description", label: "Estabelecimentos sem descrição", base: "/admin/estabelecimentos/" },
];

export function QualityScreen() {
  const { data, error, loading, reload } = useQuery("quality", async () => must<Quality>(await getSupabase().rpc("admin_data_quality")));
  const [tab, setTab] = useState(QUALITY_GROUPS[0].key);
  if (loading && !data) return <><PageHeader title="Qualidade dos dados" /><Skeleton rows={10} /></>;
  if (error || !data) return <><PageHeader title="Qualidade dos dados" /><ErrorState message={error ?? "Sem dados."} onRetry={reload} /></>;
  const list = (key: string) => (data[key] as Named[]) ?? [];
  const links = (data.invalid_links as { type: string; id: string; name: string; field: string; value: string }[]) ?? [];
  const dupes = (data.possible_duplicates as { type: string; reason: string; items: Named[] }[]) ?? [];
  const lowres = (data.low_resolution_images as { id: string; entity_type: string; entity_slug: string; role: string; width: number; height: number }[]) ?? [];
  const group = QUALITY_GROUPS.find((item) => item.key === tab);
  return (
    <>
      <PageHeader eyebrow="Visão geral" title="Qualidade dos dados" description="Pendências encontradas agora no banco. Corrija pelo link de cada registro; nada é preenchido automaticamente." />
      <div className="ga-stats">
        {QUALITY_GROUPS.map((item) => <Stat key={item.key} label={item.label} value={list(item.key).length} />)}
        <Stat label="Links inválidos" value={links.length} />
        <Stat label="Possíveis duplicatas" value={dupes.length} />
        <Stat label="Imagens de baixa resolução" value={lowres.length} />
        <Stat label="Solicitações pendentes" value={data.pending_requests} href="/admin/solicitacoes/" />
      </div>
      <Tabs label="Tipo de pendência" active={tab} onChange={setTab} tabs={[...QUALITY_GROUPS.map((item) => ({ key: item.key, label: item.label, count: list(item.key).length })),
        { key: "links", label: "Links inválidos", count: links.length }, { key: "dupes", label: "Duplicatas", count: dupes.length }, { key: "lowres", label: "Baixa resolução", count: lowres.length }]} />
      <Card>
        {group ? (list(group.key).length ? (
          <ul className="ga-columns-list">{list(group.key).map((item) => <li key={item.id}><Link href={`${group.base}?id=${item.id}`}>{item.name}</Link></li>)}</ul>
        ) : <EmptyState title="Nenhuma pendência deste tipo." />) : null}
        {tab === "links" ? (links.length ? <ul className="ga-plain-list">{links.map((item) => (
          <li key={`${item.id}-${item.field}`}><Link href={`/admin/${item.type === "podcast" ? "podcasts" : item.type === "organization" ? "estabelecimentos" : "profissionais"}/?id=${item.id}`}>{item.name}</Link> · {item.field}: <code>{item.value}</code></li>
        ))}</ul> : <EmptyState title="Nenhum link inválido." />) : null}
        {tab === "dupes" ? (dupes.length ? <ul className="ga-plain-list">{dupes.map((item, index) => (
          <li key={index}><Badge tone="warn">{item.reason}</Badge> {item.items.map((entry, i) => <span key={entry.id}>{i ? " · " : " "}<Link href={`/admin/${item.type === "organization" ? "estabelecimentos" : "profissionais"}/?id=${entry.id}`}>{entry.name}</Link></span>)}</li>
        ))}</ul> : <EmptyState title="Nenhuma duplicata provável." />) : null}
        {tab === "lowres" ? (lowres.length ? <ul className="ga-plain-list">{lowres.map((item) => (
          <li key={item.id}><Link href={`/admin/midia/?id=${item.id}`}>{item.entity_slug}</Link> · {item.role} · {item.width}×{item.height}px</li>
        ))}</ul> : <EmptyState title="Nenhuma imagem abaixo de 300 px." />) : null}
      </Card>
    </>
  );
}

/* -------------------------------------------------------- relatórios */

type ReportRow = { label: string; total: number; published?: number };

function ReportTable({ title, rows, name }: { title: string; rows: ReportRow[]; name: string }) {
  const hasPublished = rows.some((row) => row.published !== undefined);
  return (
    <Card title={title} actions={rows.length ? <Button size="sm" variant="ghost" onClick={() => downloadText(`${name}.csv`, toCsv(rows as unknown as Record<string, unknown>[], [
      { key: "label", label: title }, { key: "total", label: "Total" }, ...(hasPublished ? [{ key: "published", label: "Prontos para o portal" }] : [])]))}><Download size={14} aria-hidden="true" />CSV</Button> : null}>
      {rows.length ? (
        <table className="ga-table is-compact">
          <thead><tr><th scope="col">Item</th><th scope="col">Total</th>{hasPublished ? <th scope="col">Prontos</th> : null}</tr></thead>
          <tbody>{rows.map((row) => <tr key={row.label}><td>{row.label}</td><td>{row.total}</td>{hasPublished ? <td>{row.published ?? 0}</td> : null}</tr>)}</tbody>
        </table>
      ) : <EmptyState title="Sem dados." />}
    </Card>
  );
}

const statusRows = (value: Record<string, number> | undefined, labels: Record<string, { label: string }>): ReportRow[] =>
  Object.entries(value ?? {}).map(([key, total]) => ({ label: labels[key]?.label ?? key, total }));

export function ReportsScreen() {
  const { data, error, loading, reload } = useQuery("reports", async () => must<Record<string, unknown>>(await getSupabase().rpc("admin_reports")));
  if (loading && !data) return <><PageHeader title="Indicadores" /><Skeleton rows={10} /></>;
  if (error || !data) return <><PageHeader title="Indicadores" /><ErrorState message={error ?? "Sem dados."} onRetry={reload} /></>;
  const incomplete = data.incomplete as Record<string, number> | undefined;
  const content = data.content as Record<string, Record<string, number>> | undefined;
  const commercial = data.commercial as { advertisers_active: number; advertisers_inactive: number; expiring: { id: string; name: string; ends_on: string }[] } | undefined;
  const requests = data.requests as { inclusion: Record<string, number>; update: Record<string, number> } | undefined;
  const statusLabels = EDITORIAL_STATUS as Record<EditorialStatus, { label: string }>;
  return (
    <>
      <PageHeader eyebrow="Comercial" title="Indicadores operacionais"
        description="Contagens reais do banco. Indicadores de visitas e cliques serão adicionados quando houver coleta de dados — nenhum número é estimado." />
      <div className="ga-grid-2">
        {data.professionals_by_city ? <ReportTable title="Profissionais por cidade" name="profissionais-por-cidade" rows={data.professionals_by_city as ReportRow[]} /> : null}
        {data.professionals_by_profession ? <ReportTable title="Profissionais por profissão" name="profissionais-por-profissao" rows={data.professionals_by_profession as ReportRow[]} /> : null}
        {data.professionals_by_specialty ? <ReportTable title="Profissionais por especialidade vinculada" name="profissionais-por-especialidade" rows={data.professionals_by_specialty as ReportRow[]} /> : null}
        {data.organizations_by_category ? <ReportTable title="Estabelecimentos por categoria" name="estabelecimentos-por-categoria" rows={data.organizations_by_category as ReportRow[]} /> : null}
        {incomplete ? <ReportTable title="Cadastros incompletos" name="cadastros-incompletos" rows={[
          { label: "Profissionais sem telefone/WhatsApp", total: incomplete.professionals_without_phone },
          { label: "Profissionais sem foto", total: incomplete.professionals_without_photo },
          { label: "Profissionais sem registro", total: incomplete.professionals_without_registration },
          { label: "Estabelecimentos sem logo", total: incomplete.organizations_without_logo },
          { label: "Estabelecimentos sem endereço", total: incomplete.organizations_without_address }]} /> : null}
        {content ? <>
          <ReportTable title="Matérias por situação" name="materias-por-situacao" rows={statusRows(content.articles, statusLabels)} />
          <ReportTable title="Podcasts por situação" name="podcasts-por-situacao" rows={statusRows(content.podcasts, statusLabels)} />
          <ReportTable title="Revistas por situação" name="revistas-por-situacao" rows={statusRows(content.magazines, statusLabels)} />
        </> : null}
        {requests ? <>
          <ReportTable title="Solicitações de inclusão por situação" name="solicitacoes-inclusao" rows={statusRows(requests.inclusion, REQUEST_STATUS)} />
          <ReportTable title="Solicitações de atualização por situação" name="solicitacoes-atualizacao" rows={statusRows(requests.update, REQUEST_STATUS)} />
        </> : null}
        {commercial ? (
          <Card title="Anunciantes e vencimentos (próximos 60 dias)">
            <p>{commercial.advertisers_active} ativo(s) · {commercial.advertisers_inactive} inativo(s)</p>
            {commercial.expiring.length ? <ul className="ga-plain-list">{commercial.expiring.map((item) => <li key={item.id}><Link href={`/admin/anunciantes/?id=${item.id}`}>{item.name}</Link> · vence em {formatDate(item.ends_on)}</li>)}</ul>
              : <EmptyState title="Nenhum contrato vencendo nos próximos 60 dias." />}
          </Card>
        ) : null}
      </div>
      <p className="ga-note"><ExternalLink size={14} aria-hidden="true" /> Estrutura preparada para indicadores de visitas e cliques (etapa de métricas), sem dados simulados.</p>
    </>
  );
}

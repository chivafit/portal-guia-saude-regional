"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, Download, ExternalLink, Plus, Save, Search } from "lucide-react";
import { clearPaymentAttempt, paymentAttemptId } from "@/lib/admin/payment-attempt";
import { getSupabase } from "@/lib/supabase/client";
import { EDITORIAL_STATUS, SLUG_PATTERN, downloadText, formatDate, formatDateTime, formatMoney, searchTerm, toCsv, type EditorialStatus } from "@/lib/admin/format";
import { htmlToText, sanitizeHtml, textToHtml } from "@/lib/admin/sanitize";
import type { Field, Filter, Resource } from "@/lib/admin/resources";
import { useAdmin, useOptions } from "./AdminShell";
import { FieldInput } from "./fields";
import {
  Badge, Button, Card, EmptyState, ErrorState, FeaturedBadge, KeyValue, PageHeader, Pagination, Skeleton, StatusBadge, Tabs,
  errorMessage, must, useConfirm, useQuery, useToast,
} from "./ui";

const PAGE_SIZE = 25;
type Row = Record<string, unknown>;

export function getPath(row: Row | null | undefined, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) => (value && typeof value === "object" ? (value as Row)[key] : undefined), row);
}

function cell(row: Row, column: Resource["columns"][number]): ReactNode {
  const value = getPath(row, column.key);
  switch (column.kind) {
    case "status": return <StatusBadge status={String(value)} />;
    case "featured": return <FeaturedBadge kind={value as string | null} />;
    case "date": return formatDate(value as string);
    case "datetime": return <span className="ga-table-date">{formatDateTime(value as string)}</span>;
    case "bool": return value ? <Badge tone="ok">Sim</Badge> : <Badge tone="muted">Não</Badge>;
    case "badge": return value ? <Badge>{column.options?.find((option) => option.value === value)?.label ?? String(value)}</Badge> : <span className="ga-muted">—</span>;
    case "money": return value === null || value === undefined ? <span className="ga-muted">—</span> : formatMoney(Number(value));
    case "image":
      // eslint-disable-next-line @next/next/no-img-element
      return value ? <img className="ga-thumb" src={String(value)} alt="" loading="lazy" /> : <span className="ga-thumb is-empty" role="img" aria-label="Sem imagem">{String(row.name ?? row.title ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("") || "—"}</span>;
    default:
      if (Array.isArray(value)) return value.length ? value.join(", ") : <span className="ga-muted">—</span>;
      return value === null || value === undefined || value === "" ? <span className="ga-muted">—</span> : String(value);
  }
}

function FilterSelect({ filter, value, onChange }: { filter: Filter; value: string; onChange: (value: string) => void }) {
  const remote = useOptions(filter.ref?.table, filter.ref?.label, filter.ref?.filter, filter.ref?.table === "organizations" && filter.ref.label === "category");
  const options = filter.options ?? remote;
  return (
    <label className="ga-filter">
      <span>{filter.label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Todos</option>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function applyFilters(query: any, resource: Resource, term: string, filters: Record<string, string>) {
  let next = query;
  if (term && resource.searchColumns.length) next = next.or(resource.searchColumns.map((column) => `${column}.ilike.%${term}%`).join(","));
  for (const filter of resource.filters) {
    const value = filters[filter.key];
    if (!value) continue;
    if (filter.mode === "eq") next = next.eq(filter.key, value);
    else if (filter.mode === "bool") next = next.eq(filter.key, value === "true");
    else if (filter.mode === "featured") next = value === "none" ? next.eq("featured", false) : next.eq("featured_kind", value);
    else if (filter.mode === "embed" && filter.embed) next = next.eq(`${filter.embed.table}.${filter.embed.column}`, value);
  }
  return next;
}

function selectWithEmbeds(resource: Resource, filters: Record<string, string>, base = resource.select): string {
  const embeds = resource.filters.filter((filter) => filter.mode === "embed" && filter.embed && filters[filter.key])
    .map((filter) => `${filter.embed!.table}!inner(${filter.embed!.column})`);
  return [base, ...embeds].join(", ");
}

export function ResourceList({ resource, extra }: { resource: Resource; extra?: ReactNode }) {
  const { can } = useAdmin();
  const toast = useToast();
  const params = useSearchParams();
  const [query, setQuery] = useState("");
  // Filtros iniciais pela URL (ex.: /admin/pagamentos/?status=paid), só para filtros declarados.
  const [filters, setFilters] = useState<Record<string, string>>(() =>
    Object.fromEntries(resource.filters.map((filter) => [filter.key, params.get(filter.key) ?? ""]).filter(([, value]) => value)));
  const [sort, setSort] = useState(resource.orderBy);
  const [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const term = searchTerm(query);
  const hasFilters = Boolean(query.trim()) || Object.values(filters).some(Boolean);
  const clearFilters = () => { setQuery(""); setFilters({}); setPage(0); };
  const key = JSON.stringify([resource.key, term, filters, sort, page]);

  const { data, error, loading, reload } = useQuery(key, async () => {
    let request: any = getSupabase().from(resource.table).select(selectWithEmbeds(resource, filters), { count: "exact" });
    request = applyFilters(request, resource, term, filters)
      .order(sort.column, { ascending: sort.ascending, nullsFirst: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (sort.column !== "id") request = request.order("id");
    const result = await request;
    return { rows: must<Row[]>(result), total: result.count ?? 0 };
  });

  const setFilter = (name: string, value: string) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setPage(0);
  };

  async function exportCsv() {
    setExporting(true);
    try {
      const simple = resource.fields.filter((field) => !field.key.includes(".") && !["m2m", "readonly", "richtext", "locations"].includes(field.type));
      const columns = [{ key: "id", label: "ID" }, ...simple.map((field) => ({ key: field.key, label: field.label })),
        ...(resource.workflow ? [{ key: "editorial_status", label: "Situação" }] : [])];
      const all: Row[] = [];
      for (let offset = 0; offset < 20000; offset += 1000) {
        let request: any = getSupabase().from(resource.table).select(selectWithEmbeds(resource, filters, [...new Set(columns.map((column) => column.key))].join(", ")));
        request = applyFilters(request, resource, term, filters).order("id").range(offset, offset + 999);
        const rows = must<Row[]>(await request);
        all.push(...rows);
        if (rows.length < 1000) break;
      }
      const date = new Date().toISOString().slice(0, 10);
      downloadText(`${resource.key}-${date}.csv`, toCsv(all, columns));
      toast("success", `${all.length} registros exportados.`);
    } catch (exportError) {
      toast("error", errorMessage(exportError));
    } finally {
      setExporting(false);
    }
  }

  const toggleSort = (column: string) => {
    setSort((current) => ({ column, ascending: current.column === column ? !current.ascending : true }));
    setPage(0);
  };

  return (
    <>
      <PageHeader title={resource.title} description={resource.description}
        actions={<>
          {resource.csvPermission && can(resource.csvPermission) ? <Button onClick={exportCsv} loading={exporting}><Download size={16} aria-hidden="true" />Exportar CSV</Button> : null}
          {can(resource.permission) ? <Link className="ga-button is-primary" href={`${resource.path}?novo=1`}><Plus size={16} aria-hidden="true" />{["specialties", "cities", "articles", "magazines", "commercial_promotions", "ad_bookings"].includes(resource.key) ? "Nova" : "Novo"} {resource.singular}</Link> : null}
        </>} />
      {extra}
      <div className="ga-toolbar">
        {resource.searchColumns.length ? (
          <label className="ga-filter is-search">
            <span className="ga-visually-hidden">Buscar</span>
            <Search size={16} aria-hidden="true" />
            <input type="search" value={query} placeholder="Buscar…" onChange={(event) => { setQuery(event.target.value); setPage(0); }} />
          </label>
        ) : null}
        {resource.filters.map((filter) => <FilterSelect key={filter.key} filter={filter} value={filters[filter.key] ?? ""} onChange={(value) => setFilter(filter.key, value)} />)}
        {hasFilters ? <Button variant="ghost" onClick={clearFilters}>Limpar filtros</Button> : null}
      </div>
      <div className="ga-list-summary" role="status" aria-live="polite">
        {loading ? "Atualizando resultados…" : error ? "Não foi possível carregar os resultados." : data ? `${data.total.toLocaleString("pt-BR")} ${data.total === 1 ? "registro encontrado" : "registros encontrados"}` : ""}
      </div>
      {error ? <ErrorState message={error} onRetry={reload} /> : null}
      <div className="ga-table-wrap" aria-busy={loading}>
        <table className="ga-table" aria-label={resource.title}>
          <thead>
            <tr>
              {resource.columns.map((column) => (
                <th key={column.key} scope="col" aria-sort={sort.column === column.key ? (sort.ascending ? "ascending" : "descending") : undefined}>
                  {column.sortable ? (
                    <button type="button" onClick={() => toggleSort(column.key)}>
                      {column.label}{sort.column === column.key ? (sort.ascending ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />) : null}
                    </button>
                  ) : <span className={column.label ? "" : "ga-visually-hidden"}>{column.label || "Imagem"}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={resource.columns.length}><Skeleton rows={8} /></td></tr>
            ) : error ? (
              <tr><td colSpan={resource.columns.length}>Não foi possível carregar os registros.</td></tr>
            ) : data?.rows.length ? data.rows.map((row) => (
              <tr key={String(row.id)} className={loading ? "is-stale" : ""}>
                {resource.columns.map((column, index) => (
                  <td key={column.key} data-label={column.label}>
                    {index === resource.columns.findIndex((item) => item.kind !== "image") ? (
                      <Link href={`${resource.path}?id=${row.id}`} className="ga-row-link">{cell(row, column)}</Link>
                    ) : cell(row, column)}
                  </td>
                ))}
              </tr>
            )) : (
              <tr><td colSpan={resource.columns.length}>
                <EmptyState title={term || Object.values(filters).some(Boolean) ? "Nenhum registro encontrado com estes filtros." : "Nenhum registro cadastrado ainda."}>
                  {hasFilters ? <Button onClick={clearFilters}>Limpar filtros</Button> : can(resource.permission) ? <Link href={`${resource.path}?novo=1`}>Cadastrar {resource.singular}</Link> : null}
                </EmptyState>
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
      {data && !loading && !error ? <Pagination page={page} pageSize={PAGE_SIZE} total={data.total} onPage={setPage} /> : null}
    </>
  );
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ------------------------------------------------------------ edição */

function jsonPath(field: Field): [string, string] | null {
  const dot = field.key.indexOf(".");
  return dot > 0 ? [field.key.slice(0, dot), field.key.slice(dot + 1)] : null;
}

/** Valores iniciais vindos da URL (?campo=valor), só para campos declarados em `prefill`. */
function prefillValues(resource: Resource, params: URLSearchParams): Row {
  const values: Row = {};
  for (const key of resource.prefill ?? []) {
    const raw = params.get(key);
    if (raw === null || raw === "") continue;
    const field = resource.fields.find((item) => item.key === key);
    if (field?.type === "number" || field?.type === "money") {
      const number = Number(raw);
      if (Number.isFinite(number)) values[key] = number;
    } else if (field?.type === "boolean") values[key] = raw === "true";
    else if (field?.type === "date") { if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) values[key] = raw; }
    else if (field?.type === "select") { if (field.options?.some((option) => option.value === raw)) values[key] = raw; }
    else if (/^[0-9a-f-]{36}$/i.test(raw)) values[key] = raw;
  }
  return values;
}

function initialValues(resource: Resource, row: Row | null, links: Record<string, string[]>, prefill: Row = {}): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of resource.fields) {
    const path = jsonPath(field);
    if (field.type === "m2m") values[field.key] = links[field.key] ?? [];
    else if (path) values[field.key] = (row?.[path[0]] as Row | undefined)?.[path[1]] ?? (field.type === "list" || field.type === "locations" ? [] : "");
    else if (field.type === "richtext") values[field.key] = (row?.[field.key] as string) || textToHtml(String(row?.body ?? ""));
    else values[field.key] = row ? row[field.key] ?? null : prefill[field.key] ?? resource.defaults?.[field.key] ?? null;
  }
  return values;
}

function validate(resource: Resource, values: Record<string, unknown>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of resource.fields) {
    const value = values[field.key];
    const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && !value.length);
    if (field.required && empty && field.type !== "boolean") errors[field.key] = "Campo obrigatório.";
    else if (!empty && field.maxLength && typeof value === "string" && value.length > field.maxLength) errors[field.key] = `Máximo de ${field.maxLength} caracteres.`;
    else if (!empty && field.type === "slug" && !SLUG_PATTERN.test(String(value))) errors[field.key] = "Use letras minúsculas, números e hífens.";
    else if (!empty && field.validate) {
      const problem = field.validate(value);
      if (problem) errors[field.key] = problem;
    }
  }
  const starts = values.starts_at as string | undefined;
  const ends = values.ends_at as string | undefined;
  if (starts && ends && new Date(ends) <= new Date(starts)) errors.ends_at = "O término deve ser depois do início.";
  return errors;
}

function buildPayload(resource: Resource, row: Row | null, values: Record<string, unknown>, canEdit: (field: Field) => boolean): Row {
  const payload: Row = {};
  for (const field of resource.fields) {
    if (field.type === "m2m" || field.type === "readonly" || !canEdit(field)) continue;
    let value = values[field.key];
    if (field.type === "list") value = Array.isArray(value) ? (value as string[]).map((item) => item.trim()).filter(Boolean) : [];
    if (field.type === "tags" || field.type === "images" || field.type === "uuids") value = Array.isArray(value) ? value : [];
    if (field.type === "locations") value = Array.isArray(value) ? (value as Row[]).filter((item) => Object.values(item).some((part) => String(part ?? "").trim())) : [];
    if (typeof value === "string" && !["richtext"].includes(field.type)) value = value.trim() === "" ? null : value.trim();
    const path = jsonPath(field);
    if (path) {
      const base = (payload[path[0]] as Row | undefined) ?? { ...((row?.[path[0]] as Row | undefined) ?? {}) };
      base[path[1]] = value ?? (field.type === "list" || field.type === "locations" ? [] : "");
      payload[path[0]] = base;
    } else if (field.type === "richtext") {
      const clean = sanitizeHtml(String(value ?? ""));
      payload[field.key] = clean || null;
      if (resource.table === "articles") payload.body = htmlToText(clean) || null;
    } else {
      payload[field.key] = value;
    }
  }
  if (resource.table === "professionals" && Object.hasOwn(payload, "photo_url") &&
      (payload.photo_url ?? null) !== (row?.photo_url ?? null)) {
    const publicProfile = (payload.public_profile ?? row?.public_profile ?? {}) as Row;
    payload.public_profile = {
      ...publicProfile,
      imageUrl: payload.photo_url ?? "",
      hasRealPhoto: Boolean(payload.photo_url),
    };
  }
  return payload;
}

function HistoryPanel({ table, id, slug }: { table: string; id: string; slug?: string }) {
  const { data, error, loading } = useQuery(`history:${table}:${id}`, async () => {
    const [history, slugs] = await Promise.all([
      getSupabase().rpc("admin_entity_history", { p_table: table, p_id: id, p_slug: slug ?? null }),
      getSupabase().from("slug_history").select("old_slug, new_slug, changed_at").eq("entity_type", table).eq("entity_id", id).order("changed_at", { ascending: false }),
    ]);
    return { events: must<{ id: number; action: string; occurred_at: string; actor: string; details: { changed?: string[]; values?: Record<string, { old: unknown; new: unknown }> } }[]>(history), slugs: (slugs.data ?? []) as Row[] };
  });
  if (loading) return <Skeleton rows={4} />;
  if (error) return <ErrorState message={error} />;
  return (
    <div className="ga-history">
      {data?.slugs.length ? (
        <Card title="Endereços anteriores (redirecionar na etapa 10)">
          <ul className="ga-plain-list">{data.slugs.map((item) => <li key={String(item.changed_at)}>/{String(item.old_slug)} → /{String(item.new_slug)} · {formatDateTime(String(item.changed_at))}</li>)}</ul>
        </Card>
      ) : null}
      {data?.events.length ? (
        <ol className="ga-timeline">
          {data.events.map((event) => (
            <li key={event.id}>
              <strong>{actionLabel(event.action)}</strong>
              <span>{event.actor} · {formatDateTime(event.occurred_at)}</span>
              {event.details?.values && Object.keys(event.details.values).length ? (
                <small>{Object.entries(event.details.values).map(([key, change]) => `${key}: ${fmt(change.old)} → ${fmt(change.new)}`).join(" · ")}</small>
              ) : event.details?.changed?.length ? <small>Campos alterados: {event.details.changed.join(", ")}</small> : null}
            </li>
          ))}
        </ol>
      ) : <EmptyState title="Sem alterações registradas para este registro." />}
    </div>
  );
}

const fmt = (value: unknown) => (value === null || value === undefined ? "vazio" : typeof value === "string" ? (EDITORIAL_STATUS[value as EditorialStatus]?.label ?? value) : JSON.stringify(value));

export function actionLabel(action: string): string {
  const [, op] = action.split(".");
  return ({ insert: "Criado", update: "Alterado", delete: "Removido", publication: "Publicação/destaque alterado" } as Record<string, string>)[op] ?? action;
}

const TRANSITIONS: { from: EditorialStatus[]; to: EditorialStatus; label: string; publish?: boolean; confirm?: string; tone?: "primary" | "danger" }[] = [
  { from: ["draft"], to: "in_review", label: "Enviar para revisão" },
  { from: ["draft", "in_review"], to: "approved", label: "Aprovar", publish: true },
  { from: ["approved", "in_review", "draft"], to: "published", label: "Marcar como pronto para o portal", publish: true, tone: "primary",
    confirm: "O registro ficará marcado como publicado no banco de dados. O site público ainda usa o conteúdo atual; a exibição automática dos dados do painel será ativada na etapa 10." },
  { from: ["in_review", "approved"], to: "draft", label: "Devolver para rascunho" },
  { from: ["published"], to: "approved", label: "Retirar da publicação", publish: true, confirm: "O registro deixará de estar marcado como publicado." },
  { from: ["draft", "in_review", "approved", "published"], to: "archived", label: "Arquivar", publish: true, tone: "danger", confirm: "O registro será arquivado (não é excluído e pode ser restaurado)." },
  { from: ["archived"], to: "draft", label: "Restaurar como rascunho", publish: true },
];

export function ResourceEditor({ resource, id }: { resource: Resource; id: string | null }) {
  const { can, state } = useAdmin();
  const paymentUserId = state.session?.user.id;
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const confirm = useConfirm();
  const prefill = useMemo(() => (id ? {} : prefillValues(resource, new URLSearchParams(params.toString()))), [id, resource, params]);
  const [tab, setTab] = useState("data");
  const sectionPrefix = useId();
  const [values, setValues] = useState<Record<string, unknown> | null>(null);
  const [baseline, setBaseline] = useState("");
  const [loadedKey, setLoadedKey] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [slugUnlocked, setSlugUnlocked] = useState(false);
  const [slugTouched, setSlugTouched] = useState(false);
  const editable = can(resource.permission);

  const { data, error, loading, reload } = useQuery(`edit:${resource.key}:${id ?? "new"}`, async () => {
    if (!id) return { row: null as Row | null, links: {} as Record<string, string[]> };
    const supabase = getSupabase();
    const row = must<Row>(await supabase.from(resource.table).select(resource.editSelect ?? "*").eq("id", id).single());
    const links: Record<string, string[]> = {};
    for (const field of resource.fields.filter((item) => item.type === "m2m" && item.join)) {
      const result = await supabase.from(field.join!.table).select(field.join!.other).eq(field.join!.self, id);
      links[field.key] = ((result.data ?? []) as unknown as Row[]).map((item) => String(item[field.join!.other]));
    }
    return { row, links };
  });

  const dataKey = data ? `${resource.key}:${String(data.row?.id ?? "new")}:${String(data.row?.updated_at ?? "")}` : "";
  useEffect(() => {
    if (!data || dataKey === loadedKey) return;
    queueMicrotask(() => {
      if (resource.key === "commercial_payments" && data.row && paymentUserId) {
        try {
          clearPaymentAttempt(sessionStorage, paymentUserId, String(data.row.id));
        } catch {
          // Storage may be unavailable in restrictive browser modes.
        }
      }
      const initial = initialValues(resource, data.row, data.links, prefill);
      setValues(initial);
      setBaseline(JSON.stringify(initial));
      setLoadedKey(dataKey);
    });
  }, [data, dataKey, loadedKey, resource, prefill, paymentUserId]);

  const row = data?.row ?? null;
  const status = (row?.editorial_status as EditorialStatus | undefined) ?? "draft";
  const canEditField = (field: Field) => editable && (!field.editPermission || can(field.editPermission));
  const sections = useMemo(() => [...new Set(resource.fields.map((field) => field.section ?? "Dados"))], [resource]);
  const title = row ? String(getPath(row, resource.titleField) ?? "") : `${["specialties", "cities", "articles", "magazines", "commercial_promotions", "ad_bookings"].includes(resource.key) ? "Nova" : "Novo"} ${resource.singular}`;
  const publicPath = row && resource.publicPath ? resource.publicPath(row) : null;

  if (loading && !values) return <Skeleton rows={10} />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!values) return <Skeleton rows={10} />;

  const set = (field: Field, value: unknown) => {
    setValues((current) => {
      const next = { ...(current ?? {}), [field.key]: value };
      if (!row) {
        const slugField = resource.fields.find((item) => item.type === "slug" && item.slugFrom === field.key);
        if (slugField && !slugTouched) next[slugField.key] = String(value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120);
      }
      return next;
    });
    if (field.type === "slug") setSlugTouched(true);
    if (errors[field.key]) setErrors((current) => ({ ...current, [field.key]: "" }));
  };

  async function unlockSlug() {
    const ok = await confirm({
      title: "Alterar o endereço público?",
      message: "Links já compartilhados usam o endereço atual. O endereço antigo fica registrado no histórico e reservado para redirecionamento na etapa 10.",
      confirmLabel: "Quero alterar",
    });
    if (ok) setSlugUnlocked(true);
  }

  /** Salva o formulário; devolve true se tudo foi gravado. */
  async function save(): Promise<boolean> {
    if (!values) return false;
    const found = validate(resource, values);
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      toast("error", "Revise os campos destacados.");
      return false;
    }
    setSaving(true);
    let createdId: string | null = null;
    try {
      const supabase = getSupabase();
      const payload = buildPayload(resource, row, values, canEditField);
      if (resource.key === "commercial_payments" && row && !values.duplicate_justification) delete payload.duplicate_justification;
      let savedId = id;
      if (row) {
        const update = supabase.from(resource.table).update(payload).eq("id", id);
        if (resource.key === "commercial_contracts" && (payload.status === "ended" || payload.status === "cancelled")) {
          const { data: saved, error: updateError } = await update.select("status").single();
          if (updateError) throw updateError;
          if (saved?.status !== payload.status) throw new Error("O encerramento do contrato não foi confirmado pelo banco.");
        } else {
          const { error: updateError } = await update;
          if (updateError) throw updateError;
        }
      } else {
        // Campos somente leitura pré-preenchidos (ex.: contrato de origem de uma renovação).
        const fixed = Object.fromEntries(resource.fields.filter((field) => field.type === "readonly" && prefill[field.key] !== undefined).map((field) => [field.key, prefill[field.key]]));
        const insertPayload = { ...(resource.defaults ?? {}), ...fixed, ...payload };
        if (resource.key === "commercial_payments") {
          if (!paymentUserId) throw new Error("Entre novamente para lançar o pagamento.");
          const { data: paymentId, error: paymentError } = await supabase.rpc("commercial_create_payment", {
            p_id: paymentAttemptId(sessionStorage, paymentUserId), p_payment: insertPayload,
          });
          if (paymentError) throw paymentError;
          savedId = String(paymentId);
        } else {
          const { data: created, error: insertError } = await supabase.from(resource.table).insert(insertPayload).select("id").single();
          if (insertError) throw insertError;
          savedId = String((created as Row).id);
        }
        createdId = savedId;
      }
      for (const field of resource.fields.filter((item) => item.type === "m2m" && item.join && canEditField(item))) {
        const join = field.join!;
        const before = new Set(data?.links[field.key] ?? []);
        const after = new Set((values[field.key] as string[]) ?? []);
        const removed = [...before].filter((item) => !after.has(item));
        const added = [...after].filter((item) => !before.has(item));
        if (removed.length) {
          const { error: deleteError } = await supabase.from(join.table).delete().eq(join.self, savedId).in(join.other, removed);
          if (deleteError) throw deleteError;
        }
        if (added.length) {
          const { error: linkError } = await supabase.from(join.table).insert(added.map((other) => ({ [join.self]: savedId, [join.other]: other })));
          if (linkError) throw linkError;
        }
      }
      toast("success", row ? "Alterações salvas no banco de dados." : resource.workflow ? "Registro cadastrado como rascunho." : "Registro salvo no banco de dados.");
      setSlugUnlocked(false);
      if (!row) router.replace(`${resource.path}?id=${savedId}`);
      else reload();
      return true;
    } catch (saveError) {
      if (createdId) {
        // O registro principal já foi gravado: abre-o em edição para não duplicar ao tentar de novo.
        toast("error", `Registro criado, mas os vínculos não foram salvos: ${errorMessage(saveError)} Revise e salve novamente.`);
        router.replace(`${resource.path}?id=${createdId}`);
      } else toast("error", errorMessage(saveError));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function transition(to: EditorialStatus, message?: string) {
    // Alterações não salvas são gravadas (e validadas) antes de mudar a situação.
    if (values && JSON.stringify(values) !== baseline) {
      const ok = await confirm({ title: "Há alterações não salvas", message: "As alterações do formulário serão salvas antes de mudar a situação.", confirmLabel: "Salvar e continuar" });
      if (!ok || !(await save())) return;
    }
    if (message && !(await confirm({ title: "Confirmar mudança de situação", message, confirmLabel: "Confirmar" }))) return;
    const { error: statusError } = await getSupabase().from(resource.table).update({ editorial_status: to }).eq("id", id);
    if (statusError) toast("error", errorMessage(statusError));
    else {
      toast("success", to === "published" ? "Marcado como pronto para o portal (salvo no banco)." : `Situação alterada para “${EDITORIAL_STATUS[to].label}”.`);
      reload();
    }
  }

  const dirty = JSON.stringify(values) !== baseline;
  const publishAllowed = can(resource.publishPermission ?? resource.permission);
  const transitions = resource.workflow && row && editable ? TRANSITIONS.filter((item) => item.from.includes(status) && (!item.publish || publishAllowed)) : [];

  return (
    <>
      <PageHeader eyebrow={resource.title} title={title || "Sem título"}
        description={row && resource.workflow ? <span className="ga-status-line"><StatusBadge status={status} /> {EDITORIAL_STATUS[status]?.hint}</span> : undefined}
        actions={<>
          <Link className="ga-button is-ghost" href={resource.path}><ArrowLeft size={16} aria-hidden="true" />Voltar à lista</Link>
          {publicPath ? <a className="ga-button is-ghost" href={publicPath} target="_blank" rel="noreferrer"><ExternalLink size={16} aria-hidden="true" />Página atual no portal</a> : null}
        </>} />
      {!editable ? <p className="ga-note">Você pode consultar, mas não editar este módulo.</p> : null}
      {row ? <Tabs label="Seções do registro" active={tab} onChange={setTab} tabs={[{ key: "data", label: "Dados" }, { key: "history", label: "Histórico" }]} /> : null}
        {resource.key === "commercial_contracts" && (row?.status === "ended" || row?.status === "cancelled") ? (
          <section className="ga-card" aria-label="Revisão de benefícios públicos">
            <p><Badge tone="warn">Pendência operacional</Badge> Revise os benefícios públicos deste contrato.</p>
            <p>Confira se existe outro contrato vigente que mantenha cada benefício. Retire os destaques e encerre as veiculações sem cobertura. Confira a retirada no portal após a publicação.</p>
            <p><Link href="/admin/destaques/">Revisar destaques</Link>{" · "}<Link href="/admin/veiculacoes/">Revisar veiculações</Link></p>
          </section>
        ) : null}
      {tab === "history" && row ? <HistoryPanel table={resource.table} id={String(row.id)} slug={row.slug as string | undefined} /> : (
        <form className="ga-form" onSubmit={(event) => { event.preventDefault(); if (!saving && editable) void save(); }} noValidate>
          {sections.length > 1 ? <nav className="ga-editor-sections" aria-label="Seções do formulário">
            {sections.map((section, index) => <a key={section} href={`#${sectionPrefix}-${index}`}>{section}</a>)}
          </nav> : null}
          {sections.map((section, index) => (
            <div key={section} id={`${sectionPrefix}-${index}`} className="ga-editor-section">
            <Card title={sections.length > 1 ? section : undefined}>
              <div className="ga-form-grid">
                {resource.fields.filter((field) => (field.section ?? "Dados") === section).map((field) => (
                  <FieldInput key={field.key} field={field} value={values[field.key]} values={values} error={errors[field.key]}
                    onChange={(value) => set(field, value)} disabled={!canEditField(field)}
                    slugLocked={field.type === "slug" && Boolean(row) && !slugUnlocked} onUnlockSlug={unlockSlug} />
                ))}
              </div>
            </Card>
            </div>
          ))}
          {row ? (
            <Card title="Informações do registro">
              <KeyValue items={[
                { label: "Criado em", value: formatDateTime(row.created_at as string) },
                { label: "Atualizado em", value: formatDateTime(row.updated_at as string) },
                { label: "Identificador", value: <code>{String(row.id)}</code> },
              ]} />
            </Card>
          ) : null}
          {editable ? (
            <div className="ga-actionbar">
              <div className="ga-actionbar-status">
                <span className="ga-editor-save-state" role="status">{saving ? "Salvando…" : dirty ? "Alterações não salvas" : row ? "Sem alterações pendentes" : "Novo registro"}</span>
                {transitions.map((item) => (
                  <Button key={item.label} size="sm" variant={item.tone === "danger" ? "danger" : item.tone === "primary" ? "primary" : "secondary"}
                    disabled={saving} onClick={() => transition(item.to, item.confirm)}>{item.label}</Button>
                ))}
              </div>
              <Button type="submit" variant="primary" loading={saving}><Save size={16} aria-hidden="true" />{row ? "Salvar alterações" : "Salvar rascunho"}</Button>
            </div>
          ) : null}
        </form>
      )}
    </>
  );
}

/** Página de módulo: lista, ou edição quando há ?id= / ?novo=1 na URL. */
export function ResourcePage({ resource, listExtra, editorExtra }: { resource: Resource; listExtra?: ReactNode; editorExtra?: (id: string) => ReactNode }) {
  const params = useSearchParams();
  const id = params.get("id");
  const isNew = params.get("novo") === "1";
  if (id || isNew) {
    return (
      <>
        <ResourceEditor key={id ?? "new"} resource={resource} id={id} />
        {id && editorExtra ? editorExtra(id) : null}
      </>
    );
  }
  return <ResourceList resource={resource} extra={listExtra} />;
}


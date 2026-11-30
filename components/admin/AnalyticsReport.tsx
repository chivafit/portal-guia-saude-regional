"use client";

// Etapa 14: indicadores de uso (agregados, sem identificar pessoas) no painel da equipe.
import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { downloadText, formatDate, toCsv } from "@/lib/admin/format";
import { Button, Card, EmptyState, ErrorState, Skeleton, Stat, must, useQuery } from "./ui";

type Row = { label: string; total: number; page_type?: string };
type Analytics = {
  updated_until: string | null;
  by_day: { day: string; views: number | null; contacts: number | null; searches: number | null; leads: number | null }[];
  views_by_section: Row[]; top_profiles: Row[]; contacts_by_channel: Row[]; top_contacted: Row[];
  searches_without_results: Row[]; top_searches: Row[]; leads: number; app_opens: number;
  vitals: { label: string; p75: number; samples: number }[];
};

const SECTION: Record<string, string> = {
  home: "Início", professional: "Perfis de profissionais", organization: "Estabelecimentos", article: "Matérias", podcast: "Podcast",
  magazine: "Revista", anuncie: "Anuncie", search: "Busca", city: "Cidades", content: "Conteúdos", other: "Outras páginas",
};
const CHANNEL: Record<string, string> = { phone: "Telefone", whatsapp: "WhatsApp", map: "Mapa", site: "Site", email: "E-mail" };
// Limites de "bom" do Web Vitals (Google): LCP 2,5 s, INP 200 ms, CLS 0,1, FCP 1,8 s, TTFB 0,8 s.
const VITAL_GOOD: Record<string, number> = { LCP: 2500, INP: 200, CLS: 0.1, FCP: 1800, TTFB: 800 };

const iso = (date: Date) => date.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86_400_000));
const sum = (rows: Analytics["by_day"], key: "views" | "contacts" | "searches") => rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);

function RowsCard({ title, name, rows, labels, empty }: { title: string; name: string; rows: Row[]; labels?: Record<string, string>; empty: string }) {
  const view = rows.map((row) => ({ ...row, label: labels?.[row.label] ?? row.label }));
  return (
    <Card title={title} actions={view.length ? <Button size="sm" variant="ghost" onClick={() => downloadText(`${name}.csv`, toCsv(view as unknown as Record<string, unknown>[], [{ key: "label", label: title }, { key: "total", label: "Total" }]))}><Download size={14} aria-hidden="true" />CSV</Button> : null}>
      {view.length ? (
        <table className="ga-table is-compact">
          <thead><tr><th scope="col">Item</th><th scope="col">Total</th></tr></thead>
          <tbody>{view.map((row) => <tr key={`${row.page_type ?? ""}${row.label}`}><td>{row.label}</td><td>{row.total}</td></tr>)}</tbody>
        </table>
      ) : <EmptyState title={empty} />}
    </Card>
  );
}

export function AnalyticsReport() {
  const [period, setPeriod] = useState(30);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState("");
  const from = daysAgo(period), to = daysAgo(0);
  const { data, error, loading, reload } = useQuery(`analytics:${from}:${to}`, async () =>
    must<Analytics>(await getSupabase().rpc("admin_analytics", { p_from: from, p_to: to })));

  async function refresh() {
    setRefreshing(true); setNotice("");
    const { error: rollupError } = await getSupabase().rpc("analytics_rollup", { p_from: daysAgo(Math.min(period, 90)), p_to: to });
    setRefreshing(false);
    if (rollupError) setNotice("Não foi possível atualizar agora. Tente novamente.");
    else { setNotice("Números atualizados."); reload(); }
  }

  return (
    <section aria-labelledby="uso-title" className="ga-analytics">
      <div className="ga-row-between">
        <h2 id="uso-title" className="ga-subtitle">Uso do portal</h2>
      </div>
      <div className="ga-toolbar">
        <label className="ga-filter">
          <span>Período</span>
          <select value={period} onChange={(event) => setPeriod(Number(event.target.value))}>
            <option value={7}>Últimos 7 dias</option><option value={30}>Últimos 30 dias</option><option value={90}>Últimos 90 dias</option><option value={365}>Últimos 12 meses</option>
          </select>
        </label>
        <Button size="sm" onClick={refresh} loading={refreshing}><RefreshCw size={14} aria-hidden="true" />Atualizar números</Button>
      </div>
      <p className="ga-note">Contagens agregadas por dia, sem cookies e sem identificar visitantes. {data?.updated_until ? `Dados consolidados até ${formatDate(data.updated_until)}.` : "Ainda não há dados consolidados."} {notice}</p>
      {error ? <ErrorState message={error} onRetry={reload} /> : loading && !data ? <Skeleton rows={6} /> : data ? (
        <>
          <div className="ga-stats ga-stats-five">
            <Stat label="Visualizações" value={sum(data.by_day, "views")} />
            <Stat label="Cliques em contato" value={sum(data.by_day, "contacts")} />
            <Stat label="Buscas" value={sum(data.by_day, "searches")} />
            <Stat label="Pedidos no Anuncie" value={data.leads} />
            <Stat label="Aberturas do app" value={data.app_opens} />
          </div>
          <div className="ga-grid-2">
            <RowsCard title="Buscas sem resultado" name="buscas-sem-resultado" rows={data.searches_without_results} empty="Nenhuma busca sem resultado no período." />
            <RowsCard title="Perfis mais vistos" name="perfis-mais-vistos" rows={data.top_profiles} empty="Sem visualizações de perfis no período." />
            <RowsCard title="Cliques em contato por canal" name="contatos-por-canal" rows={data.contacts_by_channel} labels={CHANNEL} empty="Sem cliques em contato no período." />
            <RowsCard title="Perfis mais contatados" name="perfis-mais-contatados" rows={data.top_contacted} empty="Sem cliques em contato no período." />
            <RowsCard title="Acessos por seção" name="acessos-por-secao" rows={data.views_by_section} labels={SECTION} empty="Sem acessos no período." />
            <RowsCard title="Buscas mais feitas" name="buscas-mais-feitas" rows={data.top_searches} empty="Sem buscas no período." />
            <Card title="Desempenho real (Web Vitals, percentil 75)">
              {data.vitals.length ? (
                <table className="ga-table is-compact">
                  <thead><tr><th scope="col">Métrica</th><th scope="col">p75</th><th scope="col">Amostras</th><th scope="col">Situação</th></tr></thead>
                  <tbody>{data.vitals.map((vital) => (
                    <tr key={vital.label}><td>{vital.label}</td><td>{vital.label === "CLS" ? Number(vital.p75).toFixed(3) : `${Math.round(Number(vital.p75))} ms`}</td><td>{vital.samples}</td>
                      <td>{Number(vital.p75) <= (VITAL_GOOD[vital.label] ?? Infinity) ? "Bom" : "Precisa melhorar"}</td></tr>
                  ))}</tbody>
                </table>
              ) : <EmptyState title="Sem medições no período." />}
            </Card>
          </div>
          <p className="ga-note">Buscas sem resultado indicam lacunas no diretório: vale cadastrar o profissional ou serviço procurado.</p>
        </>
      ) : null}
    </section>
  );
}

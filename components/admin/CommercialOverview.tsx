"use client";

import Link from "next/link";
import { getSupabase } from "@/lib/supabase/client";
import { Button, Card, ErrorState, Skeleton, Stat, useQuery } from "./ui";

async function loadCommercialOverview() {
  const db = getSupabase();
  const results = await Promise.all([
    db.from("advertisers").select("id", { count: "exact", head: true }),
    db.from("advertisers").select("id", { count: "exact", head: true }).eq("active", true),
    db.from("commercial_contracts").select("id", { count: "exact", head: true }).eq("status", "draft"),
    db.from("commercial_contracts").select("id", { count: "exact", head: true }).eq("status", "active"),
  ]);
  return results.map(result => {
    if (result.error) throw result.error;
    if (result.count === null) throw new Error("Contagem comercial indisponível.");
    return result.count;
  });
}

export function CommercialOverview() {
  const { data, loading, error, reload } = useQuery("commercial-overview", loadCommercialOverview);
  return <Card title="Visão comercial" actions={<Button size="sm" onClick={reload} loading={loading}>Atualizar</Button>}>
    {loading ? <Skeleton rows={3} /> : error || !data ? <ErrorState message={error ?? "Dados indisponíveis."} onRetry={reload} /> : <>
      <div className="ga-stats ga-stats-two">
        <Stat label="Anunciantes cadastrados" value={data[0]} />
        <Stat label="Anunciantes marcados como ativos" value={data[1]} />
        <Stat label="Contratos em rascunho" value={data[2]} href="/admin/contratos/?status=draft" />
        <Stat label="Contratos com status vigente" value={data[3]} href="/admin/contratos/?status=active" />
      </div>
      <p className="ga-muted">Contagens dos registros acessíveis à sua conta. Rascunhos não representam propostas enviadas nem receita.</p>
    </>}
    <div className="ga-page-actions">
      <Link className="ga-button is-primary" href="/admin/anunciantes/?novo=1">Novo anunciante</Link>
      <Link className="ga-button is-secondary" href="/admin/contratos/?novo=1">Novo contrato</Link>
      <Link className="ga-button is-secondary" href="/admin/planos/">Planos</Link>
      <Link className="ga-button is-secondary" href="/admin/financeiro/">Financeiro</Link>
    </div>
  </Card>;
}

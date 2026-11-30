"use client";

// Etapa 14: relatório de desempenho do titular. Só agregados do próprio cadastro, por mês.
import { useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/auth/messages";
import { metricsCsv, monthLabel, type MetricRow } from "@/lib/auth/panel";
import { LoadingBlock, Notice } from "./AuthKit";

const n = (value: number | null) => value ?? 0;

export function ReportSection() {
  const [rows, setRows] = useState<MetricRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const today = new Date();
    const from = new Date(today.getFullYear(), today.getMonth() - 11, 1).toLocaleDateString("sv-SE");
    const to = today.toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    getSupabase().rpc("my_metrics", { p_from: from, p_to: to }).then(({ data, error: rpcError }) => {
      if (!active) return;
      if (rpcError) setError(translateAuthError(rpcError));
      setRows((data ?? []) as MetricRow[]);
    });
    return () => { active = false; };
  }, []);

  function download() {
    if (!rows?.length) return;
    const blob = new Blob(["﻿" + metricsCsv(rows)], { type: "text/csv;charset=utf-8" });
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "relatorio-guia-saude.csv" });
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return (
    <section className="gs-auth-section" aria-labelledby="relatorio-title">
      <h2 id="relatorio-title"><BarChart3 size={18} aria-hidden="true" />Desempenho nos últimos 12 meses</h2>
      <p className="gs-auth-small">Quantas vezes seu perfil foi visto e quantos cliques recebeu em telefone, WhatsApp e mapa. Os números são contagens do site e do app, sem identificar quem visitou.</p>
      <Notice tone="error">{error}</Notice>
      {rows === null ? <LoadingBlock /> : rows.length ? (
        <>
          <div className="gs-panel-table" role="region" aria-labelledby="relatorio-title" tabIndex={0}>
            <table>
              <thead><tr><th scope="col">Mês</th><th scope="col">Cadastro</th><th scope="col">Visualizações</th><th scope="col">Telefone</th><th scope="col">WhatsApp</th><th scope="col">Mapa</th><th scope="col">Outros</th></tr></thead>
              <tbody>{rows.map((row) => (
                <tr key={`${row.month}-${row.page_type}-${row.slug}`}>
                  <td>{monthLabel(row.month)}</td><td>{row.name}</td><td>{n(row.views)}</td><td>{n(row.phone)}</td><td>{n(row.whatsapp)}</td><td>{n(row.map)}</td><td>{n(row.other_contacts)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          <div className="gs-panel-actions">
            <button type="button" className="gs-auth-button is-secondary" onClick={download}><Download size={16} aria-hidden="true" />Baixar CSV</button>
          </div>
        </>
      ) : <p className="gs-auth-small">Ainda não há dados de visitas para o seu cadastro. Os números aparecem a partir do mês em que a medição começar.</p>}
    </section>
  );
}

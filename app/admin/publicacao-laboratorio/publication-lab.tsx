"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

export function PublicationLab() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [reviewed, setReviewed] = useState<{ sha256: string; counts: Record<string, number> }>();
  async function submit(action: "publish" | "rollback" | "review" | "freeze") {
    setBusy(true);
    setMessage("");
    try {
      const { data } = await getSupabase().auth.getSession();
      if (!data.session) {
        setMessage("Entre novamente no painel.");
        return;
      }
      const response = await fetch("/api/central-laboratorio?action=" + action, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${data.session.access_token}`,
          ...(action === "freeze" && reviewed ? { "x-catalog-sha256": reviewed.sha256 } : {}),
        },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) {
        setMessage(response.status === 409 ? "A versão mudou. Confira o estado do laboratório." : "Operação indisponível ou sem permissão.");
        return;
      }
      const result = await response.json();
      if (action === "review") {
        setReviewed(result);
        setMessage("Catálogo conferido. Confirme o envio para homologação.");
      } else if (action === "freeze") {
        setReviewed(undefined);
        setMessage(result.jobId
          ? `Build de laboratório enfileirado. Trabalho ${result.jobId}. SHA-256 ${result.sha256}.`
          : `Catálogo congelado no laboratório. SHA-256 ${result.sha256}.`);
      } else {
        setMessage(`Versão confirmada pelo executor: ${result.revision}.`);
      }
    } catch {
      setMessage("Não foi possível confirmar a operação.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="ga-card">
    <h1>Publicação de laboratório</h1>
    <p>A publicação e o retorno abaixo usam versões sintéticas. A revisão lê apenas as projeções públicas.</p>
    <button type="button" className="ga-button" disabled={busy} onClick={() => void submit("review")}>Conferir catálogo público</button>
    {reviewed ? <div>
      <p>SHA-256 <code>{reviewed.sha256}</code></p>
      <ul>{Object.entries(reviewed.counts).map(([name, count]) => <li key={name}>{name} · {count}</li>)}</ul>
      <button type="button" className="ga-button" disabled={busy} onClick={() => void submit("freeze")}>Congelar para homologação</button>
    </div> : null}
    <button type="button" className="ga-button is-primary" disabled={busy} onClick={() => void submit("publish")}>Publicar conteúdo de teste</button>
    <button type="button" className="ga-button" disabled={busy} onClick={() => void submit("rollback")}>Voltar à versão anterior</button>
    <p role="status">{message}</p>
  </section>;
}

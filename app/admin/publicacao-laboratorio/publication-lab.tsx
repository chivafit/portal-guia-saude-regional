"use client";

import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

export function PublicationLab() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(action: "publish" | "rollback") {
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
        headers: { Authorization: `Bearer ${data.session.access_token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        setMessage(response.status === 409 ? "A versão mudou. Confira o estado do laboratório." : "Operação indisponível ou sem permissão.");
        return;
      }
      const { revision } = await response.json();
      setMessage(`Versão confirmada pelo executor: ${revision}.`);
    } catch {
      setMessage("Não foi possível confirmar a operação.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="ga-card">
    <h1>Publicação de laboratório</h1>
    <p>Estas ações usam apenas versões sintéticas.</p>
    <button type="button" className="ga-button is-primary" disabled={busy} onClick={() => void submit("publish")}>Publicar conteúdo de teste</button>
    <button type="button" className="ga-button" disabled={busy} onClick={() => void submit("rollback")}>Voltar à versão anterior</button>
    <p role="status">{message}</p>
  </section>;
}

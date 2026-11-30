"use client";

import Link from "next/link";
import { useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { useQuery } from "./ui";

export function CommercialDraft({ proposalId, amountCents, plan, contractId, onCreated }: {
  proposalId: string;
  amountCents: number;
  plan: string;
  contractId?: string | null;
  onCreated: (contractId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [startsOn, setStartsOn] = useState("");
  const [promotion, setPromotion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const founder = plan.trim().toLocaleLowerCase("pt-BR") === "fundadores";
  const promotions = useQuery(open && founder ? "crm-founder-promotions" : null, async () => {
    const result = await getSupabase().from("commercial_promotions").select("id,name").eq("kind", "founder").eq("status", "active").order("name");
    if (result.error) throw result.error;
    return result.data;
  });
  if (contractId) {
    const payment = new URLSearchParams({ novo: "1", contract_id: contractId, amount: String(amountCents / 100) });
    return <div className="ga-actions">
      <Link href={`/admin/contratos/?id=${contractId}`}>Abrir contrato</Link>
      <Link href={`/admin/pagamentos/?${payment}`}>Lançar pagamento manual</Link>
    </div>;
  }
  if (!open) return <button type="button" className="ga-button" onClick={() => setOpen(true)}>Gerar contrato em rascunho</button>;
  return <form onSubmit={async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await getSupabase().rpc("crm_create_contract_draft", {
        p_proposal: proposalId, p_starts_on: startsOn, p_promotion: promotion || null,
      });
      if (result.error) {
        setError(result.error.code === "23514" ? result.error.message : "Não foi possível criar o rascunho.");
        return;
      }
      setOpen(false);
      onCreated(result.data);
    } catch {
      setError("Não foi possível criar o rascunho. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }}>
    <label>Início do contrato <input type="date" required value={startsOn} onChange={(event) => setStartsOn(event.target.value)} /></label>
    {founder && <label>Promoção Fundadores <select required value={promotion} onChange={(event) => setPromotion(event.target.value)}>
      <option value="">{promotions.loading ? "Carregando…" : "Selecione a promoção"}</option>
      {promotions.data?.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>}
    {promotions.error && <p role="alert">Promoções indisponíveis.</p>}
    <button className="ga-button is-primary" disabled={busy || !startsOn || (founder && !promotion)}>Confirmar rascunho</button>
    <button type="button" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button>
    {error && <p role="alert">{error}</p>}
  </form>;
}

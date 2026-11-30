"use client";

import { useId, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { formatDate, formatMoney } from "@/lib/admin/format";
import { Button, Card, errorMessage, must, useQuery } from "./ui";

type PaymentOption = { id: string; advertiser: string; amount: number; date: string };
type Scope = { code: string; institution: string; receiving_account_label: string };

export function FinanceControls({ payments, onSaved }: { payments: PaymentOption[]; onSaved: () => void }) {
  const prefix = useId();
  const operation = useRef<string | null>(null);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const scope = useQuery("finance-bank-scopes", async () => must<Scope[]>(
    await getSupabase().from("commercial_bank_scopes").select("code,institution,receiving_account_label").order("institution"),
  ));

  async function save(form: HTMLFormElement, action: "scope" | "refund") {
    if (busy) return;
    setBusy(true);
    setStatus("");
    setError("");
    const data = new FormData(form);
    const value = (name: string) => String(data.get(name) ?? "").trim();
    try {
      if (action === "scope") {
        const result = await getSupabase().from("commercial_bank_scopes").insert({
          code: value("code"), institution: value("institution"), receiving_account_label: value("account"),
        });
        if (result.error) throw result.error;
        scope.reload();
        setStatus("Escopo cadastrado.");
      } else {
        operation.current ??= crypto.randomUUID();
        const result = await getSupabase().rpc("commercial_create_payment_refund", {
          p_id: operation.current, p_payment_id: value("payment"), p_amount: Number(value("amount")),
          p_refunded_on: value("date"), p_reason: value("reason"),
        });
        if (result.error) throw result.error;
        operation.current = null;
        onSaved();
        setStatus("Estorno registrado. A baixa original foi preservada.");
      }
      form.reset();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <div className="ga-grid-2 finance-controls">
    <Card title="Registrar estorno">
      <form className="ga-form" onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget, "refund"); }}>
        <label htmlFor={prefix+"payment"}>Baixa já recebida</label>
        <select id={prefix+"payment"} name="payment" required defaultValue="">
          <option value="" disabled>Selecione o pagamento</option>
          {payments.map((item) => <option key={item.id} value={item.id}>{item.advertiser} · {formatDate(item.date)} · {formatMoney(item.amount)}</option>)}
        </select>
        <label htmlFor={prefix+"amount"}>Valor do estorno</label>
        <input id={prefix+"amount"} name="amount" required type="number" min=".01" step=".01" inputMode="decimal" />
        <label htmlFor={prefix+"date"}>Data efetiva</label>
        <input id={prefix+"date"} name="date" required type="date" />
        <label htmlFor={prefix+"reason"}>Motivo</label>
        <textarea id={prefix+"reason"} name="reason" required minLength={8} maxLength={500} />
        <Button type="submit" variant="primary" disabled={busy || !payments.length}>Registrar estorno</Button>
      </form>
    </Card>
    <Card title="Escopos bancários">
      <form className="ga-form" onSubmit={(event) => { event.preventDefault(); void save(event.currentTarget, "scope"); }}>
        <label htmlFor={prefix+"code"}>Código operacional</label>
        <input id={prefix+"code"} name="code" required pattern="[a-z0-9][a-z0-9_\-]{0,99}" maxLength={100} />
        <label htmlFor={prefix+"institution"}>Instituição</label>
        <input id={prefix+"institution"} name="institution" required maxLength={120} />
        <label htmlFor={prefix+"account"}>Identificação interna da conta</label>
        <input id={prefix+"account"} name="account" required maxLength={120} />
        <Button type="submit" disabled={busy}>Cadastrar escopo</Button>
      </form>
      {scope.error ? <p role="alert">{scope.error}</p> : null}
      {scope.data?.length ? <ul>{scope.data.map((item) => <li key={item.code}>{item.code} · {item.institution} · {item.receiving_account_label}</li>)}</ul> : null}
    </Card>
    {status ? <p role="status">{status}</p> : null}
    {error ? <p role="alert">{error}</p> : null}
  </div>;
}

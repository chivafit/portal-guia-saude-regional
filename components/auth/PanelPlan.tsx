"use client";

// Etapa 13: plano, benefícios e pagamentos do titular. Somente leitura.
// Renovação e mudança de plano viram pedido para a equipe comercial (funil).
import { useEffect, useState } from "react";
import { BadgeCheck, CreditCard, Printer, RefreshCw } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/auth/messages";
import {
  CONTRACT_STATUS, CYCLE, dateBR, money, paymentLabel, type MyContract, type MyPayment,
} from "@/lib/auth/panel";
import { LoadingBlock, Notice, type AuthState } from "./AuthKit";

const todayISO = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/** Comprovante de quitação para imprimir ou salvar em PDF (gerado no navegador). */
function printReceipt(payment: MyPayment) {
  const win = window.open("", "_blank", "width=720,height=640");
  if (!win) return;
  const rows = [
    ["Anunciante", payment.advertiser_name], ["Referente a", payment.contract_label ?? "Contrato"],
    ["Vencimento", dateBR(payment.due_date)], ["Pago em", dateBR(payment.paid_at)],
    ["Forma", payment.method ?? "—"], ["Valor", money(payment.amount)],
    ...(Number(payment.refunded) > 0 ? [["Estornado", money(payment.refunded)]] : []),
  ];
  win.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Comprovante de quitação</title>
<style>body{font:15px/1.5 system-ui,sans-serif;color:#0f2340;max-width:560px;margin:40px auto;padding:0 16px}h1{font-size:20px}table{width:100%;border-collapse:collapse}td{padding:8px 0;border-bottom:1px solid #dde3ee}td:first-child{color:#4a5a70;width:40%}small{color:#4a5a70}</style></head>
<body><h1>Guia Saúde — Comprovante de quitação</h1><table>${rows.map(([k, v]) => `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`).join("")}</table>
<p><small>Documento gerado em ${escapeHtml(new Date().toLocaleString("pt-BR"))} a partir do registro do Guia Saúde. Identificador: ${escapeHtml(payment.id)}</small></p>
<script>window.print()</script></body></html>`);
  win.document.close();
}

function ContractCard({ contract, advertiserId, canRequest }: { contract: MyContract; advertiserId?: string; canRequest: boolean }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function request(kind: "renewal" | "upgrade") {
    if (!advertiserId) return;
    setBusy(true); setNotice(null);
    const { error } = await getSupabase().rpc("request_plan_change", { p_advertiser: advertiserId, p_kind: kind, p_message: message.trim() || null });
    setBusy(false);
    setNotice(error ? { tone: "error", text: translateAuthError(error) } : { tone: "success", text: "Pedido enviado. A equipe comercial entra em contato." });
  }

  return (
    <article className="gs-panel-plan">
      <header>
        <strong>{contract.plan_name ?? contract.title ?? "Plano"}</strong>
        <span className={`gs-auth-badge is-${contract.status === "active" ? "ok" : contract.status}`}>{CONTRACT_STATUS[contract.status] ?? contract.status}</span>
      </header>
      <p className="gs-auth-small">{contract.advertiser_name}</p>
      {contract.founder ? <p className="gs-panel-founder"><BadgeCheck size={16} aria-hidden="true" />Condição Fundadores até {dateBR(contract.ends_on)}</p> : null}
      <dl className="gs-panel-dl">
        <div><dt>Valor</dt><dd>{money(contract.amount)} {CYCLE[contract.billing_cycle] ?? ""}</dd></div>
        <div><dt>Início</dt><dd>{dateBR(contract.starts_on)}</dd></div>
        <div><dt>Término</dt><dd>{contract.ends_on ? dateBR(contract.ends_on) : "Sem data definida"}</dd></div>
      </dl>
      {contract.benefits.length ? (
        <>
          <p className="gs-auth-small"><strong>Benefícios incluídos</strong></p>
          <ul className="gs-panel-gaps is-ok">{contract.benefits.map((item) => <li key={item}>{item}</li>)}</ul>
        </>
      ) : null}
      {canRequest && advertiserId ? (
        <div className="gs-panel-request">
          <Notice tone={notice?.tone ?? "info"}>{notice?.text}</Notice>
          <div className="gs-auth-field">
            <label htmlFor={`msg-${contract.id}`}>Mensagem para a equipe (opcional)</label>
            <input id={`msg-${contract.id}`} maxLength={400} value={message} onChange={(event) => setMessage(event.target.value)} />
          </div>
          <div className="gs-panel-actions">
            <button type="button" className="gs-auth-button is-secondary" disabled={busy} onClick={() => request("renewal")}><RefreshCw size={16} aria-hidden="true" />Pedir renovação</button>
            <button type="button" className="gs-auth-button is-secondary" disabled={busy} onClick={() => request("upgrade")}>Pedir mudança de plano</button>
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function PlanSection({ state }: { state: AuthState }) {
  const [contracts, setContracts] = useState<MyContract[] | null>(null);
  const [payments, setPayments] = useState<MyPayment[] | null>(null);
  const [error, setError] = useState("");
  const advertisers = state.access.advertisers;
  const isAdvertiser = advertisers.length > 0;
  const canRequest = state.access.permissions.includes("commercial.own");

  useEffect(() => {
    let active = true;
    const supabase = getSupabase();
    Promise.all([supabase.rpc("my_contracts"), isAdvertiser ? supabase.rpc("my_payments") : Promise.resolve({ data: [], error: null })])
      .then(([c, p]) => {
        if (!active) return;
        if (c.error || p.error) setError(translateAuthError((c.error ?? p.error)!));
        setContracts((c.data ?? []) as MyContract[]);
        setPayments((p.data ?? []) as MyPayment[]);
      });
    return () => { active = false; };
  }, [isAdvertiser]);

  const today = todayISO();

  return (
    <>
      <section className="gs-auth-section" aria-labelledby="plano-title">
        <h2 id="plano-title"><BadgeCheck size={18} aria-hidden="true" />Plano e benefícios</h2>
        <Notice tone="error">{error}</Notice>
        {contracts === null ? <LoadingBlock /> : contracts.length ? contracts.map((contract) => (
          <ContractCard key={contract.id} contract={contract} advertiserId={advertisers.some((item) => item.id === contract.advertiser_id) ? contract.advertiser_id : undefined} canRequest={canRequest} />
        )) : (
          <p className="gs-auth-small">Nenhum plano contratado vinculado à sua conta. Conheça as opções em <a href="/anuncie/">Anuncie</a>.</p>
        )}
        <p className="gs-auth-small">Valores e condições são definidos em contrato. Para mudar, use os botões acima: a equipe comercial responde.</p>
      </section>
      {isAdvertiser ? (
        <section className="gs-auth-section" aria-labelledby="pagamentos-title">
          <h2 id="pagamentos-title"><CreditCard size={18} aria-hidden="true" />Pagamentos</h2>
          {payments === null ? <LoadingBlock /> : payments.length ? (
            <div className="gs-panel-table" role="region" aria-labelledby="pagamentos-title" tabIndex={0}>
              <table>
                <thead><tr><th scope="col">Vencimento</th><th scope="col">Referente a</th><th scope="col">Valor</th><th scope="col">Situação</th><th scope="col"><span className="sr-only">Comprovante</span></th></tr></thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{dateBR(payment.due_date)}</td>
                      <td>{payment.contract_label ?? "Contrato"}</td>
                      <td>{money(payment.amount)}</td>
                      <td>{paymentLabel(payment, today)}</td>
                      <td>{payment.status === "paid" ? (
                        <button type="button" className="gs-panel-link" onClick={() => printReceipt(payment)}>
                          <Printer size={14} aria-hidden="true" />Comprovante
                        </button>
                      ) : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="gs-auth-small">Nenhum pagamento registrado.</p>}
          <p className="gs-auth-small">Os pagamentos são combinados com a equipe comercial. Não há cobrança pelo site.</p>
        </section>
      ) : null}
    </>
  );
}

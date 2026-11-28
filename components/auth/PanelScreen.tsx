"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ClipboardList, Send } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import type { LinkedEntity } from "@/lib/auth/access";
import { translateAuthError } from "@/lib/auth/messages";
import { AuthShell, Field, Notice, RequireAccess, SubmitButton, type AuthState } from "./AuthKit";

type Target = { type: "professional" | "organization" | "advertiser"; entity: LinkedEntity };
type RequestRow = { id: string; target_type: string; status: string; created_at: string; review_note: string | null };

const STATUS: Record<string, string> = { pending: "Em análise", approved: "Aprovada", rejected: "Recusada", cancelled: "Cancelada" };
const TYPE: Record<string, string> = { professional: "Perfil profissional", organization: "Estabelecimento", advertiser: "Cadastro comercial" };

function RequestForm({ state, targets, onSent }: { state: AuthState; targets: Target[]; onSent: () => void }) {
  const [target, setTarget] = useState(targets[0] ? `${targets[0].type}:${targets[0].entity.id}` : "");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [hours, setHours] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    const changes = Object.fromEntries(Object.entries({ phone, whatsapp, hours, note }).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value));
    if (!Object.keys(changes).length) {
      setError("Preencha ao menos um campo para solicitar a atualização.");
      return;
    }
    const [type, id] = target.split(":");
    setLoading(true);
    const { error: insertError } = await getSupabase().from("profile_update_requests").insert({
      requester_id: state.access.user_id, target_type: type, target_id: id, changes,
    });
    setLoading(false);
    if (insertError) {
      setError(translateAuthError(insertError));
      return;
    }
    setPhone(""); setWhatsapp(""); setHours(""); setNote("");
    setSuccess("Solicitação enviada. A equipe do Guia Saúde vai analisar antes de publicar.");
    onSent();
  }

  return (
    <section className="gs-auth-section" aria-labelledby="solicitar-title">
      <h2 id="solicitar-title"><Send size={18} aria-hidden="true" />Solicitar atualização</h2>
      <p className="gs-auth-small">As alterações só aparecem no guia depois da aprovação da equipe. Envio de fotos e materiais será liberado no painel da próxima etapa.</p>
      <form className="gs-auth-form" onSubmit={submit} noValidate>
        <Notice tone="error">{error}</Notice>
        <Notice tone="success">{success}</Notice>
        <div className="gs-auth-field">
          <label htmlFor="req-target">Cadastro</label>
          <select id="req-target" value={target} onChange={(event) => setTarget(event.target.value)}>
            {targets.map((item) => <option key={`${item.type}:${item.entity.id}`} value={`${item.type}:${item.entity.id}`}>{TYPE[item.type]} — {item.entity.name}</option>)}
          </select>
        </div>
        <Field label="Telefone" inputMode="tel" maxLength={40} value={phone} onChange={(event) => setPhone(event.target.value)} />
        <Field label="WhatsApp" inputMode="tel" maxLength={40} value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} />
        <Field label="Horário de atendimento" maxLength={160} value={hours} onChange={(event) => setHours(event.target.value)} />
        <div className="gs-auth-field">
          <label htmlFor="req-note">Outras alterações</label>
          <textarea id="req-note" rows={4} maxLength={1500} value={note} onChange={(event) => setNote(event.target.value)} />
        </div>
        <SubmitButton loading={loading}>Enviar solicitação</SubmitButton>
      </form>
    </section>
  );
}

function PanelBody({ state }: { state: AuthState }) {
  const { access } = state;
  const targets: Target[] = [
    ...access.professionals.map((entity) => ({ type: "professional" as const, entity })),
    ...access.organizations.map((entity) => ({ type: "organization" as const, entity })),
    ...access.advertisers.map((entity) => ({ type: "advertiser" as const, entity })),
  ];
  const [requests, setRequests] = useState<RequestRow[]>([]);
  const fetchRequests = useCallback(async () => {
    const { data } = await getSupabase().from("profile_update_requests")
      .select("id, target_type, status, created_at, review_note").order("created_at", { ascending: false }).limit(20);
    return (data ?? []) as RequestRow[];
  }, []);
  const load = useCallback(async () => setRequests(await fetchRequests()), [fetchRequests]);
  useEffect(() => {
    let active = true;
    fetchRequests().then((rows) => {
      if (active) setRequests(rows);
    });
    return () => {
      active = false;
    };
  }, [fetchRequests]);

  return (
    <AuthShell eyebrow="Meu painel" title="Seus cadastros no Guia Saúde" wide>
      <section className="gs-auth-section" aria-labelledby="cadastros-title">
        <h2 id="cadastros-title">Cadastros vinculados</h2>
        <ul className="gs-auth-grid">
          {targets.map(({ type, entity }) => (
            <li key={`${type}:${entity.id}`}>
              <strong>{entity.name}</strong>
              <small>{TYPE[type]}{entity.plan ? ` · Plano: ${entity.plan}` : ""}{entity.published === false ? " · Ainda não publicado" : ""}</small>
              {type === "professional" && entity.slug && entity.published ? <Link href={`/profissionais/${entity.slug}/`}>Ver no guia</Link> : null}
              {type === "organization" && entity.slug && entity.published ? <Link href={`/empresas/${entity.slug}/`}>Ver no guia</Link> : null}
            </li>
          ))}
        </ul>
        <p className="gs-auth-small">Indicadores de visualização estarão disponíveis em uma próxima etapa.</p>
      </section>
      {targets.length ? <RequestForm state={state} targets={targets} onSent={load} /> : null}
      <section className="gs-auth-section" aria-labelledby="historico-title">
        <h2 id="historico-title"><ClipboardList size={18} aria-hidden="true" />Minhas solicitações</h2>
        {requests.length ? (
          <ul className="gs-auth-list">
            {requests.map((item) => (
              <li key={item.id}>
                <span>{TYPE[item.target_type] ?? item.target_type} · {new Date(item.created_at).toLocaleDateString("pt-BR")}</span>
                <span className={`gs-auth-badge is-${item.status}`}>{STATUS[item.status] ?? item.status}</span>
                {item.review_note ? <small>{item.review_note}</small> : null}
              </li>
            ))}
          </ul>
        ) : <p className="gs-auth-small">Nenhuma solicitação enviada.</p>}
      </section>
      <p className="gs-auth-links"><Link href="/minha-conta/">Minha conta</Link></p>
    </AuthShell>
  );
}

export function PanelScreen() {
  return <RequireAccess need="external">{(state) => <PanelBody state={state} />}</RequireAccess>;
}

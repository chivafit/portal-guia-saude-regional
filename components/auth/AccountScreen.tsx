"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { isExternal, isStaff } from "@/lib/auth/access";
import { translateAuthError } from "@/lib/auth/messages";
import { AuthShell, Field, Notice, RequireAccess, SetPasswordForm, SubmitButton, signOut, type AuthState } from "./AuthKit";

type Factor = { id: string; status: string; friendly_name?: string };

function MfaSection({ state }: { state: AuthState }) {
  const [factors, setFactors] = useState<Factor[]>([]);
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function load() {
    const { data } = await getSupabase().auth.mfa.listFactors();
    setFactors((data?.totp ?? []) as Factor[]);
  }
  useEffect(() => {
    let active = true;
    getSupabase().auth.mfa.listFactors().then(({ data }) => {
      if (active) setFactors((data?.totp ?? []) as Factor[]);
    });
    return () => {
      active = false;
    };
  }, []);

  async function start() {
    setError("");
    setSuccess("");
    setLoading(true);
    // Remove tentativas anteriores não confirmadas para não acumular fatores pendentes.
    for (const factor of factors.filter((item) => item.status !== "verified")) await getSupabase().auth.mfa.unenroll({ factorId: factor.id });
    const { data, error: enrollError } = await getSupabase().auth.mfa.enroll({ factorType: "totp", friendlyName: "Guia Saúde" });
    setLoading(false);
    if (enrollError || !data) {
      setError(translateAuthError(enrollError));
      return;
    }
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!enrolling) return;
    setError("");
    setLoading(true);
    const { error: verifyError } = await getSupabase().auth.mfa.challengeAndVerify({ factorId: enrolling.id, code });
    setLoading(false);
    if (verifyError) {
      setError(translateAuthError(verifyError));
      return;
    }
    setEnrolling(null);
    setCode("");
    setSuccess("Verificação em duas etapas ativada.");
    await load();
    await state.refresh();
  }

  async function remove(id: string) {
    setError("");
    const { error: removeError } = await getSupabase().auth.mfa.unenroll({ factorId: id });
    if (removeError) {
      setError(translateAuthError(removeError));
      return;
    }
    setSuccess("Verificação em duas etapas desativada.");
    await load();
  }

  const verified = factors.filter((factor) => factor.status === "verified");
  return (
    <section className="gs-auth-section" aria-labelledby="mfa-title">
      <h2 id="mfa-title"><ShieldCheck size={18} aria-hidden="true" />Verificação em duas etapas</h2>
      <p className="gs-auth-small">Protege a conta mesmo que a senha seja descoberta. Recomendado para toda a equipe (Google Authenticator, Microsoft Authenticator, 1Password e similares).</p>
      <Notice tone="error">{error}</Notice>
      <Notice tone="success">{success}</Notice>
      {verified.length ? (
        <div className="gs-auth-row">
          <span className="gs-auth-badge is-ok">Ativada</span>
          {verified.map((factor) => (
            <button key={factor.id} type="button" className="gs-auth-link-button" onClick={() => remove(factor.id)}>Desativar</button>
          ))}
        </div>
      ) : enrolling ? (
        <form className="gs-auth-form" onSubmit={confirm} noValidate>
          <ol className="gs-auth-steps">
            <li>No aplicativo autenticador, leia o QR Code abaixo.</li>
            <li>Digite o código de 6 dígitos que aparecer.</li>
          </ol>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="gs-auth-qr" src={enrolling.qr} alt="QR Code para o aplicativo autenticador" width={180} height={180} />
          <p className="gs-auth-small">Sem câmera? Use a chave: <code>{enrolling.secret}</code></p>
          <Field label="Código de 6 dígitos" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
          <SubmitButton loading={loading}>Confirmar e ativar</SubmitButton>
        </form>
      ) : (
        <button type="button" className="gs-auth-button is-secondary" onClick={start} disabled={loading}>Ativar verificação em duas etapas</button>
      )}
      {state.access.mfa_required && isStaff(state.access) && state.access.aal !== "aal2" ? (
        <Notice tone="error">A administração exige verificação em duas etapas para a equipe. Ative acima e entre novamente.</Notice>
      ) : null}
    </section>
  );
}

function PrivacySection({ userId }: { userId: string }) {
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");

  async function request(type: "access" | "deletion" | "rectification") {
    setError("");
    const { error: insertError } = await getSupabase().from("privacy_requests").insert({ requester_id: userId, request_type: type });
    if (insertError) {
      setError(translateAuthError(insertError));
      return;
    }
    setSent(type === "deletion"
      ? "Solicitação de exclusão registrada. A equipe responderá pelo seu e-mail."
      : "Solicitação registrada. A equipe responderá pelo seu e-mail.");
  }

  return (
    <section className="gs-auth-section" aria-labelledby="lgpd-title">
      <h2 id="lgpd-title">Privacidade e seus dados (LGPD)</h2>
      <p className="gs-auth-small">O Guia Saúde guarda apenas os dados necessários para o seu acesso. Não armazenamos prontuários, exames ou informações clínicas. Saiba mais na <Link href="/privacidade/">Política de Privacidade</Link>.</p>
      <Notice tone="error">{error}</Notice>
      <Notice tone="success">{sent}</Notice>
      <div className="gs-auth-row is-wrap">
        <button type="button" className="gs-auth-link-button" onClick={() => request("access")}>Solicitar cópia dos meus dados</button>
        <button type="button" className="gs-auth-link-button" onClick={() => request("rectification")}>Solicitar correção</button>
        <button type="button" className="gs-auth-link-button is-danger" onClick={() => request("deletion")}>Solicitar exclusão da conta</button>
      </div>
    </section>
  );
}

function AccountBody({ state }: { state: AuthState }) {
  const { session, access } = state;
  const [changing, setChanging] = useState(false);
  const [changed, setChanged] = useState(false);
  const email = session?.user.email ?? "";
  return (
    <AuthShell eyebrow="Minha conta" title={access.full_name || "Minha conta"} description={email} wide>
      <section className="gs-auth-section" aria-labelledby="perfil-title">
        <h2 id="perfil-title"><UserRound size={18} aria-hidden="true" />Acesso</h2>
        {access.roles.length ? (
          <ul className="gs-auth-chips">{access.roles.map((role) => <li key={`${role.role}-${role.city_id}`}>{role.label}</li>)}</ul>
        ) : (
          <p className="gs-auth-small">Sua conta ainda não tem um perfil de acesso. A administração do Guia Saúde fará a liberação.</p>
        )}
        <div className="gs-auth-row is-wrap">
          {isStaff(access) ? <Link className="gs-auth-button" href="/admin/">Área administrativa</Link> : null}
          {isExternal(access) ? <Link className="gs-auth-button" href="/painel/">Meu painel</Link> : null}
        </div>
      </section>

      <section className="gs-auth-section" aria-labelledby="senha-title">
        <h2 id="senha-title"><KeyRound size={18} aria-hidden="true" />Senha</h2>
        <Notice tone="success">{changed ? "Senha alterada." : ""}</Notice>
        {changing ? (
          <SetPasswordForm email={email} submitLabel="Salvar nova senha" onDone={() => { setChanging(false); setChanged(true); }} />
        ) : (
          <button type="button" className="gs-auth-button is-secondary" onClick={() => { setChanging(true); setChanged(false); }}>Alterar senha</button>
        )}
      </section>

      <MfaSection state={state} />
      {access.user_id ? <PrivacySection userId={access.user_id} /> : null}

      <section className="gs-auth-section" aria-labelledby="sair-title">
        <h2 id="sair-title"><LogOut size={18} aria-hidden="true" />Sessão</h2>
        <div className="gs-auth-row is-wrap">
          <button type="button" className="gs-auth-button is-secondary" onClick={() => signOut("local")}>Sair</button>
          <button type="button" className="gs-auth-link-button" onClick={() => signOut("global")}>Sair de todos os dispositivos</button>
        </div>
      </section>
    </AuthShell>
  );
}

export function AccountScreen() {
  return <RequireAccess need="account">{(state) => <AccountBody state={state} />}</RequireAccess>;
}

"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MailPlus, ShieldAlert } from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import { can } from "@/lib/auth/access";
import { isValidEmail } from "@/lib/auth/password";
import { AuthShell, Field, Notice, RequireAccess, SubmitButton, type AuthState } from "./AuthKit";

const ROLE_OPTIONS: { value: string; label: string; adminOnly?: boolean }[] = [
  { value: "admin", label: "Administrador", adminOnly: true },
  { value: "superadmin", label: "Superadministrador", adminOnly: true },
  { value: "editor", label: "Editor" },
  { value: "commercial", label: "Comercial" },
  { value: "professional", label: "Profissional de saúde" },
  { value: "organization", label: "Estabelecimento" },
  { value: "advertiser", label: "Anunciante" },
];

function InviteForm({ state }: { state: AuthState }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const options = ROLE_OPTIONS.filter((option) => !option.adminOnly || can(state.access, "users.manage_admins"));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSuccess("");
    if (!isValidEmail(email)) {
      setError("Informe um e-mail válido.");
      return;
    }
    setLoading(true);
    const { data, error: invokeError } = await getSupabase().functions.invoke("admin-invite", { body: { email: email.trim().toLowerCase(), role } });
    setLoading(false);
    if (invokeError) {
      let message = "Não foi possível enviar o convite.";
      try {
        const body = await (invokeError as { context?: Response }).context?.json();
        if (body?.error) message = body.error;
      } catch {
        /* mantém a mensagem padrão */
      }
      setError(message);
      return;
    }
    setSuccess(data?.message ?? "Convite enviado.");
    setEmail("");
  }

  return (
    <section className="gs-auth-section" aria-labelledby="convite-title">
      <h2 id="convite-title"><MailPlus size={18} aria-hidden="true" />Convidar pessoa</h2>
      <p className="gs-auth-small">A pessoa recebe um e-mail com link de uso único e cria a própria senha. Vínculos com profissionais, estabelecimentos e anunciantes serão geridos no painel da próxima etapa.</p>
      <form className="gs-auth-form" onSubmit={submit} noValidate>
        <Notice tone="error">{error}</Notice>
        <Notice tone="success">{success}</Notice>
        <Field label="E-mail" type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} />
        <div className="gs-auth-field">
          <label htmlFor="invite-role">Perfil de acesso</label>
          <select id="invite-role" value={role} onChange={(event) => setRole(event.target.value)}>
            {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
        <SubmitButton loading={loading}>Enviar convite</SubmitButton>
      </form>
    </section>
  );
}

function AdminBody({ state }: { state: AuthState }) {
  const { access } = state;
  const modules = [
    { label: "Profissionais e estabelecimentos", permission: "directory.manage" },
    { label: "Conteúdo editorial", permission: "content.manage" },
    { label: "Mídia", permission: "media.manage" },
    { label: "Comercial e destaques", permission: "commercial.manage" },
    { label: "Solicitações de atualização", permission: "requests.review" },
    { label: "Privacidade (LGPD)", permission: "privacy.review" },
    { label: "Usuários e permissões", permission: "users.read" },
    { label: "Auditoria", permission: "audit.read" },
  ].filter((module) => can(access, module.permission));

  return (
    <AuthShell eyebrow="Área administrativa" title="Administração do Guia Saúde"
      description={`Perfis: ${access.roles.map((role) => role.label).join(", ")}`} wide>
      {access.aal !== "aal2" ? (
        <Notice tone="info"><ShieldAlert size={16} aria-hidden="true" /> Recomendado: ative a verificação em duas etapas em <Link href="/minha-conta/">Minha conta</Link>.</Notice>
      ) : null}
      <section className="gs-auth-section" aria-labelledby="modulos-title">
        <h2 id="modulos-title">Módulos liberados para você</h2>
        <ul className="gs-auth-grid">
          {modules.map((module) => <li key={module.permission}><strong>{module.label}</strong><small>Disponível no painel administrativo (etapa 9)</small></li>)}
        </ul>
      </section>
      {can(access, "users.invite") ? <InviteForm state={state} /> : null}
      <p className="gs-auth-links"><Link href="/minha-conta/">Minha conta</Link></p>
    </AuthShell>
  );
}

export function AdminScreen() {
  return <RequireAccess need="staff">{(state) => <AdminBody state={state} />}</RequireAccess>;
}

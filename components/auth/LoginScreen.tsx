"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { normalizeAccess } from "@/lib/auth/access";
import { translateAuthError } from "@/lib/auth/messages";
import { isValidEmail } from "@/lib/auth/password";
import { homeFor, safeNext } from "@/lib/auth/redirect";
import { browserStorage, clearFailures, recordFailure, waitMs } from "@/lib/auth/throttle";
import { AuthShell, Field, Notice, PasswordField, SubmitButton, signOut } from "./AuthKit";

async function goHome() {
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");
  if (next) {
    window.location.replace(safeNext(next));
    return;
  }
  const { data } = await getSupabase().rpc("my_access");
  window.location.replace(homeFor(normalizeAccess(data)));
}

/** Fator TOTP a verificar quando a sessão está em aal1 e a conta tem MFA ativo. */
async function pendingMfaFactor(): Promise<string | null> {
  const supabase = getSupabase();
  const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (!level || level.nextLevel !== "aal2" || level.currentLevel === "aal2") return null;
  const { data: factors } = await supabase.auth.mfa.listFactors();
  return factors?.totp?.find((factor) => factor.status === "verified")?.id ?? null;
}

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"credentials" | "mfa">("credentials");
  const [factorId, setFactorId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const supabase = getSupabase();
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session) {
        // Sessão aal1 com MFA cadastrado (ex.: recarregou na etapa do código): retoma a verificação.
        const factorToVerify = await pendingMfaFactor();
        if (factorToVerify) {
          setFactorId(factorToVerify);
          setStep("mfa");
          return;
        }
        void goHome();
        return;
      }
      if (params.get("motivo") === "sessao") setInfo("Sua sessão expirou. Entre novamente para continuar.");
      else if (params.get("saiu") === "1") setInfo("Você saiu da sua conta.");
      else if (params.get("senha") === "1") setInfo("Senha definida. Entre com o seu e-mail e a nova senha.");
    });
  }, []);

  async function submitCredentials(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setError("");
    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized) || !password) return;
    const storage = browserStorage();
    const wait = waitMs(storage, normalized);
    if (wait > 0) {
      setError(`Muitas tentativas. Aguarde ${Math.ceil(wait / 1000)} segundos e tente novamente.`);
      return;
    }
    setLoading(true);
    const supabase = getSupabase();
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: normalized, password });
    if (signInError) {
      recordFailure(storage, normalized);
      setLoading(false);
      setError(translateAuthError(signInError));
      return;
    }
    clearFailures(storage, normalized);
    const factorToVerify = await pendingMfaFactor();
    if (factorToVerify) {
      setFactorId(factorToVerify);
      setStep("mfa");
      setLoading(false);
      return;
    }
    await goHome();
  }

  async function submitCode(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code)) {
      setError("Informe os 6 dígitos do aplicativo autenticador.");
      return;
    }
    setLoading(true);
    const { error: verifyError } = await getSupabase().auth.mfa.challengeAndVerify({ factorId, code });
    if (verifyError) {
      setLoading(false);
      setError(translateAuthError(verifyError));
      return;
    }
    await goHome();
  }

  if (step === "mfa") {
    return (
      <AuthShell eyebrow="Verificação em duas etapas" title="Digite o código"
        description="Abra o aplicativo autenticador e informe o código de 6 dígitos do Guia Saúde.">
        <form className="gs-auth-form" onSubmit={submitCode} noValidate>
          <Notice tone="error">{error}</Notice>
          <Field label="Código de verificação" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}"
            value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} autoFocus />
          <SubmitButton loading={loading}>Verificar</SubmitButton>
        </form>
        <p className="gs-auth-links">
          <button type="button" className="gs-auth-link-button" onClick={() => signOut()}>Entrar com outra conta</button>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell eyebrow="Área restrita" title="Entrar no Guia Saúde"
      description="Acesso para a equipe, profissionais, estabelecimentos e anunciantes convidados. Para consultar o guia, não é preciso entrar.">
      <form className="gs-auth-form" onSubmit={submitCredentials} noValidate>
        <Notice tone="info">{info}</Notice>
        <Notice tone="error">{error}</Notice>
        <Field label="E-mail" type="email" autoComplete="email" inputMode="email" required value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={touched && !isValidEmail(email) ? "Informe um e-mail válido." : undefined} />
        <PasswordField label="Senha" autoComplete="current-password" required value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={touched && !password ? "Informe a sua senha." : undefined} />
        <SubmitButton loading={loading}>Entrar</SubmitButton>
      </form>
      <p className="gs-auth-links"><Link href="/recuperar-senha/">Esqueci minha senha</Link></p>
      <p className="gs-auth-small">O acesso é feito por convite. Profissionais e estabelecimentos podem solicitar inclusão pela página <Link href="/inclusao/">Inclusão</Link>.</p>
    </AuthShell>
  );
}

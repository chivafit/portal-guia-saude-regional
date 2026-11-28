"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { translateAuthError } from "@/lib/auth/messages";
import { isValidEmail } from "@/lib/auth/password";
import { browserStorage, recordFailure, waitMs } from "@/lib/auth/throttle";
import { AuthShell, Field, Notice, SubmitButton } from "./AuthKit";

export function RecoverScreen() {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setError("");
    const normalized = email.trim().toLowerCase();
    if (!isValidEmail(normalized)) return;
    const storage = browserStorage();
    if (waitMs(storage, `recover:${normalized}`) > 0) {
      setError("Você já pediu vários links. Aguarde alguns minutos.");
      return;
    }
    setLoading(true);
    const { error: resetError } = await getSupabase().auth.resetPasswordForEmail(normalized, {
      redirectTo: `${window.location.origin}/redefinir-senha/`,
    });
    recordFailure(storage, `recover:${normalized}`);
    setLoading(false);
    // Mesma resposta exista ou não a conta (não revela cadastros); só limites de taxa aparecem.
    if (resetError && (resetError.status === 429 || /rate/i.test(resetError.message))) {
      setError(translateAuthError(resetError));
      return;
    }
    setSent(true);
  }

  return (
    <AuthShell eyebrow="Recuperar acesso" title="Esqueceu a senha?"
      description="Informe o e-mail da sua conta. Se ele estiver cadastrado, enviaremos um link para criar uma nova senha.">
      {sent ? (
        <>
          <Notice tone="success">Se houver uma conta com este e-mail, você receberá o link em instantes. Verifique também a caixa de spam. O link vale por tempo limitado e só pode ser usado uma vez.</Notice>
          <p className="gs-auth-links"><Link href="/login/">Voltar para entrar</Link></p>
        </>
      ) : (
        <form className="gs-auth-form" onSubmit={submit} noValidate>
          <Notice tone="error">{error}</Notice>
          <Field label="E-mail" type="email" autoComplete="email" inputMode="email" required value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={touched && !isValidEmail(email) ? "Informe um e-mail válido." : undefined} />
          <SubmitButton loading={loading}>Enviar link</SubmitButton>
          <p className="gs-auth-links"><Link href="/login/">Voltar para entrar</Link></p>
        </form>
      )}
    </AuthShell>
  );
}

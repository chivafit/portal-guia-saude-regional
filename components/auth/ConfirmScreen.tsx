"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { normalizeAccess } from "@/lib/auth/access";
import { homeFor } from "@/lib/auth/redirect";
import { AuthShell, LoadingBlock, Notice, SetPasswordForm, consumeAuthRedirect } from "./AuthKit";

/** Retorno dos e-mails de convite e de confirmação de cadastro. */
export function ConfirmScreen() {
  const [state, setState] = useState<"loading" | "invite" | "confirmed" | "invalid" | "done">("loading");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    consumeAuthRedirect().then(async (outcome) => {
      const { data } = await getSupabase().auth.getSession();
      if (!outcome.ok || !data.session) {
        setError(outcome.error ?? "Link inválido ou expirado. Peça um novo convite à administração do Guia Saúde.");
        setState("invalid");
        return;
      }
      setEmail(data.session.user.email ?? "");
      // Convite: a pessoa ainda não tem senha — define agora.
      setState(outcome.type === "invite" || outcome.type === "magiclink" ? "invite" : "confirmed");
    });
  }, []);

  async function finishInvite() {
    await getSupabase().rpc("accept_my_invitation");
    setState("done");
  }

  async function continueToHome() {
    const { data } = await getSupabase().rpc("my_access");
    window.location.replace(homeFor(normalizeAccess(data)));
  }

  return (
    <AuthShell eyebrow="Confirmação" title={state === "invite" ? "Bem-vinda(o) ao Guia Saúde" : "Confirmar e-mail"}
      description={state === "invite" ? "Para concluir o seu acesso, crie a sua senha pessoal. Ninguém da equipe terá acesso a ela." : undefined}>
      {state === "loading" ? <LoadingBlock label="Validando o link…" /> : null}
      {state === "invalid" ? (
        <>
          <Notice tone="error">{error}</Notice>
          <p className="gs-auth-links"><Link href="/login/">Ir para entrar</Link></p>
        </>
      ) : null}
      {state === "invite" ? <SetPasswordForm email={email} submitLabel="Criar senha e entrar" onDone={finishInvite} /> : null}
      {state === "confirmed" || state === "done" ? (
        <>
          <Notice tone="success">{state === "done" ? "Senha criada. Seu acesso está pronto." : "E-mail confirmado com sucesso."}</Notice>
          <button type="button" className="gs-auth-button" onClick={continueToHome}>Continuar</button>
        </>
      ) : null}
    </AuthShell>
  );
}

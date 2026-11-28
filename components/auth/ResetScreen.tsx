"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";
import { AuthShell, LoadingBlock, Notice, SetPasswordForm, consumeAuthRedirect } from "./AuthKit";

export function ResetScreen() {
  const [state, setState] = useState<"loading" | "ready" | "invalid" | "done">("loading");
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    consumeAuthRedirect().then(async (outcome) => {
      const { data } = await getSupabase().auth.getSession();
      if (outcome.ok && data.session) {
        setEmail(data.session.user.email ?? "");
        setState("ready");
      } else {
        setError(outcome.error ?? "Link inválido ou expirado. Solicite um novo.");
        setState("invalid");
      }
    });
  }, []);

  return (
    <AuthShell eyebrow="Recuperar acesso" title="Criar nova senha"
      description={state === "ready" ? "Escolha uma senha forte, que você não use em outros sites." : undefined}>
      {state === "loading" ? <LoadingBlock label="Validando o link…" /> : null}
      {state === "invalid" ? (
        <>
          <Notice tone="error">{error}</Notice>
          <p className="gs-auth-links"><Link href="/recuperar-senha/">Solicitar novo link</Link></p>
        </>
      ) : null}
      {state === "ready" ? (
        <SetPasswordForm email={email} submitLabel="Salvar nova senha" onDone={async () => {
          // Senha trocada por recuperação: encerra as demais sessões (outro aparelho pode estar comprometido).
          await getSupabase().auth.signOut({ scope: "others" });
          setState("done");
        }} />
      ) : null}
      {state === "done" ? (
        <>
          <Notice tone="success">Senha alterada com sucesso.</Notice>
          <Link className="gs-auth-button" href="/minha-conta/">Ir para minha conta</Link>
        </>
      ) : null}
    </AuthShell>
  );
}

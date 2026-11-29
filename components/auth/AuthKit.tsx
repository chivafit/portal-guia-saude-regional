"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase/client";
import { emptyAccess, isExternal, isStaff, normalizeAccess, parseAuthRedirect, type Access } from "@/lib/auth/access";
import { translateAuthError } from "@/lib/auth/messages";
import { checkPassword } from "@/lib/auth/password";

/* ------------------------------------------------------------------ layout */

export function AuthShell({ eyebrow, title, description, children, wide = false }: {
  eyebrow?: string; title: string; description?: ReactNode; children: ReactNode; wide?: boolean;
}) {
  return (
    <main className="gs-auth" id="conteudo">
      <section className={`gs-auth-card${wide ? " is-wide" : ""}`} aria-labelledby="gs-auth-title">
        <header className="gs-auth-head">
          {eyebrow ? <p className="gs-auth-eyebrow"><ShieldCheck size={16} aria-hidden="true" />{eyebrow}</p> : null}
          <h1 id="gs-auth-title">{title}</h1>
          {description ? <p className="gs-auth-lead">{description}</p> : null}
        </header>
        {children}
      </section>
      <p className="gs-auth-foot"><Link href="/">Voltar ao Guia Saúde</Link> · <Link href="/privacidade/">Privacidade</Link></p>
    </main>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success"; children: ReactNode }) {
  if (!children) return null;
  return <div className={`gs-auth-notice is-${tone}`} role={tone === "error" ? "alert" : "status"} aria-live="polite">{children}</div>;
}

export function Field({ label, hint, error, ...props }: { label: string; hint?: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="gs-auth-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined} {...props} />
      {error ? <small id={`${id}-msg`} className="is-error">{error}</small> : hint ? <small id={`${id}-msg`}>{hint}</small> : null}
    </div>
  );
}

export function PasswordField({ label, hint, error, ...props }: { label: string; hint?: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className="gs-auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="gs-auth-password">
        <input id={id} type={visible ? "text" : "password"} aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined} {...props} />
        <button type="button" onClick={() => setVisible((value) => !value)} aria-pressed={visible}
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"} aria-controls={id}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {error ? <small id={`${id}-msg`} className="is-error">{error}</small> : hint ? <small id={`${id}-msg`}>{hint}</small> : null}
    </div>
  );
}

export function SubmitButton({ loading, children, ...props }: { loading?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="submit" className="gs-auth-button" disabled={loading || props.disabled} aria-busy={loading || undefined} {...props}>
      {loading ? <Loader2 size={18} className="gs-auth-spin" aria-hidden="true" /> : null}
      <span>{children}</span>
    </button>
  );
}

export function LoadingBlock({ label = "Carregando…" }: { label?: string }) {
  return <div className="gs-auth-loading" role="status"><Loader2 size={22} className="gs-auth-spin" aria-hidden="true" /><span>{label}</span></div>;
}

/* ------------------------------------------------------------ sessão/acesso */

export type AuthState = {
  loading: boolean;
  session: Session | null;
  access: Access;
  expired: boolean;
  refresh: () => Promise<void>;
};

export function useAuthState(): AuthState {
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<Access>(emptyAccess);
  const [expired, setExpired] = useState(false);
  const hadSession = useRef(false);

  const loadAccess = useCallback(async (current: Session | null) => {
    if (!current) {
      setAccess(emptyAccess);
      return;
    }
    const { data, error } = await getSupabase().rpc("my_access");
    setAccess(error ? emptyAccess : normalizeAccess(data));
  }, []);

  const refresh = useCallback(async () => {
    const { data } = await getSupabase().auth.getSession();
    setSession(data.session);
    await loadAccess(data.session);
  }, [loadAccess]);

  useEffect(() => {
    const supabase = getSupabase();
    let active = true;
    let revision = 0;
    let scheduled: ReturnType<typeof setTimeout> | undefined;
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event === "SIGNED_OUT" && hadSession.current && !sessionStorage.getItem("gs-explicit-logout")) setExpired(true);
      if (event === "SIGNED_OUT") sessionStorage.removeItem("gs-explicit-logout");
      hadSession.current = Boolean(next);
      setSession(next);
      clearTimeout(scheduled);
      const request = ++revision;
      // Supabase processes this callback under its Auth lock. Start the RPC
      // in a later task, after the callback has returned.
      scheduled = setTimeout(async () => {
        try {
          const result = next ? await supabase.rpc("my_access") : null;
          if (active && request === revision) setAccess(result && !result.error ? normalizeAccess(result.data) : emptyAccess);
        } catch {
          if (active && request === revision) setAccess(emptyAccess);
        } finally {
          if (active && request === revision) setLoading(false);
        }
      }, 0);
    });
    return () => {
      active = false;
      clearTimeout(scheduled);
      listener.subscription.unsubscribe();
    };
  }, []);

  return { loading, session, access, expired, refresh };
}

export async function signOut(scope: "local" | "global" = "local") {
  sessionStorage.setItem("gs-explicit-logout", "1");
  await getSupabase().auth.signOut({ scope });
  window.location.assign("/login/?saiu=1");
}

function currentPath() {
  return `${window.location.pathname}${window.location.search}`;
}

/** Protege rotas privadas na interface (a proteção real está no RLS do banco). */
export function RequireAccess({ need, children }: { need: "account" | "staff" | "external"; children: (state: AuthState) => ReactNode }) {
  const state = useAuthState();
  const { loading, session, access, expired } = state;

  useEffect(() => {
    if (loading) return;
    if (!session) {
      const reason = expired ? "&motivo=sessao" : "";
      window.location.replace(`/login/?next=${encodeURIComponent(currentPath())}${reason}`);
    }
  }, [loading, session, expired]);

  if (loading || !session) return <AuthShell eyebrow="Área restrita" title="Verificando acesso"><LoadingBlock /></AuthShell>;
  if (access.status && access.status !== "active") {
    return (
      <AuthShell eyebrow="Área restrita" title="Conta suspensa">
        <Notice tone="error">Esta conta está suspensa. Fale com a administração do Guia Saúde.</Notice>
        <button type="button" className="gs-auth-button is-secondary" onClick={() => signOut()}>Sair</button>
      </AuthShell>
    );
  }
  const allowed = need === "account" || (need === "staff" ? isStaff(access) : isExternal(access));
  if (!allowed) {
    return (
      <AuthShell eyebrow="Área restrita" title="Acesso não autorizado"
        description="Sua conta não tem permissão para esta área. Se você acredita que isso é um engano, fale com a administração do Guia Saúde.">
        <Link className="gs-auth-button is-secondary" href="/minha-conta/">Ir para minha conta</Link>
      </AuthShell>
    );
  }
  return <>{children(state)}</>;
}

/* ------------------------------------------------------ links por e-mail */

export type RedirectOutcome = { ok: boolean; type?: string; error?: string };

/** Troca o retorno do link de e-mail (código PKCE, token_hash ou tokens) por sessão. */
export async function consumeAuthRedirect(): Promise<RedirectOutcome> {
  const params = parseAuthRedirect(window.location.search, window.location.hash);
  const supabase = getSupabase();
  const clean = () => window.history.replaceState(null, "", window.location.pathname);
  if (params.error) {
    clean();
    return { ok: false, type: params.type, error: params.errorCode === "otp_expired" ? translateAuthError({ code: "otp_expired" }) : translateAuthError({ message: params.error }) };
  }
  try {
    if (params.code) {
      const { error } = await supabase.auth.exchangeCodeForSession(params.code);
      clean();
      return error ? { ok: false, error: translateAuthError(error) } : { ok: true, type: params.type ?? "recovery" };
    }
    if (params.tokenHash && params.type) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: params.tokenHash, type: params.type as "invite" | "recovery" | "signup" | "email" | "email_change" });
      clean();
      return error ? { ok: false, type: params.type, error: translateAuthError(error) } : { ok: true, type: params.type };
    }
    if (params.accessToken && params.refreshToken) {
      const { error } = await supabase.auth.setSession({ access_token: params.accessToken, refresh_token: params.refreshToken });
      clean();
      return error ? { ok: false, type: params.type, error: translateAuthError(error) } : { ok: true, type: params.type };
    }
  } catch (error) {
    clean();
    return { ok: false, error: translateAuthError(error as Error) };
  }
  const { data } = await supabase.auth.getSession();
  return data.session ? { ok: true, type: "session" } : { ok: false };
}

/* ------------------------------------------------------- definir senha */

export function SetPasswordForm({ email, submitLabel, onDone }: { email?: string; submitLabel: string; onDone: () => void | Promise<void> }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const check = checkPassword(password, email);
  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    setError("");
    if (!check.ok || password !== confirm) return;
    setLoading(true);
    const { error: updateError } = await getSupabase().auth.updateUser({ password });
    if (updateError) {
      setLoading(false);
      setError(translateAuthError(updateError));
      return;
    }
    await onDone();
    setLoading(false);
  }

  return (
    <form className="gs-auth-form" onSubmit={submit} noValidate>
      <Notice tone="error">{error}</Notice>
      <PasswordField label="Nova senha" autoComplete="new-password" value={password} required minLength={10} maxLength={72}
        onChange={(event) => setPassword(event.target.value)}
        hint="Mínimo de 10 caracteres, com letras e números."
        error={touched && !check.ok ? check.issues.join(" ") : undefined} />
      <PasswordField label="Confirme a nova senha" autoComplete="new-password" value={confirm} required
        onChange={(event) => setConfirm(event.target.value)}
        error={(touched || mismatch) && confirm !== password ? "As senhas não coincidem." : undefined} />
      <SubmitButton loading={loading}>{submitLabel}</SubmitButton>
    </form>
  );
}

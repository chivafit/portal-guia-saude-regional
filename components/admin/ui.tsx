"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info, Loader2, X } from "lucide-react";
import { EDITORIAL_STATUS, REQUEST_STATUS, type EditorialStatus } from "@/lib/admin/format";
import { translateAuthError } from "@/lib/auth/messages";

/* --------------------------------------------------------------- dados */

export function errorMessage(error: unknown): string {
  if (!error) return "";
  const value = error as { message?: string; code?: string; details?: string };
  const message = value.message ?? String(error);
  if (value.code === "42501" || /row-level security|permission denied|Sem permissão/i.test(message)) {
    return /Sem permissão|Não é possível|restrit/i.test(message) ? message : "Você não tem permissão para esta ação.";
  }
  if (value.code === "23505" && /commercial_payments_bank_reference/.test(message)) {
    return "A referência bancária já foi registrada neste escopo. Confira a baixa existente.";
  }
  if (value.code === "23505") return /reservado|endereço/i.test(message) ? message : "Já existe um registro com este valor (por exemplo, o mesmo endereço/slug).";
  if (value.code === "23503") return "Este registro está vinculado a outros e não pode ser removido.";
  if (value.code === "23514" || value.code === "22023" || value.code === "P0002" || value.code === "P0001") return message;
  if (/Failed to fetch|NetworkError/i.test(message)) return "Sem conexão com o servidor. Verifique sua internet.";
  return translateAuthError({ message }) === "Não foi possível concluir a operação. Tente novamente." ? message : translateAuthError({ message });
}

/** Busca assíncrona sem setState síncrono no efeito; `reload` força nova consulta. */
export function useQuery<T>(key: string | null, fetcher: () => Promise<T>) {
  const [state, setState] = useState<{ key: string | null; data?: T; error?: string }>({ key: null });
  const [nonce, setNonce] = useState(0);
  const fullKey = key === null ? null : `${key}#${nonce}`;
  const fetcherRef = useRef(fetcher);
  useEffect(() => {
    fetcherRef.current = fetcher;
  });
  useEffect(() => {
    if (fullKey === null) return;
    let active = true;
    Promise.resolve()
      .then(() => fetcherRef.current())
      .then(
        (data) => active && setState({ key: fullKey, data }),
        (error) => active && setState({ key: fullKey, error: errorMessage(error) }),
      );
    return () => {
      active = false;
    };
  }, [fullKey]);
  const reload = useCallback(() => setNonce((value) => value + 1), []);
  return { data: state.data, error: state.key === fullKey ? state.error : undefined, loading: fullKey !== null && state.key !== fullKey, reload };
}

/** Lança o erro do Supabase (para usar dentro de useQuery). */
export function must<T>(result: { data: unknown; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data as T;
}

/* ------------------------------------------------------------- avisos */

type Toast = { id: number; tone: "success" | "error" | "info"; text: string };
const ToastContext = createContext<(tone: Toast["tone"], text: string) => void>(() => undefined);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((tone: Toast["tone"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((list) => [...list.slice(-3), { id, tone, text }]);
    setTimeout(() => setToasts((list) => list.filter((toast) => toast.id !== id)), tone === "error" ? 9000 : 5000);
  }, []);
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="ga-toasts" role="region" aria-label="Avisos">
        {toasts.map((toast) => (
          <div key={toast.id} className={`ga-toast is-${toast.tone}`} role={toast.tone === "error" ? "alert" : "status"}>
            {toast.tone === "success" ? <CheckCircle2 size={18} aria-hidden="true" /> : toast.tone === "error" ? <AlertTriangle size={18} aria-hidden="true" /> : <Info size={18} aria-hidden="true" />}
            <span>{toast.text}</span>
            <button type="button" className="ga-icon-button" aria-label="Fechar aviso" onClick={() => setToasts((list) => list.filter((item) => item.id !== toast.id))}><X size={16} aria-hidden="true" /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* -------------------------------------------------------- diálogos */

export function Modal({ title, open, onClose, children, footer, wide }: { title: string; open: boolean; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={`ga-modal${wide ? " is-wide" : ""}`} aria-labelledby={titleId} onClose={onClose} onCancel={onClose}>
      {open ? (
        <div className="ga-modal-inner">
          <header className="ga-modal-head">
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="ga-icon-button" onClick={onClose} aria-label="Fechar"><X size={18} aria-hidden="true" /></button>
          </header>
          <div className="ga-modal-body">{children}</div>
          {footer ? <footer className="ga-modal-foot">{footer}</footer> : null}
        </div>
      ) : null}
    </dialog>
  );
}

type ConfirmOptions = { title: string; message: ReactNode; confirmLabel?: string; tone?: "danger" | "primary"; requireText?: string };
const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (value: boolean) => void }) | null>(null);
  const [typed, setTyped] = useState("");
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    setTyped("");
    setPending({ ...options, resolve });
  }), []);
  const close = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
  };
  const blocked = Boolean(pending?.requireText) && typed.trim() !== pending?.requireText;
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Modal title={pending?.title ?? ""} open={Boolean(pending)} onClose={() => close(false)}
        footer={<>
          <Button variant="ghost" onClick={() => close(false)}>Cancelar</Button>
          <Button variant={pending?.tone === "danger" ? "danger" : "primary"} disabled={blocked} onClick={() => close(true)}>{pending?.confirmLabel ?? "Confirmar"}</Button>
        </>}>
        <div className="ga-confirm-text">{pending?.message}</div>
        {pending?.requireText ? (
          <label className="ga-field">
            <span>Digite <strong>{pending.requireText}</strong> para confirmar</span>
            <input value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" />
          </label>
        ) : null}
      </Modal>
    </ConfirmContext.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmContext);

/* ------------------------------------------------------ componentes */

export function Button({ variant = "secondary", size, loading, children, className, ...props }: {
  variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm"; loading?: boolean; children: ReactNode;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`ga-button is-${variant}${size ? ` is-${size}` : ""}${className ? ` ${className}` : ""}`}
      {...props} disabled={loading || props.disabled} aria-busy={loading || props["aria-busy"]}>
      {loading ? <Loader2 size={16} className="ga-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: string; children: ReactNode }) {
  return <span className={`ga-badge is-${tone}`}>{children}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  const info = EDITORIAL_STATUS[status as EditorialStatus];
  if (!info) return <Badge>{status}</Badge>;
  return <span className={`ga-badge is-${info.tone}`} title={info.hint}>{info.label}</span>;
}

export function RequestBadge({ status }: { status: string }) {
  const info = REQUEST_STATUS[status] ?? { label: status, tone: "neutral" };
  return <Badge tone={info.tone}>{info.label}</Badge>;
}

export function FeaturedBadge({ kind }: { kind: string | null | undefined }) {
  if (kind === "commercial") return <Badge tone="warn">Comercial</Badge>;
  if (kind === "editorial") return <Badge tone="info">Editorial</Badge>;
  return <span className="ga-muted">—</span>;
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: ReactNode; actions?: ReactNode; eyebrow?: string }) {
  return (
    <header className="ga-page-head">
      <div>
        {eyebrow ? <p className="ga-eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {description ? <p className="ga-page-lead">{description}</p> : null}
      </div>
      {actions ? <div className="ga-page-actions">{actions}</div> : null}
    </header>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`ga-card${className ? ` ${className}` : ""}`}>
      {title || actions ? <header className="ga-card-head">{title ? <h2>{title}</h2> : <span />}{actions}</header> : null}
      {children}
    </section>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ga-empty" role="status">
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="ga-error" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>{message}</span>
      {onRetry ? <Button size="sm" onClick={onRetry}>Tentar novamente</Button> : null}
    </div>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="ga-skeleton" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: rows }, (_, index) => <span key={index} />)}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? page * pageSize + 1 : 0;
  const to = Math.min(total, (page + 1) * pageSize);
  return (
    <nav className="ga-pagination" aria-label="Paginação">
      <span>{from}–{to} de {total}</span>
      <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label="Página anterior"><ChevronLeft size={16} aria-hidden="true" /></Button>
      <span aria-current="page">Página {page + 1} de {pages}</span>
      <Button size="sm" variant="ghost" disabled={page + 1 >= pages} onClick={() => onPage(page + 1)} aria-label="Próxima página"><ChevronRight size={16} aria-hidden="true" /></Button>
    </nav>
  );
}

export function Stat({ label, value, hint, href }: { label: string; value: number | string | null | undefined; hint?: string; href?: string }) {
  const content = (
    <>
      <span className="ga-stat-label">{label}</span>
      <strong className="ga-stat-value">{value ?? "—"}</strong>
      {hint ? <small>{hint}</small> : null}
    </>
  );
  return href ? <a className="ga-stat" href={href}>{content}</a> : <div className="ga-stat">{content}</div>;
}

export function Tabs({ tabs, active, onChange, label }: { tabs: { key: string; label: string; count?: number }[]; active: string; onChange: (key: string) => void; label: string }) {
  return (
    <div className="ga-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button key={tab.key} type="button" role="tab" aria-selected={tab.key === active} className={tab.key === active ? "is-active" : ""}
          tabIndex={tab.key === active ? 0 : -1}
          onKeyDown={(event) => {
            const index = tabs.findIndex((item) => item.key === tab.key);
            const next = event.key === "ArrowRight" ? (index + 1) % tabs.length
              : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length
              : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
            if (next < 0) return;
            event.preventDefault();
            const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
            onChange(tabs[next].key);
            buttons?.[next]?.focus();
          }}
          onClick={() => onChange(tab.key)}>
          {tab.label}{typeof tab.count === "number" ? <span className="ga-tab-count">{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function KeyValue({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="ga-kv">
      {items.map((item) => (
        <div key={item.label}><dt>{item.label}</dt><dd>{item.value === "" || item.value === null || item.value === undefined ? <span className="ga-muted">—</span> : item.value}</dd></div>
      ))}
    </dl>
  );
}

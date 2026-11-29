"use client";

import Link from "next/link";
import { GuiaSaudeLogo } from "@/components/GuiaSaudeLogo";
import { usePathname } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  BadgeCheck, BarChart3, BookOpen, Building2, CalendarDays, ChevronsLeft, ChevronsRight, Images, Inbox, KeyRound, Layers,
  LayoutDashboard, LogOut, MapPin, Megaphone, Menu, Mic, Newspaper, PenLine, Pill, RefreshCw, ScrollText, Search, Settings,
  ShieldCheck, Siren, Star, Stethoscope, Tags, UserRound, Users, X, Wallet, FileSignature, Receipt, ListChecks, Percent, LayoutTemplate, CalendarRange,
} from "lucide-react";
import { getSupabase } from "@/lib/supabase/client";
import type { Access } from "@/lib/auth/access";
import { NAV, hasAny } from "@/lib/admin/resources";
import { searchTerm } from "@/lib/admin/format";
import { RequireAccess, signOut, type AuthState } from "@/components/auth/AuthKit";
import { ConfirmProvider, EmptyState, Skeleton, ToastProvider } from "./ui";

const ICONS: Record<string, typeof LayoutDashboard> = {
  LayoutDashboard, ShieldCheck, Stethoscope, Building2, Tags, BadgeCheck, MapPin, Newspaper, BookOpen, Mic, Images, Pill, CalendarDays,
  Siren, Megaphone, Layers, Star, BarChart3, Inbox, RefreshCw, PenLine, Users, KeyRound, ScrollText, Settings, UserRound,
  Wallet, FileSignature, Receipt, ListChecks, Percent, LayoutTemplate, CalendarRange,
};

type AdminContextValue = { access: Access; state: AuthState; can: (permission: string | string[]) => boolean };
const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin fora do painel");
  return value;
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem("ga-sidebar") === "collapsed";
  } catch {
    return false;
  }
}

function Sidebar({ access, collapsed, onCollapse, open, onClose }: { access: Access; collapsed: boolean; onCollapse: () => void; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const groups = NAV.map((group) => ({ ...group, items: group.items.filter((item) => hasAny(access.permissions, item.permission)) })).filter((group) => group.items.length);
  return (
    <aside id="ga-admin-sidebar" className={`ga-sidebar${collapsed ? " is-collapsed" : ""}${open ? " is-open" : ""}`} aria-label="Menu do painel">
      <div className="ga-sidebar-head">
        <Link href="/admin/" className="ga-brand" onClick={onClose}>
          <span className="ga-brand-mark" aria-hidden="true"><GuiaSaudeLogo compact symbolOnly /></span>
          <span className="ga-brand-text">Guia Saúde<small>Painel administrativo</small></span>
        </Link>
        <button type="button" className="ga-icon-button ga-only-mobile" onClick={onClose} aria-label="Fechar menu"><X size={18} aria-hidden="true" /></button>
      </div>
      <nav className="ga-nav">
        {groups.map((group) => (
          <div key={group.label} className="ga-nav-group">
            <p className="ga-nav-title">{group.label}</p>
            <ul>
              {group.items.map((item) => {
                const Icon = ICONS[item.icon] ?? LayoutDashboard;
                const base = item.href.split("?")[0];
                const active = base === "/admin/" ? pathname === "/admin" || pathname === "/admin/" : (pathname === base.replace(/\/$/, "") || pathname.startsWith(`${base.replace(/\/$/, "")}/`));
                return (
                  <li key={item.href}>
                    <Link href={item.href} className={active && !item.href.includes("?") ? "is-active" : active ? "is-section" : ""}
                      aria-current={active && !item.href.includes("?") ? "page" : undefined} title={collapsed ? item.label : undefined} onClick={onClose}>
                      <Icon size={18} aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <button type="button" className="ga-collapse ga-only-desktop" onClick={onCollapse} aria-pressed={collapsed} aria-label={collapsed ? "Expandir menu" : "Recolher menu"}>
        {collapsed ? <ChevronsRight size={18} aria-hidden="true" /> : <ChevronsLeft size={18} aria-hidden="true" />}
        <span>Recolher menu</span>
      </button>
    </aside>
  );
}

type Hit = { label: string; meta: string; href: string };

function GlobalSearch({ access }: { access: Access }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ q: string; hits: Hit[]; error?: boolean }>({ q: "", hits: [] });
  const [open, setOpen] = useState(false);
  const listId = useId();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const term = searchTerm(query);

  useEffect(() => {
    if (term.length < 2) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const supabase = getSupabase();
        const like = `%${term}%`;
        const jobs: Promise<Hit[]>[] = [];
        if (access.permissions.includes("directory.read_private")) {
          jobs.push(Promise.resolve(supabase.from("professionals").select("id, name").ilike("name", like).limit(5))
            .then(({ data, error }) => error ? Promise.reject(error) : (data ?? []).map((row) => ({ label: row.name, meta: "Profissional", href: `/admin/profissionais/?id=${row.id}` }))));
          jobs.push(Promise.resolve(supabase.from("organizations").select("id, name").ilike("name", like).limit(5))
            .then(({ data, error }) => error ? Promise.reject(error) : (data ?? []).map((row) => ({ label: row.name, meta: "Estabelecimento", href: `/admin/estabelecimentos/?id=${row.id}` }))));
        }
        if (access.permissions.includes("content.manage")) {
          jobs.push(Promise.resolve(supabase.from("articles").select("id, title").ilike("title", like).limit(5))
            .then(({ data, error }) => error ? Promise.reject(error) : (data ?? []).map((row) => ({ label: row.title, meta: "Matéria", href: `/admin/materias/?id=${row.id}` }))));
          jobs.push(Promise.resolve(supabase.from("podcasts").select("id, title").ilike("title", like).limit(5))
            .then(({ data, error }) => error ? Promise.reject(error) : (data ?? []).map((row) => ({ label: row.title, meta: "Podcast", href: `/admin/podcasts/?id=${row.id}` }))));
        }
        const hits = (await Promise.all(jobs)).flat();
        if (active) setResults({ q: term, hits });
      } catch {
        if (active) setResults({ q: term, hits: [], error: true });
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, access.permissions]);

  const visible = open && term.length >= 2;
  const hits = results.q === term ? results.hits : [];
  return (
    <div className="ga-search" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false); }}>
      <Search size={16} aria-hidden="true" />
      <input ref={searchInputRef} type="search" placeholder="Buscar cadastros e conteúdos…" value={query} aria-label="Buscar no painel"
        aria-controls={visible ? listId : undefined}
        onChange={(event) => { setQuery(event.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpen(false);
          if (event.key === "ArrowDown" && visible && hits.length) {
            event.preventDefault();
            event.currentTarget.parentElement?.querySelector<HTMLAnchorElement>(".ga-search-results a")?.focus();
          }
        }} />
      {visible ? (
        <ul id={listId} className="ga-search-results" role="list" aria-label="Resultados"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
              searchInputRef.current?.focus();
              return;
            }
            if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
            const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("a"));
            const index = links.indexOf(event.target as HTMLAnchorElement);
            if (index < 0 || links.length === 0) return;
            event.preventDefault();
            links[(index + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length]?.focus();
          }}>
          {results.q !== term ? <li role="status" className="ga-muted">Buscando…</li> : results.error ? <li role="status" className="ga-muted">Falha na busca. Tente novamente.</li> : hits.length ? hits.map((hit) => (
            <li key={hit.href}><Link href={hit.href} onClick={() => setOpen(false)}><span>{hit.label}</span><small>{hit.meta}</small></Link></li>
          )) : <li className="ga-muted">Nenhum resultado.</li>}
        </ul>
      ) : null}
    </div>
  );
}

function AccountMenu({ state }: { state: AuthState }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") {
          setOpen(false);
          buttonRef.current?.focus();
        }
      } else if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const name = state.access.full_name || state.session?.user.email || "Minha conta";
  const initials = name.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
  return (
    <div className="ga-account" ref={ref}>
      <button ref={buttonRef} type="button" className="ga-account-button" aria-label="Minha conta" aria-controls={open ? menuId : undefined} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span className="ga-avatar" aria-hidden="true">{initials || "GS"}</span>
        <span className="ga-account-name" title={name}>{state.access.full_name || "Minha conta"}</span>
      </button>
      {open ? (
        <div id={menuId} className="ga-account-menu" aria-label="Opções da conta">
          <p className="ga-account-identity">{name}</p>
          <p className="ga-account-roles">{state.access.roles.map((role) => role.label).join(" · ")}</p>
          {state.access.aal !== "aal2" ? <p className="ga-account-warning">Verificação em duas etapas não ativa nesta sessão.</p> : null}
          <Link href="/minha-conta/" onClick={() => setOpen(false)}><UserRound size={16} aria-hidden="true" />Minha conta</Link>
          <Link href="/" onClick={() => setOpen(false)}><BookOpen size={16} aria-hidden="true" />Ver o portal</Link>
          <button type="button" onClick={() => { setOpen(false); void signOut(); }}><LogOut size={16} aria-hidden="true" />Sair</button>
        </div>
      ) : null}
    </div>
  );
}

function Shell({ state, children }: { state: AuthState; children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const closeMobile = () => {
    setMobileOpen(false);
    mobileTriggerRef.current?.focus();
  };
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.querySelector<HTMLButtonElement>(".ga-sidebar.is-open .ga-only-mobile")?.focus();
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);
  const toggle = () => {
    setCollapsed((value) => {
      try {
        window.localStorage.setItem("ga-sidebar", value ? "expanded" : "collapsed");
      } catch {
        /* armazenamento indisponível */
      }
      return !value;
    });
  };
  return (
    <div className={`ga-app${collapsed ? " is-collapsed" : ""}`}>
      <a href="#ga-main" className="ga-skip">Pular para o conteúdo</a>
      <Sidebar access={state.access} collapsed={collapsed} onCollapse={toggle} open={mobileOpen} onClose={closeMobile} />
      {mobileOpen ? <button type="button" className="ga-scrim" aria-label="Fechar menu" onClick={closeMobile} /> : null}
      <div className="ga-main-wrap">
        <header className="ga-topbar">
          <button ref={mobileTriggerRef} type="button" className="ga-icon-button ga-only-mobile" onClick={() => setMobileOpen(true)} aria-label="Abrir menu" aria-controls="ga-admin-sidebar" aria-expanded={mobileOpen}><Menu size={20} aria-hidden="true" /></button>
          <GlobalSearch access={state.access} />
          <AccountMenu state={state} />
        </header>
        <main id="ga-main" className="ga-main" tabIndex={-1}>{children}</main>
      </div>
    </div>
  );
}

/** Página do painel: exige conta da equipe; `need` restringe a uma permissão. */
export function AdminPage({ need, children }: { need?: string | string[]; children: ReactNode }) {
  return (
    <RequireAccess need="staff">
      {(state) => {
        const can = (permission: string | string[]) => hasAny(state.access.permissions, permission);
        return (
          <AdminContext.Provider value={{ access: state.access, state, can }}>
            <ToastProvider>
              <ConfirmProvider>
                <Shell state={state}>
                  {need && !can(need) ? (
                    <EmptyState title="Sem permissão para este módulo">Seu perfil de acesso não inclui esta área. Fale com uma superadministradora se precisar dela.</EmptyState>
                  ) : (
                    <Suspense fallback={<Skeleton />}>{children}</Suspense>
                  )}
                </Shell>
              </ConfirmProvider>
            </ToastProvider>
          </AdminContext.Provider>
        );
      }}
    </RequireAccess>
  );
}

/** Opções de um select a partir de uma tabela (respeita o RLS de quem consulta). */
export function useOptions(table: string | undefined, label: string | undefined, filter?: { column: string; op: "eq" | "ilike"; value: string }, distinct = false) {
  const [state, setState] = useState<{ key: string; options: { value: string; label: string }[] }>({ key: "", options: [] });
  const key = table ? `${table}:${label}:${filter?.column ?? ""}:${filter?.value ?? ""}:${distinct}` : "";
  useEffect(() => {
    if (!table || !label) return;
    let active = true;
    let query = getSupabase().from(table).select(distinct ? label : `id, ${label}`).order(label).limit(1000);
    if (filter) query = filter.op === "eq" ? query.eq(filter.column, filter.value) : query.ilike(filter.column, filter.value);
    Promise.resolve(query).then(({ data }) => {
      if (!active) return;
      const rows = (data ?? []) as unknown as Record<string, string>[];
      const options = distinct
        ? [...new Set(rows.map((row) => row[label]).filter(Boolean))].map((value) => ({ value, label: value }))
        : rows.map((row) => ({ value: row.id, label: row[label] ?? row.id }));
      setState({ key, options });
    });
    return () => {
      active = false;
    };
  }, [key, table, label, filter, distinct]);
  return useMemo(() => (state.key === key ? state.options : []), [state, key]);
}

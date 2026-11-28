// Redirecionamento seguro após autenticação: apenas caminhos internos do portal
// (evita "open redirect" para domínios externos via ?next=).
const AUTH_PAGES = ["/login", "/recuperar-senha", "/redefinir-senha", "/confirmar-email"];

export function safeNext(raw: string | null | undefined, fallback = "/minha-conta/"): string {
  if (!raw) return fallback;
  let value: string;
  try {
    value = decodeURIComponent(raw).trim();
  } catch {
    return fallback;
  }
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) return fallback;
  if (/^\/[a-z][a-z0-9+.-]*:/i.test(value)) return fallback;
  const path = value.split(/[?#]/)[0];
  if (AUTH_PAGES.some((page) => path === page || path.startsWith(`${page}/`))) return fallback;
  return value;
}

/** Destino padrão conforme o tipo de acesso da conta. */
export function homeFor(access: { roles?: { staff?: boolean }[]; professionals?: unknown[]; organizations?: unknown[]; advertisers?: unknown[] } | null): string {
  if (!access) return "/minha-conta/";
  if (access.roles?.some((role) => role.staff)) return "/admin/";
  if ((access.professionals?.length ?? 0) + (access.organizations?.length ?? 0) + (access.advertisers?.length ?? 0) > 0) return "/painel/";
  return "/minha-conta/";
}

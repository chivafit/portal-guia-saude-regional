// Tipos e utilidades de acesso (espelham public.my_access()).
// A interface só usa isto para exibir/ocultar elementos; a segurança real está no banco.
export type AccessRole = { role: string; label: string; staff: boolean; city_id: string | null };
export type LinkedEntity = { id: string; slug?: string; name: string; published?: boolean; plan?: string | null; active?: boolean };
export type Access = {
  authenticated: boolean;
  user_id?: string;
  status?: "active" | "suspended" | "anonymized";
  full_name?: string | null;
  aal?: "aal1" | "aal2";
  mfa_required?: boolean;
  roles: AccessRole[];
  permissions: string[];
  professionals: LinkedEntity[];
  organizations: LinkedEntity[];
  advertisers: LinkedEntity[];
};

export const emptyAccess: Access = { authenticated: false, roles: [], permissions: [], professionals: [], organizations: [], advertisers: [] };

export function normalizeAccess(raw: unknown): Access {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<Access>;
  return {
    ...emptyAccess,
    ...value,
    roles: Array.isArray(value.roles) ? value.roles : [],
    permissions: Array.isArray(value.permissions) ? value.permissions : [],
    professionals: Array.isArray(value.professionals) ? value.professionals : [],
    organizations: Array.isArray(value.organizations) ? value.organizations : [],
    advertisers: Array.isArray(value.advertisers) ? value.advertisers : [],
  };
}

export const can = (access: Access, permission: string) => access.status === "active" && access.permissions.includes(permission);
export const isStaff = (access: Access) => access.status === "active" && access.roles.some((role) => role.staff);
export const isExternal = (access: Access) =>
  access.status === "active" && access.professionals.length + access.organizations.length + access.advertisers.length > 0;

/** Retorno dos links de e-mail do Supabase (convite, confirmação, recuperação). */
export type RedirectParams = { code?: string; tokenHash?: string; type?: string; accessToken?: string; refreshToken?: string; error?: string; errorCode?: string };

export function parseAuthRedirect(search: string, hash: string): RedirectParams {
  const query = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const fragment = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const pick = (key: string) => query.get(key) ?? fragment.get(key) ?? undefined;
  return {
    code: query.get("code") ?? undefined,
    tokenHash: pick("token_hash"),
    type: pick("type"),
    accessToken: fragment.get("access_token") ?? undefined,
    refreshToken: fragment.get("refresh_token") ?? undefined,
    error: pick("error_description") ?? pick("error"),
    errorCode: pick("error_code"),
  };
}

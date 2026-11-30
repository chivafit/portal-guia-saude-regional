// Etapa 15: favoritos sincronizados com a conta, quando a pessoa está logada.
// Sem login nada é carregado nem enviado: os favoritos ficam só no aparelho.
// O cliente do Supabase só é carregado se houver sessão salva neste aparelho.
import { readFavorites, writeFavorites, type FavoriteProfessional } from "./favorites";

const SESSION_KEY = "guia-saude-auth";
const SYNCED_KEY = "guia-saude:favorites:synced-user";
// Alterações feitas no aparelho que ainda não chegaram à conta (sem internet, por exemplo).
const PENDING_KEY = "guia-saude:favorites:pending";

export type PendingChanges = Record<string, { saved: boolean; item: FavoriteProfessional }>;

function readPending(): PendingChanges {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as PendingChanges) : {};
  } catch {
    return {};
  }
}

function writePending(pending: PendingChanges) {
  try {
    if (Object.keys(pending).length) localStorage.setItem(PENDING_KEY, JSON.stringify(pending));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* sem armazenamento: a alteração fica só no aparelho */
  }
}

/** Aplica sobre a lista da conta as alterações do aparelho que ainda não foram enviadas. */
export function applyPending(list: FavoriteProfessional[], pending: PendingChanges): FavoriteProfessional[] {
  const removed = new Set(Object.entries(pending).filter(([, change]) => !change.saved).map(([slug]) => slug));
  const added = Object.values(pending).filter((change) => change.saved).map((change) => change.item);
  const kept = list.filter((item) => !removed.has(item.slug));
  const keptSlugs = new Set(kept.map((item) => item.slug));
  return [...added.filter((item) => !keptSlugs.has(item.slug)), ...kept];
}

const hasStoredSession = () => {
  try {
    return typeof window !== "undefined" && !!window.localStorage.getItem(SESSION_KEY);
  } catch {
    return false;
  }
};

async function client() {
  if (!hasStoredSession()) return null;
  const { getSupabase } = await import("./supabase/client");
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();
  return data.session ? { supabase, userId: data.session.user.id } : null;
}

/** Junta as duas listas sem perder nada: a do aparelho vem primeiro, depois as que só existem na conta. */
export function mergeFavorites(local: FavoriteProfessional[], remote: FavoriteProfessional[]): FavoriteProfessional[] {
  const seen = new Set(local.map((item) => item.slug));
  return [...local, ...remote.filter((item) => !seen.has(item.slug))];
}

const toRow = (item: FavoriteProfessional) => ({ slug: item.slug, data: item });

type Client = NonNullable<Awaited<ReturnType<typeof client>>>["supabase"];

async function send(supabase: Client, item: FavoriteProfessional, saved: boolean): Promise<boolean> {
  const { error } = saved
    ? await supabase.from("user_favorites").upsert([toRow(item)], { onConflict: "user_id,slug", ignoreDuplicates: true })
    : await supabase.from("user_favorites").delete().eq("slug", item.slug);
  return !error;
}

/** Reenvia à conta as alterações pendentes; devolve as que ainda falharam. */
async function replayPending(supabase: Client): Promise<PendingChanges> {
  const pending = readPending();
  for (const [slug, change] of Object.entries(pending)) {
    if (await send(supabase, change.item, change.saved)) delete pending[slug];
  }
  writePending(pending);
  return pending;
}

/**
 * Na abertura da lista. Na primeira vez neste aparelho com esta conta, junta as duas listas
 * (nada se perde) e envia à conta o que só estava no aparelho. Depois disso a conta vale:
 * o que foi removido em outro aparelho também sai daqui.
 */
export async function syncFavorites(): Promise<void> {
  try {
    const session = await client();
    if (!session) return;
    const { supabase, userId } = session;
    // Primeiro o que ficou pendente no aparelho; só depois a lista da conta passa a valer.
    const stillPending = await replayPending(supabase);
    const { data, error } = await supabase.from("user_favorites").select("slug, data").order("created_at", { ascending: false }).limit(200);
    if (error) return;
    const remote = (data ?? []).map((row) => ({ ...(row.data as FavoriteProfessional), slug: row.slug as string }))
      .filter((item) => typeof item.name === "string");
    const local = readFavorites();
    let firstSync = true;
    try { firstSync = localStorage.getItem(SYNCED_KEY) !== userId; } catch { /* trata como primeira vez */ }
    if (firstSync) {
      const remoteSlugs = new Set(remote.map((item) => item.slug));
      const missing = local.filter((item) => !remoteSlugs.has(item.slug));
      if (missing.length) {
        const { error: upsertError } = await supabase.from("user_favorites").upsert(missing.map(toRow), { onConflict: "user_id,slug", ignoreDuplicates: true });
        if (upsertError) return;
      }
      writeFavorites(applyPending(mergeFavorites(local, remote), stillPending));
      try { localStorage.setItem(SYNCED_KEY, userId); } catch { /* sincroniza de novo na próxima vez */ }
      return;
    }
    const next = applyPending(remote, stillPending);
    if (JSON.stringify(next.map((item) => item.slug)) !== JSON.stringify(local.map((item) => item.slug))) writeFavorites(next);
  } catch {
    /* sem internet ou sem sessão válida: segue só com o aparelho */
  }
}

/** Depois de salvar ou remover no aparelho, replica na conta (se houver login). Se falhar, fica pendente. */
export async function pushFavorite(item: FavoriteProfessional, saved: boolean): Promise<void> {
  try {
    const session = await client();
    if (!session) return;
    const pending = readPending();
    pending[item.slug] = { saved, item };
    writePending(pending);
    if (await send(session.supabase, item, saved)) {
      const after = readPending();
      delete after[item.slug];
      writePending(after);
    }
  } catch {
    /* fica pendente; vai na próxima abertura da lista */
  }
}

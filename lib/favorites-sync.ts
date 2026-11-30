// Etapa 15: favoritos sincronizados com a conta, quando a pessoa está logada.
// Sem login nada é carregado nem enviado: os favoritos ficam só no aparelho.
// O cliente do Supabase só é carregado se houver sessão salva neste aparelho.
import { readFavorites, writeFavorites, type FavoriteProfessional } from "./favorites";

const SESSION_KEY = "guia-saude-auth";
const SYNCED_KEY = "guia-saude:favorites:synced-user";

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
      writeFavorites(mergeFavorites(local, remote));
      try { localStorage.setItem(SYNCED_KEY, userId); } catch { /* sincroniza de novo na próxima vez */ }
    } else if (JSON.stringify(remote.map((item) => item.slug)) !== JSON.stringify(local.map((item) => item.slug))) {
      writeFavorites(remote);
    }
  } catch {
    /* sem internet ou sem sessão válida: segue só com o aparelho */
  }
}

/** Depois de salvar ou remover no aparelho, replica na conta (se houver login). */
export async function pushFavorite(item: FavoriteProfessional, saved: boolean): Promise<void> {
  try {
    const session = await client();
    if (!session) return;
    const { supabase } = session;
    if (saved) await supabase.from("user_favorites").upsert([toRow(item)], { onConflict: "user_id,slug", ignoreDuplicates: true });
    else await supabase.from("user_favorites").delete().eq("slug", item.slug);
  } catch {
    /* a lista do aparelho já foi atualizada; a conta sincroniza na próxima abertura */
  }
}

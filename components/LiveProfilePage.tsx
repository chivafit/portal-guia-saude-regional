"use client";

// Etapa 15: mostra no app um perfil que entrou no guia depois do build do pacote,
// com os dados publicados no site (/app-data/profiles.json). Fora do app, vai para a página do perfil.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ProfessionalProfile } from "@/components/ProfessionalProfile";
import { LIVE_BASE, isNativeApp, liveImage, loadLive } from "@/lib/app-live";
import type { ProfileView } from "@/lib/profile-view";

type LiveProfiles = { generatedAt: string; profiles: Record<string, ProfileView>; redirects?: Record<string, string> };
const SLUG = /^[a-z0-9][a-z0-9-]{0,159}$/;
const validProfiles = (data: unknown): data is LiveProfiles =>
  !!data && typeof (data as LiveProfiles).generatedAt === "string" && typeof (data as LiveProfiles).profiles === "object";

export function LiveProfilePage() {
  const params = useSearchParams();
  const slug = params.get("s") ?? "";
  const [state, setState] = useState<{ view?: ProfileView; publishedAt?: string; missing?: boolean }>({});

  useEffect(() => {
    if (!SLUG.test(slug)) return;
    let active = true;
    let found = false;
    void isNativeApp().then(async (native) => {
      if (!native) { window.location.replace(`/profissionais/${slug}/`); return; }
      await loadLive("profiles.json", validProfiles, (data) => {
        if (!active) return;
        const target = data.redirects?.[slug];
        const view = data.profiles[target?.split("/").filter(Boolean)[1] ?? slug] ?? data.profiles[slug];
        if (view) { found = true; setState({ view: { ...view, imageUrl: liveImage(view.imageUrl) }, publishedAt: data.generatedAt }); }
      });
      if (!active || found) return;
      // Sem internet e sem cache: tenta a página do perfil que veio no pacote do app.
      if (!navigator.onLine) { window.location.replace(`/profissionais/${slug}/`); return; }
      setState({ missing: true });
    });
    return () => { active = false; };
  }, [slug]);

  // builtAt = data da publicação já usada: o cache antigo do perfil não pode sobrepor estes dados.
  if (state.view) return <ProfessionalProfile initial={state.view} builtAt={state.publishedAt ?? ""} favoriteHref={`/perfil/?s=${slug}`} />;
  if (state.missing || !SLUG.test(slug)) return (
    <main className="not-found-page"><section className="shell">
      <h1>Perfil indisponível</h1>
      <p>Este perfil não está mais publicado no Guia Saúde.</p>
      <div><Link href="/buscar/">Encontrar profissionais</Link>{SLUG.test(slug) ? <a href={`${LIVE_BASE}/profissionais/${slug}/`} target="_blank" rel="noopener">Abrir no site</a> : null}</div>
    </section></main>
  );
  return <main className="profile-page-clean pf-page" role="status" aria-live="polite"><p className="shell">Carregando perfil…</p></main>;
}

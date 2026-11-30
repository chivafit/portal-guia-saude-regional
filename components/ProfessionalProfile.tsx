"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, BadgeCheck, Building2, CreditCard, MapPin, MessageCircle, Mic2, Navigation, Phone } from "lucide-react";
import { ProfessionalImage } from "@/components/ProfessionalImage";
import { FavoriteButton } from "@/components/FavoriteButton";
import { ProfileShareButton } from "@/components/ProfileShareButton";
import type { ProfileView } from "@/lib/profile-view";
import s from "./ProfessionalProfile.module.css";

// Usa o "www" direto: o domínio sem www responde com redirecionamento 308 sem CORS, o que bloquearia a leitura no app.
const LIVE_DATA_URL = "https://www.guiasaude.app.br/app-data/profiles.json";
const LIVE_CACHE_KEY = "guia-saude:live-profiles";
const LIVE_MAX_AGE_MS = 60 * 60 * 1000;

type LiveData = { generatedAt: string; profiles: Record<string, ProfileView>; redirects?: Record<string, string> };
/** Perfil que saiu do diretório público depois do build do app (retirado ou com novo endereço). */
type Withdrawn = { withdrawn: true; redirectTo?: string };

function readCache(): (LiveData & { fetchedAt: number }) | null {
  try {
    const raw = window.localStorage.getItem(LIVE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/** Dentro do app, usa a versão mais recente do perfil publicada no site (contatos, foto, textos). */
function useLiveProfile(initial: ProfileView, builtAt: string) {
  const [profile, setProfile] = useState<ProfileView | Withdrawn>(initial);
  useEffect(() => {
    let active = true;
    const apply = (data: LiveData | null) => {
      if (!active || !data?.profiles || !(data.generatedAt > builtAt)) return;
      const live = data.profiles[initial.slug];
      // Ausente num arquivo mais novo que o pacote: o perfil foi retirado ou mudou de endereço.
      if (!live) { setProfile({ withdrawn: true, redirectTo: data.redirects?.[initial.slug] }); return; }
      // Fotos novas não existem no pacote do app: carrega do site.
      const imageUrl = live.imageUrl && live.imageUrl !== initial.imageUrl && live.imageUrl.startsWith("/") ? `https://www.guiasaude.app.br${live.imageUrl}` : live.imageUrl;
      setProfile({ ...live, imageUrl });
    };
    void import("@capacitor/core").then(async ({ Capacitor }) => {
      if (!Capacitor.isNativePlatform()) return;
      const cached = readCache();
      apply(cached);
      if (cached && Date.now() - cached.fetchedAt < LIVE_MAX_AGE_MS) return;
      try {
        const response = await fetch(LIVE_DATA_URL, { cache: "no-store", signal: AbortSignal.timeout(8000) });
        if (!response.ok) return;
        const data = (await response.json()) as LiveData;
        try {
          window.localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify({ ...data, fetchedAt: Date.now() }));
        } catch {
          // Sem espaço no armazenamento: segue só com os dados em memória.
        }
        apply(data);
      } catch {
        // Sem internet: mantém os dados do pacote ou do cache.
      }
    });
    return () => { active = false; };
  }, [initial, builtAt]);
  return profile;
}

function neighborhoodFrom(address: string) {
  const tail = address.split(",").map((part) => part.trim()).filter(Boolean).at(-1) ?? "";
  return tail && tail.length <= 24 && !/\d/.test(tail) ? tail : "";
}

/** Perfil no layout do design de referência: topo em degradê, cartão de identidade,
 *  seções em cartões e barra fixa de contato no celular; duas colunas no computador. */
/** `favoriteHref`: endereço salvo nos favoritos quando o perfil não está no pacote do app (etapa 15). */
export function ProfessionalProfile({ initial, builtAt, favoriteHref }: { initial: ProfileView; builtAt: string; favoriteHref?: string }) {
  const live = useLiveProfile(initial, builtAt);
  const backHref = `/buscar?cidade=${encodeURIComponent(initial.city)}`;
  if ("withdrawn" in live) return <main className="profile-page-clean pf-page">
    <div className="pf-hero" aria-hidden="true" />
    <div className="pf-wrap">
      <div className="pf-topbar"><Link className="pf-icon-btn" href={backHref} aria-label="Voltar para a busca"><ArrowLeft size={20} /></Link></div>
      <article className="pf-card pf-identity pf-withdrawn">
        <h1 className="pf-name">Perfil indisponível</h1>
        <p className="pf-summary">Este perfil não está mais publicado no Guia Saúde e os contatos foram removidos.</p>
        <Link className="pf-btn pf-btn-primary" href={live.redirectTo || backHref}>{live.redirectTo?.startsWith("/profissionais/") ? "Ver perfil atualizado" : "Buscar outros profissionais"}</Link>
      </article>
    </div>
  </main>;

  const p = live;
  const favorite = { slug: p.slug, name: p.name, profession: p.profession, specialty: p.specialty, city: p.city, organization: p.organization, imageUrl: p.imageUrl, ...(favoriteHref ? { href: favoriteHref } : {}) };
  const firstLocation = p.locations[0];
  const neighborhood = neighborhoodFrom(firstLocation?.address ?? "");
  const registration = p.registration.split("·")[0].trim();
  const hasContact = Boolean(p.primaryWhats || p.primaryPhone || p.primaryMapHref);
  const phoneLabel = p.primaryPhoneLabel || "Ligar";

  return <main className={`profile-page-clean pf-page ${s.page}`}>
    <div className={s.wrap}>
      <div className={s.topbar}>
        <Link className={s.iconBtn} href={backHref} aria-label="Voltar para a busca"><ArrowLeft size={20} aria-hidden="true" /></Link>
        <nav className={s.crumbs} aria-label="Trilha"><Link href="/">Início</Link><span aria-hidden="true">/</span><Link href={backHref}>Profissionais</Link>{p.specialty ? <><span aria-hidden="true">/</span><Link href={`/buscar?cidade=piumhi&tipo=professionals&especialidade=${encodeURIComponent(p.specialty)}`}>{p.specialty}</Link></> : null}<span aria-hidden="true">/</span><span>{p.name}</span></nav>
        <div className={s.topActions}><span className={s.round}><FavoriteButton compact professional={favorite} /></span><span className={s.round}><ProfileShareButton name={p.name} url={p.canonicalUrl} /></span></div>
      </div>

      <div className={s.grid}>
        <div className={s.main}>
          <section className={`${s.card} ${s.identity}`}>
            <div className={s.photo} aria-hidden="true">
              {p.hasRealPhoto && p.imageUrl ? <ProfessionalImage src={p.imageUrl} sizes="152px" eager fetchPriority="high" /> : <span>{p.initials}</span>}
            </div>
            <div className={s.idText}>
              <div className={s.kicker}>
                <span>{p.specialty || p.professionLabel}</span>
                {registration ? <span className={s.reg}><BadgeCheck size={14} aria-hidden="true" />{registration}{p.verified ? " conferido" : ""}</span> : null}
              </div>
              <h1 className={s.name}>{p.name}</h1>
              <div className={s.pills}>
                <span><MapPin size={14} aria-hidden="true" />{neighborhood ? `${neighborhood}, ${p.city}` : `${p.city}, MG`}</span>
                {firstLocation?.name ? <span><Building2 size={14} aria-hidden="true" />{firstLocation.name}</span> : null}
                {p.podcast ? <span><Mic2 size={14} aria-hidden="true" />Convidado do Podcast Conexão Saúde</span> : null}
              </div>
            </div>
          </section>

          {/* Contato logo abaixo da identidade no celular; no computador vai para a coluna. */}
          <ContactCard className={s.contactMobile} p={p} neighborhood={neighborhood} hasContact={hasContact} phoneLabel={phoneLabel} />

          {p.summary ? <section className={s.card}><h2 className={s.h2}>Sobre</h2><p className={s.text}>{p.summary}</p></section> : null}

          {p.services.length ? <section className={s.card} id="atuacao">
            <h2 className={s.h2}>Áreas de atuação</h2>
            <div className={s.tags}>{p.services.map((service) => <span key={service}>{service}</span>)}</div>
          </section> : null}

          {p.education || p.audience.length ? <section className={s.card} id="sobre">
            <h2 className={s.h2}>Sobre o atendimento</h2>
            {p.education ? <div className={s.about}><h3>Formação e experiência</h3><p className={s.text}>{p.education}</p></div> : null}
            {p.audience.length ? <div className={s.about}><h3>Público atendido</h3><div className={s.tags}>{p.audience.map((item) => <span key={item}>{item}</span>)}</div></div> : null}
          </section> : null}

          {p.locations.length > 1 ? <section className={s.card} id="onde-atende">
            <h2 className={s.h2}>Locais de atendimento</h2>
            {p.locations.map((location) => <div className={s.location} key={`${location.name}-${location.address}`}>
              <span className={s.locIcon} aria-hidden="true"><Building2 size={20} /></span>
              <div>
                <strong>{location.organizationSlug ? <Link href={`/empresas/${location.organizationSlug}`}>{location.name}</Link> : location.name}</strong>
                <span>{location.address ? `${location.address} · ` : ""}{p.city}, MG</span>
                <div className={s.locLinks}>
                  {location.phone ? <a href={`tel:+${location.phone}`}><Phone size={15} aria-hidden="true" />{location.phoneLabel || "Ligar"}</a> : null}
                  {location.whatsappHref ? <a href={location.whatsappHref} target="_blank" rel="noreferrer"><MessageCircle size={15} aria-hidden="true" />WhatsApp</a> : null}
                  {location.mapHref ? <a href={location.mapHref} target="_blank" rel="noopener noreferrer">Ver no mapa<ArrowUpRight size={15} aria-hidden="true" /></a> : null}
                </div>
              </div>
            </div>)}
          </section> : null}

          {p.podcast ? <a className={s.podcast} href={p.podcast.episodeUrl || "/podcast"} target={p.podcast.episodeUrl ? "_blank" : undefined} rel={p.podcast.episodeUrl ? "noreferrer" : undefined}>
            <span className={s.podcastIcon} aria-hidden="true"><Mic2 size={20} /></span>
            <span><small>Podcast Conexão Saúde</small><strong>{p.podcast.topic}</strong></span>
            <span className={s.podcastCta}>Ouvir episódio<ArrowUpRight size={15} aria-hidden="true" /></span>
          </a> : null}

          <p className={s.source}>Informações reunidas a partir de fontes públicas e canais profissionais. <Link href="/sobre#como-verificamos">Como verificamos</Link>{p.confirmedAt ? ` · Confirmadas em ${p.confirmedAt}.` : ""}</p>
          <section className={s.update}>
            <div><h2 className={s.h2}>Atualize este perfil</h2><p className={s.text}>É este profissional ou representa o perfil? Solicite a atualização das informações.</p></div>
            <Link href={`/inclusao?tipo=professional&perfil=${encodeURIComponent(p.slug)}&acao=atualizacao`}>Solicitar atualização</Link>
          </section>
        </div>

        <aside className={s.rail} aria-label="Contato">
          <ContactCard p={p} neighborhood={neighborhood} hasContact={hasContact} phoneLabel={phoneLabel} />
        </aside>
      </div>
    </div>

    {p.primaryWhats || p.primaryPhone ? <div className={s.actionbar}>
      {p.primaryPhone ? <a className={`${s.btn} ${s.primary}`} href={`tel:+${p.primaryPhone}`}><Phone size={18} aria-hidden="true" />Ligar</a> : null}
      {p.primaryWhats ? <a className={`${s.btn} ${p.primaryPhone ? s.dark : s.primary}`} href={p.primaryWhats} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true" />WhatsApp</a> : null}
    </div> : null}
  </main>;
}

function ContactCard({ p, neighborhood, hasContact, phoneLabel, className }: { p: ProfileView; neighborhood: string; hasContact: boolean; phoneLabel: string; className?: string }) {
  const location = p.locations[0];
  return <section className={`${s.card} ${s.contact} ${className ?? ""}`}>
    <h2 className={s.h2}>{hasContact ? "Fale com o consultório" : "Contato"}</h2>
    {hasContact ? <div className={s.actions}>
      {p.primaryPhone ? <a className={`${s.btn} ${s.primary}`} href={`tel:+${p.primaryPhone}`}><Phone size={18} aria-hidden="true" />{phoneLabel === "Ligar" ? "Ligar" : `Ligar ${phoneLabel}`}</a> : null}
      {p.primaryWhats ? <a className={`${s.btn} ${p.primaryPhone ? s.dark : s.primary}`} href={p.primaryWhats} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true" />Chamar no WhatsApp</a> : null}
      {p.primaryMapHref ? <a className={`${s.btn} ${s.soft}`} href={p.primaryMapHref} target="_blank" rel="noopener noreferrer"><Navigation size={18} aria-hidden="true" />Como chegar</a> : null}
    </div> : <p className={s.text}>Este perfil ainda não tem telefone público confirmado. Salve o perfil ou procure o local de atendimento.</p>}
    {location?.address || p.insuranceInfo ? <dl className={s.facts}>
      {location?.address ? <div><MapPin size={18} aria-hidden="true" /><div><dt>Endereço</dt><dd>{location.address}{neighborhood && !location.address.includes(neighborhood) ? ` · ${neighborhood}` : ""} · {p.city}</dd></div></div> : null}
      {p.insuranceInfo ? <div><CreditCard size={18} aria-hidden="true" /><div><dt>Convênios e formas de atendimento</dt><dd>{p.insuranceInfo}</dd></div></div> : null}
    </dl> : null}
    <p className={s.note}>Informações conferidas em fontes públicas. Ao ligar, diga que encontrou no Guia Saúde.</p>
  </section>;
}

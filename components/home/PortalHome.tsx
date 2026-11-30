import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Brain,
  Building2,
  CalendarDays,
  ChevronRight,
  FlaskConical,
  Hospital,
  Landmark,
  MapPin,
  Mic2,
  Pill,
  Search,
  SlidersHorizontal,
  Smile,
  Stethoscope,
} from "lucide-react";
import { publishedOrganizations, publishedProfessionals } from "@/lib/public-directory";
import { magazineEditions, organizations, podcasts, professionals } from "@/lib/data";
import { isFeaturedProfessional } from "@/lib/featured-professionals";
import { buildSuggestionIndex } from "@/lib/search-suggestions";
import { GuiaSaudeLogo } from "@/components/GuiaSaudeLogo";
import { ProfessionalImage } from "@/components/ProfessionalImage";
import { ProfessionIcon } from "@/components/ProfessionIcon";
import { SuggestInput } from "@/components/search/SuggestInput";
import styles from "./PortalHome.module.css";

/* Home do portal no design system Guia Saúde (paleta A). Uma árvore para o
   computador e outra para o celular, trocadas em 900px. */

const quickSearches = [
  { label: "Cardiologia", href: "/buscar?cidade=piumhi&q=Cardiologia" },
  { label: "Pediatria", href: "/buscar?cidade=piumhi&q=Pediatria" },
  { label: "Psicologia", href: "/buscar?cidade=piumhi&q=Psicologia" },
  { label: "Odontologia", href: "/buscar?cidade=piumhi&q=Dentista" },
  { label: "Ginecologia", href: "/buscar?cidade=piumhi&q=Ginecologia" },
];

const desktopCategories = [
  { label: "Profissionais", hint: "Médicos e especialistas", href: "/buscar?cidade=piumhi&tipo=professionals", Icon: Stethoscope },
  { label: "Clínicas e serviços", hint: "Hospitais, UBS, laboratórios", href: "/buscar?cidade=piumhi&tipo=services", Icon: Building2 },
  { label: "Farmácias", hint: "Endereços e contatos", href: "/buscar?categoria=farmacias&cidade=piumhi&tipo=services", Icon: Pill },
  { label: "Exames", hint: "Laboratórios e imagem", href: "/buscar?q=exames&cidade=piumhi&tipo=services", Icon: FlaskConical },
];

const mobileCategories = [
  { label: "Médicos", href: "/buscar?cidade=piumhi&tipo=professionals&profissao=M%C3%A9dico", Icon: Stethoscope },
  { label: "Dentistas", href: "/buscar?cidade=piumhi&tipo=professionals&q=Dentista", Icon: Smile },
  { label: "Psicólogos", href: "/buscar?cidade=piumhi&tipo=professionals&q=Psicologia", Icon: Brain },
  { label: "UBS e SUS", href: "/empresas?categoria=servicos-publicos", Icon: Landmark },
  { label: "Hospitais", href: "/empresas?categoria=hospitais", Icon: Hospital },
  { label: "Clínicas", href: "/empresas?categoria=clinicas", Icon: Building2 },
  { label: "Farmácias", href: "/empresas?categoria=farmacias", Icon: Pill },
  { label: "Exames", href: "/empresas?categoria=laboratorios", Icon: FlaskConical },
];

const urgentLinks = [
  { label: "Urgência e emergência", hint: "Onde ir e telefones úteis", href: "/utilidade-publica#emergencia", Icon: Activity, dark: true },
  { label: "Farmácia de plantão", hint: "Escala e contatos", href: "/utilidade-publica#plantao", Icon: Pill, dark: false },
  { label: "Agenda da saúde", hint: "Vacinação e campanhas", href: "/utilidade-publica#agenda", Icon: CalendarDays, dark: false },
];

type FeaturedItem = {
  slug: string;
  name: string;
  profession: string;
  specialty?: string;
  imageUrl?: string;
  registration?: string;
  organization?: string;
};

function registrationOf(value?: string) {
  const label = (value ?? "").split("·")[0].trim();
  return /\d{3,}/.test(label) ? label : "";
}

function neighborhoodOf(org?: string) {
  if (!org) return "";
  const tail = org.split(",").map((part) => part.trim()).filter(Boolean).at(-1) ?? "";
  return tail && tail.length <= 22 && !/\d/.test(tail) && !/^piumhi(\s*[-/]\s*mg)?$/i.test(tail) ? tail : "";
}

function FeaturedCard({ item, eager }: { item: FeaturedItem; eager?: boolean }) {
  const meta = [neighborhoodOf(item.organization), registrationOf(item.registration)].filter(Boolean).join(" · ");
  return (
    <Link className={styles.featured} href={`/profissionais/${item.slug}`}>
      <span className={styles.featuredPhoto}>
        {item.imageUrl ? <ProfessionalImage src={item.imageUrl} sizes="72px" eager={eager} /> : <ProfessionIcon profession={item.profession} />}
      </span>
      <span className={styles.featuredText}>
        <span className={styles.eyebrow}>{item.specialty || item.profession}</span>
        <b>{item.name}</b>
        {meta ? <small>{meta}</small> : null}
      </span>
    </Link>
  );
}

export async function PortalHome() {
  const source = await publishedProfessionals(professionals);
  const publishedOrgs = await publishedOrganizations(organizations);
  const featured = source.filter((item) => item.city === "Piumhi" && isFeaturedProfessional(item.slug)).slice(0, 3);
  const latestEdition = magazineEditions.find((edition) => edition.flipbook) ?? magazineEditions[0];
  const suggestions = buildSuggestionIndex(source, publishedOrgs);

  return (
    <main className={styles.home}>
      {/* Computador */}
      <div className={styles.desktop}>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>Piumhi e região · MG</p>
          <h1 className={styles.display}>Encontre o cuidado certo, perto de você.</h1>
          <p className={styles.lead}>Profissionais, clínicas, farmácias e exames de Piumhi, com contato direto e informações conferidas em fontes públicas.</p>
          <form className={styles.search} action="/buscar/" role="search">
            <input type="hidden" name="cidade" value="piumhi" />
            <Search size={20} aria-hidden="true" className={styles.searchIcon} />
            <input name="q" placeholder="Especialidade, profissional ou serviço" aria-label="Especialidade, profissional ou serviço" autoComplete="off" enterKeyHint="search" />
            <button type="submit">Buscar <ArrowRight size={17} aria-hidden="true" /></button>
          </form>
          <nav className={styles.quick} aria-label="Mais buscados">
            <span>Mais buscados:</span>
            {quickSearches.map((item) => <Link key={item.label} href={item.href}>{item.label}</Link>)}
          </nav>
          <p className={styles.facts}>
            <span><b>{source.length}</b> profissionais</span>
            <span><b>{publishedOrgs.length}</b> clínicas e serviços</span>
            <span>Contato direto, sem intermediário</span>
          </p>
        </section>

        <section className={styles.categories} aria-label="Categorias">
          {desktopCategories.map(({ label, hint, href, Icon }) => (
            <Link key={label} href={href} className={styles.category}>
              <span className={styles.iconBox}><Icon size={22} aria-hidden="true" /></span>
              <span><b>{label}</b><small>{hint}</small></span>
            </Link>
          ))}
        </section>

        <section className={styles.section}>
          <h2 className={styles.h2}>Precisa agora?</h2>
          <div className={styles.urgent}>
            {urgentLinks.map(({ label, hint, href, Icon, dark }) => (
              <Link key={label} href={href} className={`${styles.urgentItem} ${dark ? styles.urgentDark : ""}`}>
                <Icon size={22} aria-hidden="true" />
                <span><b>{label}</b><small>{hint}</small></span>
              </Link>
            ))}
          </div>
        </section>

        {featured.length ? (
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className={styles.h2}>Profissionais em destaque</h2>
              <Link href="/profissionais-destaque">Ver todos <ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
            <div className={styles.featuredGrid}>
              {featured.map((item, index) => <FeaturedCard key={item.slug} item={item} eager={index < 3} />)}
            </div>
          </section>
        ) : null}

        <section className={`${styles.section} ${styles.media}`}>
          <Link href="/podcast" className={styles.mediaCard}>
            <span className={styles.mediaIcon}><Mic2 size={24} aria-hidden="true" /></span>
            <span><span className={styles.eyebrow}>Podcast Conexão Saúde</span><b>Conversas com profissionais de Piumhi</b><small>{podcasts.length} episódios · ouça o mais recente</small></span>
          </Link>
          <Link href={latestEdition ? `/revista/${latestEdition.slug}` : "/revista"} className={`${styles.mediaCard} ${styles.mediaDark}`}>
            <span className={styles.mediaIcon}><BookOpen size={24} aria-hidden="true" /></span>
            <span><span className={styles.eyebrowLight}>Revista Guia Saúde</span><b>{latestEdition ? latestEdition.title : "Leia a revista online"}</b><small>Leia online · edições anteriores digitalizadas</small></span>
          </Link>
        </section>
      </div>

      {/* Celular */}
      <div className={styles.mobile}>
        <header className={styles.mTop}>
          <GuiaSaudeLogo compact />
          <span className={styles.city}><MapPin size={14} aria-hidden="true" /> Piumhi · MG</span>
        </header>
        <h1 className={styles.mTitle}>Qual <em>cuidado</em> você procura hoje?</h1>
        <p className={styles.mSub}>{source.length} profissionais e serviços de saúde com contato direto.</p>
        <div className={styles.mSearchRow}>
          <form className={styles.mSearch} action="/buscar" role="search">
            <input type="hidden" name="cidade" value="piumhi" />
            <Search size={20} aria-hidden="true" />
            <SuggestInput index={suggestions} placeholder="Quem você procura?" label="Buscar profissional ou especialidade" clearable={false} />
          </form>
          <Link className={styles.mFilter} href="/buscar?cidade=piumhi&tipo=professionals" aria-label="Busca com filtros"><SlidersHorizontal size={20} aria-hidden="true" /></Link>
        </div>
        <nav className={styles.mCats} aria-label="Encontre por tipo de atendimento">
          {mobileCategories.map(({ label, href, Icon }) => (
            <Link key={label} href={href}><span className={styles.iconBox}><Icon size={22} aria-hidden="true" /></span>{label}</Link>
          ))}
        </nav>

        <h2 className={styles.mH2}>Precisa agora?</h2>
        <div className={styles.mList}>
          {urgentLinks.map(({ label, hint, href, Icon, dark }) => (
            <Link key={label} href={href} className={`${styles.mRow} ${dark ? styles.urgentDark : ""}`}>
              <Icon size={20} aria-hidden="true" />
              <span><b>{label}</b><small>{hint}</small></span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          ))}
        </div>

        {featured.length ? (
          <>
            <div className={styles.mHead}><h2 className={styles.mH2}>Profissionais em destaque</h2><Link href="/profissionais-destaque">Ver todos</Link></div>
            <div className={styles.mList}>
              {featured.slice(0, 3).map((item, index) => <FeaturedCard key={item.slug} item={item} eager={index < 2} />)}
            </div>
          </>
        ) : null}

        <Link href="/podcast" className={styles.mPodcast}>
          <span className={styles.mediaIcon}><Mic2 size={20} aria-hidden="true" /></span>
          <span><span className={styles.eyebrow}>Podcast Conexão Saúde</span><b>Ouça o episódio mais recente</b></span>
        </Link>
      </div>
    </main>
  );
}

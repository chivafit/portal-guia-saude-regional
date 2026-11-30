import Link from "next/link";
import type { ReactNode } from "react";
import { Navigation, Phone } from "lucide-react";
import styles from "./ProfessionalResultCard.module.css";

/** OrganizationCard do design system: mesma estrutura do cartão de profissional,
 *  com logo quadrado para distinguir estabelecimentos de pessoas. */
export function OrganizationResultCard({
  slug,
  name,
  category,
  featured,
  logoUrl,
  meta,
  phone,
  directions,
  siteHref,
}: {
  slug: string;
  name: string;
  category: string;
  featured: boolean;
  logoUrl?: string;
  meta: string[];
  phone?: string;
  directions?: string;
  /** Etapa 15: estabelecimento publicado depois do build do app; abre a página no site. */
  siteHref?: string;
}) {
  const href = siteHref ?? `/empresas/${slug}`;
  const detailLink = (children: ReactNode, className?: string) => siteHref
    ? <a className={className} href={siteHref} target="_blank" rel="noopener">{children}</a>
    : <Link className={className} href={href}>{children}</Link>;
  // Logotipo só quando o estabelecimento autorizou; os placeholders genéricos viram iniciais.
  const realLogo = logoUrl && !logoUrl.startsWith("/placeholders/") ? logoUrl : undefined;
  const initials = name.split(/\s+/).filter((part) => part.length > 2).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (
    <article className={styles.card} data-analytics-slug={slug} data-analytics-type="organization">
      <div className={styles.inner}>
      <div className={`${styles.photo} ${styles.logo}`}>
        {realLogo ? <img src={realLogo} alt="" loading="lazy" /> : <span className={styles.initials} aria-hidden="true">{initials}</span>}
      </div>
      <div className={styles.body}>
        <div className={styles.kicker}>
          <span>{category}</span>
          {featured ? <span className={styles.badge}>Destaque</span> : null}
        </div>
        <h3 className={styles.name}>{detailLink(name)}</h3>
        {meta.length ? <p className={styles.meta}>{meta.join(" · ")}</p> : null}
      </div>
      <div className={styles.actions}>
        {phone ? (
          <a className={`${styles.action} ${styles.primary}`} href={`tel:+55${phone}`} aria-label={`Ligar: ${name}`}><Phone size={18} aria-hidden="true" />Ligar</a>
        ) : (
          detailLink("Ver detalhes", `${styles.action} ${styles.soft}`)
        )}
        {directions ? (
          <a className={styles.iconAction} href={directions} target="_blank" rel="noreferrer" aria-label={`Como chegar: ${name}`}><Navigation size={18} aria-hidden="true" /></a>
        ) : null}
      </div>
      </div>
    </article>
  );
}

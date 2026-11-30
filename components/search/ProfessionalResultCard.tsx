import Link from "next/link";
import { MessageCircle, Phone } from "lucide-react";
import { FavoriteButton } from "@/components/FavoriteButton";
import { ProfessionalImage } from "@/components/ProfessionalImage";
import { initialsFor, isGeneratedImage } from "@/lib/avatars";
import type { FavoriteProfessional } from "@/lib/favorites";
import styles from "./ProfessionalResultCard.module.css";

export type ResultContact = { href: string; label: string };

/**
 * Cartão de resultado do diretório (design system Guia Saúde, componente ProfessionalCard).
 * Uma ação principal (WhatsApp ou Ligar) + salvar. Sem contato direto, "Ver perfil" ocupa o
 * mesmo lugar e o cartão não muda de tamanho. O nome é o link para o perfil.
 */
export function ProfessionalResultCard({
  slug,
  name,
  kicker,
  featured,
  imageUrl,
  meta,
  contact,
  favorite,
  eager,
  href,
}: {
  slug: string;
  name: string;
  kicker: string;
  featured: boolean;
  imageUrl?: string;
  /** Mantido para compatibilidade com quem chama; o fallback usa as iniciais. */
  profession?: string;
  meta: string[];
  contact: ResultContact | null;
  favorite: FavoriteProfessional;
  eager?: boolean;
  /** Endereço do perfil quando ele não está no pacote do app (etapa 15). */
  href?: string;
}) {
  const profileHref = href ?? `/profissionais/${slug}`;
  const isWhatsapp = contact?.label === "WhatsApp";
  return (
    <article className={styles.card} data-analytics-slug={slug} data-analytics-type="professional">
      <div className={styles.inner}>
      <div className={styles.photo}>
        {imageUrl && !isGeneratedImage(imageUrl) ? <ProfessionalImage src={imageUrl} sizes="96px" eager={eager} /> : <span className={styles.initials} aria-hidden="true">{initialsFor(name)}</span>}
      </div>
      <div className={styles.body}>
        <div className={styles.kicker}>
          <span>{kicker}</span>
          {featured ? <span className={styles.badge}>Destaque</span> : null}
        </div>
        <h3 className={styles.name}>
          <Link href={profileHref}>{name}</Link>
        </h3>
        {meta.length ? <p className={styles.meta}>{meta.join(" · ")}</p> : null}
      </div>
      <div className={styles.actions}>
        {contact ? (
          <a
            className={`${styles.action} ${styles.primary}`}
            href={contact.href}
            target={isWhatsapp ? "_blank" : undefined}
            rel={isWhatsapp ? "noreferrer" : undefined}
            aria-label={`${contact.label}: ${name}`}
          >
            {isWhatsapp ? <MessageCircle size={18} aria-hidden="true" /> : <Phone size={18} aria-hidden="true" />}
            {contact.label}
          </a>
        ) : (
          <Link className={`${styles.action} ${styles.soft}`} href={profileHref}>
            Ver perfil
          </Link>
        )}
        <div className={styles.save}>
          <FavoriteButton professional={favorite} compact />
        </div>
      </div>
      </div>
    </article>
  );
}

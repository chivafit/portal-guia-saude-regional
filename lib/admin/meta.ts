import type { Metadata } from "next";

/** Páginas do painel: privadas, fora do sitemap e sem indexação. */
export function adminMetadata(title: string): Metadata {
  return {
    title: `${title} · Painel`,
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  };
}

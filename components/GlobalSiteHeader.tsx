"use client";

import Link from "next/link";
import { MapPin, Search } from "lucide-react";
import { usePathname } from "next/navigation";
import { GuiaSaudeLogo } from "@/components/GuiaSaudeLogo";
import styles from "./GlobalSiteHeader.module.css";

const navigation = [
  { label: "Profissionais", href: "/buscar?cidade=piumhi&tipo=professionals" },
  { label: "Clínicas e serviços", href: "/buscar?cidade=piumhi&tipo=services" },
  { label: "Conteúdos", href: "/materias" },
  { label: "Podcast", href: "/podcast" },
  { label: "Revista", href: "/revista" },
];

export function GlobalSiteHeader() {
  const pathname = usePathname();

  const isActive = (href: string) => {
    if (href.includes("tipo=professionals")) return pathname.startsWith("/profissionais") || pathname.startsWith("/buscar");
    if (href.includes("tipo=services")) return pathname.startsWith("/empresas");
    return pathname.startsWith(href);
  };

  return (
    <header className="global-site-header">
      <div className="global-site-header-desktop">
        <Link href="/" className="desktop-brand desktop-brand-new" aria-label="Guia Saúde — voltar para a home">
          <GuiaSaudeLogo />
        </Link>
        <nav aria-label="Navegação principal">
          {navigation.map((item) => <Link href={item.href} key={item.label} aria-current={isActive(item.href) ? "page" : undefined}>{item.label}</Link>)}
        </nav>
        <Link className="desktop-search-link" href="/buscar" aria-label="Buscar">
          <Search size={19} />
        </Link>
        <Link className={styles.advertise} href="/anuncie" prefetch={false}>Anuncie</Link>
      </div>

      <div className="global-site-header-mobile">
        <span className="health-os-location" aria-label="Localização atual: Piumhi, Minas Gerais">
          <MapPin size={14} />
          <span>Piumhi · MG</span>
        </span>
        <Link href="/" className="health-os-brand-link" aria-label="Guia Saúde — voltar para a home">
          <GuiaSaudeLogo compact />
        </Link>
      </div>
    </header>
  );
}

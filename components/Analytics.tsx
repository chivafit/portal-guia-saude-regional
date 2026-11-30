"use client";

// Etapa 14: visualizações, cliques de contato, abertura do app e Web Vitals.
// Desligado quando NEXT_PUBLIC_ANALYTICS_URL não está definida ou o navegador pede "não rastrear".
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useReportWebVitals } from "next/web-vitals";
import { analyticsConfigured, contactChannel, countsView, pageContext, track } from "@/lib/analytics/track";

const VITALS = new Set(["LCP", "INP", "CLS", "FCP", "TTFB"]);
const isNativeApp = () => Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());

export function Analytics() {
  const pathname = usePathname();

  useReportWebVitals((metric) => {
    if (!analyticsConfigured() || !VITALS.has(metric.name) || !countsView(location.pathname)) return;
    track({ kind: "vital", ...pageContext(location.pathname), slug: undefined, metric: metric.name, value: metric.value });
  });

  useEffect(() => {
    if (!analyticsConfigured()) return;
    if (isNativeApp()) {
      document.documentElement.dataset.app = "1";
      track({ kind: "app_open", page_type: "home" });
    }
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const channel = contactChannel(anchor.href || anchor.getAttribute("href") || "");
      if (!channel || !countsView(location.pathname)) return;
      // O contato conta para o perfil da página; num cartão da busca, para o perfil do cartão.
      const card = anchor.closest<HTMLElement>("[data-analytics-slug]");
      const context = card?.dataset.analyticsSlug
        ? { page_type: (card.dataset.analyticsType === "organization" ? "organization" : "professional") as "professional" | "organization", slug: card.dataset.analyticsSlug }
        : pageContext(location.pathname);
      track({ kind: "contact_click", channel, ...context });
    };
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  useEffect(() => {
    if (!analyticsConfigured() || !countsView(pathname)) return;
    track({ kind: "view", ...pageContext(pathname) });
  }, [pathname]);

  return null;
}

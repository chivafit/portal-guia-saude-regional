import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveProfilePage } from "@/components/LiveProfilePage";

// Etapa 15: perfil publicado depois do build do app. No site, redireciona para a página do perfil.
export const metadata: Metadata = {
  title: "Perfil",
  robots: { index: false, follow: true },
};

export default function Page() {
  return <Suspense fallback={<main className="profile-page-clean pf-page" role="status">Carregando perfil…</main>}><LiveProfilePage /></Suspense>;
}

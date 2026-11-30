import type { Metadata } from "next";
import { PanelPhotosScreen } from "@/components/auth/PanelScreen";
import "../painel.css";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Fotos e logotipo",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <PanelPhotosScreen />;
}

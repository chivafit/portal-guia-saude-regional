import type { Metadata } from "next";
import { ResetScreen } from "@/components/auth/ResetScreen";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Criar nova senha",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <ResetScreen />;
}

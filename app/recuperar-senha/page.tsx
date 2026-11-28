import type { Metadata } from "next";
import { RecoverScreen } from "@/components/auth/RecoverScreen";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Recuperar senha",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <RecoverScreen />;
}

import type { Metadata } from "next";
import { ConfirmScreen } from "@/components/auth/ConfirmScreen";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Confirmar e-mail",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <ConfirmScreen />;
}

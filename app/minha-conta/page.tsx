import type { Metadata } from "next";
import { AccountScreen } from "@/components/auth/AccountScreen";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Minha conta",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <AccountScreen />;
}

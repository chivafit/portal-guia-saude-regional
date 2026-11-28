import type { Metadata } from "next";
import { AdminScreen } from "@/components/auth/AdminScreen";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Área administrativa",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <AdminScreen />;
}

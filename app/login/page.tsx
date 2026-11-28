import type { Metadata } from "next";
import { LoginScreen } from "@/components/auth/LoginScreen";

// Página privada: renderizada no navegador (exportação estática), fora do sitemap e sem indexação.
export const metadata: Metadata = {
  title: "Entrar",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function Page() {
  return <LoginScreen />;
}

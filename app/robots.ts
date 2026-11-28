import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // Áreas privadas (etapa 8): fora da indexação; a segurança real está no banco (RLS).
      { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/painel", "/minha-conta", "/login", "/recuperar-senha", "/redefinir-senha", "/confirmar-email"] },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}

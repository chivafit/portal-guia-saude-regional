"use client";

import { useEffect, useState } from "react";
import { BUILT_AT, isNativeApp, isNewer, liveImage, loadLive, validCatalog, type LiveCatalog } from "./app-live";
import type { Professional } from "./data";

/**
 * No app, o catálogo publicado no site quando é mais novo que o pacote; fora do app, null.
 * Fotos que já estão no pacote continuam locais (funcionam sem internet); as novas vêm do site.
 */
export function useLiveCatalog(bundled: Pick<Professional, "slug" | "imageUrl">[] = []): LiveCatalog | null {
  const [catalog, setCatalog] = useState<LiveCatalog | null>(null);
  useEffect(() => {
    let active = true;
    void isNativeApp().then((native) => {
      if (!native) return;
      void loadLive("catalog.json", validCatalog, (data) => {
        if (!active || !isNewer(data, BUILT_AT)) return;
        const local = new Map(bundled.map((item) => [item.slug, item.imageUrl]));
        setCatalog({
          ...data,
          professionals: data.professionals.map((item) => local.get(item.slug) === item.imageUrl ? item : { ...item, imageUrl: liveImage(item.imageUrl) ?? item.imageUrl }),
        });
      });
    });
    return () => { active = false; };
    // O pacote não muda durante a sessão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return catalog;
}

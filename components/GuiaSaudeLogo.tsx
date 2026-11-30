export function GuiaSaudeLogo({ compact = false, footer = false, lightFooter = false, symbolOnly = false }: { compact?: boolean; footer?: boolean; lightFooter?: boolean; symbolOnly?: boolean }) {
  return (
    <span className={`${compact ? "guia-logo guia-logo-compact" : "guia-logo"}${footer ? " guia-logo-footer" : ""}${lightFooter ? " guia-logo-light-footer" : ""}`} aria-label="Guia Saúde">
      <svg className="guia-logo-symbol" viewBox="0 0 96 96" role="img" aria-label="Símbolo Guia Saúde">
        <path d="M47 9c15 0 27 11 28 25 1 9-4 16-12 20-10 5-22 2-30-5-8-8-10-19-4-28C33 13 39 9 47 9Z" fill="url(#guia-b)" opacity=".94"/>
        <path d="M18 35c7-12 21-17 33-11 8 4 12 12 11 21-1 11-10 20-20 24-11 4-22 1-28-8-5-8-3-18 4-26Z" fill="url(#guia-a)" opacity=".96"/>
        <path d="M48 43c9-8 22-9 31-2 9 7 11 19 5 29-7 11-20 17-32 12-10-4-16-14-15-24 1-6 5-11 11-15Z" fill="url(#guia-c)" opacity=".92"/>
        <path d="M35 36c8-8 21-9 30-3 8 6 11 16 7 25-4 9-14 15-24 14-10-1-18-8-20-17-2-7 1-14 7-19Z" fill="#F6F8FC" opacity=".82"/>
      </svg>
      {!symbolOnly && <span className="guia-logo-wordmark" aria-hidden="true">Guia Saúde</span>}
    </span>
  );
}

/**
 * Gradientes do símbolo, definidos uma vez por página (em app/layout.tsx).
 * Ficam fora dos logos porque um logo escondido (display:none) leva junto os
 * gradientes, e os outros logos da página perdem a cor.
 */
export function GuiaSaudeLogoGradients() {
  return (
    <svg width="0" height="0" aria-hidden="true" focusable="false" style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }}>
        <defs>
          <linearGradient id="guia-a" x1="10" y1="14" x2="78" y2="80" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6482E1" />
            <stop offset=".52" stopColor="#3459D6" />
            <stop offset="1" stopColor="#B1C1F5" />
          </linearGradient>
          <linearGradient id="guia-b" x1="82" y1="8" x2="25" y2="83" gradientUnits="userSpaceOnUse">
            <stop stopColor="#B1C1F5" />
            <stop offset=".5" stopColor="#A2B7F5" />
            <stop offset="1" stopColor="#3459D6" />
          </linearGradient>
          <linearGradient id="guia-c" x1="22" y1="80" x2="78" y2="30" gradientUnits="userSpaceOnUse">
            <stop stopColor="#192D49" />
            <stop offset=".5" stopColor="#6482E1" />
            <stop offset="1" stopColor="#E8EEFF" />
          </linearGradient>
        </defs>
    </svg>
  );
}

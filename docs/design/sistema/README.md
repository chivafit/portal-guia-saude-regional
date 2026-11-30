> **Fonte:** design system "Guia Saúde" publicado em https://claude.ai/artifact/W2HwFjxUCdf4UZMwj736vq (cópia de 30/11/2026). Substitui a Proposta 0.1 de três paletas: foi aprovada a **paleta A (Azul Guia)**.
>
> **No código:** os tokens estão em `app/ds/tokens.css` (carregado antes de `globals.css`), com prefixo `--gs-`: `brand` → `--gs-brand`, `muted` → `--gs-ink-muted`, `line` → `--gs-divider`; os demais mantêm o nome (`--gs-brand-soft`, `--gs-border-control`, `--gs-focus`…). Raios usam os tokens já existentes `--gs-radius-*`. Os previews em `components/*/preview.html` usam os nomes do design system (sem prefixo) e só funcionam dentro da página do design system.

Guia Saúde é o guia regional de saúde de Piumhi e região (MG): um portal, um app (iOS/Android), o Podcast Conexão Saúde e a Revista Guia Saúde. A identidade é a **Azul Guia** (paleta A): fundo claro e frio, azul `brand` para ação, marinho `brand-deep` para texto e peso, cards brancos bem arredondados e uma só família tipográfica, Inter. Este é o único design system do Guia Saúde; a Proposta 0.1 de três paletas foi incorporada aqui com a paleta A.

## Conteúdo e voz

- Fale com a pessoa por "você", em português do Brasil, frases curtas e em ordem direta: "Encontre o cuidado certo, perto de você.", "Qual cuidado você procura hoje?".
- Localize sempre: cite Piumhi, o bairro, "na região". O guia é local, não nacional.
- Prometa só o que é verificável: "contato direto", "informações conferidas em fontes públicas". Nada de "os melhores médicos".
- **Nunca invente** avaliações, notas, estrelas, "agendar online", fotos, horários ou selos que o diretório não tem. Quando um dado não existe, omita a linha; nunca escreva "Não informado".
- Títulos e botões só com a primeira letra maiúscula. Siglas mantêm a grafia: CRM-MG, SUS, WhatsApp.
- Botões com verbo e objeto, sem ponto final: Buscar, Ligar, Ver perfil, Salvar, Aplicar filtros, "Ligar (37) 3371-9500".
- Nomes de profissionais com título e nome completo ("Dr. Paulo Henrique Faria Silva"); registro sempre no formato "CRM-MG 44048".
- Perfis pagos levam o selo "Destaque" visível. Sem emoji na interface.
- Erros dizem o que houve e como resolver ("Informe DDD e número com 8 ou 9 dígitos."), sem pedir desculpas.

## Cor

- Fundo da página `page`; cards, cabeçalho, busca, campos, modais e tab bar em `surface`; faixas alternadas e cabeçalho de tabela em `surface-muted`.
- Texto em `ink` (marinho); título do hero pode usar `graphite`. Texto secundário em `muted` (acima de 5,3:1 em todos os fundos claros).
- `brand` é a cor da ação: botão principal, busca, eyebrows, ícones, números. **Um botão principal por tela.** Hover e pressionado em `brand-hover`. Uma palavra-chave do título pode ir em `brand` ("Qual **cuidado** você procura hoje?").
- Links em texto corrido usam `link`, sempre sublinhados. Fora isso, texto de apoio nunca é azul.
- `brand-deep` em fundo: botão escuro (Anuncie, Como chegar, WhatsApp), chip selecionado, faixas escuras — com texto `on-brand` e eyebrow `brand-light`.
- `brand-soft` é a cor de apoio: quadrados de ícone, chips de área (texto `link`), selo Destaque, mensagem informativa.
- Bordas: `line` para divisórias decorativas; `border-control` (4,5:1) para campos, checkbox e botão de contorno.
- Foco: `focus`, anel sólido de 2px com 2px de folga; sobre `brand-deep`, `brand-light`.
- Estados: `success`, `warning`, `danger` e `info`, cada um com seu `*-bg`. Sempre com ícone e palavra, nunca só cor.
- Logotipo: `logo-blue` e `logo-mid` existem só para o símbolo (e `logo-blue` como foco). `logo-mid` tem 3,6:1 no branco e é proibido em texto.
- Proibido: o verde-água/limão da identidade antiga (ver Logos) e o coral `#ee7c57` que ainda aparece no CSS do app. Não há tema escuro.

## Tipografia

- Uma família: `sans` (Inter, Google Fonts, pesos 400/500/600/700). Títulos em peso 500 no desktop e 700 no mobile, com tracking negativo. Nunca abaixo de 12px.
- Hero desktop em `display`; título de página em `h1`; telas do app em `h1-mobile`; blocos dentro de cards em `h2`; títulos de card em `h3`. Um `h1` por página.
- Texto em `body` (16px em campos, para evitar o zoom do iOS); subtítulos em `lead`; navegação e chips em `label`; descrições e metadados em `small`; linha acima do título em `eyebrow` (`brand`).
- Números de destaque em `stat`, cor `brand-deep`.

## Espaço, grid e forma

- Grade de 4px (`space-1` … `space-12`). Gap padrão entre cards `space-3`; padding de card `space-5`–`space-7`; margem lateral do mobile `page-gutter`.
- Grid: 4 colunas no celular, 8 no tablet, 12 no desktop com `gutter-desktop`; largura máxima `container`.
- Cortes de tela: só `bp-mobile`, `bp-tablet`, `bp-desktop` e `bp-wide` (360/768/1024/1280). Abaixo de 768px a navegação vai para a TabBar.
- Toque: qualquer alvo com `target-min`; Ligar, WhatsApp, rota, filtros e botões no celular com `target-contact` (44px).
- Cantos generosos: cards grandes e modais `radius-xl` (28px), cards de estatística/informação `radius-lg`, tiles e alertas `radius-md`, quadrados de ícone `radius-sm`, campos `radius-sm`. Botões, busca, chips e selos são pílulas (`radius-pill`).
- Separe por sombra suave, não por borda: `elevation-1` para chips e tiles, `elevation-2` para cards e busca, `elevation-3` para o hero e a barra fixa "Ligar", `elevation-modal` para modais e menus. `shadow-brand` só no botão principal.
- Menos caixas: card só onde agrupa algo de verdade. Hero e títulos de seção ficam direto no fundo.
- Layout desktop centralizado; perfil em duas colunas (conteúdo + card "Fale com o consultório" à direita, com telefone, WhatsApp, rota, endereço, horários e convênios).

## Movimento

- Transições de 160ms só em cor e sombra. Nada de entrada animada de página.
- O esqueleto de carregamento pisca devagar. Tudo desliga com `prefers-reduced-motion`.

## Imagem

- Fotos de profissionais em recorte de busto, fundo claro neutro, enquadradas em `radius-lg`. Sem foto: iniciais em `brand-soft`.
- Estabelecimentos usam logo quadrado em `surface-muted` (só quando autorizado; senão, iniciais).
- Sem ilustrações decorativas ou fotos de banco genéricas.

## Iconografia

- Lucide (`lucide-react`, já usado no projeto), traço 1,8, tamanhos `icon-xs` a `icon-lg`. Ícones de categoria dentro de um quadrado `brand-soft` com ícone `brand`.
- Ícones usados: search, arrow-right, phone, message-circle, heart, map-pin, navigation, stethoscope, building-2, badge-check, mic, book-open, newspaper, home, sliders, clock, credit-card.
- Ícone sozinho só com `aria-label`; na TabBar, sempre ícone e texto.

## Logo

- Símbolo: três formas orgânicas sobrepostas em degradê dos azuis do logotipo (`assets/Logos/guia-saude-simbolo.svg`, copiado do componente `GuiaSaudeLogo`). Use o arquivo; não recolorir, não distorcer, nada a menos de 8px.
- Assinatura do portal: símbolo + "Guia Saúde" em Inter 600, cor `ink`.

## Componentes

Todos em CSS puro com prefixo `gs-` (`components/bundle.css`), só tokens:

| Grupo | Componentes |
|---|---|
| Ações | `Button` |
| Busca | `SearchBar`, `FilterPanel` |
| Seleção | `Chip`, `Badge` |
| Cards | `ProfessionalCard`, `OrganizationCard`, `CategoryCard`, `StatCard`, `InfoTile` |
| Navegação | `SiteHeader`, `TabBar`, `Breadcrumb` |
| Formulários | `TextField` |
| Mensagens | `Feedback`, `Modal` |
| Estados | `EmptyState`, `Skeleton` |
| Painel | `Table` |

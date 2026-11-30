Sistema de design do Guia Saúde, o diretório de saúde de Piumhi (MG): profissionais, clínicas e serviços, matérias, podcast e revista. Proposta 0.1, para aprovação. **Não está aplicada ao site.** Três paletas aparecem como temas (`paleta-a`, `paleta-b`, `paleta-c`) para comparação; depois da escolha fica uma só.

## Antes de usar

- **Status:** proposta. A aplicação no site segue o plano progressivo da auditoria (`docs/auditoria/2026-11-29-diagnostico-integral.md`, seção 5.2): tokens primeiro, CSS antigo isolado numa camada `legacy`, migração componente por componente, sem apagar estilos em bloco.
- **Referência funcional:** diretórios médicos como a Doctoralia. A busca começa por "o quê" + "onde", com cartões de resultado densos e o contato em primeiro plano. A identidade é do Guia Saúde. O benchmark visual direto ainda está pendente.
- **Nunca invente:** avaliações, notas, estrelas, "agendar online", fotos, horários ou selos que o diretório não tem.

## Conteúdo e voz

- **Língua:** português do Brasil, falando com "você". Frases curtas, em ordem direta.
- **Caixa:** só a primeira letra da frase em maiúscula, em títulos e botões: "Ver no mapa", "Clínicas e serviços". Siglas mantêm a grafia: CRM-MG, SUS, WhatsApp.
- **Botões:** verbo e objeto ("Ligar (37) 3371-2626", "Registrar interesse"), sem ponto final.
- **Dados de saúde:** sempre com a fonte e o formato do conselho ("CRM-MG 44048"). Quando um dado não existe, omita a linha; nunca escreva "Não informado".
- **Sem emoji** na interface.
- **Erros:** dizem o que houve e como resolver ("Informe DDD e número com 8 ou 9 dígitos.").

## Cor

- **Página:** fundo `bg`; cartões, campos e modais em `surface`; faixas alternadas em `surface-muted`.
- **Texto:** `text` para o principal e `text-muted` para metadados (registro, bairro, legenda). Nos três fundos, `text-muted` fica acima de 5,5:1.
- **Ação:**
  - `action` só no botão principal e na busca: **um por tela**;
  - `action-hover` no hover e ao pressionar;
  - `action-soft` + `action-soft-text` para chips ativos e selos;
  - links em texto corrido usam `link`, sempre sublinhados.
- **Paletas** (o que muda entre elas é só a família `action` e `highlight`):
  - **A, Azul Guia:** o azul do próprio logotipo, escurecido para 6,8:1;
  - **B, Verde-água:** ação em verde-água (8,6:1). O azul fica na marca e nos links;
  - **C, Coral:** ação em coral (5,5:1). Mais calor, mais contraste com a marca.
- **Estados:** `success`, `warning`, `danger` e `info`, cada um com seu `*-bg`. Sempre com ícone e palavra, nunca só cor.
- **Logotipo:** `logo-mid` e `logo-light` existem só para ele. `logo-mid` tem 3,6:1 no branco e é **proibido em texto** (é o erro de contraste encontrado hoje na home).
- **Foco:** `focus`, anel sólido de 2px com 2px de folga, acima de 5,5:1 em `surface` e `bg`.
- **Tema escuro:** não há. O site não tem tema escuro hoje.

## Tipografia

- **Família:** Inter (Google Fonts), pesos 400, 500, 600 e 700, com `system-ui` como reserva.
- **Escala:** oito estilos, de `display` a `caption`:

| Estilo | Uso |
|---|---|
| `display` | Título da home no desktop, uma vez por página |
| `title` | `h1` das páginas internas |
| `heading` | `h2` |
| `subheading` | `h3` e título de cartão |
| `lead` | Nome no cartão de resultado |
| `body` | Corpo, campos e botões |
| `meta` | Registro, bairro, cabeçalho de tabela |
| `caption` | Selos (12px). **Nunca abaixo de 12px** |

- **Um `h1` por página.** Hoje a home e a busca têm dois.

## Espaço, grid e forma

- **Espaçamento:** base 4, de `space-1` (4px) a `space-8` (64px).
  - cartão: `space-4` no celular e `space-5` no desktop;
  - entre seções: `space-7` no celular e `space-8` no desktop.
- **Grid:**
  - 4 colunas no celular, com `gutter-mobile` de 16px, que também é a margem lateral;
  - 8 colunas no tablet;
  - 12 colunas no desktop, com `gutter-desktop` de 24px;
  - largura máxima `container` de 1200px.
- **Cortes:** 360, 768, 1024 e 1280px. Só esses quatro (hoje são 75).
- **Raios:**
  - `radius-sm`: campos e tabelas;
  - `radius-md`: botões;
  - `radius-lg`: cartões e modais;
  - `radius-pill`: chips e selos.
- **Sombras:** `shadow-1` em cartões sobre `bg`; `shadow-2` em modais, menus e sugestões. Nada mais.
- **Toque:**
  - qualquer alvo com pelo menos `target-min` (24px);
  - contato, filtro e botão no celular com pelo menos `target-contact` (44px).

## Movimento

- Transições de 160ms só em cor e sombra.
- Nada de entrada animada de página.
- O esqueleto de carregamento pisca devagar.
- Tudo desliga com `prefers-reduced-motion`.

## Ícones

- **Biblioteca:** Lucide (`lucide-react`, já usada no projeto), 20px e traço 2, na cor do texto ao lado.
- **Ícones mais usados hoje:** Search, MapPin, Stethoscope, Building2, BookOpen, Phone, ArrowRight.
- **Rótulo:** ícone sozinho só com `aria-label`; na barra inferior, sempre ícone e texto.

## Logotipo

- **Símbolo:** `assets/Logos/guia-saude-simbolo.svg`, copiado exatamente do componente `GuiaSaudeLogo`, com os três gradientes originais. No cabeçalho, o símbolo de 32 a 44px seguido de "Guia Saúde" em Inter 700 e `text`.
- **Versão tipográfica antiga** ("GUIA / saúde"): `assets/Logos/guia-saude-logo-tipografico.svg`, mantida como registro.
- **Não recolorir, não distorcer**, e nada a menos de 8px do símbolo.

## Componentes

Os componentes estão em `components/<Nome>/`, cada um com diretrizes e uma visualização ao vivo, todos em CSS puro com prefixo `gs-` (`components/bundle.css`) e só tokens, sem `!important`:

| Grupo | Componentes |
|---|---|
| Ações | `Button` |
| Formulários | `TextField` |
| Busca | `SearchBar`, `FilterChips` |
| Diretório | `ProfessionalCard`, `OrganizationCard` |
| Navegação | `Navigation` |
| Painel | `Table` |
| Mensagens | `Feedback`, `Modal` |
| Estados | `EmptyState`, `Skeleton` |

Os exemplos usam registros reais do diretório.

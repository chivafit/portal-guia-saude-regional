# Guia Saúde — Auditoria integral para o lançamento

Auditoria de 29 e 30/11/2026, base `main` em `321b3f848` (PR #195), com papel exclusivo de auditor. **Nada foi alterado em produção.** Foram executados:
- consultas somente leitura ao banco;
- chamadas à API pública com a chave publishable;
- leituras da API da Vercel;
- build local e testes;
- varreduras automatizadas: export local, site servido e Lighthouse.

Nenhum pagamento foi registrado e nenhuma política foi removida.

Arquivos que acompanham este relatório:

| Arquivo | Conteúdo |
|---|---|
| `matriz-cadastral.csv` | 759 achados em 216 registros, cada um classificado e priorizado |
| `evidencias/` | Scripts de varredura, axe-core, cobertura de CSS e matriz cadastral; listas de rotas; resumo das varreduras; resumo do Lighthouse; capturas |

## Convenções

**Estados do que foi auditado**

| Estado | Significado |
|---|---|
| **Servido** | É o que os domínios entregam hoje |
| **Produção (banco)** | Aplicado no Supabase de produção |
| **Deployment de produção sem domínio** | Construído como produção na Vercel, mas sem nenhum domínio apontando para ele |
| **Integrado** | Está na `main`, mas não está servido |
| **Homologado** | Validado em ambiente isolado |
| **Existente, não validado** | O código existe, mas não há teste nem evidência de funcionamento |
| **Ausente** | Não existe |

**Fontes das evidências**

| Marca | Fonte |
|---|---|
| **[P]** | Consulta direta à produção nesta auditoria (banco, Vercel ou HTTP) |
| **[A]** | Teste ou script automatizado executado nesta auditoria |
| **[L]** | Medição de laboratório: Chromium sem rede externa sobre o export local, ou Lighthouse com rede simulada |
| **[R]** | Relato de outro agente, não reexecutado aqui |

Não houve teste manual com leitor de tela nem medição de campo (dados de usuários reais). Não uso percentuais de conclusão.

---

# 1. Diagnóstico executivo

**O que está sólido**

- **Site no ar.** As 252 URLs do sitemap e as 30 rotas do painel carregam sem erro de JavaScript, sem rolagem horizontal e sem link interno quebrado [L].
- **Desempenho de laboratório.** O Lighthouse dá 81–95 no celular e 100 no desktop [L].
- **Segurança do banco.**
  - 42 tabelas com RLS e views públicas `security_invoker` [P].
  - A API anônima devolve exatamente o catálogo publicado e recusa colunas internas, tabelas privadas e escrita [P].
  - `npm audit` sem vulnerabilidades [A].
- **Catálogo publicado e íntegro.** Os 333 registros estão publicados no banco, e a projeção pública ficou idêntica, campo a campo, à conciliada antes da publicação [P].
- **Preços.** Os do Anuncie batem com o catálogo aprovado [A].

**O que bloqueia o lançamento**

1. **Hospedagem incompatível com uso comercial.** A Vercel Hobby não permite uso comercial, os preços estão públicos e o limite de 100 deploys por dia já foi atingido [P].
2. **Infraestrutura sem backup automático.** O Supabase Free não tem backup automático, e o projeto pode ser pausado por inatividade [P].
3. **Recuperação de acesso frágil.** Depende do e-mail padrão do Supabase, com cota baixa, e nenhuma conta usa MFA [P].
4. **Destaque sem contrato.** O destaque comercial da Drogaria Americana aparece sem contrato registrado [P].
5. **Painel desligado do site.** O site é gerado a partir do código, então nada do que se edita no painel aparece no portal [A].
6. **Duas versões perigosas fora do ar:**
   - o deployment de produção sem domínio do PR #194 (`0d99431`);
   - a `main`.

   Ambas chamam funções financeiras e de CRM ainda ausentes no banco. **Promover qualquer uma delas sem as migrations quebra o registro de pagamentos** [P][A].
7. **Candidatos fora do GitHub.** Os três candidatos do Codex não existem no repositório. A recuperação precisa ser confirmada por ele [P].
8. **Defeito visual servido.** Na página da cidade, os cartões editorial e de podcast têm texto branco sobre fundo quase branco (contraste 1,06:1) [L][P].

**Maior dívida estrutural**

- **CSS.** São 1,28 MB de fonte em duas folhas globais carregadas em todas as páginas, com 4.385 `!important` e 446 cores.
- **Desperdício.** Só 13% e 26% das regras compiladas são usadas [L].
- **Duas linhas de design simultâneas.** O desktop vem do handoff de setembro e o celular do app de novembro, as duas renderizadas no mesmo HTML.

---

# 2. Produção: o que está servido de fato

## 2.1 Deployments e domínios [P]

| Conceito | Deployment | Commit | Situação |
|---|---|---|---|
| **Servido pelos domínios** `www.guiasaude.app.br`, `guiasaude.app.br` (redireciona com 308 para o www) e `portal-guia-saude-regional.vercel.app` | `dpl_4tTAq7Yx65omQ1UyAqVkswvS3C36` | `73ec522` (PR #179) | Criado em 29/11 às 17:29 UTC. Os domínios voltaram para ele às 20:13 UTC |
| **Último classificado como produção** | `dpl_FSitU53dDTWdPwz9eURr5FbH412y` | `0d99431` (PR #194) | Criado às 20:06 UTC e associado aos domínios por cerca de 7 minutos. Está "READY" e não é candidato a rollback (`isRollbackCandidate`). **Sem domínio** |
| **Último criado** | `dpl_AChohxmVUL6bC5KDjLoB4w92PjqC` | `869ffe7` (branch do PR #195) | Prévia, sem alvo de produção |
| `main` | — | `321b3f8` | **Sem deploy**: `vercel.json` desliga o deploy automático da `main` desde o PR #195 |

O Codex estava certo. **O primeiro rascunho desta auditoria errou** ao tratar o `0d99431` como produção. Este relatório substitui aquele trecho.

A distância entre o servido e a `main` é de 58 commits (56 até o `0d99431` e mais 2).

## 2.2 Compatibilidade financeira [P][A]

Verificado por inspeção de código e catálogo do banco, sem registrar pagamentos.

| Versão | Como registra pagamento | Funções e tabelas que exige | Existem no banco? | Resultado |
|---|---|---|---|---|
| **Servida** (`73ec522`) | `insert` direto em `commercial_payments` | Tabela `commercial_payments` | Sim | **Compatível** |
| Servida: funil CRM | Lê `crm_opportunities` e `crm_contacts` | Tabelas `crm_*` | Não | Mostra "Funil indisponível". Sem dano |
| `0d99431` e `main` | `rpc("commercial_create_payment")` | Função e migration `20261130112000` | **Não** | **Registro de pagamento falharia** |
| `0d99431` e `main` | `rpc("crm_create_contract_draft")`, `crm_proposals` | Migrations `110000` e `111000` | **Não** | Rascunho de contrato e propostas falhariam |

As 15 outras RPCs chamadas pelo painel servido existem em produção.

**Consequência:** promover `0d99431` ou a `main` exige antes as migrations `110000`–`112000` e o gate `supabase/validation/check_payment_frontend.sql`.

## 2.3 Banco de produção [P]

**Migrations**
- 34 registradas, das quais as quatro da etapa 10 (`101000`–`104000`) aplicadas.
- As do CRM (`110000`–`112000`) não estão aplicadas.

**Catálogo publicado em 29/11 às 18:45 UTC, em seis lotes, pelo dono do banco**
- 11 revistas, 11 matérias, 27 podcasts, 68 estabelecimentos, 66 especialidades e 150 profissionais.
- Os hashes por campo dos 80 campos públicos ficaram idênticos ao estado anterior.
- Só surgiram as chaves aprovadas: `coverUrl` em 18 podcasts e `aliases` em 1 profissional.

**API anônima**

| Pedido | Resposta |
|---|---|
| Views públicas | 150, 68, 11, 27, 11 e 66 registros, mais 1 cidade, 11 posições de matéria e 68 datas |
| `select=*` em `professionals`; colunas internas; `audit_logs`; `commercial_payments`; `user_profiles`; `inclusion_requests` | 401 |
| Escrita anônima | 401 |

**Comercial:** 0 planos, 0 contratos, 0 pagamentos e 0 anunciantes.

**Auth:** 2 contas, 1 com login registrado e 0 fatores MFA.

---

# 3. Segurança

## 3.1 Políticas `admin_manage` e RBAC [P]

**O que são.** Políticas permissivas `FOR ALL TO authenticated` com a condição `auth.jwt()->'app_metadata'->>'guia_role' = 'admin'`, criadas antes do RBAC (etapa 6) e mantidas depois.

**Onde estão.**
- **16 tabelas:** `professionals`, `organizations`, `specialties`, `cities`, `insurance_plans`, `professional_specialties`, `professional_insurance`, `organization_insurance`, `articles`, `podcasts`, `magazines`, `pharmacy_shifts`, `health_events`, `advertisers`, `inclusion_requests` e `media_assets`.
- **Storage:** `guia_media_admin_manage` em seis buckets, inclusive o privado `media-submissions`.
- **Variação "advertiser":** `guia_submissions_advertiser_insert/read_own` usam `guia_role = 'advertiser'`.

**Exposição hoje: nenhuma.**
- As 2 contas têm `guia_role` vazio.
- Nada no projeto grava esse atributo: nem a Edge Function `admin-invite`, nem as migrations, nem as funções SQL. Só a função de leitura `authz.is_legacy_admin` o consulta.
- `app_metadata` só pode ser alterado com a chave `service_role` ou pelo painel do Supabase.

**O que a via antiga concede além do RBAC**, se alguém receber `guia_role = 'admin'`:

| Ampliação | Detalhe |
|---|---|
| Escopo por cidade ignorado | O RBAC limita `directory.manage` e `commercial.manage` por `city_id`; `admin_manage` vale para tudo |
| Publicação sem `content.publish` | Os gatilhos `editorial_sync` e `enforce_content_publish` aceitam `authz.is_legacy_admin()` como alternativa à permissão |
| Exclusão sem par no RBAC | `inclusion_requests` só tem RBAC para leitura e atualização. **A exclusão só é possível pela via antiga** |
| Bucket privado | Leitura e escrita em `media-submissions`, que tem envios de terceiros, fora das permissões de mídia do RBAC |
| Sem revogação imediata | A permissão vem no JWT. Depois de removida do usuário, segue válida até o token expirar |
| Trilha de autorização paralela | A auditoria registra o ator, mas a concessão não aparece em `user_roles`, então não é visível na tela de Permissões |

**Excesso de privilégio relacionado.** `authenticated` tem `TRUNCATE`, `TRIGGER` e `REFERENCES` em `media_assets`. O `TRUNCATE` ignora RLS. A API (PostgREST) não expõe esse comando, então não é explorável hoje, mas viola o mínimo privilégio.

**Recomendação.** Remover só depois de comprovar o impacto:
1. Confirmar que nenhuma pessoa ou automação usa `guia_role`, consultando também os logs de Auth.
2. Escrever uma migration que substitua cada uso por permissões RBAC equivalentes, incluindo `requests.review` com exclusão, se desejado, e a mídia privada.
3. Testar com os 5 perfis no Docker do Codex.
4. Aplicar com rollback.

Até lá: **não atribuir `guia_role` a ninguém.**

## 3.2 Outros pontos [P]

- **Security Advisor:** só a proteção contra senhas vazadas, que exige o plano Pro.
- **Performance Advisor:**
  - 74 avisos de políticas permissivas múltiplas, metade causada pelo próprio `admin_manage`;
  - 14 índices sem uso.

  Não é urgente no volume atual.
- **Configuração de Auth (SMTP, MFA, expiração, cadastro aberto ou fechado): não verificada.** A API de gestão recusou a credencial do proxy. É preciso conferir no painel do Supabase se o cadastro público está desligado.

---

# 4. Inventário funcional

## 4.1 Portal público: 30 rotas, 252 URLs no sitemap

| Área | Rotas | Fonte dos dados | Estado |
|---|---|---|---|
| Início | `/` | Código (`DesktopHome` + `HealthOSHome`) | Servido |
| Busca | `/buscar/`, `/buscar/especialidades/` | Índice gerado do código. `/buscar/` é `noindex` de propósito | Servido |
| Cidade | `/cidades/piumhi/` | Código | Servido, **com o defeito de contraste da seção 7.3** |
| Profissionais | `/profissionais/[slug]/` (150), `/profissionais-destaque/` | Código: `lib/data.ts` e mais 12 arquivos em `lib/data/` | Servido |
| Estabelecimentos | `/empresas/`, `/empresas/[slug]/` (68) | Código | Servido |
| Conteúdo | `/materias/` (11), `/podcast/` (27), `/revista/` (11) | Código. Podcasts sincronizados do YouTube no build. Revistas em `public/revista/` | Servido |
| Comercial | `/anuncie/`, `/aplicativo/` | HTML estático em `site-publico/`, aplicado só na Vercel. Fora dela vale a versão React | Servido |
| Utilidade | `/utilidade-publica/` | SAMU e Bombeiros fixos no código. Plantões e agenda existem no banco (vazios) e o site não os lê | Servido |
| Institucional | `/sobre/`, `/privacidade/`, `/termos/`, `/politica-editorial/` | Código | Servido |
| Participação | `/inclusao/`, `/correcoes/` | Grava solicitações no banco | Servido [R] |
| Conta | `/login/`, `/recuperar-senha/`, `/redefinir-senha/`, `/confirmar-email/`, `/minha-conta/`, `/painel/`, `/favoritos/` | Supabase Auth; favoritos locais | Servido |
| Ferramenta interna | `/atualizar-fotos/` | Removida do build. Roda só com `npm run dev` e um token do GitHub | Fora do site |

## 4.2 Painel: 30 rotas

Todas passam por `AdminRouteView` (19 telas próprias mais CRUD genérico). A varredura cobriu só a tela de acesso, sem sessão: entrar exigiria criar usuários em produção.

| Módulo | Rotas | Escreve no banco | Reflete no site | Observação |
|---|---|---|---|---|
| Visão geral | `/admin/`, `/indicadores/`, `/qualidade/`, `/auditoria/` | — | — | RPCs existentes |
| Diretório | `/profissionais/`, `/estabelecimentos/`, `/especialidades/`, `/convenios/`, `/cidades/` | Sim | **Não** | Fonte do site estática |
| Editorial | `/materias/`, `/podcasts/`, `/revistas/`, `/destaques/`, `/midia/` | Sim | **Não** | A posição e as datas (`102000`) também não chegam ao site enquanto o snapshot for `null` |
| Utilidade | `/plantoes/`, `/agenda/`, `/emergencia/` | Sim | **Não** | O site não lê plantões nem agenda |
| Comercial | `/anunciantes/`, `/planos/`, `/beneficios/`, `/promocoes/`, `/espacos/`, `/veiculacoes/`, `/contratos/` | Sim | **Não** | O destaque do site vem do código e do campo `featured`, não do contrato |
| Financeiro | `/financeiro/`, `/pagamentos/` | Sim (servido compatível) | — | **Ver 2.2 antes de qualquer promoção** |
| CRM | dentro de `/anunciantes/` | — | — | "Indisponível" (tabelas ausentes) |
| Atendimento | `/solicitacoes/` | Sim | — | [R] |
| Acesso | `/usuarios/`, `/permissoes/`, `/configuracoes/` | Sim (RPC e Edge Function) | — | Convites por e-mail usam o SMTP padrão |

## 4.3 Autonomia operacional: o que ainda exige código, GitHub ou técnico

| Operação | Hoje | Onde está | O que falta para fazer pelo painel |
|---|---|---|---|
| Incluir, editar ou retirar profissional | **Código + PR + deploy** | `lib/data.ts` e 12 arquivos em `lib/data/` (adições, overrides, revisões, lotes) | Site ler do banco (snapshot), mais deploy manual com promoção |
| Incluir ou editar estabelecimento | **Código** | `lib/data.ts`, `directory-audit-organizations.ts`, `rehabilitation-organizations.ts` | Idem |
| Ordem dos profissionais | Banco (`display_order`), mas o site usa o código | `lib/source/catalog-order.json` | Idem |
| Fotos de profissionais | **Código e GitHub** | `public/professionals/`, `professional-photo-overrides.json`, `professional-image-manifest.json`; a ferramenta `/atualizar-fotos/` exige token do GitHub | Upload no `/admin/midia/` (Storage já existe) e o site usando a URL do banco |
| Logotipos | **Código** | `public/brands/` e atribuição em `lib/data.ts` | Idem |
| Destaques editoriais (22) | **Código** | `lib/featured-professionals.ts` | `/admin/destaques/` como fonte |
| Destaque comercial | **Código e banco** | `featured_kind` | Derivar do contrato vigente |
| Matérias | **Código** | `lib/data.ts` (`staticArticles`) | Site lendo do banco |
| Revistas (PDF e flipbook) | **Código e arquivos** | `public/revista/` e scripts `revista:webp` | Upload pelo painel e conversão fora do build |
| Podcasts | Automático (YouTube) mais curadoria em código | `scripts/sync-youtube-podcasts.mjs`, `podcast-participant-review.ts`, `podcast-guests.ts` | Vínculo convidado–profissional pelo painel |
| Preços e textos do Anuncie | **Código** | `site-publico/anuncie/index.html` e `lib/admin/approved-commercial-catalog.ts` | Planos do banco como fonte (hoje 0 planos cadastrados) |
| Números de emergência | **Código** | `app/utilidade-publica/page.tsx` | `/admin/emergencia/` como fonte |
| Redirecionamentos de URL | **Código** | `vercel.json` e `lib/professional-redirects.ts` | Histórico de slugs (`slug_history` já existe) gerando os redirecionamentos no build |
| Publicar no site | **Técnico** | Deploy da `main` desligado; promoção manual na Vercel | Procedimento documentado de promoção, e depois Deploy Hook (P3) |
| Contratos, pagamentos, planos | Painel | Banco | Funciona no servido; o CRM depende de migrations |
| Usuários e papéis | Painel (convite por Edge Function) | Banco | E-mail com cota baixa |

---

# 5. Arquitetura visual

## 5.1 Estado atual [A][L]

**Folhas de estilo.** Duas globais, importadas em `app/layout.tsx` e carregadas em todas as páginas, inclusive o painel:

| Arquivo | Tamanho do fonte | Linhas | Compilado | Regras usadas (cobertura) |
|---|---|---|---|---|
| `app/globals.css` | 394 KB | 3.311 | 378 KB, 1.677 `!important` | **13%** |
| `app/portal-canonical.css` | 884 KB | 9.110 | 810 KB, 10.968 `!important` | **26%** |
| `app/anuncie/anuncie.css` | — | 33 | 7 KB | 1% (só na versão React) |
| `app/revista/revista.css` | — | 8 | — | — |
| `components/admin/commercial-pipeline.css` | — | 14 | — | CRM |
| `site-publico/*/index.html` | — | — | CSS embutido próprio | Independente do React |

A cobertura foi medida com o Chromium em 33 rotas públicas e 8 do painel, em 360, 768 e 1440 px, abrindo menus e abas visíveis. Estados raros não exercitados (erros, modais) podem usar regras contadas como "não usadas". **O número é um teto do desperdício, não prova de que a regra é morta.**

**Origem das camadas.** `portal-canonical.css` declara "Source order preserves the merged production cascade". É a concatenação de 197 blocos de folhas antigas, entre elas:
- `native-app.css`;
- 40 `health-os-*.css` (home, profile, motion, legacy-compat, final-consolidation, release-guards, contrast-fixes…);
- `desktop-*.css`, `*-polish.css`, `*-refinement.css`, `health-os-redesign-2026.css`, `reference-pages-final.css`;
- `/* Final authority… */` e "Ajustes de especificidade sobre regras antigas do app".

Cada rodada de redesenho foi **somada** com `!important`, em vez de substituir a anterior.

**Tokens.**
- Cerca de 296 variáveis CSS em mais de 12 prefixos (`--hos`, `--ga`, `--gs`, `--gs-space`, `--app`, `--brand`, `--gsr`, `--ref`, `--desk`, `--rf`, `--md`, `--clinical`, `--portal`…).
- 58 delas são redefinidas com valores diferentes.
- Há nomes semânticos inválidos: `--forest`, `--sage` e `--lime` valem azul `#3459d6`. `--hos-muted` vale cinza ou azul conforme o bloco.

**Conflitos de especificidade.**
- 4.385 `!important` no fonte (12.645 no compilado, por expansão de listas de seletores).
- 127 regras de media query nos cortes 900/901 px.
- 75 cortes distintos: 560, 640, 700, 760, 900, 901, 980…

**Duplicação desktop × celular.** Duas linhas de design vivas, renderizadas lado a lado e alternadas por CSS:

| Tela | Desktop | Celular |
|---|---|---|
| Home | `DesktopHome` (handoff de 09/2026, "atual-1a-home-desktop.html", telas 3a–3f) | `HealthOSHome` (app "37LAB", 26/11/2026) |
| Busca | bloco `.gss` em `app/buscar/page.tsx` | `components/search/MobileSearch.tsx` |
| Perfil | classes `pf-*` mais "exact 3b handoff" | camada `health-os-profile-*` |

**Efeitos da duplicação**
- HTML da home com 174 KB, porque leva as duas versões.
- Dois `h1` em `/` e `/buscar/`, um oculto em cada largura.
- Duas manutenções para cada mudança.

**Componentes**
- 5 sem nenhuma importação: `BrandLink`, `CitySelector`, `ContextNav`, `DesktopSearchHero`, `MobileMenu`.
- Rodapé em duas camadas (`GlobalSiteFooter` → `PortalFooter`).
- Anuncie e Aplicativo em duas implementações (React e HTML estático).
- CRM fora do kit `components/admin/ui.tsx`.
- 10 `window.confirm()` nativos no painel.

**Dependências entre React e HTML estático**
- `scripts/apply-public-site.mjs` substitui `/anuncie/` e `/aplicativo/` pelo HTML de `site-publico/` só quando `VERCEL=1` ou `APPLY_PUBLIC_SITE=1`.
- No app (Capacitor) e em builds locais vale a versão React.
- **Os dois públicos veem páginas diferentes.**
- O HTML estático carrega as próprias fontes do Google Fonts e o próprio CSS.

**Peso.** São medições de tamanho de arquivo, não de experiência:
- CSS compilado de 1,2 MB, com 173 KB comprimidos na home;
- JavaScript da home com 219 KB comprimidos, em 11 arquivos.

**Desempenho de laboratório.** Lighthouse 12.2.1 sobre o **site servido**, rede e CPU simuladas, uma execução por página. **Não são dados de campo.**

| Página | Celular: nota, LCP, TBT, CLS | Desktop: nota, LCP |
|---|---|---|
| `/` | 81, 3,3 s, 410 ms, 0 | 100, 0,7 s |
| `/buscar/` | 87, 3,0 s, 290 ms, 0 | 100, 0,7 s |
| Perfil | 89, 3,5 s, 110 ms, 0 | 100, 0,6 s |
| `/anuncie/` | 95, 2,8 s, 0 ms, 0 | 100, 0,6 s |

O LCP no celular, acima de 2,5 s, e o TBT da home são consistentes com o excesso de CSS e o HTML duplicado. A confirmação exige dados de campo (CrUX ou RUM), que não existem hoje.

## 5.2 Arquitetura proposta: migração progressiva

Princípio: **não apagar em bloco.** Cada passo é reversível e verificado por comparação visual nas 9 larguras.

1. **Congelar.**
   - Nenhuma regra nova em `globals.css` ou `portal-canonical.css`.
   - Um teste de build falha se o número de `!important` ou de cores distintas aumentar. Hoje o teste `validate:css` existe, mas não mede isso.
2. **Fundação de tokens**, num arquivo novo `app/ds/tokens.css` carregado **antes** das camadas antigas:
   - um único prefixo (`--gs-*`) com tokens semânticos: superfície, texto, borda, marca, estados, foco;
   - escala tipográfica (8 tamanhos), espaço (base 4), raio, sombra, grid de 4, 8 e 12 colunas;
   - 4 cortes: 360, 768, 1024 e 1280.

   Os tokens antigos passam a **apontar** para os novos (`--hos-ink: var(--gs-text)`), sem mudar o visual.
3. **Camadas explícitas** com `@layer reset, tokens, legacy, components, pages, utilities`. As folhas atuais vão inteiras para `legacy`.
   - Os componentes novos, em `components`, vencem sem `!important`.
   - Os `!important` do legado continuam vencendo onde já venciam, então a migração não é invisível. Por isso cada componente migrado **remove** as regras antigas que o atingem.
4. **Migrar por componente**, não por página, nesta ordem:
   1. botão, campo, cartão de profissional, cartão de estabelecimento;
   2. cabeçalho, rodapé, filtros, chips;
   3. modal e estados de vazio, carregamento e erro.

   Para cada um:
   - criar o componente no design system;
   - trocar o uso;
   - apagar do legado só os seletores que o atingiam, medidos por cobertura;
   - fazer a comparação visual.
5. **Unificar desktop e celular por página**, com uma única árvore responsiva:
   - ordem: perfil, busca, home e cidade;
   - remove a duplicação do HTML e o segundo `h1`;
   - exige a aprovação do protótipo C.
6. **Anuncie e Aplicativo:** escolher uma fonte única. Recomendação: a versão React com os tokens, e remover `apply-public-site.mjs` depois da paridade.
7. **Painel:**
   - mesmo pacote de tokens;
   - kit `ui.tsx` com modal acessível no lugar de `confirm()`;
   - feedback com `aria-live`;
   - CRM incorporado ao kit.

**Referência Doctoralia.** A inspiração é funcional:
- arquitetura da busca (especialidade + local + filtros persistentes);
- cartão de profissional com dados de contato e local em primeiro plano;
- perfil com hierarquia contato → local → convênios → sobre;
- densidade de lista.

O que muda é a identidade, que segue a do Guia Saúde: marca, logotipo e paleta a aprovar. Não serão criadas avaliações, agendamento, fotos ou dados que o Guia Saúde não tem.

**Critérios de aceite da refatoração**
- CSS da home abaixo de 40 KB comprimidos.
- `!important` só em utilitários e acessibilidade (menos de 50).
- No máximo 12 cores e 8 tamanhos de fonte nos tokens.
- Um `h1` por página.
- Comparação visual sem regressão não aprovada nas 9 larguras.
- Lighthouse no celular com nota de pelo menos 90 e LCP abaixo de 2,5 s em laboratório, nas 4 páginas acima.

---

# 6. Qualidade cadastral

Todo o detalhe por registro está em `docs/auditoria/matriz-cadastral.csv`.

**Fonte dos dados.** O export público, provado idêntico à projeção do banco por hash campo a campo.

**Classificação de cada achado**

| Classe | Significado |
|---|---|
| **ausente** | A informação não existe |
| **inválido** | Formato errado. **0 encontrados**: todos os telefones têm 10 ou 11 dígitos, e os 106 registros informados seguem o padrão do conselho |
| **possível duplicidade** | Exige conferência humana |
| **legítimo** | Característica real do cadastro, não erro. Por exemplo: só telefone, sem WhatsApp; unidade do SUS sem site ou logotipo; central telefônica compartilhada; psicanálise sem conselho |

**Prioridade de cada registro**

| Prioridade | Critério |
|---|---|
| **P1** | Destaque editorial **ou** convidado de podcast, **e** sem contato, registro ou local |
| **P2** | Qualquer registro sem contato, registro ou local, ou com possível duplicidade |
| **P3** | Só complementos: foto, logotipo, horário, resumo, verificação |

**Totais.** 759 achados em 216 registros:
- 652 ausências;
- 0 inválidos;
- 6 possíveis duplicidades;
- 101 legítimos.

Por registro: **15 P1, 114 P2 e 87 P3**.

**Os 15 P1 são destaques e convidados de podcast**, os perfis mais vistos:
- Gabriela Gonçalves de Oliveira, Ivana Rezende, Nayara Garcia, Daisy Faria;
- Reinaldo, Victor e Karla Lopes Soares;
- Patrícia Terra, Rodrigo Soares Costa, Lívia Pereira, Daniela Melo, Cíntia Bonisson;
- Márcio Alves da Cruz Jr., Sérgio Paulo Mota Soares, Larissa Vaz.

**Possíveis duplicidades**
- *Estabelecimentos:* Centro Médico Odontológico e Núcleo Dermatológico Cirúrgico usam o mesmo telefone. Pode ser a mesma recepção (legítimo) ou erro.
- *Profissionais:* dois pares com o mesmo primeiro e último nome. Os nomes do meio e as profissões são diferentes, então a confiança é baixa: quase certamente são pessoas distintas.
- *Nomes idênticos:* 0.

**Telefone compartilhado legítimo.** `(37) 3371-3535`, em três unidades do SUS (UBS e PSF): provável central.

**Links**

| Verificação | Resultado |
|---|---|
| Episódios no YouTube | 27 de 27 válidos (oEmbed) |
| Sites de estabelecimentos | 16 de 19 responderam 200 |
| `ophtalmocenter.com.br` | Sem resposta em 15 s. Retestar antes de concluir |
| `rfitness.com.br` (429) e `ptc.com.br/academia/` (403) | Bloqueio a acesso automatizado. **Inconclusivo, não é prova de link quebrado** |

**Especialidades**
- 38 das 66 têm um único profissional.
- Há rótulos compostos ("Clínica Médica e Endocrinologia") porque **cada profissional tem exatamente 1 especialidade** no modelo atual.
- É uma decisão de taxonomia, não um erro de dado.

**Mídia.** Os 96 registros de mídia estão sem `alt_text` no banco. O site usa o nome como texto alternativo.

**Atualidade.** A última verificação dos estabelecimentos foi entre 28/08 e 10/09/2026.

**Fila operacional** (pelo painel, sempre com fonte registrada):
1. os 15 P1;
2. os 114 P2, primeiro os sem contato;
3. a reverificação dos estabelecimentos;
4. fotos e logotipos, só com autorização de uso.

---

# 7. Homologação

## 7.1 Varreduras automatizadas [L]

Os resultados estão em `evidencias/resumo-varreduras.json`.

| Varredura | Carregamentos | Status ≠ 200 | Rolagem horizontal | Erros de console | Requisições com falha |
|---|---|---|---|---|---|
| 33 rotas-modelo × 9 larguras (320–1920) | 306 | `/atualizar-fotos/` (404 intencional) | 0 | 0 | 0 |
| 252 URLs do sitemap × 390 e 1440 | 504 | 0 | 0 | 0 | 0 |
| 30 rotas do painel × 390, 1024 e 1440 (sem sessão) | 90 | 0 | 0 | 0 | 0 |
| Links internos de todas as páginas | — | **0 destinos inexistentes** | — | — | — |

**Alvos de toque abaixo de 24 px de altura (WCAG 2.5.8) em 390 px:** 416 em 162 páginas. Os casos se repetem por modelo:

| Onde | Altura |
|---|---|
| Links dos cartões de `/empresas/` | 20 px |
| Telefone e estabelecimento no perfil | 20–23 px |
| "Ver todos" na cidade | 18 px |
| Rodapés de Anuncie, Aplicativo e Sobre | 17–18 px |
| Checkbox da busca | 14×22 px |
| Checkbox da inclusão | 18×18 px |

**Texto abaixo de 12 px**
- `/aplicativo/` (11,5 px);
- selos "Destaque" (11 px).

O texto de 0 px do botão "Compartilhar" serve de rótulo acessível e não é problema.

## 7.2 Árvore acessível (axe-core 4.10, WCAG 2.0, 2.1 e 2.2 A/AA) [L]

| Alvo | Violações |
|---|---|
| **Site servido**, 33 rotas × 390 e 1440 | `color-contrast` (grave): 64 nós em 11 páginas e larguras. `aria-prohibited-attr` (grave): o flipbook da revista usa `aria-label` em `div` sem `role` |
| `main` local, mesmas rotas | Idêntico |
| Painel (tela de acesso) × 1440 | 0 |

**Elementos ocultos.** Não foram descartados por estarem visualmente ocultos.
- As 4 fotos duplicadas da home têm `aria-hidden="true"` e `tabindex="-1"`.
- O teste procurou **elementos focáveis dentro de `aria-hidden`** em todas as páginas: **0 encontrados**.
- Esses links ficam fora da árvore acessível e da navegação por teclado. O destino é o mesmo do link do nome, que tem rótulo.

**Contrastes medidos**

| Onde | Cores | Contraste |
|---|---|---|
| Azul secundário da home | `#6482e1` sobre branco | 3,39–3,6:1 |
| Textos auxiliares da cidade | `#687b87` e `#71828d` sobre `#f6f8fc` | 3,7–4,1:1 |
| Rótulo do CTA final da cidade | `#6b7280` sobre `#192d49` | 2,87:1 |
| **Cartões editorial e de podcast da cidade** | texto branco sobre `#f6f8fc` | **1,06:1** |

O último caso foi conferido por captura (`evidencias/cidade-cartao-*.png`): **título, texto e link estão praticamente invisíveis no site servido.**

## 7.3 Não executado nesta rodada

- Leitor de tela real (NVDA, VoiceOver, TalkBack) e navegação completa por teclado com sessão no painel.
- Aparelhos físicos.
- Dados de campo de desempenho (não há RUM nem CrUX).
- Telas autenticadas do painel.
- Apps Android e iOS.

---

# 8. Matriz de pendências

Dependências: **D:** depende de; **B:** bloqueia.

## P0: bloqueia o lançamento ou compromete segurança e integridade

| # | Área | Problema | Correção proposta | Dependências | Critério de aceite | Aprovação |
|---|---|---|---|---|---|---|
| P0-1 | Infra/contrato | Vercel Hobby proíbe uso comercial; limite de 100 deploys por dia atingido | Vercel Pro ou hospedagem alternativa | B: P1-1, P1-7 | Plano compatível registrado; deploy de prévia sem limite atingido em uma semana de trabalho | **Sim (custo)** |
| P0-2 | Dados | Sem backup automático; risco de pausa por inatividade | Rotina de backup lógico periódica (Codex) com restauração ensaiada, ou Supabase Pro | — | Backup com no máximo N dias e restauração registrada | **Sim (custo ou rotina)** |
| P0-3 | Infra | Candidatos `467b67a`, `84d757d` e `74bbacc` fora do GitHub | Codex publica em branches `candidato/*`, sem merge, com bundle de backup | — | Os 3 SHAs encontrados pela API do GitHub e as diferenças conferidas | Não |
| P0-4 | Release | `0d99431` (deployment de produção sem domínio) e a `main` quebram pagamentos sem as migrations `110000`–`112000` | Regra: **não promover nenhum dos dois** até aplicar as migrations e rodar `check_payment_frontend.sql`. Registrar isso no procedimento de promoção | D: P0-2 (backup do dia) | Lista de RPCs e tabelas do candidato menos o catálogo do banco = vazio, conferido antes de promover | **Sim (migration)** |
| P0-5 | Acesso | Recuperação de senha e convites pelo SMTP padrão (cota baixa); 0 MFA | SMTP próprio, ou procedimento manual documentado; MFA para superadmins depois de validado | — | Duas pessoas recuperam o acesso em teste registrado | **Sim** |
| P0-6 | Comercial | Destaque comercial sem contrato (Drogaria Americana) | Registrar o contrato ou rebaixar para editorial | — | Todo destaque comercial com contrato vigente | **Sim** |
| P0-7 | Visual/a11y | Cartões editorial e de podcast da cidade invisíveis (1,06:1) no site servido | Corrigir as cores das duas classes (correção isolada) | — | axe sem `color-contrast` em `/cidades/piumhi/` nas 9 larguras; captura legível | Não |

## P1: compromete a experiência ou a operação comercial

| # | Área | Problema | Correção proposta | Dependências | Critério de aceite | Aprovação |
|---|---|---|---|---|---|---|
| P1-1 | Operação | O painel não altera o site | Ativar o snapshot do banco no build mais a promoção manual (procedimento do Codex) | D: P0-1, P0-2 | Edição de teste no painel aparece no site depois da promoção; sombra integral sem diferenças | **Sim** |
| P1-2 | Operação | Operações rotineiras que exigem código, GitHub ou técnico (14 linhas da seção 4.3) | Migrar uma a uma: fotos e logotipos, destaques, matérias, revistas, Anuncie, emergência, redirecionamentos | D: P1-1 | Cada operação executada pela equipe sem PR | Por item |
| P1-3 | Comercial | 0 planos no banco; Anuncie com preços no código | Cadastrar os planos aprovados no painel (mesmos valores); depois o Anuncie lê do banco | D: P1-1 | Planos do banco iguais aos do Anuncie | **Sim (conferência)** |
| P1-4 | Comercial | Benefício exibido não vem do contrato | Destaque e posição derivados do contrato vigente | D: P1-1, P0-6 | Encerrar o contrato retira o benefício na promoção seguinte | **Sim (regra)** |
| P1-5 | Comercial | CRM indisponível no servido | Aplicar `110000`–`112000` em janela, depois do backup, e promover o candidato CRM | D: P0-2, P0-3, P0-4 | Funil, proposta, rascunho e pagamento homologados com os 5 perfis em produção | **Sim** |
| P1-6 | Segurança | `admin_manage` paralelo ao RBAC (seção 3.1) | Migration de substituição por RBAC com rollback; antes, confirmar que ninguém usa | D: testes Docker | Advisor sem as políticas duplicadas; testes RBAC verdes; nenhuma perda de acesso | **Sim** |
| P1-7 | Dados | 15 perfis P1 incompletos | Fila operacional (seção 6) | — | Os 15 com contato e registro (ou "legítimo" justificado) e fonte registrada | Não |
| P1-8 | Dados | Taxonomia: 1 especialidade por profissional, 38 rótulos de uso único | Especialidade mais área de atuação, com vínculo N:N, preservando URLs | D: P1-1 | Mapeamento aprovado; nenhuma URL ou filtro perdido | **Sim** |
| P1-9 | Apps | Lojas com a chave antiga; login quebrado no app | Nova versão depois de P1-1 | D: P1-1 | Login funciona no app publicado | **Sim** |
| P1-10 | Release | Deploy de produção mais "rollback" manual sem registro no repositório | Registrar cada promoção e reversão (ID, commit, horário, motivo) em `docs/controle-publicacao.md` | — | Histórico consistente com a API da Vercel | Não |

## P2: refinamento visual e funcional

| # | Problema | Correção proposta | Critério de aceite |
|---|---|---|---|
| P2-1 | Arquitetura de CSS (seção 5) | Plano progressivo da seção 5.2, depois da aprovação do protótipo C | Metas da seção 5.2 |
| P2-2 | Duas árvores desktop e celular | Unificar por página | Um `h1`; HTML da home abaixo de 80 KB |
| P2-3 | Componentes mortos ou duplicados; Anuncie duplicado | Remover e unificar | 0 componentes sem uso; uma implementação por rota |
| P2-4 | Contrastes de 2,9 a 4,1:1 em textos auxiliares | Ajustar os tokens de texto secundário | axe sem `color-contrast` nas 33 rotas |
| P2-5 | Alvos de toque abaixo de 24 px (416 em 162 páginas) | Área mínima de 24 px, e 44 px em telefone, WhatsApp e mapa | Varredura com 0 abaixo de 24 px |
| P2-6 | Flipbook com `aria-label` em `div` | Adicionar `role="region"` ou equivalente | axe sem `aria-prohibited-attr` |
| P2-7 | Painel: `confirm()` nativo, CRM fora do kit, feedback sem `aria-live` | Modal acessível e kit único | 0 `window.confirm`; mesmas classes em todas as telas |
| P2-8 | `TRUNCATE`, `TRIGGER` e `REFERENCES` de `authenticated` em `media_assets` | Revogar | Grants iguais aos das demais tabelas |
| P2-9 | 96 mídias sem `alt_text` | Preencher pelo painel | 0 sem texto alternativo |
| P2-10 | 74 políticas permissivas múltiplas e 14 índices sem uso | Revisar depois de P1-6 | Advisor de desempenho limpo nas tabelas de conteúdo |

## P3: evolução futura

- Fila automática de publicação (Deploy Hook, `pg_cron`).
- Gateway de pagamento.
- Área do anunciante.
- Analytics e RUM (que também atendem à medição de campo).
- Expansão para outras cidades.
- Etapas 13 a 16, **não iniciadas**.

## Dependências principais

```
P0-2 (backup) ──┬─> P0-4 (gate de promoção) ──> P1-5 (CRM)
                └─> P1-1 (site lê o banco) ──┬─> P1-2 (autonomia)
P0-1 (hospedagem) ──────────────────────────┤   P1-3 → P1-4 (comercial ligado a contrato)
P0-3 (candidatos) ──> P1-5                   ├─> P1-8 (taxonomia)
P0-6 (Drogaria) ──> P1-4                     └─> P1-9 (apps)
Aprovação do protótipo C ──> P2-1 → P2-2 → P2-3
P0-7 (contraste da cidade): independente, correção isolada
```

---

# 9. Plano de integração definitiva

1. **Pré-condições** (P0-1, P0-2, P0-3):
   - hospedagem compatível;
   - backup do dia com checksum;
   - candidatos no GitHub.
2. **Janela de banco** (autorização específica):
   - migrations `110000`–`112000`;
   - `check_payment_frontend.sql`;
   - conferir RPCs e tabelas do candidato contra o catálogo.
3. **Frontend candidato:**
   - prévia da Vercel com o snapshot do banco gerado no build;
   - sombra integral contra o servido;
   - axe, varredura e Lighthouse repetidos.
4. **Promoção manual** do ID exato. Registro do ID, commit e horário, e do ID de retorno (`dpl_4tTAq7…`).
5. **Verificação pós-promoção:**
   - domínios;
   - login;
   - painel, incluindo um pagamento de teste em conta de homologação, se autorizado;
   - API pública;
   - sitemap;
   - redirecionamentos;
   - JSON dos apps.
6. **Reversão:**
   - frontend: reassociar os domínios ao ID de retorno;
   - banco: rollbacks versionados com preservação de dados, só com autorização.

---

# 10. Checklist de lançamento

- [ ] Hospedagem compatível com uso comercial (P0-1)
- [ ] Backup automático ou rotina ensaiada (P0-2)
- [ ] Candidatos do Codex no GitHub (P0-3)
- [ ] Gate de promoção documentado e executado (P0-4)
- [ ] Recuperação de acesso testada por duas pessoas (P0-5)
- [ ] Todo destaque comercial com contrato (P0-6)
- [ ] Cartões da cidade legíveis (P0-7)
- [ ] Site lendo o banco, com sombra integral aprovada (P1-1)
- [ ] Planos aprovados cadastrados e iguais ao Anuncie (P1-3)
- [ ] CRM homologado em produção (P1-5)
- [ ] 15 perfis P1 completos ou justificados (P1-7)
- [ ] axe sem violações graves; varredura sem alvos abaixo de 24 px nos contatos
- [ ] Teste manual com leitor de tela em home, busca, perfil e Anuncie
- [ ] Sitemap, canônicas e redirecionamentos iguais ao servido
- [ ] Aprovação final do responsável

# 11. Recomendações e pedidos ao Codex

1. **Candidatos.** Informar onde estão `467b67a` (Supabase), `84d757d` (Design) e `74bbacc` (CRM):
   - repositório local e branch;
   - `git log --oneline -5` de cada um;
   - se há `git bundle` ou outro backup.

   Publicar em branches `candidato/supabase`, `candidato/design` e `candidato/crm`, sem merge. Enquanto não houver confirmação, **o trabalho não deve ser considerado perdido**, só fora do repositório.
2. **Registro do rollback de 29/11.** Registrar em `docs/controle-publicacao.md` o rollback das 20:13 UTC (`0d99431` → `73ec522`), com o motivo, e confirmar que `0d99431` não deve ser promovido.
3. **Gate automático.** Incluir no gate de promoção uma verificação automática: RPCs e tabelas referenciadas no frontend menos o catálogo do banco = vazio.
4. **Migration de RBAC.** Preparar a substituição de `admin_manage` em ambiente isolado, com os 5 perfis, sem aplicar.
5. **Teste de CSS.** Executar o passo 1 da seção 5.2 (congelamento do CSS) como primeira tarefa visual: é só um teste, sem mudança visual.
6. **Backup periódico.** Manter a rotina, registrar a data de cada backup e ensaiar a restauração mensalmente.

# 12. Decisões que dependem do responsável

1. Hospedagem comercial (P0-1).
2. Backup: rotina ou plano pago (P0-2).
3. SMTP agora, ou procedimento manual de recuperação (P0-5).
4. Drogaria Americana: contrato ou editorial (P0-6).
5. Janela das migrations do CRM (P1-5).
6. Ativar o site lendo o banco (P1-1).
7. Taxonomia de especialidades (P1-8).
8. Retenção LGPD e reaproveitamento das vagas de Fundadores, pendentes.
9. Aprovação do protótipo C antes de qualquer expansão visual.

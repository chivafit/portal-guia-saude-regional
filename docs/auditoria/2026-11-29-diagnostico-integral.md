# Guia Saúde — Diagnóstico integral para o lançamento

Data: 29/11/2026, noite. Base: `main` em `321b3f848` (PR #195). Produção web no deploy do PR #194 (`0d99431`). Banco Supabase `mzhoocsabzcfrcyuhjoa`.

Nesta rodada **nada foi alterado em produção**. Rodaram só consultas de leitura ao banco, chamadas à API pública com a chave publishable, um build local, os testes e uma varredura automatizada do export local.

## Como ler este documento

Cada item traz o **estado** e a **evidência**:

| Estado | Significado |
|---|---|
| **Produção** | Funcionando no site ou no banco de produção hoje. Conferido nesta data. |
| **Integrado** | Está na `main`, mas não está em produção (deploy da `main` desligado desde o PR #195) ou depende de uma migration não aplicada. |
| **Homologado** | Validado em ambiente isolado (Postgres embarcado, Docker do Codex ou export local), ainda sem produção. |
| **Existente, não validado** | O código existe, mas não há teste ou evidência de funcionamento. |
| **Ausente** | Não existe. |

Tipos de evidência:
- **[A]** teste automatizado executado nesta rodada;
- **[L]** medição de laboratório (export local, Chromium, sem rede externa);
- **[P]** consulta direta à produção;
- **[R]** relato de outro agente ou do responsável, sem reexecução nesta rodada;
- **[M]** teste manual. Não houve teste manual com tecnologia assistiva nesta rodada.

Não uso percentuais de conclusão.

---

## 1. Fatos novos que mudam o planejamento

1. **Os 333 registros já estão publicados no banco** (11 revistas, 11 matérias, 27 podcasts, 68 estabelecimentos, 66 especialidades e 150 profissionais). Os registros foram publicados em 29/11, às 18:45 UTC, pelo dono do banco, em seis lotes na ordem do procedimento. Também foram aplicadas as quatro migrations da etapa 10 (`101000`–`104000`). [P]
   - A integridade foi conferida nesta rodada: os 80 campos públicos têm hash idêntico ao da conciliação anterior, e só surgiram as chaves aprovadas `coverUrl` (18 podcasts) e `aliases` (1 profissional). [P]
   - A API anônima devolve exatamente 150/68/11/27/11/66 e continua recusando colunas internas, tabelas privadas e escrita. [P]
   - **O site público continua gerado pelo código**: `lib/source/snapshot.json = {}` e `public-editorial-metadata.json = null`. Publicar no banco não mudou nada no site. [A]
2. **O deploy automático da `main` está desligado** (`vercel.json`, PR #195). A produção web parou no PR #194, e os PRs #189 e #195 estão só na `main`. [P]
3. **O painel em produção chama funções que não existem no banco.**
   - Registrar pagamento usa `commercial_create_payment`, e o rascunho de contrato usa `crm_create_contract_draft`. Nenhuma das duas existe em produção, nem as tabelas `crm_*`. As migrations `20261130110000`, `111000` e `112000` estão no Git, mas não foram aplicadas. [P]
   - Resultado: em produção, **registrar pagamento falha**, e o funil e as propostas aparecem como "indisponível". Ainda não há nenhum contrato nem pagamento, então nada se perdeu. [P]
4. **Os candidatos `467b67a` (Supabase), `84d757d` (Design) e `74bbacc` (CRM) não existem no GitHub**: nenhum branch, tag ou commit com esse SHA é encontrado pela API. Se estiverem só no ambiente do Codex, há risco de perda. [P]
5. **A Vercel atingiu o limite do plano Hobby** de 100 deploys por dia em 29/11. Isso bloqueou as prévias dos PRs #186, #187 e #189. [P]

---

## 2. Inventário

### 2.1 Rotas públicas (30)

Todas são geradas no export estático, e 252 URLs estão no sitemap.

| Grupo | Rotas | Estado |
|---|---|---|
| Descoberta | `/`, `/buscar/`, `/buscar/especialidades/`, `/cidades/[slug]/`, `/profissionais-destaque/`, `/empresas/` | Produção [P][A] |
| Perfis | `/profissionais/[slug]/` (150), `/empresas/[slug]/` (68) | Produção [A] |
| Conteúdo | `/materias/`, `/materias/[slug]/` (11), `/podcast/`, `/revista/`, `/revista/[slug]/` (11) | Produção [A] |
| Comercial | `/anuncie/` (HTML estático em `site-publico/`, aplicado só na Vercel), `/aplicativo/` | Produção [A] |
| Utilidade | `/utilidade-publica/` | Produção, mas plantões e eventos estão vazios no banco (0 registros) [P] |
| Institucional | `/sobre/`, `/privacidade/`, `/termos/`, `/politica-editorial/` | Produção [A] |
| Participação | `/inclusao/`, `/correcoes/`, `/atualizar-fotos/` | Produção; o envio grava no banco (`inclusion_requests` e demais) [R] |
| Conta | `/login/`, `/recuperar-senha/`, `/redefinir-senha/`, `/confirmar-email/`, `/minha-conta/`, `/painel/`, `/favoritos/` | Produção; a recuperação depende de e-mail (ver 2.6) |

### 2.2 Painel administrativo: 30 rotas

Todas passam pela mesma página (`AdminRouteView`, com 19 telas próprias mais CRUD genérico).

| Módulo | Rotas | Estado |
|---|---|---|
| Visão geral | `/admin/`, `/indicadores/`, `/qualidade/`, `/auditoria/` | Produção [R]; leituras por RPC existentes [P] |
| Cadastros | `/profissionais/`, `/estabelecimentos/`, `/especialidades/`, `/convenios/`, `/cidades/` | Produção, mas **as edições não chegam ao site** (fonte estática) |
| Editorial | `/materias/`, `/podcasts/`, `/revistas/`, `/destaques/`, `/midia/` | Produção, com a mesma limitação. A posição das matérias e as datas são editáveis desde a `102000` [P] |
| Utilidade | `/plantoes/`, `/agenda/`, `/emergencia/` | Produção, sem dados |
| Comercial | `/anunciantes/`, `/planos/`, `/beneficios/`, `/promocoes/`, `/espacos/`, `/veiculacoes/`, `/contratos/` | Produção; planos, benefícios e contratos com 0 registros [P]. **O catálogo aprovado não está no banco** |
| Financeiro | `/financeiro/`, `/pagamentos/` | **Quebrado em produção**: o registro de pagamento chama uma função ausente [P] |
| CRM | funil e propostas dentro de `/anunciantes/` | Integrado e homologado no Docker [R]; **indisponível em produção** (tabelas ausentes) [P] |
| Atendimento | `/solicitacoes/` | Produção [R] |
| Acesso | `/usuarios/`, `/permissoes/`, `/configuracoes/` | Produção [R]. 2 contas, 1 com login registrado [P] |

O comportamento autenticado do painel **não foi reexecutado nesta rodada**: exigiria criar contas de teste em produção. A varredura automática do painel cobre só a tela de acesso.

### 2.3 Funcionalidades por estado

- **Em produção e verificadas:**
  - diretório (150 profissionais e 68 estabelecimentos), busca com sugestões, especialidades, cidade;
  - perfis com WhatsApp e mensagem pronta;
  - matérias, podcasts sincronizados com o YouTube (27 episódios, todos existentes no YouTube), revista com flipbook;
  - favoritos locais, Anuncie com o catálogo aprovado;
  - sitemap, canônicas e redirecionamentos;
  - JSON dos apps;
  - Auth com e-mail e senha, RBAC e RLS. [A][P]
- **Integradas, não em produção:**
  - controle de publicação (PR #195);
  - CRM (migrations `110000`–`112000`);
  - leitura do site a partir do banco (snapshot do Codex).
- **Parciais:**
  - **painel:** edita o banco, mas não o site;
  - **utilidade pública:** sem dados;
  - **comercial:** catálogo só em HTML estático, sem planos no banco;
  - **destaque comercial:** "Drogaria Americana" exibida como comercial **sem contrato** (0 contratos).
- **Ausentes:**
  - e-mail transacional próprio (SMTP ou Resend adiados);
  - MFA obrigatório;
  - CAPTCHA;
  - fila automática de publicação (Deploy Hook, `pg_cron`);
  - versão nova dos apps nas lojas.

### 2.4 Componentes duplicados ou sem uso

| Achado | Evidência |
|---|---|
| 5 componentes sem nenhuma importação: `BrandLink`, `CitySelector`, `ContextNav`, `DesktopSearchHero`, `MobileMenu` | busca de importações [A] |
| Duas implementações de `/anuncie/` e `/aplicativo/`: React (`app/`) e HTML estático (`site-publico/`). A versão React só aparece fora da Vercel, inclusive no app | `scripts/apply-public-site.mjs` |
| Home em duas árvores: `DesktopHome` e `HealthOSHome` | `app/page.tsx` |
| Rodapé em duas camadas: `GlobalSiteFooter` envolvendo `PortalFooter` | importações |
| CRM com CSS próprio e estilo embutido no componente, fora do kit `components/admin/ui.tsx` | `commercial-pipeline.css` e `CommercialPipeline.tsx` |
| Confirmações com `window.confirm()` nativo em 10 pontos do painel, sem modal próprio | busca no código |

### 2.5 Dívida visual (CSS)

As medições são de `app/globals.css` (3.311 linhas) e `app/portal-canonical.css` (9.110 linhas). [A]

| Métrica | Valor |
|---|---|
| Linhas de CSS | 12.421 |
| `!important` | 4.385 |
| Cores hexadecimais distintas | 446 (334 + 112) |
| Variações de `font-size` | 879 declarações distintas |
| Variações de `border-radius` / `box-shadow` | 316 / 585 |
| Pontos de quebra distintos | 75 (640, 700, 760, 900, 901, 980, 560 px…) |
| CSS carregado na home | **173 KB comprimidos** |
| JavaScript na home | 219 KB comprimidos, 11 arquivos |

É o resultado de sete rodadas de redesenho sobrepostas: tokens de 11/2026, "design leve", "reajuste azul", etapa 11 e outras. A camada `portal-canonical.css` sobrescreve as anteriores com `!important`. **Um novo design system sem remover essa camada só acrescentaria mais uma.**

### 2.6 Integrações e dependências

| Integração | Uso | Estado e risco |
|---|---|---|
| Vercel (Hobby) | Hospedagem e build | **Os Termos do Hobby não permitem uso comercial**, e os preços já estão públicos. Limite de 100 deploys por dia atingido. Deploy da `main` desligado. |
| Supabase (Free) | Banco, Auth, Storage, Edge Function `admin-invite` | **Sem backup automático** (só os manuais do Codex). Projetos Free são **pausados após inatividade**. Proteção contra senhas vazadas exige o plano Pro. |
| E-mail do Auth | Convites, confirmação e recuperação | Servidor de e-mail padrão do Supabase, com limite baixo de envio por hora. SMTP próprio adiado por decisão. [R] |
| YouTube | Episódios (sincronização no build) | 27 de 27 links válidos [A] |
| Capacitor (Android/iOS) | Apps | As versões das lojas usam a chave antiga, e o login nelas não funciona [R] |
| GitHub Actions | 5 workflows, todos manuais | Exigem a variável `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` nas variables do GitHub [R] |
| npm | 10 dependências de produção | `npm audit`: 0 vulnerabilidades [A]. Next 16.4.6 |

### 2.7 Segurança [P]

- **Dados e acesso:**
  - 42 tabelas, todas com RLS;
  - views públicas com `security_invoker`;
  - nenhuma função SECURITY DEFINER executável por `anon`;
  - a chave publishable é a única no JavaScript.
- **Security Advisor:** um aviso, a proteção contra senhas vazadas (plano Pro).
- **Duas trilhas de autorização em paralelo:**
  - as políticas antigas `admin_manage`, por `guia_role='admin'` no `app_metadata`, coexistem com o RBAC em cerca de 20 tabelas;
  - não é uma brecha, porque o `app_metadata` só é gravado no servidor;
  - mas duplica o controle e escapa do escopo por cidade.
- **Desempenho do banco:** 74 avisos de políticas permissivas múltiplas e 14 índices sem uso. É leve no volume atual.
- **Contas:** 2 contas, 0 fatores MFA. Renata segue sem login registrado.
- **Não verificado nesta rodada:** a configuração de Auth (SMTP, expiração, MFA), porque a API de gestão recusou a credencial do proxy. Fica para uma conferência no painel do Supabase.

---

## 3. Varredura automatizada nas larguras pedidas [L]

**Escopo da varredura**
- **Páginas:** as 31 rotas públicas e as 3 primeiras do painel, cada uma nas 9 larguras (320, 360, 390, 430, 768, 1024, 1280, 1440 e 1920 px), somando 306 carregamentos. As 252 URLs do sitemap foram verificadas em 390 e 1440 px, e as 30 do painel em 390, 1024 e 1440 px.
- **Ambiente:** Chromium do Playwright sobre o export local da `main` (`APPLY_PUBLIC_SITE=1`), com a rede externa bloqueada. Supabase, YouTube e fontes externas não entram na medição.

**O que esta varredura não substitui**
- teste em aparelho real;
- leitor de tela (NVDA, VoiceOver, TalkBack);
- medição de desempenho em campo (CrUX);
- avaliação estética.

| Verificação | Resultado |
|---|---|
| Rolagem horizontal (overflow) | **0 ocorrências** em 306 carregamentos |
| Erros de JavaScript e de console | **0** |
| Requisições locais com falha | Só `/atualizar-fotos/` (404 intencional: o build remove a rota, que exige token do GitHub; nenhuma página aponta para ela) |
| Imagens sem `alt` | 0 |
| Texto abaixo de 12 px | `/aplicativo/` ("Em breve na…", 11,5 px); selos "★ Destaque" em `/empresas/` e "DESTAQUE" em `/anuncie/` (11 px) |
| Alvos de toque abaixo de 24 px de altura (WCAG 2.5.8), em 390 px | `/empresas/`: 48 (links dos cartões com 20 px). Perfil: telefone e estabelecimento com 20–23 px. Cidade: "Ver todos" com 18 px. Rodapés de `/anuncie/`, `/aplicativo/` e `/sobre/` com 17–18 px. Busca: checkbox com 14×22 px. `/inclusao/`: checkbox com 18×18 px |
| Mais de um `h1` | `/` e `/buscar/` (2 cada). As versões desktop e mobile ficam no mesmo HTML e uma delas fica oculta em cada largura. Não afeta o leitor de tela, mas duplica conteúdo para os buscadores e pesa no HTML (174 KB na home) |
| Links ou botões sem nome acessível | `/`: 4, todos cópias da foto com `aria-hidden` e fora da ordem de tabulação. **Não é problema** |

<!-- VARREDURA-COMPLETA -->

---

## 4. Qualidade cadastral (produção, campos exibidos) [P]

| Indicador | Valor | Observação |
|---|---|---|
| Profissionais sem foto real | 97 / 150 | Aparecem as iniciais |
| Profissionais sem telefone e sem WhatsApp | 81 / 150 | |
| Profissionais sem registro no conselho | 44 / 150 | Os 106 informados seguem o padrão CRM, CRO, CRP… |
| Profissionais não verificados | 86 / 150 | `verification_status` vazio nos 150 |
| Locais sem endereço | 69 locais | 4 profissionais sem nenhum local |
| Resumo com menos de 40 caracteres | 111 / 150 | |
| Nomes duplicados | 0 | |
| Estabelecimentos com logotipo genérico | 67 / 68 | |
| Estabelecimentos sem horário | 60 / 68 | |
| Estabelecimentos sem site | 49 / 68 | |
| Estabelecimentos sem contato | 18 / 68 | |
| Telefone compartilhado | 2 grupos | `(37) 3371-3535`: três unidades do SUS (UBS e PSF), possivelmente a central. `(37) 3371-1054`: Centro Médico Odontológico e Núcleo Dermatológico |
| Última verificação dos estabelecimentos | 28/08 a 10/09/2026 | Cerca de 3 meses |
| Especialidades com 1 só profissional | 38 / 66 | Muitas são compostas, por exemplo "Clínica Médica e Endocrinologia". **Cada profissional tem exatamente 1 especialidade**, então a combinação virou um rótulo próprio |
| Sites dos estabelecimentos | 16 de 19 respondem | `ophtalmocenter.com.br` não respondeu. Dois bloquearam a checagem automática (429 e 403): inconclusivo |
| Mídia sem texto alternativo no banco | 96 / 96 | O site usa o nome como texto alternativo, mas o campo da biblioteca está vazio |

Nada disso foi preenchido automaticamente. A fila de correção está na seção 6.

---

## 5. Comercial e financeiro

| Etapa da jornada | Estado | Evidência |
|---|---|---|
| Catálogo e preços | Produção em `/anuncie/`: Essencial 49,90; Destaque 99,90; Premium 199,90; Empresa 149,90 / 299,90 / 499,90; Patrocinador a partir de 990; Fundadores 69,90 por 12 meses, limitado a 30. Bate com `approved-commercial-catalog.ts` | [A] |
| Registro de interesse | Produção (formulário do Anuncie) | [R] |
| Oportunidade, contato, proposta, aceite | Homologado no Docker com 5 perfis reais. **Ausente em produção** | [R][P] |
| Contrato (rascunho idempotente) | Homologado [R]. A função de produção não existe | [P] |
| Pagamento manual com proteção contra duplicidade | Homologado (`112000`) [R]. **Quebrado em produção** | [P] |
| Limite de 30 Fundadores sob concorrência | Homologado no Docker [R]. Depende da `111000`, não aplicada | [P] |
| Benefícios exibidos ligados ao contrato | **Ausente**: destaques são marcações manuais; o destaque comercial da Drogaria Americana não tem contrato | [P] |
| Estorno | Pagamento marcado como `refunded`, sem permissão de exclusão para o histórico (Etapa 9). Estorno parcial não está modelado | Existente, não validado em produção |
| Renovação | `auto_renew` e a lista de renovações no resumo financeiro (Etapa 9) | Existente, não validado |
| Retenção LGPD dos dados do CRM | **Decisão pendente**, mantida | — |

---

## 6. Matriz de pendências

Gravidade:
- **P0:** bloqueia o lançamento ou compromete segurança ou integridade;
- **P1:** compromete a experiência ou a operação comercial;
- **P2:** refinamento;
- **P3:** evolução.

### P0

| # | Área | Problema | Correção proposta | Depende de | Critério de aceite | Aprovação |
|---|---|---|---|---|---|---|
| P0-1 | Infra/contrato | Vercel Hobby proíbe uso comercial, e os preços já estão públicos | Contratar o Vercel Pro ou mover a hospedagem | Decisão de custo | Plano compatível registrado | **Sim (custo)** |
| P0-2 | Comercial | Painel de produção chama `commercial_create_payment` e `crm_*` inexistentes | **(a)** aplicar `110000`–`112000` depois do backup e da homologação; ou **(b)** promover um frontend sem essas chamadas. Até lá, não usar a tela de pagamentos | Backup do dia; candidato CRM | Nenhuma chamada do painel publicado a objeto ausente (verificar com `check_payment_frontend.sql` e a lista de RPCs × banco) | **Sim (migration em produção)** |
| P0-3 | Infra | Candidatos `467b67a`, `84d757d` e `74bbacc` fora do GitHub | Codex publica em branches `candidato/*`, sem merge | — | Os 3 SHAs encontrados pela API do GitHub | Não |
| P0-4 | Dados | Sem backup automático (Supabase Free) e risco de pausa por inatividade | Rotina de backup lógico do Codex com periodicidade definida, ou Supabase Pro | Decisão de custo | Backup com no máximo N dias, restauração ensaiada e registrada | **Sim (custo ou rotina)** |
| P0-5 | Acesso | Recuperação de senha e convites dependem do e-mail padrão do Supabase, com limite baixo; 0 MFA | Configurar SMTP (adiado por decisão) ou formalizar o procedimento manual de recuperação; MFA para superadmins depois de validado | Decisão | Duas pessoas da equipe recuperam o acesso em teste documentado | **Sim** |
| P0-6 | Comercial | Destaque comercial exibido sem contrato (Drogaria Americana) | Registrar o contrato ou rebaixar para editorial | Decisão comercial | Todo destaque comercial com contrato vigente | **Sim** |

### P1

| # | Área | Problema | Correção proposta | Critério de aceite | Aprovação |
|---|---|---|---|---|---|
| P1-1 | Operação | O painel não altera o site (fonte estática) | Ativar a leitura do banco no build (snapshot do Codex) com a barreira do PR #195, e redeploy a cada publicação (manual por enquanto) | Uma edição de teste no painel aparece no site depois da promoção; sombra integral sem diferenças | **Sim** |
| P1-2 | Operação | Tarefas que ainda exigem código: destaques editoriais (`lib/featured-professionals.ts`, 22), preços e textos do Anuncie (`site-publico/`), revistas (`public/revista/`), fotos (`public/professionals/` e a ferramenta `/atualizar-fotos/`, que só roda localmente com token do GitHub) | Migrar cada uma para o painel, com o banco como fonte | Fluxo executado pela equipe sem PR | Por item |
| P1-3 | Comercial | Catálogo aprovado ausente do banco (0 planos) | Cadastrar os planos aprovados no painel, sem alterar valores | Planos do banco iguais ao Anuncie | **Sim (conferência)** |
| P1-4 | Comercial | Benefício exibido não deriva do contrato | Derivar destaque e posição do contrato vigente | Encerrar o contrato remove o benefício no próximo deploy | **Sim (regra)** |
| P1-5 | Dados | 81 perfis sem contato, 44 sem registro, 69 locais sem endereço, 60 estabelecimentos sem horário | Fila operacional (seção 7) com fonte obrigatória | Cada correção com fonte registrada na auditoria | Não |
| P1-6 | Dados | Taxonomia: 38 especialidades com um único profissional, rótulos compostos, 1 especialidade por profissional | Proposta de taxonomia canônica (especialidade + área de atuação) com mapeamento 1:N, preservando URLs e filtros | Mapeamento aprovado; nenhuma URL ou filtro perdido | **Sim** |
| P1-7 | Infra | Limite de 100 deploys por dia | Reduzir os deploys de prévia (ignorar branches de documentação) ou o plano Pro (P0-1) | Nenhum PR sem prévia por limite | Junto com P0-1 |
| P1-8 | Apps | Versões das lojas com a chave antiga e o login quebrado | Nova versão depois da integração | Login funcionando no app publicado | **Sim** |

### P2

- **P2-1 — Design system.** Substituir as camadas de CSS por um sistema único: tokens semânticos, escala tipográfica, espaçamento, grid e componentes. Remover `portal-canonical.css` aos poucos.
  - **Aceite:** CSS da home abaixo de 40 KB comprimidos, `!important` só em utilitários, no máximo 12 cores e 8 tamanhos de fonte nos tokens.
  - Depende da aprovação visual do protótipo C.
- **P2-2 — Componentes.** Remover os 5 componentes mortos, unificar a home e o rodapé, e decidir a fonte única do Anuncie.
  - **Aceite:** 0 componentes sem uso e uma só implementação por rota.
- **P2-3 — Painel.** Trocar o `confirm()` nativo por um modal acessível, levar o CRM para o kit `ui.tsx` e padronizar o feedback (`aria-live`, mensagens de sucesso e erro).
  - **Aceite:** 0 `window.confirm` e as mesmas classes em todas as telas.
- **P2-4 — Autorização.** Eliminar as políticas `admin_manage` em favor do RBAC, com migration e rollback.
  - **Aceite:** advisor sem políticas múltiplas nas tabelas de conteúdo e testes de RBAC verdes.
- **P2-5 — Mídia.** Preencher o texto alternativo das 96 mídias no banco.
- **P2-6 — Acessibilidade da varredura (seção 3).**
  - Alvos de toque de pelo menos 24 px, e 44 px nos contatos dos perfis: telefone, WhatsApp e estabelecimento.
  - Texto de pelo menos 12 px em `/aplicativo/` e nos selos.
  - Checkboxes da busca e da inclusão com área de toque ampliada.
  - Um `h1` por página.
  - **Aceite:** a varredura repetida não aponta nada nesses itens, e há um teste manual com leitor de tela registrado.

### P3

- Fila automática de publicação (Deploy Hook, `pg_cron`).
- Gateway de pagamento.
- Área do anunciante.
- Analytics.
- Expansão para outras cidades.
- Etapas 13 a 16, não iniciadas.

---

## 7. Fila operacional de qualidade cadastral (proposta)

Ordem de trabalho para a equipe no painel. **Nenhum dado é inventado**: cada correção registra a fonte (o próprio profissional, um site oficial, o CNES ou o conselho).

1. **Contato e registro dos 22 destaques e dos perfis com podcast.** São os mais vistos.
2. **Profissionais sem registro (44).** Conferir no conselho correspondente (CRM, CRO, CRP…).
3. **Profissionais sem contato (81).** Perguntar pelo formulário de atualização ou pelo estabelecimento vinculado.
4. **Estabelecimentos sem horário (60) e sem contato (18).** Usar o site oficial ou ligar para o local.
5. **Telefones compartilhados (2 grupos).** Confirmar se é a central do SUS ou erro de cadastro.
6. **Site sem resposta (`ophtalmocenter.com.br`).** Confirmar ou retirar.
7. **Logotipos (67) e fotos (97).** Só com autorização de uso da imagem.
8. **Reverificação dos estabelecimentos.** A última foi em setembro.

---

## 8. Decisões que dependem do responsável

1. **Hospedagem comercial:** Vercel Pro ou alternativa (P0-1).
2. **Backup:** rotina manual periódica ou Supabase Pro (P0-4).
3. **Recuperação de acesso:** SMTP agora, ou procedimento manual documentado (P0-5).
4. **CRM em produção:** aplicar `110000`–`112000` ou promover um frontend sem CRM (P0-2).
5. **Drogaria Americana:** contrato ou rebaixamento para editorial (P0-6).
6. **Ativar a leitura do banco no site** (P1-1).
7. **Taxonomia de especialidades** (P1-6).
8. **Retenção LGPD** do CRM e reaproveitamento de vagas Fundadores (pendentes).
9. **Direção visual:** aprovação do protótipo C antes de qualquer expansão (P2-1).

## 9. Próximos passos propostos, depois da sua aprovação deste diagnóstico

1. Benchmark da Doctoralia (desktop e mobile) e protótipo C das quatro telas (home, busca, perfil, Anuncie), com paletas alternativas, PDF comparativo e galeria. **Sem expandir antes da aprovação.**
2. Galeria do painel com uma conta de homologação, sem criar usuários em produção sem autorização.
3. Plano mestre com a matriz desta seção 6, checklist de lançamento e manual operacional atualizados.

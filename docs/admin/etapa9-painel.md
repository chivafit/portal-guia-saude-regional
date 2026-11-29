# Etapa 9 — Painel administrativo

**Status:** implementado e testado.

**Endereço:** `https://www.guiasaude.app.br/admin/`. Exige conta da equipe; o acesso é feito por convite.

## 1. Arquitetura

```
Navegador (export estático Next.js)
 └─ /admin/* .............................. páginas estáticas com noindex, sem dados embutidos
     │ supabase-js + chave publicável + sessão da pessoa (PKCE)
     ▼
Supabase (PostgREST / Storage / RPC)
 ├─ RLS por permissão, por cidade e por vínculo ... decide o que cada pessoa lê e grava
 ├─ gatilhos: editorial_sync, track_slug, public_json_sync, enforce_content_publish, audit_row
 ├─ RPCs authz.* (SECURITY DEFINER) atrás de wrappers SECURITY INVOKER em public
 └─ Edge Function admin-invite ............... convites (única operação com chave de serviço, só no servidor)
```

- **Por que um frontend estático.** O portal já é export estático (sem servidor, middleware ou Server Actions). O painel segue o mesmo modelo:
  - as páginas são só a interface, e todos os dados chegam do Supabase depois do login;
  - esconder botões não é a proteção: o banco recusa qualquer operação sem permissão (testado via API direta);
  - não exige serviço pago, domínio novo nem aplicação separada.
- **Portal público preservado.**
  - O código do painel só é carregado em `/admin/*` (testado: a página inicial não contém o pacote do painel).
  - Cabeçalho, rodapé e barra inferior do portal ficam ocultos dentro do painel.
  - As rotas `/admin/*` estão fora do sitemap, bloqueadas no `robots.txt` e com `noindex`.
- **Separação entre banco e site.** O site público ainda é gerado a partir dos arquivos do repositório.
  - O painel grava no Supabase, e a interface diferencia: **salvo no banco → aprovado → pronto para o portal (`published = true`) → visível no site** (este último depende da etapa 10).
  - O painel nunca afirma que algo está no site.

## 2. Rotas

| Rota | Módulo | Permissão para abrir |
|---|---|---|
| `/admin/` | Dashboard | qualquer papel da equipe |
| `/admin/qualidade/` | Qualidade dos dados | `directory.read_private` |
| `/admin/profissionais/` | Profissionais (lista; `?id=` edita; `?novo=1` cadastra) | `directory.read_private` (editar: `directory.manage`) |
| `/admin/estabelecimentos/` | Estabelecimentos | idem |
| `/admin/especialidades/`, `/admin/convenios/` | Especialidades, convênios | idem |
| `/admin/cidades/` | Cidades | ler: `directory.read_private`; editar: `cities.manage` |
| `/admin/materias/`, `/admin/revistas/`, `/admin/podcasts/` | Conteúdo | `content.manage`; aprovar, publicar e arquivar: `content.publish` |
| `/admin/midia/` | Biblioteca de mídia e moderação | `media.*` ou `submissions.review` |
| `/admin/plantoes/` | Farmácias de plantão, com calendário e sobreposições | `directory.read_private` |
| `/admin/agenda/` | Agenda da saúde, com calendário | `content.manage` |
| `/admin/emergencia/` | Serviços de emergência e rede pública | `directory.read_private` |
| `/admin/anunciantes/`, `/admin/planos/`, `/admin/beneficios/`, `/admin/promocoes/` | Anunciantes, planos com preços, benefícios, promoções e condições de fundadores | `commercial.manage` |
| `/admin/contratos/`, `/admin/pagamentos/` | Contratos (vigência, renovação) e pagamentos manuais | `commercial.manage` |
| `/admin/espacos/`, `/admin/veiculacoes/` | Inventário publicitário e veiculações (banners, destaques patrocinados, revista, podcast, Instagram, avulsos) | `commercial.manage` |
| `/admin/financeiro/` | MRR, ARR, recebimentos, inadimplência, renovações, ocupação e histórico (CSV) | `commercial.manage` ou `commercial.read_metrics` |
| `/admin/destaques/` | Destaques editoriais e comerciais | `commercial.highlights` ou `directory.manage` |
| `/admin/indicadores/` | Relatórios operacionais com CSV | conforme a seção |
| `/admin/solicitacoes/?tipo=inclusion\|update\|correction\|commercial` | Central de solicitações | `requests.review` |
| `/admin/usuarios/`, `/admin/permissoes/` | Usuários, convites, papéis, vínculos e matriz | `users.read` (ações: `users.*`) |
| `/admin/auditoria/` | Auditoria completa | `audit.read` (superadmin) |
| `/admin/configuracoes/` | MFA da equipe, ambiente, pendências | equipe; MFA: `security.settings` |

## 3. Migrations

Todas são aditivas, sem remoção de dados.

| Arquivo | Conteúdo |
|---|---|
| `20261129100000_admin_schema.sql` | Fluxo editorial, campos de gestão, histórico de slug, sincronização de JSON, tabelas comerciais, estados de solicitações, mídia, gatilhos de auditoria e RLS das tabelas novas |
| `20261129101000_admin_rpc.sql` | `admin_dashboard`, `admin_list_users`, `admin_entity_history`, `admin_data_quality`, `admin_reports`, `admin_set_request_status` |
| `20261129102000_admin_media_index.sql` | Índice da FK `media_assets.replaced_by` (Performance Advisor) |
| `20261129103000_commercial_finance.sql` | Planos com público, preços e situação; benefícios; promoções; contratos; pagamentos manuais; inventário e veiculações com controle de capacidade; `admin_finance_summary`; auditoria dos valores |

### 3.1 Fluxo editorial

`editorial_status` (`draft`, `in_review`, `approved`, `published`, `archived`) foi criado em 10 tabelas e preenchido a partir de `published`; nada foi publicado.

O gatilho `editorial_sync` mantém `published = (editorial_status = 'published')`, registra `archived_at`, `updated_at` e `updated_by`, e exige `content.publish` (com a cidade da linha) para aprovar, publicar ou arquivar matérias, revistas, podcasts e eventos.

### 3.2 Coerência colunas × JSON

`public_json_sync` copia as colunas editáveis para `public_profile`, `public_record`, `public_article`, `public_edition` e `public_episode`. Antes de ativar, verifiquei que não havia divergência nos 150 profissionais e 68 estabelecimentos.

Os campos que só existem no JSON (profissão, formação, serviços, locais) são editados diretamente no JSON pelo formulário.

### 3.3 Slugs

O gatilho `track_slug`:

- valida o formato;
- grava o endereço anterior em `slug_history`, que só pode ser lido e nunca editado;
- impede reutilizar o endereço antigo de outro registro.

Na interface, mudar o endereço exige confirmação. Os redirecionamentos ficam para a etapa 10.

### 3.4 Corpo das matérias (HTML)

O editor gera HTML limpo por lista de permissões (`lib/admin/sanitize.ts`). A colagem também passa pelo sanitizador.

O banco recusa `<script>`, `on*=`, `javascript:` e outras marcas perigosas (`articles_body_html_safe_check`). A coluna `body` (texto simples) continua sendo preenchida.

### 3.5 Comercial

- `commercial_plans`: público (`professional`, `organization`, `any`), `price_monthly` e `price_yearly` (opcionais, em BRL), situação (`draft`, `active`, `archived`) e ordem. Um plano novo nasce como **rascunho**; `active` é mantido em sincronia com a situação.
- `plan_benefits`: benefícios individuais por plano (texto, detalhes, quantidade, ordem, ativo).
- `commercial_promotions`: desconto, campanha ou condição de **parceiro fundador**; percentual (≤ 100) ou valor fixo; vigência; limite de contratos; condições.
- `commercial_contracts`: anunciante, plano, promoção, profissional/estabelecimento beneficiado, ciclo (mensal, anual, avulso), valor acordado, vigência, renovação prevista (só lembrete), situação, contrato de origem (`renewed_from`) e rótulo gerado (`title`). **Não pode ser excluído** (encerra-se ou cancela-se).
- `commercial_payments`: lançamento manual (vencimento, valor, situação, data do pagamento, forma, referência). “Pago” exige data. **Não pode ser excluído** (cancela-se ou estorna-se). Inadimplência = pendente com vencimento passado.
- `ad_inventory`: espaços por canal (`portal_banner`, `portal_highlight`, `sponsored_content`, `magazine`, `podcast`, `instagram`, `one_off`) com quantidade simultânea e preço de referência opcional.
- `ad_bookings`: veiculação por espaço, anunciante e contrato opcional, com período e quantidade. O gatilho `ad_capacity_guard` recusa reservas que ultrapassem a capacidade em qualquer dia do período (reservas canceladas ou finalizadas não contam). `ad_inventory_capacity_guard` impede reduzir a capacidade de um espaço abaixo das reservas vigentes.
- `admin_finance_summary()`: MRR (mensais + anuais ÷ 12 dos contratos vigentes), ARR (MRR × 12), avulsos do mês, recebido no mês e no ano, inadimplência, renovações (−30 a +60 dias), MRR por plano, ocupação do inventário e últimos 20 pagamentos.
- Novos campos em `advertisers`: responsável, contatos, plano, início e término, destaques contratados e observações internas.
- `advertiser_professionals` e `advertiser_organizations`: vínculos.
- **Destaque editorial × comercial:** o destaque editorial (`featured_kind = 'editorial'`) é escolha da equipe e não passa por contrato nem inventário; publicidade paga é registrada em contratos e veiculações (`ad_*`). O inventário não tem canal editorial.
- **Sem cobrança automática:** não há gateway nem cobrança; nenhum plano, preço, contrato ou anunciante foi pré-cadastrado, e nenhum profissional recebeu plano.

#### Estratégia de monetização (referência preliminar, não cadastrada)

Os valores abaixo **não estão no código nem no banco**. Quando a equipe decidir, cadastre cada plano em **Comercial → Planos comerciais** (começa como rascunho) e ative-o manualmente.

| Público | Plano | Mensal |
|---|---|---|
| Profissionais | Essencial | gratuito (preço vazio) |
| Profissionais | Plus | R$ 59,90 |
| Profissionais | Premium | R$ 119,90 |
| Profissionais | Premium 360 | R$ 249,90 |
| Estabelecimentos | Empresarial | R$ 149,90 |
| Estabelecimentos | Empresarial Premium | R$ 299,90 |

### 3.6 Diretório

- `organization_professionals`: vínculo entre profissional e estabelecimento.
- Novos campos: `display_name`, `whatsapp`, `website`, `instagram`, verificação, `gallery_urls`, sinônimos e categoria de especialidades, região e informações de cidades.

### 3.7 Utilidade pública

- Eventos: tipo, descrição, término, local, organizador, público, link e imagem.
- Plantões: data de verificação e observações. A fonte oficial é obrigatória e o período precisa ser válido.

### 3.8 Solicitações

`inclusion_requests` e `profile_update_requests` passam a usar os estados pendente, em análise, aguardando informações, aprovada, rejeitada e concluída, mais tipo, observação e revisor.

**Aprovar nunca altera o cadastro.** Isso foi testado.

### 3.9 Mídia

`media_assets` ganhou `alt_text`, `replaced_by` e `notes`, além de novos tipos de cadastro e de uso.

## 4. Permissões aplicadas pelo banco

- **Diretório, conteúdo, comercial e mídia:** usam as permissões da etapa 8, com escopo por cidade.
- **Editor:**
  - lê o diretório, sem editar (também via API);
  - envia matérias para revisão, mas não aprova, não publica e não arquiva.
- **Admin:**
  - não vê a auditoria completa nem o módulo comercial;
  - não cria vínculos comerciais.
- **Comercial:**
  - não vê o diretório não publicado;
  - não acessa usuários.
- **Profissional, estabelecimento e anunciante:** não acessam o painel nem as RPCs administrativas.
- **Histórico de um registro** (`admin_entity_history`): só aparece para quem gerencia aquele tipo de registro.
- **Atividade do dashboard:** filtrada pelos tipos de registro que a pessoa pode ver.

## 5. Biblioteca de mídia e envios

O envio usa a sessão da pessoa. As políticas de Storage decidem o bucket: fotos de profissionais exigem `media.manage`, e as imagens editoriais aceitam `media.editorial`.

Antes de gravar, o painel:

- valida o tipo e o tamanho do arquivo (limites do bucket);
- calcula o SHA-256 para detectar duplicatas;
- lê as dimensões da imagem.

Regras para não perder arquivos:

- **Substituir** cria um novo arquivo e arquiva o anterior (`replaced_by`), mantendo o rollback.
- **Nada é apagado do Storage pelo painel.**
- Os envios de terceiros (`media-submissions`) continuam privados; a moderação usa links temporários (5 minutos).

## 6. Variáveis de ambiente

São as mesmas da etapa 8 (`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, ambas opcionais e com valores padrão). Nenhuma variável nova. Nenhuma chave secreta no navegador (teste automatizado).

## 7. Testes

| Conjunto | Resultado |
|---|---|
| SQL etapa 9 (`supabase/tests/etapa9_admin_test.sql`, transação revertida) | 47/47 |
| SQL financeiro (`supabase/tests/etapa9_finance_test.sql`, transação revertida) | 45/45 |
| SQL etapa 8 (RBAC/RLS, reexecutado) | 88/88 |
| Ponta a ponta no navegador (`tests/e2e/admin-e2e.mjs`, Playwright + Supabase real) | 65/65 |
| Unidades (`npm run test:auth`: sanitização/XSS, CSV, slugs, datas + autenticação) | 15/15 |
| Export estático (`npm test`: 30 rotas do painel com noindex, sitemap, robots, segredos, bundle) | 23/23 |

O teste no navegador cobre:

- **Navegação e permissões:** login; menu por permissão (superadmin, admin, editor e comercial); busca global; bloqueio sem login.
- **Profissionais:**
  - lista paginada, filtros, ordenação e CSV (150 linhas);
  - cadastro com validação e vínculo de especialidade;
  - fluxo editorial, troca segura de slug, histórico e arquivamento;
  - persistência e JSON coerente no banco.
- **Mídia:** envio, duplicata por SHA-256 e dimensões.
- **Módulos de consulta:** auditoria, usuários, matriz, qualidade, relatórios, calendário, destaques (Drogaria Americana comercial e editoriais separados), revistas (11) e podcasts (27).
- **Atendimento e cadastros:** análise de solicitação sem publicar; estabelecimento; plano e anunciante com período validado.
- **Comercial e financeiro:** plano nasce como rascunho; preços mensal/anual e benefício individual; contrato a partir do anunciante (pré-preenchido); pagamento manual pré-preenchido; Financeiro com MRR, ARR e inadimplência; espaço publicitário com capacidade 1 recusa a segunda reserva no mesmo período.
- **Segurança:**
  - colagem com HTML perigoso não executa script e é salva limpa;
  - o banco recusa HTML perigoso;
  - o editor não publica nem altera o diretório via API.
- **Celular:** sem rolagem horizontal, menu, e barra do portal oculta.

Os dados de teste usam o prefixo QA e contas `e2e9-*@teste.invalid`, todos removidos ao final. As linhas de auditoria geradas pelos testes permanecem, porque a auditoria é imutável.

## 8. Rollback

- **Interface:** reverter o merge do PR. O portal público não depende do painel.
- **Banco:**
  1. remover os gatilhos `editorial_sync`, `track_slug`, `public_json_sync` e os `audit_row` novos;
  2. remover os wrappers `public.admin_*`.

  As colunas e tabelas novas podem ficar, porque não afetam a leitura atual.

  ```sql
  do $$ declare t text; begin
    foreach t in array array['professionals','organizations','specialties','insurance_plans','cities','articles','magazines','podcasts','health_events','pharmacy_shifts'] loop
      execute format('drop trigger if exists editorial_sync on public.%I', t);
      execute format('drop trigger if exists track_slug on public.%I', t);
      execute format('drop trigger if exists public_json_sync on public.%I', t);
    end loop; end $$;
  -- Módulo financeiro: as tabelas novas podem ficar; para desligar a interface basta reverter o PR.
  drop function if exists public.admin_finance_summary();
  drop function if exists public.admin_dashboard(), public.admin_list_users(text), public.admin_entity_history(text, text, text),
    public.admin_data_quality(), public.admin_reports(), public.admin_set_request_status(text, uuid, text, text);
  ```
- **Mídia:** registros substituídos ou arquivados mantêm o arquivo original; para reverter, volte o status para `approved` e restaure a URL no cadastro.

## 9. Dependências para a etapa 10

1. Gerar o site a partir do Supabase (somente `published = true`), em vez dos arquivos do repositório.
2. Renderizar `body_html` sanitizando novamente e criar os redirecionamentos 301 a partir de `slug_history`.
3. Ligar o formulário público de inclusão a `inclusion_requests` (insert anônimo com limite e captcha).
4. Exibir farmácias de plantão e a agenda somente com fonte confiável.
5. Configurar no Supabase: Site URL, redirecionamentos, cadastro público desligado e SMTP (pendências da etapa 8).
6. Proteção contra senhas vazadas (Security Advisor): **exige o plano Pro do Supabase** (“Leaked password protection is available on the Pro Plan and above” — https://supabase.com/docs/guides/auth/password-security). O projeto está no plano Free; não foi ativada. Alternativas sem custo: senha mínima forte (Authentication → Providers → Email) e MFA obrigatório para a equipe.

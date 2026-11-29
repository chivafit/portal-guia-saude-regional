# Etapa 10 — Relatório consolidado

Data: 2026-11-29. Referência: `main` em `f423b72` (produção READY). Branch de revisão: `claude/etapa10-integracao`, [PR #171](https://github.com/chivafit/portal-guia-saude-regional/pull/171).

Consolida o trabalho do Claude (blocos 10.1–10.4), do Codex (sombra, homologação, manifesto, correção da Vercel) e do ChatGPT (etapa 11), com uma auditoria independente feita nesta data.

Legenda:
- **Publicado:** em produção.
- **Aplicado:** no banco de produção.
- **Homologado:** validado em ambiente isolado.
- **Implementado:** no código ou em arquivo, mas não ativo.
- **Pendente:** ainda não feito.

## 1. Situação por item

| Item | Situação | Responsável | Evidência |
|---|---|---|---|
| Diagnóstico e arquitetura (10.1/10.2) | Aprovado | Claude | `diagnostico.md` |
| Camada pública segura (views `security_invoker`, privilégio por coluna, `public_data` por lista de campos) | **Aplicado** (`public_layer`, versão registrada `20261129123819`) | Claude | `10.3-camada-publica.md`; SQL 49/49; API real |
| Rotação da chave pública (`sb_publishable_BPCz…`) na Vercel (Production/Preview) | **Publicado** | Claude | JS de produção só com a publishable nova |
| Chave fora do código-fonte e workflows dos apps | **Implementado** (PR #171) | Claude | `npm test` OK; o build falha sem chave ou com chave privilegiada |
| Leitor opcional de metadados editoriais (`lib/public-editorial-metadata.ts`) | **Publicado inativo** (snapshot `null`) | Codex | `tests/vercel-build.test.mjs` exige `null` em produção |
| Migration de posições e datas públicas (`20261130101000`) | **Implementado, não aplicado** | Codex | Homologado em Postgres embarcado; ausente do histórico de produção |
| Sombra e reconciliação (302 HTML, sitemap, JSON dos apps) | **Homologado** | Codex (e sombra independente do Claude) | 0 diferenças após normalização (Codex); perfis 150/150 e podcasts 27/27 idênticos (Claude) |
| Supabase isolado no Docker: Auth, PostgREST, RLS, RBAC | **Homologado** | Codex | Relato do responsável |
| Storage: 96 objetos copiados e restaurados pela API, SHA-256 conferido | **Homologado** | Codex | `10.6-manifesto-e-homologacao.md` |
| Manifesto do catálogo público inicial | **Implementado** (artefato de conferência) | Codex | `catalogo-publico-inicial.json`: só rotas, slugs e hashes |
| Correção da falha de produção da Vercel | **Publicado** (`f423b72`) | Codex | Deploy READY |
| Design e polimento (etapa 11) | **Publicado** | ChatGPT | PRs #157–#169 |
| Backup real do banco e restauração isolada | **Pendente** | Codex | Senha do PostgreSQL redefinida e certificado SSL baixado pelo responsável |
| Publicação dos registros reais (150/68/11/27/11) | **Pendente**: exige autorização | — | 0 publicados |
| Fila automática (Deploy Hook, Vault, `pg_cron`, `pg_net`) | **Adiado** por decisão | — | Extensões não instaladas; nenhum hook |
| Turnstile, MFA obrigatório, SMTP e Resend | **Adiado** por decisão | — | — |
| Novas versões dos apps nas lojas | **Adiado** por decisão | — | `docs/mobile-apps.md` |

## 2. Auditoria independente (2026-11-29, somente leitura)

### Segurança e permissões (produção)

- **Tabelas e views:**
  - tabelas sem RLS: **0**;
  - views que não são `security_invoker`: **0**;
  - funções SECURITY DEFINER executáveis por `anon`: **0**.
- **Visitante anônimo:**
  - escrita em tabelas ou views: **nenhuma**;
  - leitura de tabela inteira: só as 3 tabelas de vínculo (`professional_specialties`, `professional_insurance`, `organization_insurance`), que têm apenas identificadores e são filtradas pela RLS.
- **API com a publishable nova:**
  - colunas internas, `select=*`, pagamentos, auditoria, RPC administrativa e escrita foram todos recusados (401/42501);
  - as views públicas respondem 200 e vazias, porque nada está publicado.
- **Storage:** 5 buckets públicos e `media-submissions` privado; 9 políticas.
- **Chaves:**
  - o JavaScript das principais páginas de produção contém **somente** `sb_publishable_BPCz…`;
  - não há JWT legado, `sb_secret_` nem `service_role`;
  - a Vercel tem uma única variável.
- **Security Advisor:** apenas a proteção contra senhas vazadas, que exige o plano Pro.
- **Contas:** 2 superadministradoras ativas. O login do responsável foi registrado às 13h06; a segunda ainda não entrou.

### Integridade dos dados

| | Esperado | Produção |
|---|---|---|
| Profissionais / estabelecimentos | 150 / 68 | 150 / 68 |
| Matérias / podcasts / revistas | 11 / 27 / 11 | 11 / 27 / 11 |
| Mídia: registros / objetos | 96 / 96 | 96 / 96 |
| Destaques editoriais / comercial | 22 / Drogaria Americana | 22 / Drogaria Americana |
| Publicados | 0 | **0** |
| Planos comerciais | 0 | 0 |
| Auditoria | preservada | 261 linhas |

### SEO (produção comparada à linha de base anterior às etapas 10 e 11)

- Sitemap: **252 URLs idênticas**.
- Das 251 páginas comparadas, **0** mudaram de título, canonical, description ou JSON-LD.
- Canonical diferente da própria URL: **0**.

### Senha do PostgreSQL redefinida: nenhuma integração afetada

Nenhum componente usa a senha do banco:
- **Repositório:** nenhuma string de conexão.
- **Vercel:** só a publishable.
- **Workflows:** só os segredos de assinatura do Android.
- **Edge Function `admin-invite`:** usa as chaves injetadas pelo Supabase. Testada nesta data, responde 401 a quem não tem sessão.

A conexão `guia-saude-backup` (Codex) será a primeira a usar a senha nova.

## 3. Revisão do trabalho do Codex e do ChatGPT

| # | Achado | Gravidade | Situação |
|---|---|---|---|
| 1 | `lib/supabase/config.ts` na `main` tem a **chave anônima legada no código** como valor padrão. Builds locais e dos apps a embutiriam | Média | Corrigido no PR #171 |
| 2 | `tests/e2e/admin-e2e.mjs` usa `sb_publishable_uQDT…`, que **não está mais registrada**. O E2E falharia | Média | Corrigido no PR #171 |
| 3 | Os workflows dos apps não recebem a chave pública | Média | Corrigido no PR #171. Falta cadastrar a variável no GitHub |
| 4 | Falhas de produção #169/#170: o `buildCommand` começava com `test "$VERCEL_ENV" = preview && …`, que falha em produção | Alta (já resolvida) | Corrigido em `f423b72`, com teste de proteção |
| 5 | A migration `20261130101000` não dá à equipe permissão para ler ou editar posições e datas: só o dono do banco grava | Funcional | Pendente: acrescentar políticas `rbac_manage` antes de aplicar, se a edição pelo painel for desejada |
| 6 | **Histórico de migrations divergente:** os arquivos do Git têm versões diferentes das registradas no banco (ex.: `public_layer` é `20261130100000` no Git e `20261129123819` no banco). A migration inicial `20261127155728` e as três de snapshot que vieram logo depois **não estão no Git**. A recuperação das 30 históricas feita pelo Codex não está na `main` | Alta para reconstruções | Pendente: versionar as migrations recuperadas e alinhar o histórico (`supabase migration repair`) antes de usar a CLI contra produção |
| 7 | A etapa 11 também alterou estilos do **portal público** (início, busca, filtros, foco visível), não só do painel | Informativo | Sem regressão de SEO; revisão visual fica com o responsável |
| 8 | Divergências de dados que precisam ser corrigidas antes de trocar a fonte, com aprovação: imagem de 18 podcasts no banco (foto do convidado em vez da capa do episódio); `aliases` e `website` ausentes da projeção em 1 registro cada; ordem dos profissionais sem campo no banco; `lastVerifiedAt` exibido no site mas fora da lista pública (o Codex resolveu com `organization_public_update_dates`) | Média | Pendente (10.5) |

Não foram encontrados conflitos de código entre os trabalhos depois da integração. A camada de snapshot do Claude, que duplicava a sombra do Codex, foi descartada; prevalece o mecanismo do Codex.

## 4. Pendências para encerrar a etapa 10

1. Fazer o merge do PR #171, depois de cadastrar `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` em *GitHub → Settings → Secrets and variables → Actions → Variables*.
2. **Backup real do banco e restauração isolada** (Codex), mais a cópia do Storage já validada. Pré-requisito de qualquer publicação.
3. Versionar as migrations históricas recuperadas e alinhar o histórico (achado 6).
4. Decidir as políticas de edição da migration `20261130101000` (achado 5) e aprovar sua aplicação.
5. Aprovar as correções de dados do achado 8.
6. Autorizar a publicação de conciliação, com build e preview conferidos contra o manifesto.
7. Primeiro acesso da segunda superadministradora.
8. Antes da operação comercial: plano Pro da Vercel (os Termos restringem o Hobby a uso não comercial).

## 5. Rollback e retirada emergencial

Ver `retirada-emergencial-e-rollback.md`.

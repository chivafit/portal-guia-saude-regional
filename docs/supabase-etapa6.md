# Etapa 6 — Migração de dados para o Supabase

Projeto: `guia-saude` (`mzhoocsabzcfrcyuhjoa`, São Paulo). Cidade: Piumhi-MG.
Data: 2026-11-28. Nenhum registro foi publicado (`published = false` em tudo,
exceto a cidade, que já estava publicada). O portal em produção continua lendo
os dados estáticos do repositório; nada no app foi alterado.

## Contagens

| Tabela | Antes | Depois |
|---|---|---|
| cities | 1 | 1 |
| specialties | 66 | 66 |
| professionals | 150 | 150 (22 com destaque editorial) |
| professional_specialties | 150 | 150 |
| organizations | 0 | **68** |
| articles | 11 | 11 (capas preenchidas) |
| podcasts | 27 | 27 |
| magazines | 11 | 11 |
| insurance_plans, pharmacy_shifts, health_events, advertisers, inclusion_requests | 0 | 0 |

Estabelecimentos por categoria: serviços públicos 17, farmácias 15, clínicas 11,
academias 6, fisioterapia/reabilitação 6, odontologia 5, hospitais 3,
laboratórios 3, pilates 1, óticas 1.

## Fonte canônica e importação

- `organizations` → `publishedOrganizations()` (`lib/public-directory.ts`): os
  mesmos 68 cadastros que o portal exibe hoje, na mesma ordem.
- `scripts/supabase/export-organizations.ts` gera `out/supabase/*.json`
  (fora do git). O registro completo vai em `organizations.public_record` (JSONB);
  os campos de busca/listagem viram colunas.
- `etl.import_organizations(jsonb)` faz upsert por `slug`, **nunca altera
  `published`**, e pode ser reexecutada sem duplicar (validado: 2ª execução
  atualizou as mesmas 68 linhas). Schema `etl` sem acesso para `anon`/`authenticated`.
- Telefone só é gravado com 8+ dígitos (18 cadastros sem telefone na fonte
  ficam `null`, sem inventar contato).

## Destaques

| Tipo | Registro | Origem no código |
|---|---|---|
| Comercial | Drogaria Americana (`drogaria-americana-piumhi`): logo `/brands/drogaria-americana.svg`, `display_order` 150, `portal_position` 26, prioridade na busca | `isFeaturedOrganization()` em `lib/search.ts` |
| Editorial | 22 profissionais de "Profissionais em destaque" | `featuredProfessionalSlugs` em `lib/featured-professionals.ts` |

`featured_kind` separa `editorial` de `commercial` (constraint garante
coerência com `featured`). Nenhum contrato, plano ou valor foi inventado:
`advertisers` continua vazio e `relationship` = `organic` (como no código).

## Migrations (versionadas em `supabase/migrations/`)

1. `20261128190000_organizations_public_fields_and_highlights`: colunas públicas,
   `public_record`, `featured_kind`, constraints e índices.
2. `20261128191000_etl_import_organizations`: função de upsert idempotente.
3. `20261128192000_professionals_editorial_highlights`: 22 destaques editoriais + comercial.
4. `20261128193000_etapa6_audit_fixes`: correções da auditoria (abaixo).

## Auditoria

| Item | Resultado |
|---|---|
| Contagens vs. repositório | ✅ iguais |
| Slugs de profissionais vs. `/app-data/profiles.json` (produção) | ✅ 150/150 idênticos (md5) |
| Podcasts (slug + URL) vs. `/app-data/podcasts.json` | ✅ 27/27 idênticos (md5); todas as URLs do YouTube |
| FKs órfãs / profissionais sem especialidade / duplicidades | ✅ 0 |
| Slugs fora do padrão | ✅ 0 |
| Perfis demonstrativos/fictícios | ✅ nenhum (2 falsos positivos: "Teste ergométrico", "testes funcionais") |
| JSONB (`public_profile`, `public_episode`, `public_article`, `public_edition`, `public_record`) | ✅ preenchidos e coerentes com o slug |
| Imagens referenciadas | ✅ logos, capas, fotos (54) e imagens de matérias existem em `public/` |
| RLS | ✅ ativo nas 15 tabelas; anon só tem SELECT; anon vê 0 linhas hoje |
| Security Advisor | ✅ 0 alertas |
| Performance Advisor | ✅ resolvidos: 15 `auth_rls_initplan`, 5 FKs sem índice |

### Correções aplicadas
- Capas das 11 matérias (`cover_url` vazio → `/materias/{slug}.jpg`, igual a `articleImage()`).
- Leitura pública das tabelas de junção (`professional_specialties`,
  `professional_insurance`, `organization_insurance`) só quando os dois lados
  estiverem publicados. Sem isso, os perfis publicados não mostrariam especialidade.
- Políticas `admin_manage` com `(select auth.jwt())` (mesma regra, via `ALTER POLICY`).
- 5 índices em FKs.

## Pendências reais (não resolvidas por decisão de segurança)
1. **PDFs da revista**: `pdfUrl` de 5 edições (2021–2025) em `lib/data.ts`
   aponta para arquivos que não existem em `public/revista/` e dão 404 também em
   produção. O portal usa o flipbook (`flipbook.dir`), então nada quebra na tela,
   mas os links de PDF são inválidos. Decidir: subir os PDFs ou remover `pdfUrl`.
2. **14ª edição** sem capa e sem mídia (em produção, lançamento em 07/11/2026).
3. **Privacidade**: `poupa-minas-piumhi` tem como alias o nome de uma pessoa física
   (provável razão social, já pública no portal). Revisão editorial recomendada
   antes de publicar.
4. **Advisor `multiple_permissive_policies`** (WARN): exige separar `admin_manage`
   em políticas por comando (DROP/CREATE). Não foi feito para não ter alteração
   destrutiva; impacto nulo com o volume atual.
5. **Publicação** (`published = true`) e troca do portal para ler do Supabase
   ficam para a etapa 7.

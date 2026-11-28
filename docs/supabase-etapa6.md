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
- `scripts/supabase/export-organizations.ts` gera, em `out/supabase/` (fora do git):
  - `organizations.json`: visão por coluna, para conferência;
  - `organizations-etl-payload.json` e `organizations-etl-{0..3}.json|.sql`: o
    payload no formato exato de `etl.import_organizations`
    (`{p, ck, cl, nb, pos, f, fk}`), em lotes de 17. Cada `.sql` pode ser
    executado direto no SQL Editor.
  O registro completo vai em `organizations.public_record` (JSONB); os campos
  de busca/listagem viram colunas.
- Reprodução: `node --import tsx scripts/supabase/export-organizations.ts` e
  depois executar os 4 arquivos `organizations-etl-*.sql`. Validado: o payload
  gerado tem a mesma impressão digital (md5) dos 68 registros no banco, e um lote
  reexecutado em transação importou 17 linhas sem alterar o total.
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

## Pendências e decisões aplicadas

Migration `20261128194000_etapa6_pending_decisions` + ajuste em `lib/data.ts`:

1. **PDFs da revista (404)**: removidos os `pdfUrl` das edições 9ª a 13ª
   (2021–2025) no código e no banco (`media_url` e `public_edition.pdfUrl`).
   Os 10 flipbooks foram mantidos; nenhum arquivo foi excluído. A contagem de
   "edições digitalizadas" em `/anuncie` não muda (todas têm flipbook).
2. **14ª edição**: preservada sem capa e sem PDF até os materiais existirem.
3. **Privacidade (Poupa Minas)**: removido o nome de pessoa física dos apelidos
   de busca no código e no banco (coluna `aliases` e `public_record`). Ficaram
   apenas as razões sociais da empresa. Busca confirmada: o nome não aparece mais
   em nenhuma tabela nem no repositório.
4. **Advisor `multiple_permissive_policies`** (WARN, desempenho): mantido. Não é
   risco de segurança: uma política só libera leitura de registros publicados e a
   outra só vale para administradores. Corrigir exigiria DROP/CREATE de políticas.
5. **Publicação** (`published = true`) e troca do portal para ler do Supabase
   ficam para a etapa 7.

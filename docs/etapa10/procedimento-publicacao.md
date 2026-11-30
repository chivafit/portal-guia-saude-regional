# Procedimento definitivo de publicação dos registros

Versão de 2026-11-29, **para autorização**. Nada aqui foi executado em produção.

Este documento trata de **marcar como publicados** os 333 registros do manifesto integral do Codex, que hoje estão no banco como rascunho. O roteiro de `10.5-consolidacao-e-ativacao.md` (Codex) trata de outra coisa: **gerar o site a partir do banco**, com aprovação própria.

## Conciliação dos 333 registros (somente leitura, 2026-11-29)

| Tipo | Banco | Manifesto público (`catalogo-publico-inicial.json`) | Conteúdo comparado ao site | Estado |
|---|---|---|---|---|
| Revistas | 11 | 11 | 10 campos, 0 divergências | 11 rascunhos |
| Matérias | 11 | 11 | 12 campos, 0 divergências | 11 rascunhos |
| Podcasts | 27 | 27 | 12 campos, 0 divergências | 27 rascunhos |
| Estabelecimentos | 68 | 68 | 19 campos, 0 divergências | 68 rascunhos |
| Especialidades | 66 | — (derivadas dos perfis) | nome de cada uma e os 150 vínculos com profissionais idênticos ao site | 66 rascunhos, todas com vínculo |
| Profissionais | 150 | 150 | 25 campos, 0 divergências | 150 rascunhos |
| **Total** | **333** | | | **333 rascunhos, 0 arquivados** |

Como foi feito:
- Os campos foram comparados por hash do campo, com o mesmo formato de texto do `jsonb`, contra o que o portal publica hoje: `/app-data`, `lib/data` e `publishedOrganizations()`.
- Os vínculos foram comparados pela lista `profissional → especialidade`.

**Impressão digital dos 333 pares (tabela, id, slug)**, ordenados por tabela e slug, uma linha por registro (`tabela\tid\tslug`, separadas por `\n`):
- SHA-256: `287478cf622801af00acaec5bc24fca8f0a2fdf51ac47aee18cbc1428bd765a8`
- MD5: `36238fb522f0797d6b060992e688ffb2`

O manifesto original de 333 do Codex no pacote privado foi conferido com este formato e produziu o SHA-256 esperado. Uma leitura independente do Supabase confirmou os mesmos 333 rascunhos. Revalide ambos antes da janela.

## Condições para executar

Todas obrigatórias, nesta ordem:

1. **Alinhamento das migrations confirmado pelo Codex:**
   - ledger em `ledger-historico.tsv`;
   - `scripts/assemble-etapa10-migrations.py DIRETORIO_SQL_PRIVADO DESTINO_NOVO --through 20261130104000` monta somente as 30 históricas e as quatro desta janela;
   - o histórico remoto continua sendo a referência.
2. **Backup atualizado no dia da janela**, com checksum registrado, além da cópia já validada dos 96 objetos do Storage.
3. **Impressão digital dos 333** confirmada pelo Codex.
4. **Autorização escrita** do responsável para esta sequência.

## Sequência de execução

Cada passo só começa se o anterior terminou sem desvio. Todos rodam como dono do banco: `apply_migration` para as migrations e `execute_sql` em transação para as publicações.

| # | Passo | O que faz | Conferência antes do `commit` |
|---|---|---|---|
| 0 | Leitura | Recalcula a impressão digital e o hash por campo | Iguais aos desta conciliação; senão, **para** |
| 1 | `20261130101000_public_editorial_metadata` (Codex) | Posições das matérias e datas públicas dos estabelecimentos | O teste da migration repetido em leitura: 11 posições e 9 datas |
| 2 | `20261130102000_editorial_metadata_staff` | Edição desses metadados pela equipe, com permissões e auditoria | 8 políticas e 2 gatilhos de auditoria criados |
| 3 | `20261130103000_scope_public_json_sync` (Codex) | Mudança de status deixa de reescrever a projeção pública | 5 gatilhos recriados com a lista de colunas |
| 4 | `20261130104000_catalog_corrections` | Correções 1 a 4 aprovadas | A migration confere sozinha 18 + 1 + 1 + 150 linhas e aborta se divergir |
| 5 | Reconferência | Hash por campo depois das correções | Só mudaram: `coverUrl` em 18 podcasts e `aliases` em 1 profissional |
| 6–11 | Publicação em 6 lotes | Ver abaixo | Ver abaixo |
| 12 | Verificação final | Ver abaixo | — |

O passo 3 vem **antes** da publicação. Sem ele:
- publicar reescreveria `public_episode.imageUrl` a partir de `cover_url`;
- o episódio sem imagem (`neurologia-marcio-jr`) passaria de ausente para `""`.

Com o passo 3, a publicação não altera nenhum dado público. O teste `npm run test:catalog-corrections` comprova isso com os 150 perfis e os 27 episódios reais. Por isso não há mais exceção prevista nos lotes.

### Lotes de publicação

| Lote | Tipo | Quantidade | Motivo da ordem |
|---|---|---|---|
| 6 | Revistas | 11 | Menor risco, sem dados pessoais |
| 7 | Matérias | 11 | Referenciam profissionais e episódios por slug |
| 8 | Podcasts | 27 | Já com a capa da correção 1 |
| 9 | Estabelecimentos | 68 | 9 com data pública; os outros 59 continuam sem data |
| 10 | Especialidades | 66 | Vêm antes dos profissionais: o vínculo só aparece ao público quando os dois lados estão publicados |
| 11 | Profissionais | 150 | Maior volume, com dados de contato. Já com a ordem e o apelido |

A entrada de cada lote é a lista de pares **(id, slug)** do manifesto. O lote compara por par, não só por slug.

```sql
begin;
-- a) Fotografia: só os pares do manifesto, em rascunho e não arquivados.
create temp table antes on commit drop as
  select t.id, t.slug, md5(t.public_data::text) as h          -- especialidades: md5 de (slug, name, category, synonyms, icon)
  from public.magazines t
  join (values ('<id>'::uuid, '<slug>') /* … pares do manifesto … */) m(id, slug) using (id, slug)
  where t.editorial_status = 'draft' and t.archived_at is null;
-- A contagem deve ser exatamente a do manifesto (11 neste exemplo). Se não for: rollback.
select count(*) from antes;

-- b) Publicação pelo fluxo editorial (gatilhos acertam published, archived_at e auditoria).
update public.magazines set editorial_status = 'published' where id in (select id from antes);

-- c) Conferências: todas devem dar 0.
select count(*) from public.magazines t join antes a using (id) where md5(t.public_data::text) <> a.h;
select count(*) from public.magazines where published and id not in (select id from antes);
commit;   -- só com as conferências em 0; caso contrário: rollback;
```

Depois de cada lote, com a chave publishable e sem sessão:
- `public_<tipo>` devolve exatamente a quantidade do lote;
- `select=*` e as colunas internas continuam recusados (401/42501);
- 5 registros sorteados têm `data` idêntico ao JSON do site no mesmo slug.

### Verificação final (passo 12)

- **Contagem:** 333 publicados (11/11/27/68/66/150), 0 rascunhos visíveis ao anônimo, 150 vínculos profissional–especialidade visíveis e 96/96 mídias.
- **Auditoria:** uma linha `editorial_status` por registro publicado.
- **Security Advisor:** sem achados novos.
- **Site:** idêntico, porque a fonte continua estática:
  - sitemap com 252 URLs;
  - JS só com a publishable;
  - `lib/data/public-editorial-metadata.json` continua `null`.
- **Registro:** horário, responsável, checksum do backup e resultado de cada conferência.

## Reversão

- **Antes do `commit`** de qualquer passo: `rollback`. Nada muda.
- **Depois da publicação**, os lotes são desfeitos em ordem inversa, pelos mesmos pares, com `editorial_status = 'draft'`. Com o gatilho do passo 3 ativo, isso não reescreve a projeção. Os registros saem da API e o site estático não muda.
- **Migrations**, em ordem inversa, cada uma com seu script em `supabase/rollback/` (`20261130104000`, `20261130103000`, `20261130102000`, `20261130101000`).
- **Registro sensível:** despublicar e seguir `retirada-emergencial-e-rollback.md`, porque o site estático ainda o mostra.
- **Dados corrompidos:** restaurar o backup do dia em ambiente isolado, conferir e só então trazer as linhas afetadas. Nunca restaurar o banco inteiro por causa de um lote.

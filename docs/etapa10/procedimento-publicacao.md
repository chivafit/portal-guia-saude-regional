# Procedimento definitivo de publicação dos registros

Rascunho para aprovação, de 2026-11-29. **Nada aqui foi executado em produção.**

Complementa o roteiro de ativação dos metadados editoriais de `10.5-consolidacao-e-ativacao.md` (Codex), sem repeti-lo. Aquele roteiro trata de **gerar o site a partir do banco**. Este trata de **marcar como publicados** os 267 registros que hoje estão no banco com `published = false`.

## O que a publicação muda e o que não muda

| Superfície | Efeito ao publicar |
|---|---|
| Site e apps | **Nenhum** enquanto a fonte for estática e o snapshot estiver em `null`. As páginas continuam saindo de `lib/data`. |
| API pública (publishable, views `public_*`) | Passa a devolver os registros publicados, só com os campos da lista pública (`public_data`). São os mesmos dados que o site já mostra. |
| Painel | Os registros aparecem como "Publicado". A partir daí, despublicar no painel tira o registro da API, mas não do site estático. |

Publicar é portanto reversível e não afeta o SEO. A troca da fonte é um passo separado, com aprovação própria.

## Condições para executar

Todas obrigatórias:

1. **Backup:** backup real e restauração isolada concluídos pelo Codex (647 verificações e 96 objetos conferidos).
2. **Homologação final** do Codex sobre a cópia real: Auth, PostgREST, RBAC, e as migrations `20261130101000` e `20261130102000` aplicadas e revertidas na cópia.
3. **Histórico de migrations** alinhado: as versões do Git batem com as do banco.
4. **Correções cadastrais** aprovadas em 2026-11-29 e aplicadas antes (`20261130103000`).
5. **Backup de véspera:** um backup lógico novo, feito no mesmo dia da janela, com checksum registrado.
6. **Autorização escrita** do responsável, citando este documento e o lote.

## Lote e ordem

Um tipo por transação, nesta ordem:

| Ordem | Tipo | Quantidade | Motivo da ordem |
|---|---|---|---|
| 1 | Revistas | 11 | Menor risco, sem dados pessoais |
| 2 | Matérias | 11 | Referenciam profissionais e estabelecimentos por slug |
| 3 | Podcasts | 27 | Depende da correção 1 (imagens) |
| 4 | Estabelecimentos | 68 | Datas públicas: só os 9 com valor; os outros 59 continuam sem data |
| 5 | Profissionais | 150 | Maior volume e dados de contato. Depende das correções 2 a 4 |

A lista exata de slugs é a do manifesto `catalogo-publico-inicial.json` (Codex). Não se publica nada fora dele, nem registros de QA, nem rascunhos criados depois.

## Execução de cada lote

O passo crítico é o efeito colateral dos gatilhos. A atualização de `published` dispara `authz.public_json_sync`, que **reescreve** partes de `public_profile` e `public_record` a partir das colunas (por exemplo, `summary` vem de `bio`). Se uma coluna divergir do JSON, o dado público muda **ao publicar**. Por isso cada lote compara o `public_data` antes e depois, dentro da mesma transação, e desfaz tudo se houver qualquer diferença.

**Exceção prevista no lote 3 (podcasts):** em `neurologia-marcio-jr`, o gatilho grava `imageUrl = ""` no lugar da chave ausente, porque o episódio não tem imagem. É a única diferença aceita. O lote confere as outras 26 linhas pelo hash e essa linha campo a campo.

Consulta de leitura em produção, feita em 2026-11-29: **0 divergências** entre colunas e JSON público nos 150 profissionais e nos 68 estabelecimentos. Hoje, portanto, o gatilho não alteraria nada. A conferência continua obrigatória, porque as correções cadastrais e as edições no painel podem mudar isso até a janela.

```sql
begin;
-- 1. Fotografia do que será publicado.
create temp table antes on commit drop as
  select id, slug, md5(public_data::text) as h from public.magazines
  where slug = any (:'slugs'::text[]) and not published and archived_at is null;
-- A contagem deve ser exatamente a do manifesto (ex.: 11); se não for, rollback.
select count(*) from antes;

-- 2. Publicação pelo fluxo editorial (o gatilho acerta published, archived_at e auditoria).
update public.magazines set editorial_status = 'published'
  where id in (select id from antes);

-- 3. Conferências antes do commit. Todas devem dar 0.
select count(*) from public.magazines m join antes a using (id)
  where md5(m.public_data::text) <> a.h;              -- dado público alterado pelo gatilho
select count(*) from public.magazines
  where published and slug <> all (:'slugs'::text[]); -- publicado fora do manifesto
-- 4. Somente com as conferências em 0:
commit;   -- caso contrário: rollback;
```

Execução:
- feita por superadministradora com sessão própria, ou pelo SQL Editor;
- a auditoria registra `<tabela>.update` com `editorial_status` antigo e novo para cada registro.

Depois de cada lote, sem a sessão de equipe, com a chave publishable:
- `public_<tipo>` devolve a mesma quantidade do manifesto;
- `select=*` e as colunas internas continuam recusados (401/42501);
- uma amostra de 5 registros tem `public_data` idêntico ao JSON do site estático no mesmo slug.

## Depois do último lote

- **Integridade:** 150/68/11/27/11 publicados, 0 rascunhos visíveis ao anônimo e 96/96 mídias.
- **Segurança:** Security Advisor sem achados novos e auditoria com uma linha por registro publicado.
- **Site:** o portal segue idêntico (fonte estática). Uma conferência rápida basta: sitemap com 252 URLs e o JS só com a publishable.
- **Registro:** horário, responsável, checksum do backup de véspera e resultado de cada conferência, neste documento ou no relatório.

## Reversão

- **Um lote inteiro:** `update … set editorial_status = 'approved' where slug = any (:'slugs')`, que tira o registro da API e preserva os dados. O site estático não muda.
- **Registro sensível:** além de despublicar, siga `retirada-emergencial-e-rollback.md`, porque o site estático ainda mostra o registro.
- **Dados corrompidos:** restaure o backup de véspera em ambiente isolado, confira e só então traga as linhas afetadas. Nunca restaure o banco inteiro por causa de um lote.

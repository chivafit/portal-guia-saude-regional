# Metas comerciais persistentes

Migration: 20261204100000_commercial_goals.sql. Ela cria metas mensais coletivas e individuais com escopo, responsável, indicador, valor inteiro em centavos, datas, prevenção de duplicidade e auditoria. Os seeds de MRR coletivo para janeiro, fevereiro e março de 2027 usam ON CONFLICT DO NOTHING e não substituem edição posterior. Nenhuma meta individual é inserida.

## Acesso e auditoria

A leitura e a gravação exigem authz.has_permission('commercial.manage') via RLS. O grant de escrita limita as colunas editáveis. A autoria é carimbada no gatilho antes de salvar a meta. O histórico só permite leitura à equipe autorizada; cada evento é inserido por um gatilho AFTER INSERT OR UPDATE com SECURITY DEFINER e search_path vazio. Essa ordem garante que o registro da meta exista antes do evento de auditoria que o referencia. A API não concede insert, update ou delete no histórico.

## Indicadores

- MRR é o valor mensal dos contratos ativos na consulta. Contratos anuais são divididos por 12.
- ARR é MRR vezes 12.
- Receita recebida soma pagamentos com estado pago por paid_at no mês corrente.
- Inadimplência soma pagamentos pendentes vencidos na data corrente.
- O funil é potencial e não compõe receita.
- A interface não extrapola o resumo atual para períodos passados. O MRR e ARR apresentados são fotografia da consulta, não fechamento histórico do mês.
- Receita de renovação e metas de renovação não mostram realizado até existir apuração por competência validada. Estornos e cancelamentos também não são reclassificados por esse painel.

O banco oficial não foi alterado. Antes de qualquer aplicação remota, a migration precisa passar ensaio isolado de RLS, grants, concorrência e auditoria; o teste funcional da migration requer Postgres/Supabase isolado.

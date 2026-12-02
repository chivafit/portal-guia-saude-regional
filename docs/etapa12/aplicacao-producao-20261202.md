# Aplicação comercial em produção — 02/12/2026

Projeto guia-saude. Aplicação autorizada via Supabase, com sucesso. Ledger: `20261202113800_crm_directory_commercial_consolidated`, uma declaração registrada, SHA-256 `f58be4e6ac3214913943e7c48ec66159321aa99434ce76d93991f8bc2ba4cc19`.

## Correspondência

A declaração foi construída concatenando, em ordem, os quatro arquivos da main, removendo somente os delimitadores externos begin/commit:

- `20261201140000_crm_directory_prospects.sql`
- `20261201141000_crm_prospect_qualification.sql`
- `20261201142000_crm_operations.sql`
- `20261201202145_crm_directory_review_fixes.sql`

Não reaplicar os quatro arquivos ao banco oficial. A correspondência precisa ser incorporada à cadeia canônica após comparação exata do SQL e replay isolado; este documento não altera o ledger nem a cadeia executável. As 23 versões legadas e quatro divergências históricas anteriores permanecem em análise.

## Verificações posteriores

50 oportunidades antes e depois; zero contratos, pagamentos e reservas Fundadores antes e depois. Tabela de qualificação existente, zero registros, RLS ativo, SELECT anônimo negado. Sete RPCs comerciais existentes, EXECUTE anônimo negado e authenticated concedido. Estas verificações são de catálogo e contagem, não teste funcional autenticado.

## Gate

Não executar db push indiscriminado. Não publicar frontend nem cobrar. Backup integral restaurável, segurança independente, jornada Stripe e teste autenticado permanecem pendentes. NO-GO para lançamento comercial.

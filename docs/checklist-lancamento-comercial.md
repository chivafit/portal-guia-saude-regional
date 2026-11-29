# Checklist de liberação comercial

Linha de base conferida em 29/11/2026: main `2f207e40c`. O PR #186 incorporou a ponta `099ade05d` de `chatgpt/crm-consolidado`. O PR #185 acrescentou as correções editoriais do Claude. A sombra e a paridade do Codex estão no PR #182.

## Resultado da verificação

- [x] Build local com site público aplicado: 27 testes de Auth/admin e 26 do export passaram. O build foi executado sem a chave pública do Supabase e o login ficou fora do teste.
- [x] Testes de edição editorial e de correções cadastrais passaram em Postgres embarcado após gerar o export.
- [x] `node scripts/test-crm-schema.mjs`: RLS básica com permissão simulada, vínculo contrato/anunciante, carimbo de edição, exclusão da referência de autoria, imutabilidade da proposta e duplicidade de aceite.
- [x] Produção Supabase: 30 migrations registradas, camada pública aplicada, tabelas comerciais de planos, contratos e pagamentos com RLS. As tabelas CRM ainda não existem.
- [x] Vercel: último deploy READY de produção listado em `73ec52267`, merge do PR #179. O status do PR #186 registrou limite de deploy. O build local comprova o export da main, em ambiente isolado.

## Antes da liberação

- [ ] Conciliar a cadeia histórica na cópia isolada. Os arquivos de correções cadastrais e de escopo dos gatilhos compartilham a versão `20261130103000`. O PR #187 do Claude propõe a renumeração da correção cadastral para `20261130104000`. Após integração, repetir a homologação da sequência integral.
- [ ] Homologar o CRM com os papéis reais do Supabase, Auth e PostgREST, incluindo acesso anônimo, conta sem papel, editor, comercial e superadmin. Verificar também paginação, datas e os erros apresentados pela interface.
- [ ] Completar auditoria, estratégia de retenção e anonimização, migration versionada e reversão com preservação dos dados. Exercitar em uma restauração.
- [ ] Validar oportunidade, revisão arquivada, aceite, geração de contrato em rascunho e pagamento manual, mantendo catálogo e condições aprovados. Testar o limite de 30 vagas Fundadores sob concorrência.
- [ ] Validar dashboard e portal em desktop e mobile, incluindo navegação por teclado, foco, contraste, busca, filtros, perfis, revistas, podcasts e Anuncie. Revisar o HTML efetivamente exportado de Anuncie.
- [ ] Confirmar hospedagem comercial, recuperação de acesso da equipe, backup atualizado, plano de reversão e janela de ativação com autorização específica para produção.

## Rodada do CRM isolado

- [x] A base já incorpora a correção da versão duplicada pelos PRs #189–190. A cadeia operacional histórica permanece dependente do pacote privado e da autorização da janela.
- [x] CRM testado com GoTrue, PostgREST e os cinco perfis reais no Docker. Proposta, aceite, rascunho idempotente, pagamento manual, limite de 30 Fundadores e pausa reversível ensaiados.
- [x] Revisão do export real de Anuncie por teclado e inspeção em desktop e mobile. A evidência é parcial para o conjunto do portal.
- [ ] Definir política de retenção e anonimização aprovada e decidir a regra operacional de reaproveitamento de vagas Fundadores.
- [ ] Concluir a homologação visual e de fluxos no navegador em todas as superfícies previstas. Revisar PRs, hospedagem comercial, uso com a equipe e autorizações específicas da janela.

# Guia Saúde — Plano de lançamento comercial

Referência de 29/11/2026. Estados devem ser atualizados com evidência, distinguindo código integrado, teste isolado e produção.

| Frente | Responsável proposto | Entrega | Estado |
|---|---|---|---|
| 10 | Codex | Paridade integral 302 HTML / 252 URLs | Homologada em sombra, PR 182 integrado |
| 10 | Codex + Claude | Alinhar migrations, correções editoriais, 333 transições e ativação | Pendente de autorização e execução |
| 12 | ChatGPT + Claude | Integridade CRM | SQL proposto integrado no PR 181, teste pendente |
| 12 | ChatGPT + Claude | Auditoria, retenção LGPD, anonimização, migration e rollback | Pendente |
| 12 | ChatGPT | Recuperar propostas e aceites, contratos, limite concorrente de 30 Fundadores, integração financeira | Pendente |
| 11 | ChatGPT | CRM visual | PR 180 integrado, homologação pendente |
| 11 | ChatGPT | Dashboard, homepage, diretório, perfis, editorial, Anuncie, mobile | Refinamento pendente |
| Operação | Iara e Renata | Hospedagem comercial, segurança administrativa, homologação | Pendente |

## Portões de liberação

1. Integração: backup íntegro, cadeia alinhada, manifesto aprovado, sombra integral equivalente, rollback ensaiado, autorização explícita antes de escrita remota. Verificar produção após ativação.
2. CRM: testes isolados de integridade, RBAC, RLS, auditoria sem exposição indevida de dados pessoais, política de retenção, rollback. Tabelas ainda ausentes na última consulta. Não exibir funil indisponível como funcionalidade pronta.
3. Comercial: fluxo oportunidade → proposta versionada → aceite administrativo → contrato em rascunho → pagamento manual; sem cobrança ou ativação automática. Limite Fundadores no banco, preços aprovados, sem inventar termos contratuais.
4. Design: validar desktop e mobile, acessibilidade, build e ausência de regressões. Mudanças públicas separadas da homologação da fonte.
5. Lançamento: hospedagem compatível com uso comercial, segurança de contas e recuperação de acesso, testes com equipe, aprovação final. Gateway, área de anunciantes, analytics, apps e expansão ficam para depois.

## Coordenação

Não alterar produção sem autorização. Não misturar migrations da etapa 10 com CRM. Cada PR deve registrar testes executados, pendências e rollback. Merge não comprova deploy nem aplicação de migration. Não considerar estimativas de prazo compromissos.

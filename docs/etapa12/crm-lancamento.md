# CRM — Homologação de lançamento

## Base e integração

A revisão parte da main e826715, que já inclui os PRs #186 (histórico paginado e propostas), #188 (autoria e testes embarcados) e #189–190 (eliminação da versão editorial duplicada). O PR #191 ficou redundante e foi encerrado. Em produção, a consulta retornou 30 migrations e nenhuma tabela CRM. A Vercel listava 73ec522 como último READY de produção na consulta inicial. A execução descrita aqui ocorreu em uma cópia Docker sem rede e com contas sintéticas.

## Sequência e reversão

Use a cadeia histórica privada validada e aplique as pendências da Etapa 10 separadamente. Para o CRM, revise e aplique em ordem `20261130110000_crm_schema.sql` e `20261130111000_crm_draft_and_founders.sql`. A primeira formaliza a proposta e preserva o vínculo composto, o carimbo e as regras RLS. A segunda liga uma revisão aceita ao contrato, registra auditoria mínima e controla as vagas.

A pausa em `supabase/rollback/20261130111000_crm_pause.sql` aplica RLS restritiva às tabelas do CRM e revoga a execução do rascunho, da prospecção, da reconciliação, da qualificação e do resumo Fundadores quando essas RPCs estiverem instaladas. As oportunidades, propostas, aceites, contratos, pagamentos e vagas emitidas são preservados. Volte ao app anterior antes da pausa. Para retomar após autorização, remova as políticas `crm_paused` das tabelas em que a pausa as instalou e restaure os grants das migrations aplicadas. Reexecute o teste de permissões antes de reabrir o CRM.

## Evidência isolada

- GoTrue em 9997 e PostgREST em 3003 no loopback do Docker. Execute `node scripts/test-crm-supabase.mjs --prepare` nesse namespace, carregue os papéis sintéticos do arquivo gerado com o administrador local, e execute o script novamente. O script rejeita o uso de endpoints remotos por construção. Preserve o diretório de teste com permissão privada e mantenha o token de serviço fora do repositório.
- O script foi executado com anônimo, conta sem papel, editor, comercial e superadmin. Conferiu RLS, falsificação de autoria, FK de anunciante, versão imutável, duplicidade de aceite, concorrência do rascunho, pagamento manual e auditoria sem textos de contato ou aceite.
- Foram 31 solicitações concorrentes para anunciantes distintos, com 30 contratos Fundadores e uma recusa. A validação final exige R$ 69,90 mensais por 12 meses e a promoção Fundadores vinculada. Cada anunciante ocupa uma vaga. A reserva fica registrada mesmo se o contrato for cancelado. Um critério diferente para contagem ou reaproveitamento exige decisão comercial.
- O rollback operacional foi ensaiado: leitura CRM e criação de rascunho ficaram bloqueadas e a oportunidade permaneceu no banco.

## Decisões de liberação

A auditoria guarda ator, ação e identificador do registro, sem copiar nota, nome do contato ou evidência de aceite. A exclusão da conta desvincula seu identificador do CRM. Isso não substitui uma política de retenção nem anonimiza os textos registrados. A aprovação deve especificar prazo por classe de registro, marco inicial da contagem, tratamento do titular, guarda contratual e financeira, exceções e responsável pelo atendimento. Nenhum prazo, descarte automático ou termo contratual foi criado nesta entrega.

O rascunho fica vinculado à proposta aceita, que conserva valor, benefícios e condições registrados. Criar o rascunho deixa a oportunidade disponível para revisão. A equipe escolhe o início, revisa o contrato e lança o pagamento no módulo existente, de forma manual.

### Navegador

No export local autenticado, o callback de sessão travou em “Verificando acesso”. O ajuste passou a consultar o papel após o retorno do callback. Depois da recompilação, o dashboard autenticado abriu, o funil exibiu agenda e histórico, a revisão com aceite mostrou os links de contrato e pagamento, e um pagamento sintético foi salvo pelo formulário financeiro com vencimento de teste. A geração simultânea do rascunho foi exercitada no PostgREST. No portal, foram inspecionadas as rotas de início, busca, diretório, perfil, revista, podcast e Anuncie. O teste funcional de busca retornou perfis de Oftalmologia. No HTML distribuído de Anuncie, Tab focou o atalho visível e Enter transferiu foco para o conteúdo. Foram usadas larguras de 1440 e 390 px, com capturas na sessão de homologação.

Resta um ensaio sistemático de contraste, teclado e estados de todos os destinos, incluindo os demais papéis pela interface. A validação de permissões por API cobre os cinco perfis. O refinamento visual desta rodada concentrou-se no painel e em Anuncie, usando a identidade existente do Guia Saúde.


## Prospecção do diretório

Depois das migrations comerciais e de `20261130171206`, aplique na ordem `20261201140000`, `20261201141000`, `20261201142000` e `20261201202145`. Use cópia isolada para executar `supabase/tests/crm_directory_review_test.sql` antes da janela.

O cadastro de rede pública é excluído pela classificação do estabelecimento. A vigência usa a data de São Paulo. A criação de oportunidade e as alterações contratuais são serializadas por cadastro de origem. Se a oportunidade já existir, a criação devolve o mesmo identificador.

Para reconciliar uma oportunidade manual, abra **Reconciliar**, confira nome, etapa, data e ID e selecione a oportunidade. A operação registra autoria e identificadores de vínculo. Contratos de outro cadastro são recusados. O rascunho criado a partir do aceite recebe o vínculo de origem e conserva as regras Fundadores já aprovadas.

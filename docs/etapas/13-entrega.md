# Etapa 13 — entrega

Implementa a área do profissional, do estabelecimento e do anunciante descrita em `13-15-especificacoes.md`.

## O que entra

| Tela | O que faz |
|---|---|
| `/painel/` | Cadastros vinculados, atalhos, **o que falta no perfil** (contato, registro, endereço, foto, resumo, serviços) e histórico de solicitações |
| `/painel/perfil/` | Pedido de alteração por campo: telefone, WhatsApp, endereço, horário, convênios, resumo, serviços e outras |
| `/painel/fotos/` | Envio de foto ou logotipo (JPG, PNG ou WebP, até 5 MB) para a pasta privada, com autorização de uso de imagem |
| `/painel/plano/` | Contrato, benefícios, "Condição Fundadores até dd/mm/aaaa", pagamentos com situação e comprovante de quitação para imprimir, pedido de renovação ou de mudança de plano |

Nada muda no guia sem a equipe:
- pedidos e fotos chegam em **Atendimento → Solicitações**;
- as fotos aparecem também em **Biblioteca de mídia → Envios para moderação**;
- renovação e mudança de plano entram no **funil** como oportunidade "(painel)", com retorno em 2 dias.

## Banco (`supabase/migrations/20261201100000_etapa13_area_titular.sql`)

- `my_contracts()`: contratos não rascunho do anunciante vinculado, ou do profissional e do estabelecimento do contrato.
- `my_payments()`: pagamentos dos contratos do anunciante vinculado, com o total estornado.
- `request_plan_change(anunciante, 'renewal' | 'upgrade', mensagem)`: cria uma oportunidade no funil, com no máximo uma em aberto por tipo, e registra auditoria. Não altera contrato, plano nem preço.

**Diferença em relação à especificação:** as views `my_contracts` e `my_payments` viraram funções. Uma view `security_invoker` exigiria abrir a leitura das tabelas comerciais ao titular, e isso exporia colunas internas (`notes`, `internal_notes`, `bank_reference_*`, `duplicate_*`). Com as funções, as tabelas continuam fechadas, e o titular recebe só as colunas que pode ver e só as linhas do próprio vínculo.

Não foram criadas tabelas nem políticas novas. As fotos usam o bucket `media-submissions` e as políticas que já existem. Os pedidos usam `profile_update_requests`, com o anexo em `attachments`.

## Testes

- `npm run test:etapa13`, em Postgres isolado. Confere que:
  - o anunciante A vê só o próprio contrato e os próprios pagamentos, sem colunas internas;
  - o anunciante B não vê nada de A;
  - o profissional do contrato vê o plano, mas não os pagamentos;
  - um vínculo revogado não vê nada;
  - o pedido vira oportunidade sem duplicar e sem alterar o contrato.
- `tests/auth/panel.test.ts`: campos do pedido, regras da foto, caminho privado, lista do que falta, datas e situação do pagamento.
- As 4 telas, com dados simulados, em 360 px e 1280 px: sem erros, sem rolagem lateral e sem violações do axe (WCAG 2.2 AA).

## Para ativar em produção

1. Merge do PR. O site passa a ter as telas novas.
2. Aplicar a migration, com autorização. Sem ela, "Meu plano" mostra a mensagem de erro, e as demais telas funcionam.
3. Convidar um profissional de teste pelo painel (**Configurações → Usuários**, com vínculo). Seguir o critério de aceite da especificação:
   - o profissional pede a troca de telefone e envia uma foto;
   - a equipe aprova as duas coisas;
   - o site mostra o novo dado na publicação seguinte.

## Fica para depois

- **Relatório de desempenho:** depende da etapa 14.
- **Convite por e-mail com SMTP próprio:** decisão pendente.
- **Texto do termo de uso de imagem:** precisa de revisão jurídica. O texto provisório está na tela de fotos.

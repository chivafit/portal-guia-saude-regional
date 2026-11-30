# Relatório consolidado — encerramento das etapas 10, 11 e 12 (frente Claude)

Data: 30/11/2026. Trabalho em paralelo com o Codex, no branch `claude/homologacao-encerramento-10-12`.

- **Base:** `main` em `4ea852c` (PR #206).
- **Produção servida:** `7e5b700` (`codex/transicao-painel-estavel`, publicado pela linha de comando), que ainda **não** inclui o redesign nem o financeiro consolidado.
- **Banco:** 39 migrations, incluindo as cinco comerciais (`110000`–`114000`). Nada foi alterado no banco de produção: só consultas de leitura.

**Classificação**
- **Impeditivo:** impede o uso seguro, a operação comercial ou a acessibilidade.
- **Não impeditivo:** melhoria que fica registrada e **não** bloqueia a publicação.

## 1. Resumo

| Área | Resultado | Impeditivos abertos |
|---|---|---|
| Visual (redesign na `main`) | Integrado e consistente no desktop e no celular | 1, **corrigido neste branch** (contraste da página da cidade) |
| Funcional e comercial | Fluxo completo existe e foi testado pelo Codex no Docker com 5 perfis | 1, **de configuração**: 0 planos e 0 promoções em produção |
| Editorial | Fluxos claros no painel | 1, **do Codex**: o site ainda não lê o banco (Central de Publicação) |
| Documentação | Manual operacional e checklist entregues | — |
| Etapas 13 a 15 | Especificações entregues | — |

<!-- SECAO-VARREDURA -->

## 3. Homologação funcional e comercial

O Codex já executou os testes com gravação de dados num Supabase isolado (GoTrue + PostgREST no Docker), com os perfis anônimo, sem papel, editor, comercial e superadmin (`docs/etapa12/crm-lancamento.md`). Eles cobriram:
- RLS;
- falsificação de autoria;
- versão imutável da proposta;
- duplicidade de aceite;
- concorrência do rascunho;
- 31 pedidos simultâneos para as 30 vagas de Fundadores;
- pagamento manual;
- auditoria.

**Não repeti esses testes.** Esta frente revisou a **operação pela Renata**, fluxo por fluxo, no código da `main`, e conferiu o banco de produção só com leitura.

| Módulo | Situação | Classificação |
|---|---|---|
| Cadastro de anunciantes | Formulário padrão; o funil exige o anunciante cadastrado antes do rascunho de contrato | Ok |
| CRM e funil | 6 etapas; indicadores do dia (retornos atrasados e de hoje); histórico paginado | Ok |
| Propostas | Revisão imutável, PDF pela impressão do navegador, aceite com evidência | Ok |
| Planos e benefícios | Catálogo aprovado como referência na tela de Planos. **Produção tem 0 planos cadastrados** | **Impeditivo de configuração**: cadastrar os 7 planos (manual, seção 0) |
| Oferta Fundadores | Limite de 30 imposto pelo banco; exige promoção "Parceiro fundador" ativa. **Produção tem 0 promoções** | **Impeditivo de configuração**: cadastrar a promoção (manual, seção 0) |
| Contratos e renovações | Rascunho a partir do aceite; "Renovar contrato"; aviso de revisão de benefícios ao encerrar | Ok |
| Pagamentos e estornos | Pagamento idempotente (não duplica ao repetir); estorno vinculado, parcial e cumulativo | Ok |
| Indicadores financeiros | MRR, ARR, recebido líquido, inadimplência, renovações, CSV | Ok |
| Página Anuncie | Preços iguais ao catálogo aprovado (conferido na auditoria e mantido) | Ok |

**Não impeditivos**, para o Codex avaliar depois do lançamento:
1. **Fundadores sem plano-base.** O rascunho de contrato procura um plano chamado "Fundadores", que não existe no catálogo (Fundadores é promoção do plano Destaque). O contrato fica sem `plan_id`, embora a promoção e o limite funcionem. Sugestão: usar o plano "Destaque" quando a proposta for Fundadores.
2. **Contrato mostrado como código.** No funil, o seletor "Contrato" mostra o identificador interno (UUID) em vez de um nome legível.
3. **Manual antigo com dados errados.** `docs/admin/manual-painel.md` ainda traz preços antigos (linha 138) e "os 20 primeiros" Fundadores (linha 124). O novo manual operacional prevalece. Não editei o arquivo porque o Codex o alterou hoje.

## 4. Homologação editorial

| Fluxo | Painel | Reflexo no site |
|---|---|---|
| Profissionais, estabelecimentos, especialidades | Claros: busca, filtros, situações, histórico, CSV | **Depende da Central de Publicação (Codex)**: a `main` ainda gera o site a partir do código (`lib/source/snapshot.json` vazio) |
| Revistas, podcasts, matérias | Claros, com pré-visualização e texto alternativo obrigatório | Idem |
| Fotografias | Envio com texto alternativo; biblioteca; moderação | Idem; o Codex corrigiu a foto pública no PR #201 |
| Destaques | Editorial e comercial separados | Idem |

A verificação "alterou no painel → aparece no site" fica para depois da entrega da Central de Publicação. É **impeditivo de encerramento da etapa 10**, sob responsabilidade do Codex. Assim que a Central estiver na `main`, os itens 3 e 4 do checklist do manual validam isso.

## 5. Correções feitas neste branch

| Problema | Classificação | Correção | Arquivos |
|---|---|---|---|
| Cartões de matéria e podcast da página da cidade com texto branco sobre fundo claro (1,06:1, ilegível). Causa: a regra "Sem degradês decorativos" removeu o fundo escuro e manteve o texto branco | **Impeditivo** (WCAG 1.4.3 e conteúdo invisível) | CSS próprio da página, no padrão plano do redesign (superfície clara, texto em tinta) | `app/cidades/[slug]/cidade-contraste.css` (novo) e uma linha em `app/cidades/[slug]/page.tsx` |

Não toquei em `globals.css` nem em `portal-canonical.css`, que o Codex alterou hoje.

## 6. Documentação entregue

- **`docs/operacao/manual-operacional.md`**, para Iara e Renata:
  - configuração inicial (planos e promoção);
  - administração do portal;
  - profissionais;
  - conteúdos;
  - venda, proposta, contrato;
  - pagamentos e renovações;
  - indicadores;
  - **checklist de homologação operacional**.
- **`docs/etapas/13-15-especificacoes.md`**: área do profissional e do anunciante (13), analytics sem cookies e sem serviço pago (14), apps integrados (15), com critérios de aceite e dependências.

## 7. O que falta para encerrar as etapas 10 a 12

| # | Item | Responsável | Impeditivo |
|---|---|---|---|
| 1 | Central de Publicação na `main`, com o site lendo o banco | Codex | Sim (etapa 10) |
| 2 | Revisar e mesclar este branch (correção da cidade) | Iara (autorização) | Sim (acessibilidade) |
| 3 | Promover a `main` consolidada (redesign e financeiro) para produção | Iara (autorização) e Codex | Sim |
| 4 | Cadastrar os 7 planos e a promoção Fundadores em produção | Renata ou Iara | Sim (operação comercial) |
| 5 | Executar o checklist do manual operacional | Iara e Renata | Sim |
| 6 | Não impeditivos da seção 3 | Codex | Não |

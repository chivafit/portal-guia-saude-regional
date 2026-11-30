# Relatório consolidado — encerramento das etapas 10, 11 e 12 (frente Claude)

Data: 30/11/2026. Trabalho em paralelo com o Codex, no branch `claude/homologacao-encerramento-10-12`.

- **Base de trabalho:** `main` em `4ea852c` (PR #206).
- **Referência de produção:** `690a82b`, deployment `dpl_g2vXcViKCgDCfisE263ES7kKUSen`, com o redesign e o frontend comercial publicados pelo Codex. Confirmado na API da Vercel: é o deployment associado a `www.guiasaude.app.br`.
- **Correção de contraste:** o `690a82b` ainda **não** a inclui.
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

## 2. Homologação visual: varredura reduzida

A varredura rodou sobre o export local da `main` com a correção da cidade (`APPLY_PUBLIC_SITE=1`), com o Chromium sem acesso à rede externa. Usei os scripts de `docs/auditoria/evidencias/`. São resultados automatizados de laboratório, não substituem teste manual com leitor de tela.

| Verificação | Resultado |
|---|---|
| 33 rotas-modelo × 9 larguras (320–1920), 297 carregamentos | **0** erros de console, **0** rolagem horizontal, **0** requisições com falha, todos com status 200 |
| 30 rotas do painel × 390 e 1440 (tela de acesso), 60 carregamentos | **0** erros, **0** rolagem horizontal, **0** violações no axe |
| axe-core 4.10 (WCAG 2.0, 2.1 e 2.2 A/AA), 33 rotas × 390 e 1440 | `/cidades/piumhi/`: **0** violações, eram 10 antes da correção |
| Elementos focáveis dentro de `aria-hidden` | **0** |
| Capturas no desktop e no celular (home, busca, perfil, cidade, acesso ao painel) | Redesign integrado e coerente; mesmo cabeçalho no portal e no acesso ao painel |

**Não impeditivos** (registrados, sem bloquear a publicação):
- **Contraste levemente abaixo do mínimo:**
  - 4,47:1 em `hos-section-title` e textos auxiliares;
  - 3,6:1 em rótulos `#6482e1` de matérias, podcast, revista e favoritos.

  O mínimo é 4,5:1. O texto é legível; o ajuste é de token.
- **Lista de contatos do perfil novo:** a lista de definição (`dl`) tem `div` intermediários, e o axe aponta `definition-list` e `dlitem`. O conteúdo é lido, mas a estrutura para leitor de tela não é a ideal.
- **Flipbook da revista:** `aria-label` num `div` sem `role`.
- **Pequenos ajustes já conhecidos:** alvos de toque abaixo de 24px (76 em 11 rotas, em 390px, sobretudo em `/empresas/`); texto de 11 a 11,5px em selos e em `/aplicativo/`; dois `h1` em `/` e `/buscar/` (versões desktop e celular no mesmo HTML).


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
| Planos e benefícios | Catálogo aprovado como referência na tela de Planos. **Produção tem 0 planos cadastrados** | **Impeditivo de configuração**: aplicar a configuração da seção 3.1 |
| Oferta Fundadores | Limite de 30 imposto pelo banco; exige promoção "Parceiro fundador" ativa. **Produção tem 0 promoções** | **Impeditivo de configuração**: incluída na seção 3.1 |
| Contratos e renovações | Rascunho a partir do aceite; "Renovar contrato"; aviso de revisão de benefícios ao encerrar | Ok |
| Pagamentos e estornos | Pagamento idempotente (não duplica ao repetir); estorno vinculado, parcial e cumulativo | Ok |
| Indicadores financeiros | MRR, ARR, recebido líquido, inadimplência, renovações, CSV | Ok |
| Página Anuncie | Preços iguais ao catálogo aprovado (conferido na auditoria e mantido) | Ok |

### 3.1 Configuração comercial proposta (prioritária)

**Entregue em PR separado, [PR #207](https://github.com/chivafit/portal-guia-saude-regional/pull/207)**, para revisão e aplicação coordenada pelo Codex. **Não aplicado.** Arquivos:
- `supabase/seeds/catalogo-comercial-aprovado.sql`
- `supabase/seeds/catalogo-comercial-aprovado.rollback.sql`
- teste: `node supabase/seeds/teste-catalogo-comercial.mjs`

**O que grava**

| Plano | Público | Mensal | Anual | Benefícios |
|---|---|---|---|---|
| Gratuito | Profissional | 0,00 | 0,00 | 2 |
| Essencial | Profissional | 49,90 | 499,00 | 4 |
| Destaque | Profissional | 99,90 | 999,00 | 5 |
| Premium | Profissional | 199,90 | 1.999,00 | 6 |
| Empresa Essencial | Estabelecimento | 149,90 | — | 1 |
| Empresa Destaque | Estabelecimento | 299,90 | — | 1 |
| Empresa Premium | Estabelecimento | 499,90 | — | 1 |
| Patrocínio institucional | Qualquer | sob proposta (a partir de 990,00, na descrição) | — | 1 |

**Promoção "Profissionais Fundadores"**
- tipo `founder`, ativa;
- plano **Destaque**;
- desconto fixo de R$ 30,00, chegando a **R$ 69,90**;
- `max_redemptions` 30;
- condições: "Plano Destaque por R$ 69,90 mensais durante 12 meses. Limitado aos primeiros 30 contratantes."

**Fontes, sem nada inventado**
- Preços mensais e textos dos benefícios: página `/anuncie/` publicada (idêntica em `690a82b` e na `main`).
- Preços anuais: `APPROVED_CATALOG`.
- Fundadores: `FOUNDER_OFFER`.
- Quando a página diz "Benefícios do Essencial" ou "Benefícios do Destaque", os itens foram expandidos explicitamente.

**Correspondência verificada**
- Fundadores aparece na página como "Plano Destaque por 12 meses", e no catálogo como `basePlan: "Destaque"`. A promoção aponta para o Destaque.
- 99,90 − 30,00 = 69,90, que é exatamente o valor exigido por `authz.guard_founder_contract`: R$ 69,90 mensais e término em início + 12 meses − 1 dia.
- O limite efetivo de 30 é de `authz.founder_places`. O `max_redemptions` só espelha esse número.
- Os benefícios contratuais do Fundadores são os do Destaque: 5 itens, testados.

**Proteções**
- Roda numa transação.
- Recusa a aplicação se já houver plano ou promoção Fundadores, para não duplicar.
- Confere 8 planos, 21 benefícios e a conta 99,90 − 30,00 = 69,90 com 30 vagas antes do `commit`.
- A reversão é recusada se algum contrato já usar o catálogo; nesse caso, arquive em vez de remover.

**Teste isolado (PGlite)**
- As tabelas reproduzem as colunas e restrições lidas da produção.
- Validados: aplicação, recusa da reaplicação, reversão recusada com contrato e reversão sem contrato.

**Não impeditivos**, para o Codex avaliar depois do lançamento:
0. **Nomes diferentes para o patrocínio.** A página diz "Patrocinador institucional"; o funil, "Patrocínio institucional". O plano usa o nome do funil, para o contrato encontrá-lo.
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
| 4 | Autorizar e aplicar `supabase/seeds/catalogo-comercial-aprovado.sql` (8 planos, 21 benefícios, promoção Fundadores) | Iara (autorização) e Codex (aplicação) | Sim (operação comercial) |
| 5 | Executar o checklist do manual operacional | Iara e Renata | Sim |
| 6 | Não impeditivos da seção 3 | Codex | Não |

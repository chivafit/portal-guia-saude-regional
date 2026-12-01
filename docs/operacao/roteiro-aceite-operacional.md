# Roteiro de aceite operacional — versão definitiva

Para a Iara e a Renata. Tempo estimado: **2 a 3 horas**, as duas juntas. Um computador e um celular.

O roteiro confere, em uso real, o que é preciso para operar e vender. Não é um teste técnico (esses já foram feitos). Marque cada item. Se algo der diferente do "esperado", anote o número do passo e a mensagem na tela e envie para a equipe técnica.

## Antes de começar

- [ ] As duas têm acesso ao painel: `https://www.guiasaude.app.br/admin/`.
- [ ] Usem **dados de teste**. Todo cadastro criado aqui leva no nome a palavra **TESTE** (por exemplo, "TESTE — Clínica Exemplo"). No fim, os testes são arquivados (parte J).
- [ ] Tenham à mão um e-mail extra para o convite de teste (parte G), que pode ser um e-mail pessoal.
- [ ] Combinem com a equipe técnica o horário: duas etapas (C3 e G5) pedem uma publicação no site, feita por ela enquanto a Central de Publicação não estiver homologada.

## A. Acesso e segurança (10 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| A1 | Entre no painel com e-mail e senha | O painel abre e mostra o seu nome | ☐ |
| A2 | Compare o menu das duas | Cada uma vê só os itens do próprio perfil de acesso | ☐ |
| A3 | Saia e use "Esqueci minha senha" | Chega um e-mail; o link permite criar uma senha nova | ☐ |
| A4 | Entre com a senha nova | O painel abre normalmente | ☐ |

## B. Diretório (15 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| B1 | **Profissionais → Novo** e crie "TESTE — Dra. Exemplo", com cidade, profissão, especialidade e telefone | Salva sem erro; a situação começa em Rascunho | ☐ |
| B2 | Abra a aba **Histórico** do cadastro | Aparece a criação, com o seu nome e o horário | ☐ |
| B3 | **Qualidade dos dados** | A tela abre e lista os cadastros incompletos | ☐ |
| B4 | **Estabelecimentos**: abra um estabelecimento real, sem alterar nada | Os dados aparecem completos | ☐ |

## C. Conteúdo e publicação (20 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| C1 | **Matérias → Nova** e crie "TESTE — Matéria", com resumo, corpo e capa (com texto alternativo); use **Pré-visualizar** | A pré-visualização mostra a matéria | ☐ |
| C2 | Marque a matéria como **Pronta para o portal** | A situação muda | ☐ |
| C3 | Peça a publicação à equipe técnica e abra `/materias/` no site | A matéria de teste aparece | ☐ |
| C4 | **Podcasts** e **Revistas**: abra um item real | Os dados aparecem; não altere nada | ☐ |

## D. Ciclo comercial completo (40 min) — o mais importante

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| D1 | **Anunciantes → Novo**: "TESTE — Clínica Exemplo", com responsável e contato | Salva | ☐ |
| D2 | **Planos comerciais** | Aparecem os 8 planos, com os preços do `/anuncie/` (Essencial R$ 49,90; Destaque R$ 99,90; Premium R$ 199,90; Empresa Essencial R$ 149,90; Empresa Destaque R$ 299,90; Empresa Premium R$ 499,90) | ☐ |
| D3 | No **Funil de oportunidades**, **Adicionar oportunidade** para o anunciante de teste; escolha o plano **Destaque** e o valor 99,90 | Aparece em Prospecção | ☐ |
| D4 | Registre um contato e mova a etapa até **Proposta enviada** | O histórico guarda o contato e a etapa | ☐ |
| D5 | **Preparar proposta**: periodicidade Mensal, validade futura e entregas; **Visualizar / salvar PDF** | Abre a proposta pronta para salvar em PDF | ☐ |
| D6 | **Arquivar nova revisão** e **Registrar aceite** (nome de quem aceitou e "teste") | A revisão fica registrada como aceita | ☐ |
| D7 | **Gerar contrato em rascunho**, com início hoje | O contrato abre em rascunho, com o plano Destaque vinculado | ☐ |
| D8 | Mude o contrato para **Vigente** | Ele entra no MRR em **Financeiro** | ☐ |

## E. Fundadores (15 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| E1 | Repita D3 a D6 com um segundo anunciante "TESTE — Fundador", escolhendo o plano **Fundadores** | Proposta registrada | ☐ |
| E2 | **Gerar contrato em rascunho** escolhendo a promoção **Profissionais Fundadores** | O contrato mostra o plano Destaque, R$ 69,90 mensais e término 12 meses depois do início | ☐ |
| E3 | **Promoções** | "Profissionais Fundadores" aparece ativa, com limite de 30 | ☐ |

## F. Pagamentos, estorno e renovação (20 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| F1 | No contrato do D8, **Lançar pagamento manual** | Valor e vencimento vêm preenchidos | ☐ |
| F2 | Marque como **Pago**, com data e forma (Pix) | O valor aparece em **Financeiro → Recebido** | ☐ |
| F3 | Tente lançar o mesmo pagamento de novo | O sistema não duplica (avisa ou pede justificativa) | ☐ |
| F4 | **Financeiro**: estorno parcial de R$ 10,00, com motivo | O Recebido do mês cai R$ 10,00 e o pagamento original continua registrado | ☐ |
| F5 | **Financeiro → Renovação e veiculações → Renovar contrato** para o contrato de teste | É criado um novo contrato em rascunho | ☐ |
| F6 | **Exportar CSV** no Financeiro e abra no Excel | O arquivo abre com as colunas legíveis | ☐ |

## G. Área do profissional e do anunciante (25 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| G1 | **Usuários → Convidar pessoa**: o e-mail extra, papel **Anunciante**, vinculado a "TESTE — Clínica Exemplo" | O convite é enviado | ☐ |
| G2 | Abra o e-mail do convite, defina a senha e entre | Abre **Meu painel**, com o cadastro vinculado | ☐ |
| G3 | **Meu plano** | Mostra o plano Destaque vigente, os benefícios, o pagamento pago e o botão **Comprovante** | ☐ |
| G4 | **Pedir renovação** | Mensagem de pedido enviado; no painel, a oportunidade "(painel)" aparece no Funil | ☐ |
| G5 | **Meu perfil**: peça a troca do telefone | A equipe vê o pedido em **Solicitações de atualização**; ao aprovar e aplicar no cadastro, o site mostra o novo telefone depois da publicação | ☐ |
| G6 | **Fotos**: envie uma foto JPG com a autorização marcada | Aparece em **Biblioteca de mídia → Envios para moderação**; nada vai para o site sem aprovação | ☐ |
| G7 | Ainda com o login do anunciante, confira **Meu plano** | Aparece só o contrato da "TESTE — Clínica Exemplo", nunca o do "TESTE — Fundador" | ☐ |

## H. Indicadores (5 min) — só depois que o Codex ativar a medição de uso

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| H1 | No site, abra três perfis, clique num WhatsApp e busque um termo que não existe | — | ☐ |
| H2 | **Indicadores → Uso do portal → Atualizar números** | As visualizações e o clique aparecem, e o termo aparece em "Buscas sem resultado" | ☐ |
| H3 | Com o login do anunciante de teste, abra **Relatório** | A tela abre (pode estar vazia se o perfil não teve visitas) | ☐ |

## I. Aplicativo (15 min) — quando houver versão de teste (TestFlight ou teste interno)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| I1 | Instale pelo link de teste e abra | O início aparece com os destaques | ☐ |
| I2 | Busque "Cardiologia", abra um perfil e toque em WhatsApp e em "Como chegar" | Abrem o WhatsApp e o mapa do celular | ☐ |
| I3 | Salve um favorito, feche e abra o app | O favorito continua lá | ☐ |
| I4 | Modo avião: abra a busca e um perfil | Funcionam sem internet | ☐ |

## J. Encerramento (10 min)

| Nº | Faça | Esperado | ✔ |
|---|---|---|---|
| J1 | Cancele os contratos de teste, desative os anunciantes de teste e arquive a matéria de teste | Saem das listas ativas e do MRR; nada é apagado | ☐ |
| J2 | **Usuários**: suspenda o acesso do e-mail de teste do G1 | O login de teste deixa de funcionar | ☐ |
| J3 | **Auditoria** | As ações de hoje aparecem, com o nome de quem fez | ☐ |

## Resultado

- **Aprovado para operar** quando as partes **A, B, D, E, F e G** estiverem todas marcadas. As partes C3, H e I dependem de ativações técnicas e não impedem começar a vender.
- Assinatura e data: ________________________  ________________________

Dúvidas sobre cada tela estão no [manual operacional](manual-operacional.md).

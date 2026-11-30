# Manual do Painel Administrativo — Guia Saúde

Para a equipe que administra o portal. Linguagem simples, passo a passo.

> **Importante:** por enquanto o site público mostra o conteúdo atual.
> - O que você salvar no painel fica guardado no banco de dados.
> - Quando você marcar algo como **“Pronto para o portal”**, o registro está aprovado para aparecer no site.
> - A exibição automática no site será ligada na próxima etapa (etapa 10).

## 1. Como acessar

1. Abra **www.guiasaude.app.br/admin** ou clique em **Área restrita**, no rodapé do site.
2. Entre com seu e-mail e senha. Se tiver verificação em duas etapas, digite o código do aplicativo.
3. O menu da esquerda mostra **só** o que o seu perfil pode usar.
   - No celular, toque no ícone ☰ para abrir o menu.
   - No computador, use **Recolher menu** para ganhar espaço.
4. A barra de busca, no topo, encontra profissionais, estabelecimentos, matérias e podcasts pelo nome.

## 2. Situações de um cadastro

| Situação | O que significa |
|---|---|
| Rascunho | Salvo, ainda em edição. |
| Em revisão | Pronto para alguém da administração conferir. |
| Aprovado | Conferido, ainda não marcado para o portal. |
| Pronto para o portal | Aprovado para aparecer no site (depende da etapa 10). |
| Arquivado | Fora de circulação. **Não é apagado** e pode ser restaurado. |

Os botões de situação ficam na barra inferior do formulário. O editor envia para revisão; a administração aprova e publica.

## 3. Profissionais

1. **Diretório → Profissionais.** Use a busca e os filtros (cidade, especialidade, situação, destaque). Clique no nome para abrir.
2. Para cadastrar, clique em **Novo profissional** e preencha:
   - nome (o endereço do perfil é criado automaticamente);
   - cidade;
   - profissão, especialidades e o registro profissional (somente se confirmado em fonte oficial);
   - contatos.
3. Clique em **Salvar rascunho** ou em **Salvar alterações**.
4. **Endereço (slug):** só mude em caso de erro. O painel avisa antes, e o endereço antigo fica guardado para redirecionamento.
5. Na aba **Histórico** você vê quem mudou o quê e quando.
6. **Exportar CSV** baixa a lista filtrada, que abre no Excel.

## 4. Estabelecimentos

**Diretório → Estabelecimentos.** É igual aos profissionais, com:

- categoria (hospital, clínica, farmácia, laboratório…);
- bairro, horários e serviços;
- convênios e profissionais vinculados;
- logo, capa e galeria.

O destaque comercial da Drogaria Americana e os destaques editoriais aparecem como somente leitura no formulário; eles são gerenciados em **Comercial → Destaques**.

## 5. Imagens

- Em um cadastro, no campo de imagem, clique em **Selecionar ou enviar**:
  - **Enviar novo:** escolha o arquivo e escreva o **texto alternativo** (uma descrição da imagem para quem usa leitor de tela).
  - **Biblioteca:** reaproveite uma imagem já enviada.
- Formatos aceitos: WebP, JPG, PNG e AVIF; os logos também aceitam SVG. Limite de 5 MB para fotos e logos.
- Se o arquivo já existir, o painel avisa e reaproveita, sem duplicar.
- Em **Conteúdo → Biblioteca de mídia** você vê todos os arquivos, edita o texto alternativo, **substitui** um arquivo (o antigo fica guardado) ou **arquiva**. Nada é apagado.
- Em **Envios para moderação** estão as fotos enviadas por profissionais e estabelecimentos. Elas são privadas; abra pelo link temporário para revisar.

## 6. Matérias

1. **Conteúdo → Matérias → Nova matéria.**
2. Preencha título, subtítulo, resumo e o corpo.
   - No corpo, use a barra para título de seção, negrito, itálico, listas, citação, link e imagem.
   - Você pode colar textos de outros lugares: o painel remove automaticamente o que não for seguro.
3. Preencha autor, categoria, tags, data, capa e o texto alternativo da capa.
4. Opcional: relacione profissionais, estabelecimentos e podcasts.
5. Opcional: preencha **SEO** (título e descrição para o Google).
6. Use **Pré-visualizar**, no editor, para ver o resultado.
7. Salve. O editor envia para revisão; a administração aprova e marca como pronta.

## 7. Revistas

**Conteúdo → Revistas.**

- Os campos são: número, ano, título, descrição, capa e PDF.
- Os flipbooks antigos continuam no site. **Não altere** o campo “Pasta do flipbook” das edições existentes.
- A 14ª edição já está cadastrada. Envie a capa e o PDF quando os arquivos oficiais existirem.

## 8. Podcasts

**Conteúdo → Podcasts → Novo episódio.**

- Os campos são: título, convidado, descrição, data, duração, **link do YouTube** (o painel confere se é um link do YouTube), capa e profissionais relacionados.
- Os 27 episódios existentes já estão cadastrados.

## 9. Farmácias de plantão

**Utilidade pública → Farmácias de plantão → Novo plantão.**

1. Escolha a farmácia.
2. Informe início e fim do plantão.
3. Informe a **fonte oficial** (link) e a data em que você conferiu.

O calendário mostra o mês. Se dois plantões da mesma farmácia se sobrepuserem, aparece um alerta. **Só publique escalas de fonte confiável.**

## 10. Agenda da saúde

**Utilidade pública → Agenda da saúde → Novo evento.**

- Os campos são: tipo (vacinação, palestra, mutirão…), descrição, cidade, local, data e hora, organizador, público, fonte, link e imagem.
- O calendário mostra os eventos do mês.

## 11. Comercial e financeiro

### Funil comercial

O funil exige acesso de gestão comercial e depende da liberação do CRM. Se aparecer **Funil indisponível**, registre a mensagem para a administração e use **Tentar novamente** após a confirmação de liberação.

1. Crie a oportunidade e registre a próxima ação e a data do retorno para que ela apareça na agenda.
2. Registre cada contato no histórico da oportunidade. Inclua somente as informações necessárias para acompanhar a negociação.
3. Abra a proposta da oportunidade, revise valor, periodicidade, entregas e validade e use **Arquivar nova revisão**. Para compartilhar um PDF, visualize a revisão arquivada e salve pela janela de impressão.
4. Quando o cliente confirmar, abra **Registrar aceite** na revisão correspondente e informe quem aceitou e a referência da evidência. O registro guarda o aceite administrativo. A formalização do contrato e o lançamento do pagamento seguem pelos módulos comerciais.

> Não há cobrança automática. O painel registra o que foi combinado e pago; nada é cobrado do cliente pelo sistema.

- **Planos comerciais:** crie o plano (nome, público, preço mensal e anual). Ele começa como **Rascunho**; mude a situação para **Ativo** quando for vender e para **Arquivado** quando sair de linha (contratos antigos não mudam). Plano gratuito: deixe o preço vazio.
- **Benefícios:** no plano, clique em **Adicionar benefício**. Cada benefício tem nome, quantidade (ex.: 10 fotos) e pode ser desativado sem apagar.
- **Promoções:** desconto em % ou em R$, campanha com período, ou **Parceiro fundador** com limite de contratos (ex.: os 30 primeiros, como em Profissionais Fundadores).
- **Anunciantes:** nome, responsável, contatos e vínculos. No cadastro, a lista **Contratos** mostra tudo o que o anunciante contratou e tem o botão **Novo contrato**.
- **Contratos:** anunciante, plano, promoção, ciclo (mensal, anual ou avulso), **valor acordado** (já com desconto), início e término. Situação **Vigente** entra no MRR. Contratos não são apagados: use **Encerrado** ou **Cancelado**.
  - **Lançar pagamento:** dentro do contrato; vencimento e valor já vêm preenchidos.
  - **Renovar contrato:** cria um novo contrato em rascunho com a vigência seguinte. Depois, encerre o antigo.
- **Pagamentos:** marque **Pago** com a data e a forma (Pix, boleto…). Pendente com vencimento passado = **inadimplente**. Pagamentos não são apagados: use **Cancelado** ou **Estornado**.
- **Espaços publicitários:** cadastre cada espaço (banner do portal, destaque patrocinado, conteúdo patrocinado, revista, podcast, Instagram, avulso) e **quantos podem ser vendidos ao mesmo tempo**.
- **Veiculações:** reserve um espaço para um anunciante, com período e quantidade. O sistema **não deixa vender mais do que existe** no mesmo período.
- **Financeiro:** MRR (receita recorrente mensal), ARR (anual), recebido no mês e no ano, atrasos, renovações próximas, receita por plano, ocupação dos espaços e histórico, com CSV.
- **Destaques:** cada destaque é de um tipo.
  - **Editorial:** escolha da equipe, nunca pago, fora dos contratos.
  - **Comercial:** contratado. Um destaque editorial não pode virar comercial.
- **Indicadores:** contagens reais com exportação CSV.

Os planos aprovados **estão cadastrados** desde 30/11/2026 (`supabase/seeds/catalogo-comercial-aprovado.sql`): Gratuito; Essencial R$ 49,90/mês (R$ 499,00/ano); Destaque R$ 99,90/mês (R$ 999,00/ano); Premium R$ 199,90/mês (R$ 1.999,00/ano); Empresa Essencial R$ 149,90; Empresa Destaque R$ 299,90; Empresa Premium R$ 499,90; Patrocínio institucional a partir de R$ 990,00/mês, sob proposta. A promoção **Profissionais Fundadores** (Destaque por R$ 69,90/mês durante 12 meses, 30 vagas) também está ativa. Não altere nomes de planos: a proposta localiza o plano pelo nome. Detalhes em `docs/operacao/manual-operacional.md`, seção 0.

## 12. Solicitações

**Atendimento:** inclusão, atualização e correção cadastral.

1. Abra a solicitação.
2. Nas atualizações, compare a coluna **Atual** com a **Solicitado**.
3. Escolha a nova situação (em análise, aguardando informações, aprovada, rejeitada ou concluída), escreva uma observação e clique em **Registrar análise**.
4. **Aprovar não altera o cadastro.** Para aplicar, clique em **Abrir cadastro para aplicar**, edite e salve.

## 13. Usuários

**Configurações → Usuários** (administração):

- **Convidar:** informe o e-mail, o perfil e, se for o caso, o vínculo com profissional, estabelecimento ou anunciante.
- **Conceder ou revogar papéis:** o efeito é imediato. Papéis de administração só podem ser concedidos por superadministradoras e pedem a palavra CONCEDER.
- **Vincular contas** a cadastros.
- **Suspender** uma conta: ela perde os acessos na hora.

Ninguém altera os próprios papéis.

Em **Permissões** está a tabela do que cada perfil pode fazer.

## 14. Indicadores, qualidade e auditoria

- **Visão geral → Qualidade dos dados:** lista perfis sem foto, sem telefone, sem registro, links inválidos e possíveis duplicatas, com o link para corrigir cada um.
- **Configurações → Auditoria** (superadministradoras): histórico completo e imutável de alterações, com exportação.

## 15. Como recuperar o acesso

- **Esqueci a senha:** na tela de entrada, clique em **Esqueci minha senha**.
- **Perdi o celular da verificação em duas etapas:** peça a outra superadministradora para remover o fator no painel do Supabase.

Mais detalhes em `docs/auth/guia-simples-acesso.md`.

## 16. Como desfazer alterações

- **Arquivou sem querer:** abra o cadastro e clique em **Restaurar como rascunho**.
- **Retirou da publicação:** clique de novo em **Marcar como pronto para o portal**.
- **Trocou uma imagem:** a anterior está na biblioteca, com o status “arquivado”; restaure-a e selecione de novo no cadastro.
- **Mudou um texto:** a aba **Histórico** mostra o que mudou e quando. Copie o valor anterior se ele aparecer, ou peça à equipe técnica para consultar a auditoria.
- **Excluir definitivamente:** o painel não faz. Isso é proposital: tudo fica arquivado e recuperável.

### Do aceite ao financeiro

Na oportunidade, vincule o anunciante e arquive a revisão com as condições acordadas. Registre o aceite efetivamente recebido na revisão correspondente. Use **Gerar contrato em rascunho**, escolha a data inicial e, para Fundadores, a promoção vigente. O contrato mantém vínculo com a revisão e abre como rascunho. Use **Lançar pagamento manual** para conferir contrato, valor e vencimento no financeiro antes de salvar. O sistema não envia cobrança nem ativa contrato ao registrar aceite.

## Pagamentos na homologação do controle híbrido

Abra Pagamentos a partir de um contrato. Informe vencimento, valor e situação. Escolha Pago somente após confirmar a baixa e preencha a data efetiva do pagamento. Em caso de falha de rede, recarregue na mesma aba e repita os mesmos dados. O sistema reaproveita o identificador da tentativa e apresenta o registro gravado se a confirmação anterior se perdeu.

A referência livre continua disponível para informações operacionais. Use os campos bancários apenas depois de verificar o comprovante e identificar o código de escopo aprovado para emissor e conta recebedora. Uma referência já usada no mesmo escopo gera bloqueio. Em alerta de possível repetição sem referência confiável, confira contrato, valor e data. Se forem duas baixas distintas, registre uma justificativa objetiva, sem dados pessoais ou bancários. A identidade de quem confirma e o horário ficam associados à baixa.

A operação em produção depende da aprovação da taxonomia de escopos, do ensaio de permissões e do controle obrigatório de promoção. A regra não faz conciliação bancária.

### Escopos bancários e estornos

O papel Financeiro consulta e cadastra escopos por instituição e conta recebedora. Use um código operacional e uma identificação interna da conta. A referência bancária confirmada usa esse código e o identificador do comprovante. A justificativa de baixa semelhante é consultável pela equipe autorizada e mantém autoria e data. A retenção definitiva segue para validação jurídica e contábil.

Para registrar um estorno, abra Financeiro, selecione a baixa original e informe valor, data efetiva e motivo. O estorno é uma operação vinculada e mantém a baixa original. Estornos parciais acumulam até o valor original. O recebido líquido é reduzido no período da data efetiva do estorno. O MRR, ARR e as pendências contratuais seguem seus critérios próprios. O retorno operacional pausa novos estornos e preserva o histórico e os indicadores.

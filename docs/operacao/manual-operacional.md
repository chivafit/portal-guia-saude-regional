# Manual operacional — Guia Saúde

Para Iara e Renata. Versão de 30/11/2026, sobre o painel da `main` consolidada (etapas 10 a 12).

Detalhe de cada tela: `docs/admin/manual-painel.md`. **Atenção:** a seção 11 daquele manual ainda traz preços antigos e "20 primeiros" Fundadores. Valem os preços e as 30 vagas deste manual.

---

## 0. Antes de vender: configuração inicial (uma vez só)

Hoje o banco de produção tem **0 planos e 0 promoções**. Sem eles, os contratos ficam sem plano vinculado e não é possível fechar um Fundadores.

**Caminho recomendado:** a configuração pronta em `supabase/seeds/catalogo-comercial-aprovado.sql` ([PR #207](https://github.com/chivafit/portal-guia-saude-regional/pull/207)), aplicada pelo Codex numa única operação, depois da sua autorização. Ela foi testada em ambiente isolado e confere as próprias contas antes de gravar. O passo a passo abaixo é o equivalente manual, pelo painel.

1. **Comercial → Planos → Novo plano.** O nome precisa ser **exatamente igual** ao da tabela, porque a proposta usa o nome para achar o plano:

   | Nome do plano | Público | Mensal | Anual |
   |---|---|---|---|
   | Gratuito | Profissional | 0,00 | 0,00 |
   | Essencial | Profissional | 49,90 | 499,00 |
   | Destaque | Profissional | 99,90 | 999,00 |
   | Premium | Profissional | 199,90 | 1.999,00 |
   | Empresa Essencial | Estabelecimento | 149,90 | (vazio) |
   | Empresa Destaque | Estabelecimento | 299,90 | (vazio) |
   | Empresa Premium | Estabelecimento | 499,90 | (vazio) |
   | Patrocínio institucional | Qualquer | (vazio) | (vazio) |

   - **Patrocínio institucional:** na página aparece como "Patrocinador institucional", **a partir de R$ 990/mês**, sob proposta. O plano usa o nome que aparece no funil, e o valor vem da proposta.
   - Os valores anuais são os do catálogo aprovado. A página `/anuncie/` mostra só o mensal.

2. Em cada plano, **Adicionar benefício** com os itens da página Anuncie:
   - **Gratuito:** Nome, especialidade e contato básico; Presença na busca orgânica.
   - **Essencial:** os do Gratuito, mais Perfil personalizado; Apresentação, galeria e redes sociais.
   - **Destaque:** os do Essencial, mais Espaços patrocinados identificados.
   - **Premium:** os do Destaque, mais Presença multicanal conforme disponibilidade.
   - **Empresa Essencial:** Presença institucional.
   - **Empresa Destaque:** Divulgação institucional ampliada.
   - **Empresa Premium:** Campanhas combinadas.
   - **Patrocínio institucional:** Proposta personalizada.

   Depois mude a situação de cada plano para **Ativo**.
3. **Comercial → Promoções → Nova promoção**:
   - nome "Profissionais Fundadores";
   - tipo **Parceiro fundador**;
   - plano **Destaque**;
   - desconto em **valor (R$) de 30,00** (99,90 − 30,00 = 69,90);
   - limite de **30**;
   - condições: "Plano Destaque por R$ 69,90 mensais durante 12 meses. Limitado aos primeiros 30 contratantes.";
   - situação **Ativo**.

   O banco garante as regras: o contrato Fundadores só é aceito com R$ 69,90 mensais por exatamente 12 meses, e cada anunciante ocupa uma das 30 vagas, que continua ocupada mesmo se o contrato for cancelado.
4. Confira em **Comercial → Planos** se os valores batem com a página `/anuncie/`.

## 1. Administrar o portal

- **Entrar:** `www.guiasaude.app.br/admin`, com e-mail e senha. O menu mostra só o que o seu perfil pode usar.
- **Situações de um cadastro:** Rascunho → Em revisão → Aprovado → **Pronto para o portal**. Arquivado não apaga nada e pode ser restaurado.
- **Quando aparece no site:** marcar **Pronto para o portal** aprova o registro, mas **o site só muda depois de uma publicação**. A publicação é feita pela **Central de Publicação**, que o Codex está implantando. Até ela estar no ar, peça a publicação à equipe técnica.
- **Desfazer:** a aba **Histórico** de cada cadastro mostra quem mudou o quê. Nada é excluído definitivamente.
- **Atendimento:** inclusões e correções chegam em **Atendimento → Solicitações**. Aprovar a solicitação não altera o cadastro: abra o cadastro e aplique.

## 2. Cadastrar e atualizar profissionais

1. **Diretório → Profissionais → Novo profissional** (ou abra um existente pela busca).
2. Preencha:
   - nome e cidade;
   - profissão e especialidade;
   - registro do conselho (CRM-MG, CRO-MG, CRP…), **só se conferido no site do conselho**;
   - local de atendimento com endereço;
   - telefone e/ou WhatsApp.
3. **Foto:** campo de imagem → **Selecionar ou enviar** → envie e escreva o texto alternativo ("Foto de Dr. Fulano"). Use foto **só com autorização** do profissional.
4. **Salvar alterações**, depois **Marcar como pronto para o portal**.
5. **Não invente dados:** sem fonte, deixe o campo vazio. O site esconde o que estiver vazio.
6. **Prioridade de correção:** a lista em `docs/auditoria/matriz-cadastral.csv`, começando pelos 15 perfis P1 (destaques e convidados de podcast sem contato ou registro).

Estabelecimentos seguem o mesmo caminho, em **Diretório → Estabelecimentos**.

## 3. Publicar conteúdos

- **Matéria:** **Conteúdo → Matérias → Nova matéria**.
  - título, resumo, corpo, autor, capa com texto alternativo;
  - **Pré-visualizar**, depois **Salvar** e **Pronto para o portal**.
- **Podcast:** **Conteúdo → Podcasts → Novo episódio**.
  - link do YouTube, convidado, data, capa;
  - vincule o profissional convidado.
  - Os episódios novos do canal também entram sozinhos a cada publicação.
- **Revista:** **Conteúdo → Revistas**: número, ano, capa e PDF. Não altere a "Pasta do flipbook" das edições antigas.
- **Destaques:** **Comercial → Destaques**.
  - *Editorial:* escolha da equipe, nunca pago.
  - *Comercial:* **só com contrato vigente**.
- **Publicar no site:** pela Central de Publicação (ver seção 1). Depois, confira a página no site.

## 4. Vender um plano (funil)

1. **Comercial → Anunciantes:** cadastre o anunciante primeiro (nome, responsável, contato).
2. No mesmo módulo, em **Funil de oportunidades**, **Adicionar oportunidade** com o nome do cliente e o contato.
3. **Detalhes e histórico**:
   - escolha o **Plano** (mesmo nome do catálogo) e o **Valor negociado**;
   - informe a **Próxima ação** e a **Data de retorno**;
   - escolha o **Anunciante** e clique em **Salvar negociação**.
4. Registre cada conversa em **Novo contato → Registrar contato**.
5. Mova a etapa no seletor **Etapa**: Prospecção → Contato realizado → Proposta enviada → Negociação → Fechado (ou Perdido).
6. Os números do topo mostram oportunidades abertas, valor potencial e retornos atrasados ou de hoje. **Comece o dia pelos retornos de hoje.**

## 5. Gerar uma proposta

1. Na oportunidade, em **Preparar proposta comercial**, preencha:
   - periodicidade (Mensal, Anual ou Avulso);
   - **validade** (data futura);
   - **entregas acordadas**;
   - condições, se houver.
2. **Visualizar / salvar PDF:** abre a proposta para imprimir. Na janela, escolha **Salvar como PDF** e envie ao cliente por e-mail ou WhatsApp. O sistema não envia nada sozinho.
3. Clique em **Arquivar nova revisão** para guardar a versão enviada. Cada revisão fica registrada e não muda.
4. Quando o cliente aceitar: **Registrar aceite** na revisão certa, com o nome de quem aceitou e a referência da evidência (por exemplo, "e-mail de 02/12" ou "WhatsApp de 02/12").

## 6. Registrar um contrato

1. Na revisão aceita: **Gerar contrato em rascunho** → **Início do contrato**.
   - **Fundadores:** escolha também a promoção Fundadores, que precisa estar ativa (seção 0).
2. **Abrir contrato**: confira anunciante, plano, valor acordado, início e término. Mude para **Vigente** quando o contrato começar. Só contratos vigentes entram no MRR.
3. **Fundadores:** R$ 69,90 por mês durante 12 meses, no máximo 30 anunciantes. Se as vagas acabarem, o sistema recusa com uma mensagem.
4. **Encerrar ou cancelar:** mude a situação. Contratos não são apagados. Se o contrato tinha destaque comercial, o painel avisa para revisar os benefícios.

## 7. Controlar pagamentos e renovações

- **Lançar pagamento:** dentro do contrato, **Lançar pagamento manual**. Vencimento e valor já vêm preenchidos.
  - Marque **Pago** só depois de conferir o comprovante, com a data e a forma (Pix, boleto…).
  - **Falha de rede:** recarregue e repita os mesmos dados. O sistema não duplica o pagamento.
- **Atrasos:** pendente com vencimento passado aparece como **inadimplente** no Financeiro.
- **Estorno:** **Financeiro** → selecione o pagamento original → informe valor, data e motivo.
  - O pagamento original continua registrado.
  - Estornos parciais somam até o valor original.
- **Renovação:** no contrato, **Renovar contrato** cria o próximo contrato em rascunho. Torne-o Vigente e encerre o anterior.
- **Acompanhamento:** o Financeiro lista as **renovações próximas**. Confira toda semana.

## 8. Acompanhar os indicadores financeiros

**Comercial → Financeiro** mostra:

| Indicador | O que é |
|---|---|
| MRR | Receita recorrente mensal dos contratos vigentes |
| ARR | MRR × 12 |
| Recebido | No mês e no ano, já descontados os estornos |
| Inadimplência | Pagamentos pendentes vencidos |
| Renovações próximas | Contratos perto do término |
| Receita por plano | Quanto cada plano representa |
| Ocupação | Espaços publicitários vendidos |

- **Exportar CSV** baixa os dados para o contador.
- O valor potencial do funil **não é receita**.

---

## Checklist da homologação operacional final

Faça com dados de teste numa **cópia isolada**, nunca no banco real. Ou faça em produção só depois de autorizar, usando um anunciante de teste que será arquivado.

- [ ] Iara e Renata entram no painel; cada uma vê só o seu menu.
- [ ] Os 8 planos, os 21 benefícios e a promoção Fundadores estão cadastrados e conferem com `/anuncie/`.
- [ ] Um profissional editado e marcado como pronto aparece no site depois da publicação.
- [ ] Uma matéria, um podcast e uma revista de teste aparecem no site depois da publicação.
- [ ] Ciclo comercial completo: anunciante → oportunidade → proposta em PDF → aceite → contrato em rascunho → vigente.
- [ ] Contrato Fundadores aceita a promoção e mostra R$ 69,90 por 12 meses.
- [ ] Pagamento marcado como pago aparece em Recebido; o mesmo pagamento repetido não duplica.
- [ ] Estorno parcial reduz o Recebido do mês e mantém o pagamento original.
- [ ] Renovação cria o novo contrato e a lista de renovações se atualiza.
- [ ] Exportação CSV do Financeiro abre no Excel.
- [ ] Destaque comercial só com contrato vigente (Drogaria Americana regularizada).
- [ ] Recuperação de senha testada pelas duas.

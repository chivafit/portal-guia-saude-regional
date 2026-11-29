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

## 11. Anunciantes e destaques

- **Comercial → Planos comerciais:** cadastre os planos e seus benefícios, sem preços.
- **Comercial → Anunciantes:**
  - cadastre nome, responsável, contatos, plano, início e término, e marque **Anunciante ativo**;
  - vincule os profissionais e estabelecimentos do anunciante;
  - as observações internas não aparecem no site.
- **Comercial → Destaques:** cada destaque é de um tipo.
  - **Editorial:** escolha da equipe, nunca pago.
  - **Comercial:** contratado.

  Um destaque editorial não pode virar comercial.
- **Comercial → Indicadores:** contagens reais com exportação CSV, incluindo os contratos que vencem em até 60 dias.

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

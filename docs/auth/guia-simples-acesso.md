# Guia simples — Acesso à área restrita do Guia Saúde

Para Iara, Renata e as pessoas que vão administrar o Guia Saúde.

## O que mudou

- O guia continua **aberto para todos**: ninguém precisa de login para consultar profissionais, clínicas, matérias, podcasts e revista.
- Agora existe uma **área restrita**: o link “Área restrita” fica no rodapé do site, ou acesse `guiasaude.app.br/login`.
- **Ninguém se cadastra sozinho.** Toda conta nasce de um **convite** enviado pela administração.
- Cada pessoa vê **só o que precisa**:
  - **Superadministradora** (Iara e Renata): controla tudo, inclusive quem é administrador e as regras de segurança.
  - **Administrador:** cuida do guia e convida a equipe, mas não cria outros administradores.
  - **Editor:** escreve e edita conteúdos; a publicação fica com a administração.
  - **Comercial:** cuida de anunciantes, planos e destaques.
  - **Profissional, estabelecimento e anunciante:** veem só o próprio cadastro e pedem alterações, que só aparecem no guia depois de aprovadas.

## Primeiro acesso das superadministradoras

1. Informe ao responsável técnico o **e-mail** de cada uma (nunca envie senhas a ninguém).
2. Vocês receberão um e-mail **“Convite para o Guia Saúde”**. Clique no link (ele vale por pouco tempo e só uma vez).
3. Crie a sua senha pessoal: **mínimo de 10 caracteres, com letras e números**. Ninguém da equipe terá acesso a ela.
4. Entre em **Minha conta → Ativar verificação em duas etapas**:
   - instale um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator ou similar);
   - leia o QR Code e digite o código de 6 dígitos.
5. A partir daí, ao entrar, o site pede a senha **e** o código do celular.

## Como convidar alguém

1. Entre e vá em **Área administrativa → Convidar pessoa**.
2. Informe o e-mail e escolha o perfil (Editor, Comercial, Profissional…).
3. A pessoa recebe o e-mail e cria a própria senha.

## Esqueci a senha

1. Na tela de entrada, clique em **Esqueci minha senha**.
2. Digite o e-mail e abra o link recebido **no mesmo navegador**.
3. Crie a nova senha. Por segurança, o acesso nos outros aparelhos é encerrado.

## Perdi o celular com o código

- Peça à outra superadministradora para **remover a verificação em duas etapas** da sua conta (pelo painel do Supabase).
- Entre só com a senha e ative a verificação de novo no celular novo.

## Alguém saiu da equipe ou a conta foi invadida

- A administração **suspende a conta** ou **retira o perfil**. O efeito é **imediato**, mesmo que a pessoa esteja com o site aberto.
- Na sua conta, use **“Sair de todos os dispositivos”** se suspeitar de acesso indevido.

## Privacidade (LGPD)

- Guardamos apenas nome, e-mail, perfil de acesso e consentimentos. **Nenhum dado clínico.**
- Em **Minha conta** qualquer pessoa pode pedir **cópia, correção ou exclusão** dos seus dados.
- Todas as ações importantes ficam registradas em um **histórico que ninguém consegue apagar** (auditoria).

## Textos sugeridos para os e-mails (painel do Supabase → Authentication → Emails)

**Convite**: assunto: *Convite para o Guia Saúde*

> Olá! Você foi convidada(o) para acessar a área restrita do Guia Saúde.
> Clique no link abaixo para criar a sua senha pessoal: {{ .ConfirmationURL }}
> O link vale por tempo limitado e pode ser usado uma única vez. Se você não esperava este convite, ignore este e-mail.

**Recuperar senha**: assunto: *Guia Saúde — redefinição de senha*

> Recebemos um pedido para redefinir a sua senha. Para criar uma nova, acesse: {{ .ConfirmationURL }}
> Se não foi você, ignore este e-mail. Sua senha atual continua valendo.

**Confirmar e-mail**: assunto: *Guia Saúde — confirme seu e-mail*

> Confirme o seu e-mail para concluir o acesso ao Guia Saúde: {{ .ConfirmationURL }}

## Regras de ouro

- Nunca compartilhe a sua senha nem o código do celular, nem com a equipe técnica.
- Não use a mesma senha de outros sites.
- Desconfie de e-mails pedindo senha: o Guia Saúde **nunca** pede a sua senha por e-mail ou WhatsApp.

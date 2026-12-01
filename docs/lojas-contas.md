# Contas de desenvolvedor e configurações que só você pode fazer

Este documento cobre só o que exige o seu login, pagamento ou dados da empresa. Todo o resto já está pronto no projeto.

> Os valores, prazos e regras abaixo são os informados pelas lojas na data deste documento. Confira na tela de cadastro, porque elas mudam com frequência.

## Decisão inicial: conta de empresa ou pessoa física

**Recomendação: conta de organização (empresa com CNPJ) nas duas lojas.**

| | Organização (CNPJ) | Pessoa física |
|---|---|---|
| Nome exibido como vendedor | Nome da empresa | Seu nome pessoal |
| Apps de saúde | Aceito com menos verificações | Mais verificações; o seu nome fica público |
| **Google Play: teste fechado obrigatório** | Não exigido | Contas pessoais novas precisam de **teste fechado com pelo menos 12 testadores por 14 dias seguidos** antes de publicar |
| O que precisa | **Número D-U-N-S** da empresa, site e e-mail com domínio | Documento e cartão |

O que é o D-U-N-S: um identificador gratuito de empresa, emitido pela Dun & Bradstreet. As duas lojas exigem esse número para contas de organização. Ele é gratuito, mas a emissão pode levar de alguns dias a algumas semanas.

## 1. Número D-U-N-S (gratuito; fazer primeiro)

1. Acesse developer.apple.com/enroll/duns-lookup. A Apple consulta e, se a empresa não tiver o número, encaminha o pedido gratuito.
2. Informe a razão social exatamente como está no CNPJ, o endereço e o telefone da empresa.
3. Guarde o número. Ele serve para a Apple e para o Google.

## 2. Google Play Console (taxa única de US$ 25)

1. Acesse play.google.com/console e entre com uma conta Google da empresa. Evite usar uma conta pessoal.
2. Escolha **Organização**. Informe o D-U-N-S, o site `https://www.guiasaude.app.br` e um telefone e e-mail de contato.
3. Pague a taxa com cartão internacional.
4. Conclua a **verificação de identidade**: documento do responsável e confirmação do telefone. Leva de 1 a 3 dias.
5. Quando a conta estiver ativa:
   1. *Criar app* → nome **Guia Saúde** → idioma português (Brasil) → **App** → **Gratuito**.
   2. Preencha *Conteúdo do app* e a *Ficha da loja* com o kit de [lojas.md](lojas.md), seções 4 a 6.
   3. Em *Teste → Teste interno*, crie uma versão e envie o `.aab` (ver [lojas.md](lojas.md), seção 2). Adicione você e a Renata como testadoras. Instalem pelo link e testem.
   4. Aceite a **Assinatura de apps do Google Play**.
   5. Copie o **SHA-256** em *Integridade do app → Assinatura de apps → Certificado da chave de assinatura do app* e envie ao Codex. Ele vira `ANDROID_CERT_SHA256` na Vercel e faz os links do site abrirem no app.
   6. Quando o teste interno estiver bom, promova para **Produção** e envie para revisão. Esse passo é uma publicação e precisa da sua decisão.

Se for **conta pessoal**, antes da produção é obrigatório um **teste fechado** com 12 pessoas, ativo por 14 dias seguidos. Convide 12 contatos pelo e-mail do Gmail deles, em *Teste → Teste fechado*.

## 3. Apple Developer Program (US$ 99 por ano)

1. No iPhone ou no Mac, abra o app **Apple Developer** (ou developer.apple.com/programs/enroll) e entre com o Apple ID que será da empresa. Ative a autenticação de dois fatores.
2. Escolha **Organização**. Informe:
   - o D-U-N-S;
   - a razão social;
   - o site;
   - que você tem autoridade para assinar pela empresa.
3. Pague a anuidade. A Apple pode ligar para confirmar os dados. A aprovação leva de 1 a 3 dias.
4. Em appstoreconnect.apple.com → *Apps → +*:
   - nome **Guia Saúde**;
   - idioma Português (Brasil);
   - Bundle ID `br.com.guiasaude.portal`. Se ele não aparecer, crie antes em developer.apple.com → *Identifiers*;
   - SKU `guia-saude-portal`.
5. Em *Contratos* (App Store Connect → *Negócios*), aceite o contrato de apps gratuitos. Não precisa de dados bancários, porque o app é gratuito.
6. Anote o **Team ID** (developer.apple.com → *Membership details*) e envie ao Codex. Ele vira `APPLE_TEAM_ID` na Vercel.
7. A compilação e o envio do iOS estão em [ios-mac.md](ios-mac.md).

## 4. Conta de demonstração para a revisão (obrigatória)

As duas lojas pedem uma conta de teste, porque o app tem login.

1. No painel do Guia Saúde, em *Usuários → Convidar pessoa*:
   - use um e-mail seu;
   - papel **Profissional**;
   - vínculo com um perfil de teste.
2. Abra o convite, defina a senha e confira que o "Meu painel" abre.
3. Coloque o e-mail e a senha nas notas para o revisor ([lojas.md](lojas.md), seção 6).

## 5. Chave de assinatura do Android (keystore)

1. Gere uma vez, como em [lojas.md](lojas.md), seção 2, passo 1.
2. Guarde o arquivo `.jks` e as senhas em **dois lugares seguros**. Sem eles não é possível atualizar o app.

## 6. Proteção contra senhas vazadas (Supabase), se o plano permitir

1. No Supabase, em *Authentication → Policies* (ou *Passwords*), ative **Leaked password protection**.
2. Se a opção estiver bloqueada no plano gratuito, nada muda: as senhas continuam exigindo o padrão de força já configurado.

## Resumo do que enviar ao Codex quando as contas estiverem prontas

- [ ] `ANDROID_CERT_SHA256`, que está na Play Console → *Integridade do app*
- [ ] `APPLE_TEAM_ID`, que está em developer.apple.com → *Membership*

Ele cadastra os dois na Vercel e publica o site. A partir daí, os links do site abrem no app.

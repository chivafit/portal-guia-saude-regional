# Publicação nas lojas (App Store e Google Play) — kit definitivo

Neste documento está tudo o que é preenchido ou enviado nas lojas: textos, imagens, respostas de privacidade e notas para o revisor. Os passos fora daqui:
- criar as contas: [lojas-contas.md](lojas-contas.md);
- gerar o iOS no Mac: [ios-mac.md](ios-mac.md);
- gerar o Android: seção 2 abaixo.

Identificador do app nas duas lojas: **`br.com.guiasaude.portal`**. Ele não pode mudar depois da primeira publicação.

## 1. Arquivos prontos (pasta `store/`)

| Arquivo | Uso | Tamanho |
|---|---|---|
| `store/screenshots/iphone-6.9-01…06.jpg` | App Store, iPhone 6,9" (obrigatório) | 1320 × 2868 |
| `store/screenshots/iphone-6.5-01…06.jpg` | App Store, iPhone 6,5" (opcional; a loja reaproveita as de 6,9" se você não enviar) | 1242 × 2688 |
| `store/screenshots/android-01…06.jpg` | Google Play, telefone | 1080 × 1920 |
| `store/feature-graphic-1024x500.png` | Google Play, imagem de destaque (obrigatória) | 1024 × 500 |
| `store/icon-512.png` | Google Play, ícone do app | 512 × 512 |
| `store/icon-1024-app-store.png` | Referência: o ícone da App Store já vai dentro do app (sem transparência) | 1024 × 1024 |

As capturas mostram, nesta ordem: início, busca, perfil, clínicas e serviços, podcast e revista. Elas foram geradas do app atual, com o visual aprovado.

O app iOS é publicado **só para iPhone** (no iPad ele abre em modo de compatibilidade). Por isso a App Store não pede capturas de iPad.

## 2. Android — gerar o pacote da Play Store

1. Gere a chave de envio uma única vez, num computador com Java:

   ```bash
   keytool -genkeypair -v -keystore guia-saude-release.jks -alias guia-saude -keyalg RSA -keysize 2048 -validity 10000
   ```

   **Guarde o arquivo `.jks` e as senhas em dois lugares seguros**, por exemplo no gerenciador de senhas e num pendrive guardado. Sem eles não é possível publicar atualizações.

2. Gere o pacote assinado. Pelo terminal, no Mac ou em qualquer computador com Android Studio:

   ```bash
   export ANDROID_KEYSTORE_PATH="$HOME/guia-saude-release.jks" ANDROID_KEYSTORE_PASSWORD='…' ANDROID_KEY_ALIAS=guia-saude ANDROID_KEY_PASSWORD='…' ANDROID_VERSION_CODE=1 ANDROID_VERSION_NAME=1.0.0
   ```

   ```bash
   npm run app:android:release
   ```

   O arquivo sai em `android/app/build/outputs/bundle/release/app-release.aab`.

3. A cada novo envio, aumente `ANDROID_VERSION_CODE` (2, 3, 4…). A Play Store recusa números repetidos.

4. Na Play Console, aceite a **Assinatura de apps do Google Play**. Depois copie a impressão digital SHA-256 do certificado em *Integridade do app → Assinatura de apps* e envie ao Codex. Ela vira `ANDROID_CERT_SHA256` na Vercel e faz os links do site abrirem no app.

## 3. iOS — enviar pela App Store Connect

O passo a passo completo, do Mac ao TestFlight, está em [ios-mac.md](ios-mac.md).

## 4. Ficha das lojas (textos prontos)

**Nome:** Guia Saúde

**Subtítulo (App Store, até 30 caracteres):** Saúde de Piumhi e região

**Texto promocional (App Store, até 170 caracteres):** Profissionais, clínicas e serviços de saúde de Piumhi com telefone, WhatsApp e rota. Podcast e revista do Guia Saúde.

**Descrição curta (Google Play, até 80 caracteres):**
Profissionais, clínicas, farmácias e conteúdo de saúde de Piumhi e região.

**Descrição completa:**

> Encontre o cuidado certo, perto de você.
>
> O Guia Saúde reúne profissionais, clínicas, farmácias, laboratórios e serviços de saúde
> de Piumhi e região em um só lugar, com informações conferidas em fontes públicas.
>
> • Busque por especialidade, nome ou serviço
> • Veja onde cada profissional atende, com telefone, WhatsApp e rota
> • Salve seus profissionais favoritos (e, com uma conta, acesse-os em todos os seus aparelhos)
> • Ouça o Podcast Conexão Saúde, com profissionais da região
> • Folheie todas as edições da Revista Guia Saúde
> • Leia matérias sobre prevenção e cuidados com a saúde
>
> Profissionais, estabelecimentos e anunciantes convidados acessam o próprio painel para
> pedir atualizações do cadastro, enviar fotos e acompanhar o plano.
>
> O diretório funciona mesmo sem internet. Perfis, estabelecimentos e episódios novos do
> podcast são atualizados automaticamente.
>
> O Guia Saúde é um portal informativo: não realiza agendamentos e não substitui a
> avaliação de um profissional de saúde.

**Palavras-chave (App Store, até 100 caracteres):**
`piumhi,saúde,médico,dentista,psicólogo,clínica,farmácia,especialista,podcast,revista`

**Categoria:** Medicina (App Store) · Medicina (Google Play)

**Classificação etária:** Livre / 4+. No questionário, responda "não" a todos os itens de conteúdo sensível.

**Links:**
- Política de privacidade: `https://www.guiasaude.app.br/privacidade/`
- Site de suporte e marketing: `https://www.guiasaude.app.br/aplicativo/`
- E-mail de contato: `rmproguia@gmail.com`

**Direitos autorais (App Store):** `2026 Guia Saúde`, ou o nome da empresa titular da conta.

## 5. Privacidade — respostas dos formulários

Respostas válidas a partir desta versão, que tem login por convite, favoritos sincronizados com a conta, envio de fotos e medição de uso sem identificação.

### App Store — "Privacidade do app"

- **Rastreamento:** Não. O app não rastreia pessoas entre apps ou sites de outras empresas.
- **Dados coletados:**

| Tipo de dado (nome na App Store) | Vinculado à pessoa? | Finalidade |
|---|---|---|
| Informações de contato: **Nome** e **E-mail** | Sim | Funcionalidade do app (conta do profissional ou anunciante convidado) |
| Conteúdo do usuário: **Fotos** | Sim | Funcionalidade do app (foto ou logotipo enviado para moderação) |
| Conteúdo do usuário: **Outros conteúdos** | Sim | Funcionalidade do app (favoritos sincronizados com a conta e pedidos de alteração) |
| Uso: **Interação com o produto** | **Não** | Análise (contagem agregada de páginas, cliques e buscas, sem identificador) |
| Diagnóstico: **Dados de desempenho** | **Não** | Análise (velocidade das páginas) |

### Google Play — "Segurança dos dados"

- **O app coleta dados?** Sim. **Compartilha com terceiros?** Não.
- **Criptografia em trânsito:** Sim (HTTPS).
- **Exclusão de dados:** Sim. A pessoa pede em *Minha conta → Solicitar exclusão da conta* ou pelo e-mail `rmproguia@gmail.com`. Informe também o link `https://www.guiasaude.app.br/privacidade/`.
- **Dados coletados:**

| Categoria (nome na Play Console) | Obrigatório? | Finalidade |
|---|---|---|
| Informações pessoais: Nome, Endereço de e-mail | Opcional (só contas convidadas) | Funcionalidade do app; Gerenciamento da conta |
| Fotos e vídeos: Fotos | Opcional | Funcionalidade do app |
| Atividade no app: Interações no app; Outros conteúdos gerados pelo usuário (favoritos) | Interações: coletadas de todos os usuários que não ativaram "não rastrear"; Favoritos: opcional | Análise (interações); Funcionalidade do app (favoritos) |
| Informações e desempenho do app: Outros dados de desempenho | Coletado | Análise |

**Declaração de app de saúde (Google Play, Conteúdo do app → Apps de saúde):**
- marque **"Informações e serviços de saúde"**, no sentido de diretório informativo;
- deixe desmarcado "dispositivo médico" e "pesquisa em saúde";
- o app não é dispositivo médico e não oferece diagnóstico nem tratamento.

**Criptografia (App Store):** já declarado no `Info.plist` (`ITSAppUsesNonExemptEncryption = false`, só HTTPS padrão). A pergunta de exportação não aparece a cada envio.

**Anúncios:** o app não exibe anúncios de redes de publicidade. Os destaques comerciais são conteúdo próprio e identificado. Na Play Console, responda "Não contém anúncios".

## 6. Notas para o revisor (copiar no campo "Notas" da App Store e "Instruções de acesso" da Play)

> O Guia Saúde é o diretório de saúde de Piumhi (MG), com dados conferidos em fontes
> públicas. Funciona sem internet (o diretório vem no app), abre telefone, WhatsApp, mapas e
> compartilhamento nativos, toca o podcast e abre a revista digital.
>
> O login é apenas para profissionais, estabelecimentos e anunciantes convidados pela
> equipe (não há cadastro aberto). Para revisar a área logada ("Meu painel"), use a conta de
> demonstração:
> E-mail: [CONTA DE DEMONSTRAÇÃO]  Senha: [SENHA]
> A exclusão da conta pode ser solicitada em Minha conta → "Solicitar exclusão da conta".

**Antes do envio, crie a conta de demonstração.** No painel, em *Usuários → Convidar pessoa*, convide um e-mail seu com o papel **Profissional**, vinculado a um perfil de teste. Defina a senha pelo convite e preencha os campos acima. A Apple recusa apps com login sem conta de teste.

> **Regra 4.2 da Apple.** A Apple recusa apps que são só um site dentro de um app. O Guia
> Saúde tem funções nativas e uso sem internet (as notas acima explicam). Se mesmo assim
> houver recusa, responda pela Central de Resoluções destacando esses pontos.

## 7. Antes de enviar — teste no celular

Use o roteiro de teste do app que está no fim de [mobile-apps.md](mobile-apps.md#etapa-15-dados-vivos-favoritos-e-links-diretos), mais:

- [ ] Fonte grande do sistema e leitor de tela (VoiceOver no iPhone, TalkBack no Android)
- [ ] Entrar com a conta de demonstração e abrir Meu painel, Meu plano e Relatório
- [ ] Sair da conta e entrar de novo

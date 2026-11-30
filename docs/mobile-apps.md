# Aplicativos do Guia Saúde

O portal usa uma única base para três formatos:

- site responsivo;
- PWA instalável pelo navegador;
- aplicativos Android e iOS empacotados com Capacitor.

## Identidade do aplicativo

- Nome: `Guia Saúde`
- Identificador: `br.com.guiasaude.portal`
- Conteúdo web empacotado: `out`

O identificador deve permanecer estável após a primeira publicação nas lojas.

## Gerar e sincronizar

```bash
npm install
npm run build:app
```

O comando valida o diretório, a busca, a auditoria e o podcast antes de atualizar os projetos nativos.

## Android

Requer Android Studio, SDK Android e uma versão atual do JDK compatível com o Android Gradle Plugin.

```bash
npm run app:android
```

No Android Studio, selecione um emulador ou aparelho para testar. Para a Play Store, gere um Android App Bundle assinado e mantenha a chave de assinatura em armazenamento seguro, fora do repositório.

## iOS

Requer Xcode, uma conta Apple Developer e configuração de assinatura.

```bash
npm run app:ios
```

No Xcode, escolha a equipe de desenvolvimento, teste em simulador e aparelho e envie a versão pelo fluxo Archive/Distribute App.

## Atualizações do portal

Depois de qualquer mudança no conteúdo ou na interface, execute novamente:

```bash
npm run build:app
```

Isso copia a versão mais recente do portal para Android e iOS. Ícones ou telas de abertura só precisam ser regenerados quando a identidade visual mudar:

```bash
npm run app:assets
```

## Revista no aplicativo

As páginas da revista não vão no pacote do app: `build:app` as remove (`scripts/strip-app-magazine.mjs`) e o leitor as busca em `https://www.guiasaude.app.br/revista/...`, carregando só a página aberta e as vizinhas. As capas continuam no pacote. Sem internet, o leitor avisa e oferece "Tentar novamente". Uma edição nova publicada no site aparece no app sem nova versão na loja.

Para adicionar uma edição, coloque as páginas (`page-001.jpg`, `page-002.jpg`...) e a capa em `public/revista/`, rode `npm run revista:webp` para convertê-las em WebP e registre a edição em `magazineEditions` (`lib/data.ts`).

## PWA

O manifesto e o service worker permitem instalar o Guia Saúde pela tela inicial. As páginas já visitadas e os recursos estáticos utilizados ficam disponíveis no cache; quando há conexão, a navegação busca sempre a versão mais recente.

## Experiência no aplicativo

O aplicativo oferece navegação inferior com acesso rápido ao início, busca, favoritos e conteúdos.

Os favoritos ficam no aparelho. Se a pessoa entrar com uma conta, a lista também é guardada na conta e aparece em todos os aparelhos dela (etapa 15). Sem login, nada é enviado. A política de privacidade precisa descrever esse funcionamento: ver `docs/etapas/14-15-ativacao-codex.md`.

## Antes de enviar às lojas

O passo a passo completo, com textos da ficha, respostas de privacidade e capturas de tela, está em [docs/lojas.md](lojas.md).


- confirmar que `br.com.guiasaude.portal` será o identificador definitivo;
- testar telefone, WhatsApp, mapas, compartilhamento e links externos em aparelhos reais;
- preparar nome, descrição, categoria, classificação etária e capturas de tela;
- informar a política pública em `https://www.guiasaude.app.br/privacidade/`;
- gerar e guardar com segurança a chave de assinatura do Android;
- configurar a equipe e os certificados da conta Apple Developer;
- preencher as declarações de privacidade e conteúdo de saúde nas duas lojas.

## Dados dos perfis atualizados sem nova versão

O pacote do app traz todos os perfis, mas os dados de cada perfil (contatos, WhatsApp, foto, endereço, textos) também são publicados em `https://www.guiasaude.app.br/app-data/profiles.json` a cada deploy da Vercel (`scripts/export-app-data.ts`).

- No app (Capacitor), a página do perfil consulta esse arquivo e usa a versão online quando ela é mais nova que o pacote. O resultado fica em cache por 1 hora e o app funciona normalmente sem internet.
- No site, nada muda: a página já é gerada a cada deploy.
- Para corrigir um perfil: altere os dados em `lib/data`, faça o merge e aguarde o deploy da Vercel. Os aplicativos passam a mostrar a correção sem enviar nova versão às lojas.
- Perfis e estabelecimentos novos (etapa 15): o build também publica `/app-data/catalog.json`. No app, a busca e a lista de clínicas e serviços usam esse catálogo quando ele é mais novo que o pacote. Um perfil que não veio no pacote abre em `/perfil/?s=<slug>` com os dados do site. Os retirados somem na próxima abertura com internet. Não é preciso nova versão na loja.
- Matérias continuam dentro do pacote; uma matéria nova aparece no app na versão seguinte.
- Podcast: a lista vem de `/app-data/podcasts.json`; episódios novos do YouTube entram a cada deploy da Vercel (ver [sem-github-actions.md](sem-github-actions.md)).
- Revista: as páginas são lidas do site (ver "Revista no aplicativo").

## Chave pública do Supabase nos aplicativos

Os aplicativos embutem, no momento do build, a chave **pública** (publishable) do Supabase, usada no login e na área restrita. Ela **não fica no código-fonte**.

- **Build local:** copie `.env.example` para `.env.local` (fora do Git) e preencha `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com a chave `sb_publishable_…` (Supabase → Settings → API Keys).
- **Workflows do GitHub** (Android e iOS, disparo manual): cadastre a mesma chave em *Settings → Secrets and variables → Actions → Variables*, com o nome `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. É uma variável, não um segredo, porque a chave é pública.
- O build **falha** se a chave estiver ausente ou se alguém colocar por engano uma chave privilegiada (`sb_secret_…` ou `service_role`). Quem faz essa verificação é `scripts/check-public-env.mjs`.

**Atualização pendente das lojas.** As versões já instaladas levam a chave antiga, que não está mais registrada. O conteúdo público continua funcionando, mas o login dentro do app só volta numa nova versão gerada com a chave atual. Gere e publique as novas versões **depois** de concluída a integração da etapa 10, com autorização.

## Etapa 15: dados vivos, favoritos e links diretos

| Recurso | Como funciona | O que falta para ativar |
|---|---|---|
| Catálogo vivo (`/app-data/catalog.json`) | Busca e serviços usam o catálogo do site quando ele é mais novo que o pacote. Funciona sem internet, com o pacote ou o cache de 1 hora | Nada, além da publicação do site |
| Perfis novos (`/perfil/?s=`) | Página do app que mostra o perfil publicado depois do build | Nada, além da publicação do site |
| Favoritos sincronizados (`user_favorites`) | Com login, junta aparelho e conta na primeira vez; depois a conta vale. Sem login, nada muda | Aplicar a migration `20261203100000_etapa15_favoritos.sql` |
| Links do site que abrem no app | Android: `intent-filter` com `autoVerify`. iOS: `App.entitlements` (Associated Domains). O app abre o caminho certo pelo plugin `@capacitor/app` | `ANDROID_CERT_SHA256` e `APPLE_TEAM_ID` na Vercel (geram os arquivos em `/.well-known/`); capability Associated Domains na conta Apple |
| Medição de uso no app | Mesmo coletor do site, com `source = app` e o evento `app_open` | Build do app com `NEXT_PUBLIC_ANALYTICS_URL` (depois da ativação da etapa 14) |

Checklist de teste em aparelho real, antes de enviar às lojas:

1. Abrir sem internet: início, busca, perfil e favoritos funcionam.
2. Com internet: um perfil alterado no site aparece atualizado no app.
3. Telefone, WhatsApp, mapa e compartilhar abrem os apps do aparelho.
4. Entrar com uma conta de teste, salvar um favorito e conferir em outro aparelho.
5. Abrir pelo navegador ou pelo WhatsApp um link `https://www.guiasaude.app.br/profissionais/<slug>/`: deve abrir no app (depois de publicados os arquivos `.well-known`).
6. Revista: abrir uma edição e folhear.

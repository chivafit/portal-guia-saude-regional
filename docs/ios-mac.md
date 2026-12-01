# iOS no seu Mac — compilar, testar e enviar ao TestFlight

Siga na ordem. Os comandos ficam em blocos separados, para copiar e colar no Terminal.

**Antes de começar:**
- um Mac com o Xcode atual instalado pela App Store do Mac;
- a conta Apple Developer ativa (ver [lojas-contas.md](lojas-contas.md));
- um iPhone com cabo, para o teste em aparelho.

## 1. Baixar o projeto e conferir o Mac (uma vez)

```bash
git clone https://github.com/chivafit/portal-guia-saude-regional.git
```

```bash
cd portal-guia-saude-regional
```

```bash
cp .env.example .env.local
```

Abra o `.env.local` num editor de texto e preencha `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` com a chave `sb_publishable_…`. Ela fica no Supabase, em *Settings → API Keys*, e é a chave **pública**. Nunca cole ali uma chave `sb_secret_`.

Se a medição de uso (etapa 14) já estiver ativada pelo Codex, acrescente esta linha:

```
NEXT_PUBLIC_ANALYTICS_URL=https://mzhoocsabzcfrcyuhjoa.supabase.co/functions/v1/collect
```

Depois instale as dependências e confira o Mac:

```bash
npm ci
```

```bash
bash scripts/ios-preflight.sh
```

O script lista o que falta: Xcode, Node 24, chave ou dependências. Resolva até aparecer "Pronto".

## 2. Gerar o app e abrir no Xcode

```bash
npm run app:ios
```

O comando:
1. gera o site;
2. roda todos os testes;
3. copia o resultado para o projeto iOS;
4. abre o Xcode.

Na primeira vez, o Xcode baixa os pacotes do Capacitor, o que leva alguns minutos.

## 3. Assinatura e capacidades (uma vez)

No Xcode, clique no projeto **App** e depois no alvo **App**, na aba *Signing & Capabilities*:

1. Marque **Automatically manage signing** e escolha em **Team** a equipe da conta Apple Developer.
2. Confira o **Bundle Identifier**: `br.com.guiasaude.portal`.
3. A capacidade **Associated Domains** já vem configurada, com `applinks:www.guiasaude.app.br` e `applinks:guiasaude.app.br`. Se o Xcode mostrar aviso, clique em *Try Again* ou *Fix*: ele registra a capacidade na sua conta sozinho.
4. Anote o **Team ID**. Ele aparece em developer.apple.com → *Membership details* e tem 10 letras e números. Envie ao Codex: ele vira `APPLE_TEAM_ID` na Vercel e faz os links do site abrirem no app.

## 4. Testar no simulador e no iPhone

1. No alto do Xcode, escolha um simulador (por exemplo, iPhone 16) e clique em ▶︎ (*Run*).
2. Conecte o iPhone pelo cabo. Na primeira vez, aceite "Confiar neste computador". No iPhone, ative *Ajustes → Privacidade e Segurança → Modo de Desenvolvedor*.
3. Escolha o iPhone no alto do Xcode e clique em ▶︎.
4. Faça o roteiro de teste da seção 7 de [lojas.md](lojas.md) e o checklist de [mobile-apps.md](mobile-apps.md#etapa-15-dados-vivos-favoritos-e-links-diretos).

## 5. Enviar ao TestFlight e à revisão

1. Em *App → General → Identity*, aumente o **Build** a cada envio: 1, 2, 3… A **Version** começa em 1.0.
2. No alto, escolha **Any iOS Device (arm64)**.
3. Menu *Product → Archive*. Quando terminar, abre o *Organizer*.
4. *Distribute App → App Store Connect → Upload*. Aceite as opções padrão.
5. Em 10 a 30 minutos, o build aparece em appstoreconnect.apple.com → *Apps → Guia Saúde → TestFlight*.
6. Instale pelo app **TestFlight** no iPhone e repita o teste rápido.
7. Na aba *App Store*:
   - preencha a ficha (textos, capturas, privacidade e notas para o revisor) com o kit de [lojas.md](lojas.md);
   - escolha o build;
   - clique em **Enviar para revisão**.

O envio à revisão publica o app quando ele for aprovado. Faça isso só quando decidir lançar.

## Problemas comuns

| Mensagem | O que fazer |
|---|---|
| "No account for team" | Xcode → *Settings → Accounts* → entre com o Apple ID da conta de desenvolvedor |
| "Provisioning profile doesn't include the Associated Domains capability" | Em *Signing & Capabilities*, clique em *Try Again*. Se continuar, em developer.apple.com → *Identifiers* → `br.com.guiasaude.portal`, marque *Associated Domains* e salve |
| Falha em `npm run app:ios` por chave do Supabase | Confira o `.env.local` (passo 1) |
| Build recusado por número repetido | Aumente o **Build** (passo 5.1) |
| Tela branca no app | Rode `npm run app:ios` de novo, para copiar a versão mais nova do site |

# Ativação das etapas 14 e 15 em produção — requisitos para o Codex

> **Atualização de 01/12/2026.**
> - A Iara aprovou o **texto da Política de Privacidade**. A página `/privacidade/` atualizada está no PR da entrega final e é publicada junto com o site no pacote C.
> - Os pacotes A, B e C continuam dependendo da **autorização de publicação da Iara**, que vale para todos de uma vez.
> - O roteiro de aceite da equipe está em `docs/operacao/roteiro-aceite-operacional.md`. As etapas **C3** e **G5** pedem uma publicação do site durante o aceite.
> - O kit das lojas está em `docs/lojas.md`, `docs/lojas-contas.md` e `docs/ios-mac.md`. Quando a Iara enviar `ANDROID_CERT_SHA256` e `APPLE_TEAM_ID`, cadastre os dois na Vercel (Production) e publique, também com autorização dela.

## Ordem sugerida, depois da autorização

1. Pacote A (migrations 14 e 15) → conferências.
2. Pacote B (Edge Function `collect`) → teste com `curl`.
3. Pacote C: publicar a `main` com a política nova e `NEXT_PUBLIC_ANALYTICS_URL`.
4. Durante o aceite operacional: publicações sob demanda (C3 e G5).
5. Valores das lojas: cadastrar `ANDROID_CERT_SHA256` e `APPLE_TEAM_ID` na Vercel e publicar.

Este documento é a entrega ao Codex, que cuida da infraestrutura e da publicação. Ele lista o que precisa ser feito para ativar as etapas 14 e 15. Nada aqui foi aplicado em produção.

Cada passo depende de autorização da Iara, e os passos estão agrupados para pedir uma autorização só. Os detalhes estão em `14-entrega.md`, `13-entrega.md` e na seção "Etapa 15" de `../mobile-apps.md`.

## Pacote de autorização A — banco (aplicar juntos, na ordem)

| Ordem | Migration | O que cria | Risco |
|---|---|---|---|
| 1 | `20261202100000_etapa14_analytics.sql` | `analytics_events` e `analytics_daily`, sem leitura pela API; `analytics_ingest` (só `service_role`); `analytics_rollup`, `admin_analytics` e `my_metrics` | Só aditiva. Nenhuma tabela existente muda |
| 2 | `20261203100000_etapa15_favoritos.sql` | `user_favorites` com RLS (cada conta só acessa a própria lista), limite de 200 | Só aditiva |

Para manter o histórico alinhado com o repositório, registre a versão do arquivo em `supabase_migrations.schema_migrations`, como foi feito com `20261130171206` e `20261201100000`.

Depois de aplicar, confira:
- `select public.analytics_ingest('[]')` com o papel `anon` deve ser negado;
- `select * from public.user_favorites` com o papel `anon` deve ser negado;
- o `get_advisors` de segurança não deve ter alerta novo.

Rollback: as duas migrations só criam objetos. Para desfazer, basta `drop` das tabelas e funções criadas, e nenhum outro dado é afetado.

## Pacote de autorização B — Edge Function `collect`

- Código: `supabase/functions/collect/` (`index.ts` e `sanitize.ts`).
- Deploy com **`verify_jwt = false`**. A função é pública e só aceita as origens do Guia Saúde e do app.
- Usa a `SUPABASE_SERVICE_ROLE_KEY` injetada pelo Supabase. Não exige segredo novo.
- Teste depois do deploy:

```bash
curl -i -X POST -H "Origin: https://www.guiasaude.app.br" -H "content-type: text/plain" --data '{"events":[{"kind":"view","page_type":"home"}]}' https://mzhoocsabzcfrcyuhjoa.supabase.co/functions/v1/collect
```

- Esperado: `204`, e uma linha nova em `analytics_events`.
- O mesmo envio com `Origin: https://exemplo.com` deve dar `403`.

## Pacote de autorização C — ligar a medição no site (depois de A e B e do texto jurídico)

1. Vercel, Production: `NEXT_PUBLIC_ANALYTICS_URL=https://mzhoocsabzcfrcyuhjoa.supabase.co/functions/v1/collect`.
2. A política de privacidade aprovada já está no código (`app/privacidade/page.tsx`), com medição de uso, favoritos sincronizados e contas convidadas. Ela vai junto na publicação.
3. Nova publicação. Depois, em **Indicadores → Uso do portal**, clicar em **Atualizar números** e conferir se as contagens batem com uma navegação de teste.
4. **Resumo diário:** enquanto `pg_cron` estiver adiado, a Central de Publicação pode chamar `analytics_rollup()` a cada publicação, com chave de serviço. A função é idempotente e recalcula só os últimos 90 dias. Esse ponto é opcional: o botão do painel faz o mesmo.

## Etapa 15 — o que depende da Central e das lojas

- **Dados vivos do app:**
  - o build passa a publicar `/app-data/catalog.json`, com profissionais e estabelecimentos, ao lado de `profiles.json` e `podcasts.json`;
  - a cada publicação pela Central, o app passa a mostrar perfis e estabelecimentos novos, a ocultar os retirados e a abrir perfis novos em `/perfil/?s=`, sem nova versão na loja;
  - **requisito para a Central:** o export do site deve continuar rodando `scripts/export-app-data.ts` (já está em `build:pages`).
- **Links do site que abrem no app:**
  - o build gera `/.well-known/assetlinks.json` e `/.well-known/apple-app-site-association` quando existem estas variáveis na Vercel (Production):
    - `ANDROID_CERT_SHA256`: a impressão digital SHA-256 do certificado de assinatura da Play Console (*Integridade do app → Assinatura de apps*);
    - `APPLE_TEAM_ID`: o Team ID da conta Apple Developer;
  - `vercel.json` já serve o arquivo da Apple com `Content-Type: application/json`;
  - sem essas variáveis, os links continuam abrindo no navegador, sem erro.
- **Builds de loja:** usam a chave pública atual (`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) e, se a medição estiver ligada, `NEXT_PUBLIC_ANALYTICS_URL`. Para o envio às lojas, siga `../lojas.md`.

## O que não é do Codex

- Contas das lojas, keystore e Team ID: Iara.
- Texto jurídico da política: Iara e o jurídico.
- Builds e testes do app: Claude. Ver o PR da etapa 15.

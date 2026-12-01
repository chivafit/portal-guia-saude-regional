# Etapa 14 — entrega

Medição de uso própria, conforme `13-15-especificacoes.md`. Não usa cookies, não usa serviço pago e não identifica pessoas.

## O que é medido

| Evento | Quando | O que é guardado |
|---|---|---|
| `view` | Abertura de página pública: início, perfil, estabelecimento, matéria, podcast, revista, cidade, busca ou Anuncie | Dia, tipo de página e slug |
| `contact_click` | Clique em telefone, WhatsApp, mapa ou e-mail | Dia, perfil (o da página ou o do cartão da busca) e canal |
| `search` | Busca, 1,5 s depois da última digitação | Dia, termo normalizado e quantidade de resultados |
| `lead` | Envio do formulário do Anuncie | Dia |
| `app_open` | Abertura do aplicativo | Dia |
| `vital` | Web Vitals: LCP, INP, CLS, FCP e TTFB | Dia, tipo de página, métrica e valor |

O que **não** é guardado: IP, navegador, identificador de visitante, sessão, horário exato, origem do acesso ou qualquer dado de conta. Termos de busca com 5 ou mais dígitos são descartados, porque podem ser telefone, CPF ou registro. As páginas privadas (painel, administração e login) não são medidas.

A medição respeita os sinais "não rastrear" do navegador (Do Not Track e Global Privacy Control). Nada é guardado no navegador: os eventos vão em lote, por `sendBeacon`.

## Como funciona

1. O site envia lotes para a Edge Function `collect` (`supabase/functions/collect/`). A função:
   - aceita só as origens do Guia Saúde e o app;
   - recebe até 20 eventos e 8 KB por lote;
   - aplica um limite de 120 eventos por minuto, calculado em memória com um resumo do IP que muda a cada hora e nunca é gravado.
2. A função grava pela `analytics_ingest`, que só a chave de serviço pode chamar.
3. **Atualizar números** (em Indicadores, ou pela publicação) roda `analytics_rollup`. Ela:
   - consolida os eventos por dia em `analytics_daily`. Os Web Vitals ficam como distribuição em faixas (50 ms até 2 s; 100 ms até 6 s; 500 ms acima; CLS em centésimos). Assim, o p75 de qualquer período é calculado sobre todas as amostras somadas, com erro de no máximo uma faixa;
   - só recalcula os últimos 90 dias. Os agregados mais antigos não podem ser refeitos e ficam preservados;
   - apaga eventos brutos com mais de 90 dias;
   - apaga agregados com mais de 5 anos.
4. Leitura, sempre agregada:
   - `admin_analytics`, para a equipe, em **Indicadores → Uso do portal**: totais, perfis mais vistos e mais contatados, cliques por canal, buscas sem resultado, buscas mais feitas, acessos por seção e Web Vitals (p75 com a referência de "bom");
   - `my_metrics`, para o titular, em `/painel/relatorio/`: visualizações e cliques por mês, só do próprio cadastro, com CSV.

Na página estática `/anuncie/`, o build injeta um trecho mínimo com as mesmas regras (visualização, pedido e clique no WhatsApp). O arquivo de origem `site-publico/` não muda.

## Desligado por padrão

Sem `NEXT_PUBLIC_ANALYTICS_URL` no build, nada é enviado e nada é injetado. O merge desta etapa não liga a medição.

## Para ligar em produção

1. Merge do PR.
2. Aplicar a migration `20261202100000_etapa14_analytics.sql`, com autorização.
3. Publicar a Edge Function `collect` com `verify_jwt = false`, com autorização.
4. Publicar a Política de Privacidade aprovada (já incorporada em `app/privacidade/page.tsx`).
5. Definir, na Vercel, em Production: `NEXT_PUBLIC_ANALYTICS_URL=https://mzhoocsabzcfrcyuhjoa.supabase.co/functions/v1/collect`. Depois, nova publicação.
6. Aceite:
   - abrir alguns perfis, clicar em contatos e buscar um termo inexistente;
   - em Indicadores, clicar em **Atualizar números**;
   - conferir que as contagens batem e que a busca aparece em "Buscas sem resultado".

## Testes

- `npm run test:etapa14`, em Postgres isolado. Confere que:
  - anônimos e usuários não gravam nem leem os eventos brutos;
  - o lote é validado: inválidos são ignorados, campos extras como IP e user agent não existem na tabela, termos com telefone são descartados e o lote tem no máximo 50 itens;
  - a agregação é idempotente e a soma bate com os eventos;
  - o p75 do LCP é calculado;
  - o titular vê só o próprio cadastro;
  - a retenção de 90 dias funciona.
- `tests/analytics/analytics.test.ts`: tipo de página, canal do link, "não rastrear", sanitização do coletor, origens, trecho do Anuncie e CSV do relatório.
- Build com a medição apontada para um endereço de teste, conferido no navegador. Detalhes no PR.

## Texto da Política de Privacidade (aprovado em 01/12/2026, incorporado em `/privacidade/`)

> **Medição de uso do portal.** Para entender quais páginas e serviços são mais procurados e melhorar o Guia Saúde, contamos de forma agregada as páginas visitadas, os cliques em botões de contato (telefone, WhatsApp, mapa), as buscas realizadas e indicadores de velocidade das páginas. Essa medição não usa cookies, não cria identificador do visitante e não guarda endereço IP, tipo de aparelho ou navegador. Termos de busca que contenham números de telefone ou documentos são descartados. Os dados são tratados com base no legítimo interesse (art. 7º, IX, da LGPD), ficam em nossa própria infraestrutura e não são compartilhados com terceiros. Os registros diários são apagados após 90 dias, e os totais consolidados são mantidos por até 5 anos. Se o seu navegador enviar o sinal "não rastrear" (Do Not Track ou Global Privacy Control), nenhuma medição é feita. Profissionais e anunciantes veem apenas os totais do próprio cadastro.

## Fica para depois

- "Buscas em que apareceu", para o titular: exige registrar os resultados de cada busca. Fica para uma decisão futura.
- Agendamento automático do resumo diário: `pg_cron` está adiado por decisão. Por enquanto, o resumo é feito pelo botão ou na publicação.

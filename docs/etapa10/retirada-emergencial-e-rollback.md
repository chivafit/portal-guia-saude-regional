# Retirada emergencial e rollback

Procedimento **manual**, conforme decisão de 2026-11-29. Vale enquanto não houver fila automática (Deploy Hook, Vault, `pg_cron` e `pg_net` adiados).

> **Hoje** o portal público é gerado a partir do **código** (fonte estática). Nada do banco aparece no site, e o snapshot editorial está em `null`. Portanto, despublicar no painel **não** retira nada do site atual. A retirada é feita no código, na borda da Vercel e nos arquivos.
>
> Quando a fonte passar a ser o banco, valem as mesmas alavancas: o passo 2 passa a ser "despublicar no painel e gerar novo deploy".

Bloquear uma URL **não basta**. Um conteúdo aparece em várias superfícies, e cada uma tem sua alavanca:

| Superfície | Onde o conteúdo aparece | Alavanca imediata (minutos) | Retirada definitiva |
|---|---|---|---|
| Página individual | `/profissionais/<slug>/`, `/empresas/<slug>/`, `/materias/<slug>/`… | Regra de Firewall da Vercel bloqueando o caminho (passo 1) | Novo deploy sem o registro: a página deixa de existir (404) |
| Listagens e destaques | Início, `/buscar/`, `/cidades/piumhi/`, `/profissionais-destaque/`, páginas de estabelecimento | Nenhuma imediata: o HTML é estático. Se for crítico, bloquear também a listagem com o Firewall até o deploy | Novo deploy |
| Busca e sugestões | Índice serializado no HTML e no JavaScript de `/buscar/` | Igual às listagens | Novo deploy |
| Sitemap | `/sitemap.xml` | — | Novo deploy, depois **remoção no Google Search Console** (Remoções → Nova solicitação) |
| Dados dos apps | `/app-data/profiles.json`, `podcasts.json` (`max-age` de 5 min) | — | Novo deploy. O app trata o perfil ausente como retirado e segue os redirecionamentos |
| Apps instalados sem internet | Dados empacotados na versão da loja | **Limite:** não há apagamento remoto | Some ao reconectar, ou na próxima versão do app |
| Imagens públicas no Storage | `…supabase.co/storage/v1/object/public/<bucket>/…` | Mover o objeto para uma pasta privada ou apagá-lo (passo 4) | Idem. A CDN pode manter cache por até 1 h |
| Arquivos em `public/` do repositório | `/professionals/<slug>.jpg`, `/brands/…`, `/revista/…` | Firewall bloqueando o caminho do arquivo | Commit removendo o arquivo e novo deploy |
| Cache de busca externo (Google) | Resultado e snippet | — | Search Console: remoção temporária e solicitação de nova indexação |

## Passo a passo

1. **Bloqueio na borda (segundos), Vercel → projeto → Firewall → Custom Rules → Add Rule:**
   - *If* `Request Path` `equals` `/profissionais/<slug>/`, e mais uma regra para o mesmo caminho sem a barra final;
   - *Then* `Deny`. Salve e publique a regra;
   - repita para as imagens do conteúdo, se forem arquivos de `public/`;
   - confira com uma janela anônima: a resposta deve ser 403.
2. **Retirada definitiva (cerca de 5 min de build):**
   - remova ou marque o registro como não publicado na fonte atual (`lib/data`), por PR curto;
   - faça o merge e aguarde o deploy de produção ficar READY;
   - confira a página (404), as listagens, a busca, o sitemap e `/app-data/profiles.json`. O comando abaixo deve retornar vazio:
     ```bash
     curl -s https://www.guiasaude.app.br/app-data/profiles.json | grep -c '<slug>'
     ```
   - se o build falhar, **mantenha a regra do Firewall**: a versão anterior, com o conteúdo, continua no ar.
3. **Fonte banco (no futuro):** despublique ou arquive no painel e faça um novo deploy de produção. Nunca reative um snapshot antigo nem use dados antigos como alternativa: isso devolveria ao site o conteúdo retirado.
4. **Arquivos no Storage:**
   - **Painel:** em Biblioteca de mídia, arquive o registro.
   - **Supabase:** em Storage → bucket, mova o objeto para uma pasta de quarentena fora dos buckets públicos, ou apague-o se a exclusão for autorizada.
   - **Cache:** aguarde a expiração da CDN, que pode levar até 1 h.
5. **Google:** Search Console → Remoções → remoção temporária da URL. Depois do deploy, solicite nova indexação do sitemap.
6. **Retirar a regra do Firewall** só depois que o passo 2 estiver confirmado em produção.

## Rollback do frontend (Vercel)

- **Painel da Vercel:** Deployments → deploy anterior saudável → **Instant Rollback**. A troca leva segundos, sem novo build. A referência saudável atual é `f423b72` (READY).
- O rollback do frontend **não** reverte o banco. Confira a compatibilidade com o esquema atual: as migrations da etapa 10 são aditivas, então frontends anteriores continuam funcionando.
- Depois do rollback, confira:
  - a home, o login e o `/admin/`;
  - o sitemap e `/app-data`;
  - que o JavaScript só contém a chave publishable.

## Rollback do banco

| Mudança | Como reverter | Observação |
|---|---|---|
| Camada pública (`20261130100000_public_layer`, aplicada) | Instruções ao final da migration: remover as views e as colunas `public_data`, restaurar o SELECT de tabela para `anon` | Reabre a exposição de colunas internas se houver registros publicados. Use só em emergência e com o portal ainda na fonte estática |
| Metadados editoriais (`20261130101000`, não aplicada) | `supabase/rollback/20261130101000_public_editorial_metadata.sql` | Exporte posições e datas antes, se tiverem sido editadas |
| Dados | Restaurar o **backup real** (pendente, Codex) em ambiente isolado, conferir e só então em produção | Plano Free: não há backup automático nem PITR |

## Chaves

- **Publishable vazada ou inválida:** crie uma nova em Supabase → Settings → API Keys. Atualize `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` na Vercel (Production e Preview) e na variável do GitHub, refaça o deploy e só então desative a antiga.
- **Secret vazada:** revogue-a imediatamente no painel do Supabase. Nenhum componente do frontend usa chave secreta.
- **Chaves legadas** (anon e service_role JWT): continuam ativas por decisão. A Edge Function `admin-invite` usa a `service_role` injetada pelo Supabase. Antes de desativar as legadas, migre a função para as chaves novas e teste os convites.

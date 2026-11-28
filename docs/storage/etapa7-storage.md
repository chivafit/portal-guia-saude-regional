# Etapa 7 — Supabase Storage

Projeto `guia-saude` (`mzhoocsabzcfrcyuhjoa`), plano **Free** (organização `analyzai`).
Data: 2026-11-28. **Etapa concluída.** Arquitetura híbrida aprovada: flipbooks
e imagens otimizadas de publicação continuam na Vercel; o Supabase Storage é o
repositório da mídia administrável. O portal em produção não foi alterado e
nenhum arquivo do repositório foi excluído.

## Situação

| Item | Estado |
|---|---|
| Inventário (838 arquivos) | ✅ `docs/storage/media-inventory.csv` |
| Buckets e políticas | ✅ criados e testados (migration `20261128200000`) |
| Envio ao Storage | ✅ 96/96 arquivos, 0 erros, 0 conflitos, SHA-256 conferido em cada URL pública |
| Catálogo `media_assets` | ✅ 96 itens aprovados (53 fotos, 21 podcast, 11 matérias, 10 revistas, 1 logo) |
| Referências no banco | ✅ 75 colunas apontando para o Storage (migrations `20261128201000`–`20261128203000` + payload) |
| Manifesto | ✅ `docs/storage/media-manifest.json` (origem ↔ destino ↔ SHA-256) |
| Credencial | ⚠️ a chave usada foi colada no chat: **revogar** (ver `credencial-segura.md`) |

Conferência final no banco: 0 referências sem objeto, 0 objetos sem catálogo,
0 divergências de tamanho, 0 fotos ainda em caminho local, snapshots JSONB com
os caminhos originais preservados, 0 registros publicados, Security Advisor sem
alertas. Leitura pública com CDN (`cache-control: public, max-age=86400`,
`cf-cache-status: HIT`); upload e listagem sem chave recusados.

## 1. Inventário

`npm run storage:inventory` → `docs/storage/media-inventory.csv` (caminho, bytes,
formato, dimensões, transparência, SHA-256, tipo, cadastro, bucket/destino,
decisão, referências) e `docs/storage/media-inventory-summary.json`.

| Tipo | Arquivos | Volume | Decisão |
|---|---:|---:|---|
| Páginas de flipbook (10 edições) | 682 | 41,5 MB | **manter na Vercel** |
| Ativos do site (marca, ícones, banners, heros, OG) | 48 | 23,3 MB | manter na Vercel |
| Fotos de profissionais | 53 | 8,8 MB | migrar → `professional-photos` |
| Imagens de podcast (convidados) | 21 | 6,3 MB | migrar → `podcast-media` |
| Imagens de podcast sem uso | 4 | 0,8 MB | não migrar (órfãs) |
| Capas de matérias | 11 | 1,4 MB | migrar → `article-media` |
| Capas de revistas | 10 | 0,5 MB | migrar → `magazine-media` |
| Logo de estabelecimento (Drogaria Americana, SVG) | 1 | 1,5 KB | migrar preservando SVG |
| Placeholders | 6 | 4 KB | manter na Vercel |
| Outros (media kit PDF, `_credits.json`) | 2 | 13 KB | manter |
| **Total versionado** | **838** | **82,5 MB** | |

- **Fora do inventário**: as 512 variantes AVIF/WebP em `public/professionals/optimized/`
  são geradas no build (`optimize:professional-images`) e não são versionadas.
- **Imagens externas**: capas de podcast vêm do YouTube (`i.ytimg.com`) e
  funcionam; não foram copiadas (direitos e cache do YouTube).
- **Fotos inexistentes**: 97 profissionais usam iniciais geradas (data URI SVG),
  não arquivos.
- **PDFs da revista**: não existem no repositório (os links quebrados foram
  removidos na etapa 6). Quando houver, vão para `magazine-media/{edição}/edition.pdf`
  (bucket aceita PDF até 50 MB, limite do plano Free).
- **Referências quebradas**: 0.
- **Duplicados (SHA-256)**: 5 grupos, todos intencionais ou inofensivos:
  `app-icon-512.png` = `app-icon-maskable-512.png`;
  `brand/guia-saude-wordmark-primary.svg` = `brand/guia-saude-wordmark.svg`;
  capas 2014, 2016 e Destaque = página 1 do respectivo flipbook.
- **Órfãos (sem referência no código nem nos cadastros)**: 34 arquivos, 5,2 MB —
  14 SVGs de `ads/`, 5 de `brand/`, 3 de `supporters/`, 3 capturas
  `guia-saude-mobile-*-real.png` (4 MB), 4 imagens de podcast, `file/globe/window.svg`,
  `media-kit-guia-saude.pdf` e `profissionais/dra-graziele-paiz-clinica-medica/index.html`.
  **Não foram excluídos**; lista completa no resumo JSON para decisão editorial.

## 2. Buckets

| Bucket | Público | Limite | Tipos aceitos | Estrutura |
|---|---|---:|---|---|
| `professional-photos` | sim | 5 MB | webp, jpeg, png, avif | `{slug}/profile.webp` |
| `organization-media` | sim | 5 MB | + svg | `{slug}/logo.svg\|webp`, `{slug}/cover.webp` |
| `article-media` | sim | 10 MB | webp, jpeg, png, avif | `{slug}/cover.webp` |
| `magazine-media` | sim | 50 MB | + pdf | `{edição}/cover.webp`, `{edição}/edition.pdf`, `{edição}/pages/` |
| `podcast-media` | sim | 10 MB | webp, jpeg, png, avif | `{nome}/cover.webp` |
| `media-submissions` | **não** | 5 MB | webp, jpeg, png (sem SVG) | `{uid do anunciante}/...` |

Nenhum executável, HTML ou script é aceito (lista de MIME por bucket). SVG só em
`organization-media`, e o script recusa SVG com conteúdo ativo (`<script>`,
`on*=`, `javascript:`, `foreignObject`, `iframe`, `embed`, `object`).

## 3. Segurança (testada)

- Buckets públicos guardam **apenas material aprovado**; leitura pela URL
  pública, **sem política de listagem** (ninguém enumera o conteúdo).
- Escrita (upload/alteração/exclusão): só `app_metadata.guia_role = 'admin'`.
- Anunciantes (futuro): só enviam para a própria pasta em `media-submissions`
  (privado) e só leem os próprios envios. Publicação depende de moderação.
- `media_assets`: RLS, só administradores; `anon` sem permissão alguma.

| Teste (SQL simulando o papel) | Resultado |
|---|---|
| anônimo → upload em bucket público | bloqueado |
| anônimo → `media-submissions` | bloqueado |
| autenticado comum → upload | bloqueado |
| `user_metadata.guia_role = admin` (forjado) → upload | bloqueado |
| admin via `app_metadata` → upload | permitido |
| anunciante → própria pasta em `media-submissions` | permitido |
| anunciante → pasta de outro usuário | bloqueado |
| anunciante → bucket público | bloqueado |
| anônimo lendo `media_assets` | `permission denied` |
| Security Advisor | 0 alertas |

## 4. Otimização

Os arquivos otimizados ficam em `out/storage/optimized/` (conferência local); os enviados são exatamente esses (SHA-256 no manifesto).

| Bucket | Arquivos | Antes | Depois |
|---|---:|---:|---:|
| professional-photos (≤ 800×800) | 53 | 8,81 MB | 1,24 MB |
| podcast-media (≤ 1280 px) | 21 | 6,28 MB | 0,79 MB |
| article-media (≤ 1600 px) | 11 | 1,38 MB | 0,66 MB |
| magazine-media (≤ 1200 px, WebP mantido) | 10 | 0,49 MB | 0,49 MB |
| organization-media (SVG preservado) | 1 | 1,5 KB | 1,5 KB |
| **Total** | **96** | **16,96 MB** | **3,18 MB (−81%)** |

Nenhuma imagem foi ampliada (ex.: foto de 220×220 mantida). Transparência
preservada (`alphaQuality 100`). Conferência visual lado a lado sem perda
perceptível.

## 5. Scripts

- `scripts/storage/media-inventory.ts` — inventário (somente leitura).
- `scripts/storage/migrate-media.ts` — dry-run por padrão; `--apply` envia.
  Checksum (SHA-256) antes e depois; idêntico → pula; diferente → não sobrescreve
  sem `--overwrite`; manifesto gravado a cada arquivo (retomada); erros em
  `out/storage/media-errors.log`; valida cada envio baixando a URL pública;
  lista órfãos remotos. Manifesto final em `docs/storage/media-manifest.json`.
- `scripts/storage/build-media-references.ts` — gera, **somente para itens
  validados** do manifesto, o payload de `etl.apply_media_references`
  (`--preview` só para teste). Comandos: `npm run storage:inventory`,
  `npm run storage:migrate [-- --apply]`, `npm run storage:references`
  (carregam `.env.local` se existir).
- Credencial: ver [`credencial-segura.md`](credencial-segura.md).

## 6. Integração com o banco (aplicada)

- Funções em `etl` (privado): `apply_media_references(payload)` e
  `rollback_media_references([objetos])` — migrations `20261128201000`,
  `20261128202000` (rollback com escopo) e `20261128203000` (a URL gravada é a
  `publicUrl` validada do manifesto, campo `u`, aceita só se terminar em
  `/storage/v1/object/public/<bucket>/<objeto>`; URL inválida é recusada).
- Aplicado em 3 lotes: 96 linhas em `media_assets` (origem, destino, SHA-256 de
  origem e final, dimensões, status) e 75 colunas: `professionals.photo_url` (53),
  `articles.cover_url` (11), `magazines.cover_url` (10), `organizations.logo_url` (1).
  As 21 imagens de podcast só entram no catálogo (não há coluna de mídia para elas;
  as capas de episódio continuam no YouTube). A 14ª edição segue sem capa.
- Cada atualização só altera a coluna se ela ainda tiver o caminho original
  (reexecução não muda nada; edição manual não é sobrescrita).
- Snapshots JSONB (`public_profile`, `public_record`, `public_article`,
  `public_edition`, `public_episode`) **não são alterados**: guardam o caminho
  original para auditoria e rollback. Slugs e URLs canônicas intactos.
- Teste em transação (desfeita) com uma amostra de cada tipo:
  aplicar → URLs do Storage; reaplicar → nada muda, sem duplicar; rollback →
  caminhos originais restaurados e catálogo arquivado.

## 7. Desempenho e custos

- **Armazenamento**: 3,18 MB otimizados = 0,3% de 1 GB do plano Free. Mesmo
  com os flipbooks (41,5 MB) caberia, mas não compensa (abaixo).
- **Egress Free**: 5 GB não cacheado + 5 GB cacheado por mês. Uma leitura de
  flipbook ≈ 4–6 MB → ~1.000 leituras esgotariam a cota. Por isso os
  flipbooks ficam na CDN da Vercel (sem custo extra no plano atual).
- **Imagens administráveis**: média otimizada ≈ 33 KB. Ex.: 20 mil
  visualizações/mês × ~150 KB de imagens do Storage ≈ 3 GB/mês → dentro da cota.
- **Core Web Vitals**: hoje o portal entrega fotos em AVIF/WebP responsivas
  (96–480 px) geradas no build e servidas pela Vercel. O plano Free não tem
  *Image Transformations*; trocar o portal para as URLs do Storage serviria
  sempre a versão de até 800 px e abriria conexão com outra origem —
  **pior para LCP**. Recomendação: **arquitetura híbrida** — Storage como fonte
  da verdade das imagens administráveis (painel/anunciantes) e o build da Vercel
  gerando as variantes responsivas a partir dele. Mudança do portal fica para
  etapa futura.
- **Custos**: R$ 0 hoje. Pro (US$ 25/mês) só se o painel exigir transformações
  de imagem, arquivos > 50 MB ou egress acima da cota. Nada foi contratado.

## 8. Preparação para o painel (sem implementar)

- Caminhos fixos por slug (`{slug}/profile.webp`) permitem substituir o arquivo
  sem mudar referências; cache de 1 dia para a troca aparecer no mesmo dia.
- `media_assets.status` (`pending/approved/rejected/archived`), `submitted_by`,
  `reviewed_by`, `reviewed_at` suportam moderação.
- Fluxo previsto: anunciante envia para `media-submissions/{uid}/` → admin
  aprova → cópia para o bucket público → `media_assets` + coluna do cadastro.

## 9. Rollback

O portal não depende do Storage hoje, então o rollback é só de dados:

1. **Referências no banco** (SQL Editor ou MCP, como administrador):
   ```sql
   -- tudo o que foi migrado:
   select * from etl.rollback_media_references();
   -- ou só alguns objetos:
   select * from etl.rollback_media_references('["professional-photos/<slug>/profile.webp"]'::jsonb);
   ```
   Devolve `photo_url`, `logo_url`, `cover_image_url` e `cover_url` ao caminho
   original (`media_assets.source_path`) somente onde ainda apontam para a URL do
   Storage daquele item, e arquiva no catálogo apenas o que foi revertido (mais as
   imagens de podcast dentro do escopo). `out/storage/media-references-rollback.sql`
   já sai limitado aos objetos do payload gerado.
   Testado em transação: 1 item → (1 restaurada, 1 arquivada, 95 aprovados);
   reaplicar → status volta a `approved`; rollback total → (75 restauradas,
   96 arquivadas), estado idêntico ao anterior à aplicação.
   Para reaplicar: `npm run storage:references` e executar `out/storage/media-references.sql`.
2. **Portal**: nada a fazer — continua lendo `public/` (nenhum arquivo removido).
3. **Storage**: os objetos podem permanecer (inofensivos). Se for preciso
   remover, um administrador apaga pelo painel do Supabase (Storage → bucket).
   Buckets e políticas não afetam o portal.
4. **Snapshots JSONB** nunca foram alterados e servem de referência adicional.

## 10. Decisões registradas

- Arquitetura híbrida aprovada (flipbooks e variantes de publicação na Vercel).
- Os 34 arquivos sem uso são **preservados**; nada foi excluído.
- A foto atual de `jaqueline-viana-modesto-psicologia-piumhi` (220×220 px) é
  mantida até haver uma de melhor qualidade; não bloqueia a etapa.

## 11. Pendências reais

1. **Revogar a chave secreta usada** (colada no chat) e, para manutenções
   futuras, criar uma chave exclusiva seguindo `credencial-segura.md`.
2. Foto melhor de Jaqueline Viana Modesto, quando disponível: substituir em
   `public/professionals/` e rodar `npm run storage:migrate -- --apply --overwrite --only=professional-photos`.
3. PDFs e capa da 14ª edição, quando existirem → `magazine-media`.
4. Trocar o portal para consumir o Storage (via build) fica para etapa futura.

## 12. Conclusão

Etapa 7 concluída. PR #152 incorporado à `main` (merge `c4b737e`) e produção validada em READY:

- 96 arquivos no Storage e 75 referências em `media_assets`;
- portal público funcionando, com páginas principais em 200, imagens carregando e sitemap íntegro.

A chave secreta usada na migração não foi reutilizada depois disso. A revogação continua pendente, no painel do Supabase (item 1 acima). A etapa 8 reaproveita os 6 buckets e acrescenta as políticas por papel (ver `docs/auth/etapa8-autenticacao.md`).

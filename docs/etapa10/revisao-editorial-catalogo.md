# Revisão editorial do catálogo público

Revisão definitiva dos registros a publicar, feita em 2026-11-29 **só com leitura** do banco de produção. Nada foi alterado.

## Método

Para cada tipo de registro e cada campo da projeção pública (`public_data`), comparamos o valor do banco com o que o portal publica hoje:
- **profissionais:** `/app-data/profiles.json`;
- **podcasts:** `/app-data/podcasts.json`;
- **estabelecimentos:** `publishedOrganizations()`;
- **matérias e revistas:** `lib/data`.

A comparação usa um hash do campo em todos os registros, ordenados por slug, com o mesmo formato de texto do `jsonb`. Quando um campo diverge, os registros são conferidos um a um. A lista de slugs vem do manifesto `catalogo-publico-inicial.json` (Codex).

## Resultado

| Tipo | No manifesto | No banco | Campos comparados | Campos divergentes | Situação |
|---|---|---|---|---|---|
| Profissionais | 150 | 150 | 25 | **0** | Idêntico ao perfil publicado no site e no app |
| Estabelecimentos | 68 | 68 | 19 | **0** | Idêntico |
| Matérias | 11 | 11 | 12 | **0** | Idêntico (inclusive o texto) |
| Revistas | 11 | 11 | 10 | **0** | Idêntico |
| Podcasts | 27 | 27 | 12 | **0** | Idêntico ao catálogo e ao app. Falta a capa horizontal de 18 episódios (correção 1) |

A comparação cobre os campos que existem no banco. Os campos do site que ainda não estão no banco são justamente as correções 2 a 5 abaixo: `aliases` e `website` do profissional, a ordem e as datas públicas.

Os 267 registros estão todos em `draft`, nenhum está arquivado e todos têm cidade. Não há registro fora do manifesto nem registro de QA. Com as 66 especialidades, que também batem com o site, são os 333 do manifesto integral. A conciliação está em `procedimento-publicacao.md`.

## Correções (aprovadas em 2026-11-29)

O responsável aprovou as correções 1 a 4 e a publicação dos 150 profissionais. A migration `20261130104000` implementa as correções e não foi aplicada.

Os detalhes estão em `correcoes-cadastrais.md`.

| # | Correção | Efeito no site | Recomendação |
|---|---|---|---|
| 1 | Capa horizontal de 18 podcasts (chave `coverUrl`) | Nenhum hoje. Evita perder a capa quando a fonte for o banco | Aprovar |
| 2 | Apelido "Dr. Matheus Sansoni" e inclusão de `aliases` na lista pública do profissional | A busca futura continua encontrando pelo apelido | Aprovar |
| 3 | Site de `gabriela-araujo-fisioterapia-pelvica-piumhi` | Nenhum: o site do profissional não é exibido no perfil | Aprovar só a coluna, sem expor no perfil |
| 4 | `professionals.display_order` de 1 a 150 | Mantém a ordem atual das listagens | Aprovar |
| 5 | Posição das matérias e data pública dos estabelecimentos | Coberto pelas migrations `20261130101000` e `20261130102000`, já homologadas | Aplicar junto |

## Pontos editoriais para decisão

Não são divergências: o site mostra hoje exatamente isto. Publicar no banco mantém a paridade.

| Ponto | Quantidade | Observação | Recomendação |
|---|---|---|---|
| Profissionais sem telefone e sem WhatsApp | 81 de 150 | O perfil mostra só a localização, sem botão de contato | Publicar (paridade). Completar os contatos aos poucos pelo painel |
| Profissionais sem registro profissional (CRM, CRO…) | 44 de 150 | O perfil não mostra o número do conselho | Publicar e priorizar a verificação desses 44 |
| Profissionais não verificados (`verified = false`) | 86 de 150 | O selo de verificado não aparece | Publicar. O selo continua dependendo da verificação |
| Profissionais sem foto real (iniciais) | 97 de 150 | Aparecem as iniciais com a cor da especialidade | Publicar |
| 14ª edição da revista ("está chegando") | 1 | Aparece em destaque no site como edição anunciada | Publicar como hoje. Atualizar quando a edição sair |
| Podcast `neurologia-marcio-jr` sem imagem | 1 | O site usa a imagem padrão. Com o gatilho limitado do Codex (`20261130103000`), publicar não grava `imageUrl = ""` | Publicar |

Se a decisão for **não** publicar parte dos profissionais (por exemplo, os 81 sem contato), o manifesto e a sombra do Codex precisam ser refeitos. Quando a fonte passar a ser o banco, esses perfis sairiam do site e do sitemap, com 404 e perda de SEO. A recomendação é publicar os 150.

## O que falta para a publicação

1. Aprovar as correções 1 a 4 e os pontos editoriais acima.
2. Aplicar as correções e as migrations `20261130101000` e `20261130102000` numa janela autorizada, depois do backup de véspera.
3. Publicar em lotes, conforme `procedimento-publicacao.md`, conferindo `public_data` antes e depois de cada lote.

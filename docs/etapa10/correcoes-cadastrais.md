# Etapa 10 — Correções cadastrais para aprovação

Levantamento de 2026-11-29, feito só com leitura: a fonte estática (o que o portal exibe hoje) comparada com o banco de produção.

**Nenhuma correção foi aplicada.** A aplicação depende de três condições:
1. sua aprovação definitiva;
2. o backup real do banco e a homologação final (responsabilidade do Codex);
3. uma migration de dados versionada, executada primeiro em ambiente isolado.

Não houve divergência em nomes, registros profissionais, WhatsApp, especialidades, fotos dos profissionais nem nos 22 destaques editoriais.

## 1. Imagem de 18 episódios de podcast

**Situação atual:**
- No site, o episódio tem duas imagens. A **capa horizontal** (`imageUrl`) aparece em `/anuncie/`, na página da cidade e nas matérias. A **foto do convidado** (`guestPhoto`) aparece no catálogo de `/podcast/`.
- No banco, em `public_episode`, só foi gravada a foto do convidado, no campo `imageUrl`. A capa horizontal se perdeu na migração antiga.

**Proposta:**
- gravar `imageUrl` igual à capa do site (coluna "Proposto");
- gravar `guestPhoto` igual à foto do convidado;
- espelhar a capa também na coluna `cover_url`.

As 9 demais imagens de episódio já coincidem.

| # | Episódio | `imageUrl` atual no banco | `imageUrl` proposto (capa do site) | `guestPhoto` proposto |
|---|---|---|---|---|
| 1 | `fisioterapia-pelvica-gabriela-araujo` | `/professionals/gabriela-araujo-fisioterapia-pelvica-piumhi.jpg` | `/podcast/gabriela-araujo-fisioterapia-pelvica-horizontal.png` | `/professionals/gabriela-araujo-fisioterapia-pelvica-piumhi.jpg` |
| 2 | `estetica-regenerativa-patricia-terra` | `/professionals/patricia-terra-odontologia-piumhi.jpg` | `/podcast/patricia-terra-estetica-regenerativa-horizontal.png` | `/professionals/patricia-terra-odontologia-piumhi.jpg` |
| 3 | `endocrinologia-simone-mota-bonisson` | `/professionals/dra-simone-mota-bonisson-endocrinologia-piumhi.jpg` | `/podcast/simone-bonisson-endocrinologia-horizontal.png` | `/professionals/dra-simone-mota-bonisson-endocrinologia-piumhi.jpg` |
| 4 | `radiologia-odontologica` | `/professionals/rodrigo-soares-costa-radiologia-piumhi.png` | `/podcast/radiologia-odontologica.jpg` | `/professionals/rodrigo-soares-costa-radiologia-piumhi.png` |
| 5 | `implantodontia-livia-pereira` | `/professionals/livia-pereira-implantodontia-piumhi.jpg` | `/podcast/implantodontia-livia-pereira.jpg` | `/professionals/livia-pereira-implantodontia-piumhi.jpg` |
| 6 | `blefaroplastia-mirian-sansoni` | `/professionals/dra-mirian-sansoni-oftalmologia-piumhi.jpg` | `/podcast/blefaroplastia-mirian-sansoni.jpg` | `/professionals/dra-mirian-sansoni-oftalmologia-piumhi.jpg` |
| 7 | `medicalizacao-da-vida-daniela-melo` | `/professionals/daniela-melo-farmacia-piumhi.jpg` | `/podcast/medicalizacao-da-vida-daniela-melo.jpg` | `/professionals/daniela-melo-farmacia-piumhi.jpg` |
| 8 | `vinculos-afetivos-cintia-bonisson` | `/professionals/cintia-bonisson-psicanalise-piumhi.jpg` | `/podcast/vinculos-afetivos-cintia-bonisson.jpg` | `/professionals/cintia-bonisson-psicanalise-piumhi.jpg` |
| 9 | `dermatologia-sem-filtro-gabriela-oliveira` | `/professionals/dra-gabriela-goncalves-de-oliveira-dermatologia-piumhi.png` | `/podcast/dermatologia-sem-filtro-gabriela-oliveira.jpg` | `/professionals/dra-gabriela-goncalves-de-oliveira-dermatologia-piumhi.png` |
| 10 | `fisioterapia-respiratoria-ivana-rezende` | `/professionals/ivana-mara-de-oliveira-rezende-fisioterapia-piumhi.jpg` | `/podcast/fisioterapia-respiratoria-ivana-rezende.jpg` | `/professionals/ivana-mara-de-oliveira-rezende-fisioterapia-piumhi.jpg` |
| 11 | `respiracao-na-infancia-nayara-garcia` | `/professionals/nayara-garcia-pediatria-pneumologia-infantil-piumhi.jpg` | `/podcast/respiracao-na-infancia-nayara-garcia.jpg` | `/professionals/nayara-garcia-pediatria-pneumologia-infantil-piumhi.jpg` |
| 12 | `vida-saudavel-na-pratica-daisy-faria` | `/professionals/daisy-cristina-de-faria-nutricao-piumhi.png` | `/podcast/vida-saudavel-na-pratica-daisy-faria.jpg` | `/professionals/daisy-cristina-de-faria-nutricao-piumhi.png` |
| 13 | `ortodontia-atraves-das-geracoes-lopes-soares` | `/professionals/reinaldo-lopes-soares-ortodontia-piumhi.png` | `/podcast/ortodontia-atraves-das-geracoes-lopes-soares.jpg` | `/professionals/reinaldo-lopes-soares-ortodontia-piumhi.png` |
| 14 | `oftalmologia-sergio-paulo` | `/professionals/dr-sergio-paulo-mota-soares-oftalmologia-piumhi.png` | `/podcast/sergio-paulo-oftalmologia.jpg` | `/professionals/dr-sergio-paulo-mota-soares-oftalmologia-piumhi.png` |
| 15 | `ginecologia-sem-tabu-larissa-vaz` | `/professionals/dra-larissa-vaz-ginecologia-piumhi.png` | `/podcast/larissa-vaz-ginecologia.jpg` | `/professionals/dra-larissa-vaz-ginecologia-piumhi.png` |
| 16 | `ortodontia-idade-certa-karla-soares` | `/professionals/karla-soares-lopes-teixeira-ortodontia-piumhi.png` | `/podcast/karla-soares-ortodontia.jpg` | `/professionals/karla-soares-lopes-teixeira-ortodontia-piumhi.png` |
| 17 | `terapia-regenerativa-diego-mota-fernandes` | `/professionals/dr-diego-mota-fernandes-ortopedia-piumhi.jpg` | `/podcast/diego-mota-fernandes-terapia-regenerativa.jpg` | `/professionals/dr-diego-mota-fernandes-ortopedia-piumhi.jpg` |
| 18 | `cirurgia-refrativa-paulo-henrique-faria` | `/professionals/dr-paulo-henrique-faria-silva-oftalmologia-piumhi.jpg` | `/podcast/paulo-henrique-faria-cirurgia-refrativa.jpg` | `/professionals/dr-paulo-henrique-faria-silva-oftalmologia-piumhi.jpg` |

## 2. Apelido para busca (1 profissional)

| Profissional | Campo | Atual no banco | Proposto (igual ao site) |
|---|---|---|---|
| `dr-matheus-lopes-sansoni-cirurgia-piumhi` | `aliases` | (não existe) | `["Dr. Matheus Sansoni"]` |

Também é preciso incluir `aliases` na lista de campos públicos do profissional (`authz.public_professional_json`): o apelido só serve à busca.

## 3. Site do profissional (1 profissional)

| Profissional | Campo | Atual no banco | Proposto (igual ao site) |
|---|---|---|---|
| `gabriela-araujo-fisioterapia-pelvica-piumhi` | coluna `website` e `public_profile.website` | `null` | `https://www.nucleodeintegracaopelvica.com.br/gabriela-araujo` |

Hoje o site do profissional só é usado para pré-preencher o formulário de atualização (`/inclusao/`); ele não aparece no perfil público. Inclua `website` nos campos públicos apenas se for desejado exibi-lo.

## 4. Ordem de exibição dos profissionais (150 registros)

| Campo | Atual no banco | Proposto |
|---|---|---|
| `professionals.display_order` (novo, inteiro) | não existe; a ordem atual vem do código | posição de 1 a 150, igual à ordem atual do portal |

As 10 primeiras posições, como ficariam:

| Posição | Profissional |
|---|---|
| 1 | `dr-wallace-costa-mota-clinica-medica-piumhi` |
| 2 | `dr-gabriel-wobeto-clinica-medica-piumhi` |
| 3 | `dr-paulo-henrique-faria-silva-oftalmologia-piumhi` |
| 4 | `dr-diego-mota-fernandes-ortopedia-piumhi` |
| 5 | `dr-wenner-terra-freitas-otorrinolaringologia-piumhi` |
| 6 | `dr-elton-henrique-alves-cardiologia-piumhi` |
| 7 | `dr-everton-arantes-melo-cardiologia-piumhi` |
| 8 | `dra-wanessa-dornela-de-oliveira-otorrinolaringologia-piumhi` |
| 9 | `dr-wagner-de-oliveira-dornela-pediatria-piumhi` |
| 10 | `dr-jose-antonio-dias-dermatologia-piumhi` |

A lista completa é gerada de forma determinística por `publicProfessionals` no momento da migration. Sem esse campo, o início, as listagens e a página da cidade mudariam de ordem ao trocar a fonte. Isso foi demonstrado no build sombra.

## 5. Já resolvido pela migration do Codex (aprovada conceitualmente)

- **Posição editorial das 11 matérias:** tabela `article_editorial_positions`.
- **Data pública "Atualizadas em" dos 9 estabelecimentos:** tabela `organization_public_update_dates`. Os outros 59 ficam sem data.
- **Edição pelo painel:** permissões na migration `20261130102000_editorial_metadata_staff.sql`, testadas com `npm run test:editorial-staff`.

## Como aprovar

Responda com os itens aprovados, por exemplo "aprovo 1, 2 e 4". A migration de dados só será preparada para os itens aprovados e será aplicada somente depois do backup e da homologação.

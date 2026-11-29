# Etapa 10 — Diagnóstico (10.1) e arquitetura (10.2)

Data: 2026-11-29. Branch: `claude/etapa10-integracao` (a partir de `main` em `058a19f`).
Auditoria somente leitura; nenhum dado real foi alterado.

## 1. Pré-requisitos (situação ao iniciar)

| Item | Situação |
|---|---|
| Etapa 9 / PR #155 | Incorporado (`058a19f`), produção READY |
| Revisão do Codex | 8 apontamentos P2 corrigidos; última revisão sem problemas |
| Testes de produção | 65/65 |
| Contas e registros de teste | Removidos; auditoria preservada |
| Integridade | 150 profissionais, 68 estabelecimentos, 11 matérias, 27 podcasts, 11 revistas, 96 arquivos; nada publicado |
| Configurações do Auth | Não verificáveis pela API de gestão neste ambiente (401) |

## 2. Arquitetura atual

- **Renderização:** Next.js 16 com `output: "export"` e `trailingSlash`. São 301 páginas HTML servidas pela CDN da Vercel (cache HIT, TTFB de cerca de 100 ms no computador).
- **Apps Android e iOS (Capacitor):** empacotam o mesmo `out/` e leem online `/app-data/profiles.json` e `/app-data/podcasts.json`.
- **Atualização:** só por deploy (commit ou Deploy Hook). O podcast já sincroniza com o YouTube a cada build.
- **Dados públicos:** 100% em código (`lib/data.ts`, `lib/data/*`, `lib/featured-professionals.ts`, `lib/search.ts`). O Supabase guarda uma cópia idêntica, toda em rascunho.
- **Ganchos prontos:** `publishedProfessionals()` e `publishedOrganizations()` são assíncronas e aceitam fonte alternativa.
- **SEO:**
  - o sitemap tem 252 URLs; das 251 verificadas, todas têm canonical igual à URL e description, e 217 têm JSON-LD;
  - ficam fora do sitemap: `/cidades/piumhi/`, `/utilidade-publica/`, `/profissionais-destaque/` e `/buscar/especialidades/`.
- **Segurança HTTP:** HSTS ativo e nenhum CSP.
- **Formulários públicos:** `mailto:` e WhatsApp; nada grava no banco.

## 3. Fontes estáticas

| Fonte | Conteúdo |
|---|---|
| `lib/data.ts` | base de profissionais e estabelecimentos, matérias, revistas, podcasts editoriais |
| `lib/data/*.ts` (13) | adições e correções de profissionais, auditoria de estabelecimentos |
| `lib/data/podcast-youtube.json` | episódios do YouTube |
| `lib/featured-professionals.ts` | 22 destaques editoriais |
| `lib/search.ts` (`isFeaturedOrganization`) | destaque comercial da Drogaria Americana |
| `lib/professional-redirects.ts`, `vercel.json` | 3 e 4 redirecionamentos 301 |
| `public/` | imagens, logos, flipbooks |

## 4. Conciliação inicial (código × banco)

- **Slugs:** 150/68/11/27/11 idênticos nos dois lados. Nenhuma duplicidade.
- **Campos idênticos:** nome, registro, WhatsApp, especialidade, foto (no JSON público) e destaques.
- **Telefone:** em 67 profissionais, a coluna `phone` guarda o telefone do **local**, não o pessoal. O portal deve usar `primaryPhone`/`primaryPhoneLabel` do JSON público, nunca a coluna crua.
- **Gatilho da etapa 9:** `public_json_sync` regrava `primaryPhone` a partir de `phone` e `summary` a partir de `bio` a cada edição. Isso precisa ser revisto na 10.5, antes de editar perfis publicados.
- **Matérias:** `body_html` vazio nas 11; renderizar a partir de `body`.
- **Revista:** a 14ª edição não tem capa no banco.
- **Vínculos e utilidade pública:** 0 convênios, 0 vínculos profissional–estabelecimento, 0 plantões e 0 eventos.

## 5. Desempenho (laboratório, produção, 2026-11-29)

Celular simulado (Moto G4, 4× CPU, 1,6 Mbps, 150 ms):

| Página | TTFB | LCP | CLS | JS |
|---|---|---|---|---|
| `/` | 313 ms | 3,49 s | 0 | 762 KB |
| `/buscar/` | 200 ms | 2,86 s | 0 | 849 KB |
| perfil | 206 ms | 2,83 s | 0 | 836 KB |
| estabelecimento | 205 ms | 2,88 s | 0 | 808 KB |
| matéria | 201 ms | 4,36 s | 0 | 843 KB |
| utilidade pública | 281 ms | 2,90 s | 0 | 843 KB |

- **Computador:** LCP entre 0,33 e 0,68 s; CLS 0.
- **Dados de campo:** não há (Speed Insights não instalado).
- **Referência:** LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms. A linha de base no celular já está acima do limite de LCP; a integração não pode piorá-la.

## 6. Infraestrutura verificada

### Supabase — plano **Free** (confirmado pela API)

| Item | Limite |
|---|---|
| Banco | 500 MB |
| Arquivos | 1 GB |
| Egress | 5 GB (mais 5 GB em cache) |
| Edge Functions | 500 mil invocações |
| Projetos ativos | 2 |
| Backups automáticos e PITR | **não incluídos** |
| Inatividade | **projeto pausado após 1 semana** |

- Os builds diários consultam o banco. A documentação não define o que conta como atividade, então isso fica como risco a monitorar.
- `pg_cron` e `pg_net` estão disponíveis e ainda não instalados.
- O `pg_net` guarda as respostas por 6 h, com timeout padrão de 2 s.
- Pro: a partir de US$ 25/mês.

### Vercel — plano não exposto pela API; sem cobranças registradas (provável **Hobby**)

| Item | Hobby | Pro (US$ 20/mês por membro) |
|---|---|---|
| Deployments por dia | 100 | 6.000 |
| Builds simultâneos | 1 | até 500 |
| Disparos de Deploy Hook | 60 por hora por projeto | 60 por hora |
| Tempo máximo de build | 45 min | 45 min |
| Transferência | 100 GB/mês | 1 TB/mês |

> **Ponto crítico:** os Termos da Vercel (seção 4) dizem: *"You shall only use the Services under a Hobby plan for your personal or non-commercial use."*
>
> Um portal com anunciantes, planos pagos e destaques comerciais é uso comercial. Se o projeto estiver no Hobby, a operação comercial pretendida exige o plano Pro, ou outra hospedagem. **Não alterei nada; a decisão é do responsável.**

### Custo da arquitetura

A arquitetura em si não acrescenta custo: Deploy Hook, `pg_cron` e `pg_net` são gratuitos, e cada build lê menos de 1 MB do banco.

O custo zero, porém, **depende do enquadramento do plano da Vercel** descrito acima.

## 7. Alternativas e decisão

| Opção | SEO | Desempenho | Apps | Veredito |
|---|---|---|---|---|
| Estática com build automático | HTML completo | CDN | compatível | **aprovada** |
| Renderização no servidor | bom | banco a cada visita | quebra o export dos apps | descartada |
| ISR | bom | bom | incompatível com `output: export` | descartada |
| Leitura de dados pelo navegador | conteúdo só com JS | variável | compatível | só complemento |

## 8. Decisões aprovadas pelo responsável (2026-11-29)

1. **Arquitetura estática com builds automáticos**, preservando o export estático, o SEO e a compatibilidade com os apps.
2. **Agrupamento de publicações**: prazo-objetivo de até 10 minutos (objetivo operacional, não garantia) e rebuild diário às 00h05 de Brasília.
3. **Conciliação** de 150/68/11/27/11. A publicação efetiva aguarda a camada segura validada, o relatório de conciliação, o build sombra e a autorização final.
4. **Inadimplência** não suspende benefícios automaticamente. Alerta a partir de 15 dias de atraso; suspensão manual pela administração.
5. **Regras aprovadas**: vigência de contratos, anúncios programados e exigência de mídia aprovada.
6. **Espaços publicitários vazios** são ocultados, sem placeholder e sem quebrar o layout.
7. **Destaques preservados**: o da Drogaria Americana como **legado** até haver contrato; os 22 editoriais também.
8. **Cloudflare Turnstile** (gratuito) no login e na recuperação de senha. O CAPTCHA do Supabase só será ativado depois de validado no portal e nos apps.
9. **Formulário de inclusão** gravando em `inclusion_requests`, com CAPTCHA, limite de envios, validação no servidor, minimização de dados e antispam. Nenhuma publicação automática.
10. **Sitemap**: corrigir as lacunas só se as páginas forem indexáveis, relevantes, com canonical correto e sem duplicidade.
11. **Publicação pelo painel** depende das primeiras administradoras.

Exigências adicionais:
- camada pública provada por testes SQL e API;
- estratégia de retirada emergencial;
- fila de publicação confiável, com estados visíveis no painel;
- limites de planos verificados;
- compatibilidade dos apps;
- documentação na branch;
- nenhum merge na `main`.

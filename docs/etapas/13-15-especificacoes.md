# Especificações das etapas 13, 14 e 15

Versão de 30/11/2026, para aprovação. **Implementação só depois do encerramento das etapas 10 a 12.** A etapa 16 está fora do escopo.

Base comum:
- **Design system aprovado:** paleta A, `app/ds/tokens.css` e os componentes de `docs/design/sistema/`.
- **Banco:** RBAC existente (papéis `professional`, `organization` e `advertiser`), vínculos `*_memberships`, `profile_update_requests`, convites com vínculo e o bucket privado `media-submissions`.
- **Área do usuário:** a de hoje (`/painel/`, `/minha-conta/`).
- **Custo:** nenhum serviço pago novo.

---

## Etapa 13 — Área do profissional e do anunciante

### Objetivo

Profissionais, estabelecimentos e anunciantes mantêm os próprios dados e acompanham o próprio plano sem depender da equipe, com toda alteração pública passando por moderação.

### Quem usa

| Perfil | Pode |
|---|---|
| Profissional (papel `professional`, vínculo verificado) | Ver o próprio perfil, pedir alterações, enviar foto, ver o próprio plano e o relatório |
| Estabelecimento (papel `organization`) | O mesmo, para o estabelecimento e a lista de profissionais vinculados |
| Anunciante (papel `advertiser`) | Ver contratos, pagamentos, benefícios e o relatório dos espaços contratados |
| Equipe (Renata, administração) | Moderar tudo pelo painel existente (Atendimento → Solicitações e Envios para moderação) |

### Funcionalidades

1. **Acesso por convite.**
   - A equipe convida pelo painel (Configurações → Usuários), já com o vínculo. O convite existe hoje.
   - Na primeira entrada: definir senha e aceitar os termos.
   - Sem cadastro aberto: ninguém se vincula sozinho a um perfil.
2. **Meu perfil** (expande o `/painel/` atual):
   - mostra como o perfil aparece no site, com o mesmo `ProfessionalCard`;
   - mostra a lista do que falta (contato, registro, endereço, foto), vinda da matriz de qualidade;
   - **Solicitar alteração** por campo: telefone, WhatsApp, endereço, horário, convênios, resumo, serviços. Grava em `profile_update_requests` com "atual × solicitado";
   - nada muda no site sem aprovação da equipe.
3. **Fotos e logotipo.**
   - Envio para `media-submissions`, privado, com termo de autorização de uso da imagem.
   - A equipe aprova e a foto passa ao bucket público.
   - Limite de 5 MB; formatos JPG, PNG, WebP.
4. **Meu plano** (anunciante, profissional ou estabelecimento com contrato):
   - plano, vigência, valor, benefícios incluídos e próximos vencimentos;
   - **somente leitura**: renovação e upgrade viram pedido para a equipe comercial, que entra no funil como oportunidade;
   - Fundadores: mostra "Condição Fundadores até dd/mm/aaaa".
5. **Pagamentos** (anunciante):
   - lista de pagamentos (pendente, pago, estornado), vencimentos e comprovante de quitação para baixar;
   - sem cobrança online: o gateway fica para depois.
6. **Relatório de desempenho** (depende da etapa 14):
   - visualizações do perfil, cliques em telefone, WhatsApp e mapa, e buscas em que apareceu, por mês;
   - só dados agregados e do próprio cadastro.
7. **Solicitações:** histórico com situação (Em análise, Aprovada, Recusada) e a observação da equipe. Já existe; recebe só ajustes.

### Telas

Todas no padrão do design system, com cabeçalho `Navigation` e conteúdo em `gs-card`:

| Tela | Conteúdo |
|---|---|
| `/painel/` | Visão geral com cartões "Meu perfil", "Meu plano", "Pendências", "Solicitações" |
| `/painel/perfil/` | Pré-visualização e formulário de pedido (`TextField`, `Feedback`) |
| `/painel/fotos/` | Envio e estado da moderação |
| `/painel/plano/` | Contrato, benefícios e pagamentos (`Table`) |
| `/painel/relatorio/` | Gráficos simples, mensais, com exportação CSV |

### Dados e permissões

- **Reaproveita:**
  - `professional_memberships`, `organization_memberships` e `advertiser_memberships` (`status = active`, `verified_by`);
  - `profile_update_requests`, `user_invitations`, `media-submissions`;
  - os contratos e pagamentos existentes.
- **Novas políticas de RLS:** o titular lê só o próprio contrato, os próprios pagamentos e os próprios benefícios, por `advertiser_id` com vínculo ativo. Nenhuma escrita direta em tabelas públicas.
- **Novas views:** `my_contracts`, `my_payments` e `my_profile_quality` (`security_invoker`).
- **Auditoria:** todo pedido e toda aprovação, como já é hoje.

### Critérios de aceite

- Um profissional convidado entra, pede a troca de telefone e envia uma foto. A equipe aprova as duas coisas e o site mostra o novo dado na publicação seguinte.
- Um anunciante vê só os próprios contratos e pagamentos. O teste de RLS com dois anunciantes prova que um não vê o outro.
- Nenhuma alteração pública acontece sem aprovação, o que é verificado pela auditoria.
- WCAG 2.2 AA (axe sem violações graves) e uso completo no celular a partir de 360px.

### Dependências e riscos

- **Depende de:** Central de Publicação (etapa 10, Codex), SMTP para convites (decisão pendente), termo de uso de imagem (jurídico).
- **Risco:** profissionais sem e-mail. **Mitigação:** a equipe continua atualizando pelo painel.

---

## Etapa 14 — Analytics e inteligência de dados

### Objetivo

Medir uso real do portal para a equipe decidir conteúdo e vendas, e entregar relatórios aos anunciantes, **sem serviço pago e sem rastrear pessoas**.

### Princípios

- **Primeira parte e sem cookies:** sem identificador persistente do visitante, sem fingerprint e sem compartilhamento com terceiros.
- **Agregado:** contagens por dia, página e tipo de evento. Nenhum IP é guardado (descartado na Edge Function).
- **Base legal:** legítimo interesse, com aviso na Política de Privacidade (o texto vai para aprovação jurídica).
- **Retenção:**
  - eventos brutos por 90 dias;
  - agregados mensais por 5 anos (prazo a confirmar na decisão de retenção pendente).

### Eventos

| Evento | Quando |
|---|---|
| `view` | Página de perfil, estabelecimento, matéria, podcast, revista ou Anuncie |
| `contact_click` | Telefone, WhatsApp, mapa, site do estabelecimento |
| `search` | Termo normalizado, tipo e quantidade de resultados. **Zero resultado é sinal de lacuna no diretório** |
| `lead` | Formulário do Anuncie enviado |
| `app_open` | Abertura do app, sem identificador |

### Arquitetura

1. Uma Edge Function `collect` recebe um lote, valida o tipo e o slug contra o catálogo publicado, descarta o IP e grava em `analytics_events` (sem leitura para `anon`).
2. Uma rotina diária agrega em `analytics_daily`. Enquanto `pg_cron` estiver adiado, roda por chamada manual ou junto com a publicação.
3. **Painel → Indicadores** ganha:
   - acessos por seção;
   - perfis mais vistos;
   - cliques em contato;
   - buscas sem resultado, que viram tarefas de cadastro;
   - origem das leads do Anuncie.
4. **Relatório do anunciante** (etapa 13): só as linhas do próprio cadastro, por mês.
5. **Desempenho real:** amostra de Web Vitals (LCP, INP, CLS) pelo mesmo coletor. É a medição de campo que faltava na auditoria.

### Critérios de aceite

- Os eventos chegam sem cookie nem IP, conferidos no banco.
- A soma diária bate com uma contagem manual de teste.
- Uma busca sem resultado aparece no painel em até 24 h.
- O relatório de um anunciante não mostra dados de outro (teste de RLS).
- A Política de Privacidade foi atualizada e aprovada.

### Dependências

- Etapa 10 encerrada.
- Decisão de retenção.
- Plano do Supabase: avaliar o volume. O plano Free comporta o tráfego atual de uma cidade.

---

## Etapa 15 — Aplicativos integrados

### Objetivo

Os apps Android e iOS (Capacitor, já existentes) passam a ter os mesmos dados do site sem nova versão de loja a cada mudança. Também passam a ter login funcionando e favoritos sincronizados.

### Situação de hoje

- Os apps empacotam o site estático e leem `/app-data/*.json` com cache de 5 min.
- As versões publicadas nas lojas usam a chave antiga, e **o login não funciona nelas**.
- Os favoritos ficam só no aparelho.

### Funcionalidades

1. **Nova versão nas lojas:**
   - chave publishable atual;
   - workflows já preparados (variável `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` no GitHub);
   - login e "Meu painel" (etapa 13) funcionando no app.
2. **Dados vivos:**
   - o app consulta o JSON publicado pela Central de Publicação e guarda a última versão para uso sem internet;
   - um registro retirado some na próxima abertura com internet. Esse comportamento já existe e está documentado.
3. **Favoritos sincronizados:** com login, os favoritos vão para uma tabela `user_favorites` (RLS do próprio usuário). Sem login, continuam no aparelho.
4. **Links diretos:** `guiasaude.app.br/profissionais/<slug>` abre no app quando instalado (App Links e Universal Links, com arquivos `assetlinks.json` e `apple-app-site-association` publicados no site).
5. **Contato nativo:** telefone, WhatsApp e mapa abrem os apps do aparelho e são contados pela etapa 14.
6. **Notificações:** fora desta etapa. Exigem conta de envio e política de consentimento próprias. Fica registrado para decisão futura.

### Telas

As do site, no design system. Barra inferior com Início, Buscar, Conteúdos e Favoritos (componente `Navigation`).

### Critérios de aceite

- Login, favoritos e "Meu painel" funcionam no Android e no iOS de teste.
- Um profissional alterado e publicado aparece no app sem nova versão de loja.
- O app funciona sem internet com os últimos dados, e avisa que estão desatualizados.
- O link de perfil abre o app.
- Os apps foram aprovados nas lojas (`docs/lojas.md`).

### Dependências

- Etapa 10 (Central de Publicação).
- Etapa 13 (área logada).
- Etapa 14 (contagem de cliques).
- Contas de desenvolvedor das lojas já existentes.

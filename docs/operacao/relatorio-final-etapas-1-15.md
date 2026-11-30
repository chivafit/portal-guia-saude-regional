# Guia Saúde — relatório consolidado das etapas 1 a 15

Situação em 30/11/2026, pela parte do Claude. A etapa 16 está suspensa.

## Legenda

| Termo | Significado |
|---|---|
| Desenvolvido | O código existe e passou nos testes |
| Integrado | Está na `main` |
| Publicado | Está no ar (www.guiasaude.app.br, banco de produção ou loja) |
| Homologado | Foi conferido em uso, no ambiente publicado, com evidência |

## Situação das etapas

| Etapa | Desenvolvido | Integrado | Publicado | Homologado | Observação |
|---|---|---|---|---|---|
| 1–5 Portal, conteúdo, design, apps base | ✅ | ✅ | ✅ | ✅ | 252 páginas do sitemap respondem 200; axe 0 nas páginas principais (celular e computador) |
| 6 Estabelecimentos e destaques | ✅ | ✅ | ✅ | ✅ | 68 estabelecimentos publicados |
| 7 Mídia e Storage | ✅ | ✅ | ✅ | ✅ | Buckets e políticas em produção |
| 8 Autenticação e permissões (RBAC) | ✅ | ✅ | ✅ | ✅ | 2 papéis ativos; RLS testada |
| 9 Painel administrativo | ✅ | ✅ | ✅ | ⚠️ parcial | Testes isolados do Codex com 5 papéis; falta o uso real pela equipe (checklist operacional) |
| 10 Central de Publicação | ✅ | ✅ | ⚠️ só no laboratório | ❌ | Build e retorno de versão comprovados no Cloudflare. Falta um Supabase de homologação para testar o botão Publicar com login. Até lá, a publicação no site é feita pela equipe técnica |
| 11 Tokens e CSS | ✅ | ✅ | ✅ | ✅ | PR #215; contraste corrigido |
| 12 CRM, contratos e financeiro | ✅ | ✅ | ✅ | ⚠️ parcial | Catálogo (8 planos, 21 benefícios, Fundadores) e correção do vínculo Fundadores aplicados. 0 contratos: falta o ciclo comercial real do checklist |
| 13 Área do profissional e do anunciante | ✅ | ✅ | ✅ | ⚠️ parcial | Telas no ar e migration aplicada; axe 0. Falta o aceite com um profissional convidado |
| 14 Medição de uso e relatórios | ✅ | ✅ (#223) | ❌ | ❌ | Desligada por padrão. Depende de migration, Edge Function e texto da Política de Privacidade |
| 15 Aplicativos | ✅ | ⏳ PR #226 | ❌ | ❌ | APK Android de teste compilado; simulação de dados vivos aprovada. iOS exige Mac. Lojas dependem das contas |

## Funcionalidades efetivamente operacionais hoje (produção)

- **Portal público:** busca, perfis, clínicas e serviços, matérias, podcast, revista, cidades, Anuncie, favoritos no aparelho e utilidade pública.
- **Painel administrativo:**
  - diretório, conteúdo, mídia, solicitações e usuários;
  - CRM: funil, propostas, contratos e financeiro com estorno;
  - catálogo comercial cadastrado.
- **Área do profissional e do anunciante:** `/painel/`, perfil, fotos e plano. Funciona assim que houver um titular convidado.
- **App de dados:** `/app-data/profiles.json` e `podcasts.json` atualizam perfis e podcast dos apps já instalados.
- **Segurança:**
  - HTTPS com HSTS;
  - RLS em todas as tabelas sensíveis;
  - nenhuma chave secreta no site (teste no build);
  - as funções do titular só devolvem o próprio vínculo.

## PRs e evidências desta rodada

| PR | Conteúdo | Evidência |
|---|---|---|
| #207, #208 | Catálogo comercial, contraste, manual e relatório de 10–12 | Codex sem apontamentos; catálogo conferido no banco |
| #217 (Codex) | Vínculo Fundadores ao Destaque | Aplicado em produção (`20261130171206`) |
| #221 | Etapa 13 | Teste isolado (2 anunciantes, vínculo revogado); 5 telas com axe 0; migration `20261201100000` aplicada; domínio conferido |
| #223 | Etapa 14 | Teste isolado com retenção, idempotência e p75 pela distribuição; 16 eventos de ponta a ponta; 0 cookies; "não rastrear" respeitado; 2 apontamentos do Codex corrigidos |
| #226 | Etapa 15 | Teste isolado de favoritos; 4 testes do app; `build:app` com 46 + 30 testes; APK compilado com `autoVerify`; simulação: perfil novo aparece e abre, retirado some, estabelecimento novo aparece e abre no site; 3 apontamentos do Codex corrigidos |

## Segurança, backup e recuperação

- **Alertas de segurança do Supabase:**
  - **ERRO:** `finance_payment_duplicate_reviews` (Codex). A view só retorna linhas para quem tem `finance.manage` e não expõe dados. É um alerta formal, não uma falha.
  - **Avisos:** funções `security definer` do titular e do CRM, intencionais e testadas; proteção contra senhas vazadas desligada (configuração do painel do Supabase).
- **Backup:**
  - backup manual do banco de 29/11 (Codex), guardado no computador da Iara;
  - o plano Free não tem restauração para um ponto no tempo (PITR);
  - procedimento em `docs/etapa10/retirada-emergencial-e-rollback.md`.
- **Recuperação do site:** a Vercel mantém as versões anteriores prontas para retorno (`632fc50`, `176ab49`).

## Pendências realmente impeditivas

Para o **lançamento comercial do portal**:
1. **Checklist operacional** com Iara e Renata (`docs/operacao/manual-operacional.md`): login das duas, um ciclo comercial completo com anunciante de teste e publicação de uma alteração.

A Central automática **não é impeditiva**. Enquanto ela não for homologada, a publicação no site é feita sob demanda pela equipe técnica, com a mesma segurança.

Para os **aplicativos**, separado do portal:
1. Contas Google Play e Apple Developer.
2. Keystore Android.
3. Mac com Xcode para gerar e enviar a versão iOS.

## Ações que dependem exclusivamente da Iara

1. Merge do PR #226.
2. **Autorização única** do pacote do Codex (`docs/etapas/14-15-ativacao-codex.md`): migrations 14 e 15, Edge Function `collect` e publicação.
3. Texto da Política de Privacidade (medição e favoritos sincronizados), aprovado pelo jurídico.
4. Checklist operacional com a Renata.
5. Supabase de homologação para a Central: projeto gratuito numa conta da Renata ou de outra pessoa.
6. Contas das lojas e keystore; depois, `ANDROID_CERT_SHA256` e `APPLE_TEAM_ID` na Vercel.
7. Opcional: ativar a proteção contra senhas vazadas no Supabase (*Auth → Passwords*), se o plano permitir.

## Estimativa do tempo restante

| Item | Tempo |
|---|---|
| Merge, autorização e ativação das etapas 14 e 15 (Codex) | ~2 h de trabalho técnico depois da autorização |
| Checklist operacional | 2 a 3 h da Iara e da Renata |
| Central com Supabase de homologação | ~1 h para criar o projeto e 2 a 4 h do Codex |
| Política de Privacidade | Depende do jurídico. O texto está pronto |
| Lojas | 1 a 3 dias para a verificação das contas, mais 1 a 7 dias de revisão de cada loja |

**Portal comercial:** 1 a 2 dias úteis, se as autorizações e o checklist saírem juntos.

## Parecer

- **Portal (lançamento comercial): GO condicionado ao checklist operacional.** O sistema está publicado, seguro e com o comercial configurado. Falta só a conferência de uso pela equipe. A medição (etapa 14) pode ser ligada depois, sem bloquear a venda.
- **Aplicativos: NO-GO por enquanto.** O código está pronto, mas falta a parte das lojas, que deve ser tratada separadamente e não impede o portal.

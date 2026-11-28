# Etapa 8 — Autenticação, permissões e controle de acesso

Status: implementada e testada. O portal público continua sem login e é servido pelo export estático.

## 1. Arquitetura

```
Navegador (export estático Next.js, sem servidor)
 ├─ portal público ............ não carrega Supabase Auth (verificado em teste)
 └─ /login /recuperar-senha /redefinir-senha /confirmar-email /minha-conta /admin /painel
      │  supabase-js 2.119.2 · PKCE · chave publicável (sb_publishable_…)
      ▼
Supabase Auth (e-mail + senha, MFA TOTP)          Edge Function admin-invite
      │ JWT (apenas identidade)                     (verify_jwt; service_role só no runtime)
      ▼                                                    │
PostgREST / Storage ──► RLS ──► authz.has_permission() ◄──┘
                                 lê user_roles / role_permissions a cada consulta
```

Princípios:

- **Autorização no banco.** O JWT só identifica a pessoa. Papéis e permissões ficam em tabelas e são consultados a cada requisição (`authz.has_permission`). Por isso revogação e suspensão valem **imediatamente, inclusive em sessões já emitidas** (testado).
- **Nada de `user_metadata`.** Dados editáveis pelo próprio usuário nunca concedem acesso (testado com adulteração de `guia_role`).
- **Compatibilidade.** As políticas antigas `admin_manage` (`app_metadata.guia_role = 'admin'`) continuam ativas; as novas `rbac_*` são aditivas. A remoção das antigas fica para depois da validação em uso real (ver seção 12).
- **Sem segredos no frontend.** `lib/supabase/config.ts` recusa chaves `sb_secret_`/`service_role`; teste automatizado varre o `out/` procurando chaves.
- **Export estático preservado.** Sem middleware, Server Actions ou rotas de servidor. Páginas privadas são HTML estático com `noindex`, bloqueadas no `robots.txt` e fora do sitemap; a proteção real é a RLS.

## 2. Papéis (RBAC)

| Papel | Equipe | Nível | Uso |
|---|---|---|---|
| `superadmin` | sim | 100 | Iara e Renata. Gerencia administradores, segurança, auditoria e cidades. |
| `admin` | sim | 80 | Administração do guia. **Não** concede `admin`/`superadmin` (nem a si). |
| `editor` | sim | 50 | Conteúdo editorial. Edita, mas **não publica**. |
| `commercial` | sim | 50 | Anunciantes, planos e destaques. |
| `professional` | não | 10 | Profissional vinculado ao próprio cadastro. |
| `organization` | não | 10 | Estabelecimento vinculado ao próprio cadastro. |
| `advertiser` | não | 10 | Anunciante vinculado ao próprio cadastro. |
| visitante | — | — | Sem login, ou conta sem papel: só vê o que está publicado. |

Uma conta pode ter vários papéis (`user_roles`) e vários vínculos (`*_memberships`). Papéis podem ter `city_id` (preparação multicidade) e `expires_at`.

## 3. Matriz de permissões

| Permissão | superadmin | admin | editor | commercial | professional | organization | advertiser |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| users.read | ✔ | ✔ | | | | | |
| users.invite | ✔ | ✔ | | | | | |
| users.manage_roles | ✔ | ✔ | | | | | |
| users.manage_admins | ✔ | | | | | | |
| audit.read | ✔ | | | | | | |
| security.settings | ✔ | | | | | | |
| cities.manage | ✔ | | | | | | |
| directory.manage | ✔ | ✔ | | | | | |
| directory.read_private | ✔ | ✔ | ✔ | | | | |
| content.manage | ✔ | ✔ | ✔ | | | | |
| content.publish | ✔ | ✔ | | | | | |
| media.manage | ✔ | ✔ | | | | | |
| media.editorial | ✔ | ✔ | ✔ | | | | |
| media.commercial | ✔ | ✔ | | ✔ | | | |
| commercial.manage | ✔ | | | ✔ | | | |
| commercial.highlights | ✔ | | | ✔ | | | |
| commercial.read_metrics | ✔ | | | ✔ | | | |
| requests.review | ✔ | ✔ | | | | | |
| submissions.review | ✔ | ✔ | | | | | |
| privacy.review | ✔ | ✔ | | | | | |
| profile.own | | | | | ✔ | ✔ | ✔ |
| requests.create | | | | | ✔ | ✔ | ✔ |
| submissions.create | | | | | ✔ | ✔ | ✔ |
| metrics.own | | | | | ✔ | ✔ | ✔ |
| commercial.own | | | | | | | ✔ |

Regras adicionais aplicadas pelo banco:

- Ninguém altera os próprios papéis nem o próprio status.
- `admin`/`superadmin` só são concedidos por quem tem `users.manage_admins`. Outros papéis exigem `users.manage_roles` e nível do alvo menor que o do autor.
- O último superadmin ativo não pode ser revogado.
- Editor não publica (`enforce_content_publish` bloqueia `published=true` sem `content.publish`).
- Ninguém revisa a própria solicitação.
- Com `security_settings.require_mfa_for_staff = true`, as permissões de equipe exigem sessão `aal2` (MFA).

## 4. Tabelas

| Tabela | Finalidade |
|---|---|
| `roles`, `permissions`, `role_permissions` | Catálogo RBAC (somente leitura para autenticados). |
| `user_profiles` | Perfil da conta, separado do diretório público: nome, status (`active`/`suspended`/`anonymized`), consentimentos. |
| `user_roles` | Papel por conta, com escopo de cidade, validade, quem concedeu e quem revogou. A revogação mantém o histórico. |
| `professional_memberships`, `organization_memberships`, `advertiser_memberships` | Vínculo conta ↔ cadastro (`pending`/`active`/`revoked`). |
| `advertisers` | Reaproveitada; ganhou `city_id`, `created_at` e `updated_at`. |
| `user_invitations` | Registro dos convites (e-mail em minúsculas, papel, vínculo, validade, quem convidou). |
| `profile_update_requests` | Solicitações de alteração enviadas por profissionais, estabelecimentos e anunciantes (moderadas). |
| `privacy_requests` | Pedidos LGPD: acesso, retificação, exclusão, anonimização, revogação de consentimento. |
| `security_settings` | Linha única; `require_mfa_for_staff`. |
| `audit_logs` | Auditoria imutável (sem UPDATE/DELETE nem para `service_role`). |

Todas têm RLS, FKs, *checks*, índices e `updated_at`/`updated_by` quando aplicável. O papel `anon` não tem privilégio algum nelas.

## 5. RLS e funções

- Funções `SECURITY DEFINER` ficam no esquema privado `authz` (`search_path = ''`). O esquema `public` expõe apenas *wrappers* `SECURITY INVOKER` com `EXECUTE` só para `authenticated`. Resultado: Security Advisor com 0 alertas.
- As políticas chamam `(select authz.has_permission(...))`, avaliado uma vez por consulta e sem recursão: as funções leem tabelas com o dono da função, fora da RLS.
- Conteúdo e diretório: política `rbac_manage` por grupo de permissão. `rbac_private_read` dá a leitura de não publicados a quem tem `directory.read_private` ou vínculo. O público continua com `public_read` (somente `published = true`).
- RPCs: `my_access`, `can_invite`, `admin_grant_role`, `admin_revoke_role`, `admin_set_user_status`, `admin_set_membership`, `review_profile_update_request`, `cancel_profile_update_request`, `review_privacy_request`, `commercial_set_highlight`, `admin_set_require_mfa` (exige aal2) e `accept_my_invitation`.
- Gatilhos de auditoria: `audit_row` em papéis, vínculos, convites, perfis, solicitações, anunciantes e mídia (registra só colunas seguras). `audit_publication` registra mudanças de publicação e destaque.

## 6. Storage (reaproveita os 6 buckets da etapa 7)

| Bucket | Quem envia |
|---|---|
| `professional-photos`, `organization-media` | `media.manage`; `organization-media` também `media.commercial` |
| `article-media`, `podcast-media`, `magazine-media` | `media.manage` ou `media.editorial` |
| `media-submissions` (privado) | Profissional, estabelecimento ou anunciante, **apenas** em `<seu user_id>/…`. Lê só a própria pasta. Revisores (`submissions.review`) leem e removem. |

Testado: o titular envia para a própria pasta; não envia para a pasta de outra conta nem para bucket público; o arquivo não abre por URL pública; outra conta não lista; após a revogação não envia mais. `media_assets` e o rollback da etapa 7 foram preservados.

## 7. Convites (único caminho de entrada)

1. Uma pessoa com `users.invite` abre `/admin/` → **Convidar pessoa** e escolhe o papel. O admin vê apenas os papéis que pode conceder.
2. O site chama a Edge Function `admin-invite` com o token da sessão. A função:
   - valida o token e a permissão com o próprio token do autor (`can_invite`), com limite de 20 convites por hora por autor;
   - envia o convite pelo Supabase Auth com `redirectTo = /confirmar-email/`;
   - registra convite, papel e vínculo via `service_register_invitation` (executável só pelo `service_role`) e grava auditoria;
   - recusa contas que já existiam (não concede papel nem as apaga): papel para conta existente só pela administração;
   - vínculos com profissional/estabelecimento exigem `directory.manage` e com anunciante `commercial.manage`;
   - se o registro falhar, apaga a conta recém-criada (compensação testada).
3. A pessoa abre o link, cria a senha em `/confirmar-email/` e `accept_my_invitation` marca o convite como aceito.

A chave `service_role` existe **apenas** como variável interna da Edge Function (fornecida pelo próprio Supabase). Nenhuma chave secreta foi criada, copiada ou versionada.

## 8. Primeiras administradoras (Iara e Renata)

Nenhuma conta foi criada e nenhum e-mail foi inventado. Procedimento, a executar quando os e-mails forem informados:

1. **Configurar o Auth (painel do Supabase)**. Ver seção 10.
2. **Enviar o convite.** Painel do Supabase → *Authentication → Users → Invite user* → e-mail da Iara. Repetir para Renata.
3. **Promover a superadmin.** No *SQL Editor* (como proprietário do projeto):
   ```sql
   select authz.bootstrap_superadmin('<e-mail da Iara>', 'Iara …');
   select authz.bootstrap_superadmin('<e-mail da Renata>', 'Renata …');
   ```
   A função só pode ser executada pelo dono do banco. Ela exige que a conta já exista e grava auditoria.
4. Cada uma abre o e-mail, cria a própria senha e entra em `/login/`.
5. **MFA.** Em `/minha-conta/` → *Ativar verificação em duas etapas*. Depois que as duas estiverem com MFA, uma delas, já logada com o código, executa `select admin_set_require_mfa(true);`. Daí em diante a equipe só administra com MFA.

Sem senha padrão: cada pessoa cria a própria senha, com no mínimo 10 caracteres, letras e números.

## 9. Recuperação de acesso e MFA

- **Esqueci a senha:** `/recuperar-senha/` envia o link (a resposta é a mesma exista ou não a conta). `/redefinir-senha/` define a nova senha e encerra as outras sessões.
- **Perdeu o celular do MFA:** outra superadmin entra no painel do Supabase → *Authentication → Users → (usuária) → remover fator MFA*. A pessoa entra só com senha e ativa o MFA de novo. Se as duas perderem o acesso, o proprietário da organização Supabase faz o mesmo pelo painel.
- **Conta comprometida:** `admin_set_user_status(<id>, 'suspended', 'motivo')` bloqueia todas as permissões na hora, e *Sign out user* no painel encerra as sessões.
- **Sessão expirada:** o site detecta, volta a `/login/?motivo=sessao` e retorna à página de origem após o login (`?next=`, apenas caminhos internos).
- **Proteção contra tentativas abusivas:** há o limite de taxa do Supabase Auth no servidor e, no navegador, espera crescente após 5 falhas em 15 minutos.

## 10. Configurações pendentes no painel do Supabase (não acessíveis pela API do container)

*Authentication → URL Configuration*

- Site URL: `https://www.guiasaude.app.br`.
- Redirect URLs:
  - `https://www.guiasaude.app.br/**`
  - `https://guiasaude.app.br/**`
  - `https://portal-guia-saude-regional-*-analizai.vercel.app/**`
  - `http://localhost:3000/**`

*Authentication → Sign In / Providers*

- **Allow new users to sign up: desligar.** Hoje está ligado. Com ele desligado, a entrada passa a ser só por convite. A RLS já impede qualquer acesso sem papel, mas desligar evita contas órfãs.
- Manter *Confirm email* ligado e o tamanho mínimo de senha em 10.

*Authentication → Emails*

- Traduzir os modelos (Convite, Recuperação, Confirmação) para português. O texto sugerido está no guia simples.

*SMTP*

- O SMTP padrão do Supabase só entrega para membros da organização e tem limite baixo (poucos e-mails por hora). Para convidar pessoas de fora, configure um SMTP próprio (*Authentication → SMTP Settings*). Há opções gratuitas para baixo volume, como Resend ou Brevo; isso fica a critério de vocês, porque não contratei nada. Até lá, convites para endereços externos retornam “Não foi possível enviar o convite agora”.

*Opcional*

- CAPTCHA (Turnstile) em *Attack Protection*.

## 11. Variáveis de ambiente

| Variável | Onde | Observação |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel (opcional) | Padrão embutido: `https://mzhoocsabzcfrcyuhjoa.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel (opcional) | Chave publicável (pública por definição). Chaves secretas são recusadas. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | Edge Function | Injetadas automaticamente pelo Supabase. Não configurar manualmente. |
| `GUIA_SITE_URL` | Edge Function (opcional) | Padrão `https://www.guiasaude.app.br` |

## 12. Rollback

- **Frontend:** reverter o merge do PR. O portal público não depende de nada desta etapa.
- **Edge Function:** *Edge Functions → admin-invite → Delete* (ou deixar inativa; sem convites não há efeito).
- **Banco**, sem apagar dados do diretório:
  ```sql
  -- 1) remover políticas novas (as antigas admin_manage continuam protegendo)
  do $$ declare r record; begin
    for r in select schemaname, tablename, policyname from pg_policies
             where policyname like 'rbac_%' or policyname like 'guia_rbac_%' loop
      execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
    end loop; end $$;
  -- 2) remover gatilhos novos de conteúdo
  drop trigger if exists enforce_content_publish on public.articles;   -- idem podcasts, magazines
  drop trigger if exists audit_publication on public.articles;         -- idem demais tabelas
  drop trigger if exists guia_on_auth_user_created on auth.users;
  ```
  As tabelas novas podem ficar (vazias e protegidas por RLS) ou ser removidas depois de exportar `audit_logs`.
- **Remoção futura do legado** (após validação em uso): substituir as políticas `admin_manage` pelas `rbac_*`. Isso também elimina os avisos de *multiple permissive policies* do Performance Advisor.

## 13. Testes

| Conjunto | Como rodar | Resultado |
|---|---|---|
| RLS/RBAC no banco (88 casos, transação revertida) | colar `supabase/tests/etapa8_rbac_test.sql` no SQL Editor | 88/88 |
| Ponta a ponta contra o Supabase real (56 verificações) | `E2E_PASSWORD=… node --import tsx tests/e2e/auth-e2e.ts`, com contas `e2e-*@teste.invalid` criadas e removidas (ver abaixo) | 56/56 |
| Unidades da interface (redirect seguro, senha, throttle, mensagens, links) | `npm run test:auth` (roda também no build) | 8/8 |
| Export estático (noindex, robots, sitemap, varredura de segredos, início sem Supabase) | `node --test tests/auth-routes.test.mjs` (no `npm test`) | 5/5 |

O teste ponta a ponta cobre:

- **Acesso por papel:** anônimo, admin, editor, comercial, profissional e conta sem papel.
- **Tentativas de abuso:** acesso a dados de terceiros, escalada de privilégio, adulteração de `user_metadata`, API direta sem login, upload indevido.
- **Ciclo de vida da conta:** revogação e suspensão com a sessão já emitida, renovação de sessão, logout global e convite (autorização e validação).
- **E-mails reais:** dependem do SMTP (seção 10). O endereço `.invalid` é recusado pelo Auth, como esperado.

Contas de teste: criadas por SQL com hash bcrypt gerado localmente e senha aleatória descartável fora do repositório. Ao final, as contas e tudo o que geraram (solicitações, arquivo enviado, papéis, vínculos) foram removidos. As linhas de auditoria do teste permanecem, porque a auditoria é imutável. Nenhum conteúdo publicado foi alterado.

## 14. Preparação para o painel (etapa 9)

- `/admin/` já lista os módulos conforme as permissões e envia convites. As RPCs administrativas (papéis, status, vínculos, revisão de solicitações e de LGPD, destaques, MFA obrigatório) estão prontas para as telas da etapa 9.
- `/painel/` já mostra os cadastros vinculados e permite solicitar atualizações. O envio de fotos usa o bucket `media-submissions` (políticas prontas).
- Métricas próprias (`metrics.own`, `commercial.read_metrics`) estão reservadas para a etapa de indicadores.

## 15. Revisão de segurança

Revisão de segurança do diff: nenhuma vulnerabilidade com confiança ≥ 8. Reforços aplicados (migration `20261128215000_auth_hardening.sql` e Edge Function v2):

- vínculos no convite passam a exigir a mesma permissão de `admin_set_membership`;
- convite não atribui papel a conta preexistente e a compensação nunca apaga conta antiga;
- solicitante não preenche campos de revisão (`review_note`, `handled_at`, `resolution_note`);
- `health_events` ganhou a trava de publicação.

Apontamentos do Codex corrigidos (migration `20261128216000_auth_city_scope_delete_guard.sql`):

- **Escopo por cidade aplicado.** Um papel de equipe com `city_id` só vale para as linhas daquela cidade: `professionals`, `organizations`, `advertisers` e `health_events`, verificados na linha atual e na nova, o que impede mover um cadastro para outra cidade. Checagens sem cidade (RPCs, tabelas sem `city_id`, concessão de papéis) só aceitam papéis globais. Para papéis externos, o limite vem dos vínculos.
- **Exclusão de conteúdo publicado** exige `content.publish`, como publicar e despublicar. Em `health_events` a checagem usa a cidade do evento (migration `20261128217000_auth_publish_city_scope.sql`).
- **Login:** uma sessão `aal1` de conta com MFA retoma a etapa do código em vez de seguir direto.
- **Último superadmin:** revogações e suspensões de superadmin são serializadas por um *advisory lock*, o que impede dois superadmins de se removerem ao mesmo tempo (migration `20261128218000_auth_superadmin_guard_highlights.sql`).
- **Destaques:** o papel comercial nunca altera cadastros com destaque editorial.

Ponto conhecido, para a etapa 9: editores editam o texto de conteúdos já publicados. Se a equipe quiser revisão obrigatória, o painel pode exigir rascunho e aprovação.

## 16. LGPD

- **Minimização:** perfil com nome, status e consentimentos; nenhum dado clínico. Auditoria sem senhas, tokens ou conteúdo de solicitações.
- **Direitos do titular:** em `/minha-conta/` a pessoa pede cópia, correção ou exclusão (`privacy_requests`); quem tem `privacy.review` responde via `review_privacy_request`. A anonimização usa o status `anonymized`.
- **Consentimento:** `terms_accepted_at`, `privacy_policy_version` e `marketing_consent` (este com data).

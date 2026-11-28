# Chave secreta do Supabase — configuração segura

A chave secreta (`sb_secret_…`) dá acesso administrativo ao projeto (ignora RLS).
Ela **nunca** deve aparecer no chat, no GitHub, na Vercel ou no frontend.
O portal é um site estático e **não precisa** dela: só os scripts de manutenção
(`npm run storage:migrate -- --apply`) a utilizam.

## 0. Antes de tudo: revogar a chave exposta

A chave colada no chat em 28/11/2026 deve ser considerada comprometida.

1. Supabase → projeto **guia-saude** → **Project Settings → API Keys**.
2. Em **Secret keys**, localize a chave usada e clique em **⋯ → Delete** (ou
   *Revoke*). Isso não afeta o portal (que não usa chave secreta) nem os
   arquivos já enviados.

## 1. Criar uma chave exclusiva para esta tarefa

O Supabase permite várias chaves secretas por projeto, cada uma com nome
próprio e revogável de forma independente.

1. **Project Settings → API Keys → Secret keys → + Add new secret key**.
2. Nome: `storage-maintenance` (ou `storage-migration-AAAA-MM`).
3. Copie o valor **apenas** para um dos destinos abaixo. Não cole em chat,
   e-mail, issue, PR ou documento.
4. Quando a tarefa terminar, revogue a chave. Crie outra quando precisar.

A chave pertence só ao projeto `guia-saude`; não dá acesso a outros projetos
da organização.

## 2a. Opção recomendada — Network secret do ambiente Claude Code

A chave fica guardada no ambiente e é **injetada pelo proxy** apenas nas
requisições para o host do projeto. O Claude nunca vê o valor, e ela não vai
para arquivos nem para o repositório.

1. Na sessão, abra o menu do ambiente na barra de título → **Edit**.
2. Em **Network secrets** (em apps antigos: *API credentials*), adicione:
   - **Host**: `mzhoocsabzcfrcyuhjoa.supabase.co`
   - **Header**: `apikey`
   - **Prefixo**: nenhum
   - **Valor**: a chave `sb_secret_…`
   - **Nome**: `Supabase secret (guia-saude storage)`
3. Salve. Uma sessão nova já recebe a configuração.
4. O script roda com um valor de mentira, que o proxy substitui:
   `SUPABASE_SECRET_KEY=placeholder npm run storage:migrate -- --apply`

Atenção: o ambiente "Main" é pessoal; se um dia for compartilhado com a
organização, a chave passaria a ser usada nas sessões das outras pessoas.

## 2b. Alternativa — execução local no seu computador

1. Na raiz do repositório, crie `.env.local` (já ignorado pelo Git via `.env*`):
   ```
   SUPABASE_URL=https://mzhoocsabzcfrcyuhjoa.supabase.co
   SUPABASE_SECRET_KEY=sb_secret_...
   ```
2. Confirme que não será versionado: `git check-ignore .env.local` deve
   imprimir `.env.local`.
3. Rode: `npm run storage:migrate` (dry-run) e depois
   `npm run storage:migrate -- --apply`. Os scripts `storage:*` carregam o
   `.env.local` automaticamente (`--env-file-if-exists`).
4. Ao terminar, apague a linha da chave do `.env.local` e revogue a chave.

## Nunca fazer

- Usar prefixo `NEXT_PUBLIC_` (iria para o JavaScript do navegador).
- Cadastrar a chave nas variáveis de ambiente da Vercel (o build não precisa).
- Commitar `.env.local` ou colar a chave em logs, PRs ou no chat.
- Usar a chave em código do app (`app/`, `components/`, `lib/`).

## Verificação rápida de vazamento

```bash
git grep -n "sb_secret_" -- . ':!docs/storage/credencial-segura.md'
```
Não deve retornar nada.

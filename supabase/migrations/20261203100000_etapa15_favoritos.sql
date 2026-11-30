-- Etapa 15 — Favoritos sincronizados entre aparelhos para quem entra com uma conta.
-- Sem conta, os favoritos continuam só no aparelho (nada é enviado).
-- Cada pessoa lê e altera apenas os próprios favoritos; até 200 por conta.

begin;

create table if not exists public.user_favorites (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9][a-z0-9-]{0,159}$'),
  -- Resumo exibido na lista (nome, profissão, especialidade, cidade, local, foto, endereço do perfil).
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 2000),
  created_at timestamptz not null default now(),
  primary key (user_id, slug)
);

alter table public.user_favorites enable row level security;
revoke all on public.user_favorites from public, anon, authenticated;
grant select, insert, delete on public.user_favorites to authenticated;

drop policy if exists own_select on public.user_favorites;
create policy own_select on public.user_favorites for select to authenticated
  using (user_id = (select auth.uid()));
drop policy if exists own_insert on public.user_favorites;
create policy own_insert on public.user_favorites for insert to authenticated
  with check (user_id = (select auth.uid()) and (select authz.is_active_user(auth.uid())));
drop policy if exists own_delete on public.user_favorites;
create policy own_delete on public.user_favorites for delete to authenticated
  using (user_id = (select auth.uid()));

-- Limite por conta, para evitar abuso.
create or replace function authz.user_favorites_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.user_favorites where user_id = new.user_id) >= 200 then
    raise exception 'Limite de 200 favoritos atingido' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists user_favorites_limit on public.user_favorites;
create trigger user_favorites_limit before insert on public.user_favorites
  for each row execute function authz.user_favorites_limit();

commit;

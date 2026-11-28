-- Etapa 8 — endurecimento das RPCs (Security Advisor 0029).
-- A lógica privilegiada (SECURITY DEFINER) sai do schema exposto (public) e vai
-- para o schema privado authz. No public ficam apenas "wrappers" SECURITY INVOKER
-- com a mesma assinatura (a API /rest/v1/rpc/... não muda). As regras de
-- permissão continuam dentro das funções authz.*.
-- Idempotente: só move se a função ainda estiver em public como SECURITY DEFINER.

do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and p.proname in ('my_access', 'can_invite', 'admin_grant_role', 'admin_revoke_role', 'admin_set_user_status',
        'admin_set_membership', 'cancel_profile_update_request', 'review_profile_update_request',
        'review_privacy_request', 'commercial_set_highlight', 'admin_set_require_mfa', 'accept_my_invitation')
  loop
    execute format('alter function %s set schema authz', f.sig);
  end loop;
end $$;

create or replace function public.my_access() returns jsonb
language sql stable security invoker set search_path = '' as $$ select authz.my_access() $$;
create or replace function public.can_invite(p_role text) returns boolean
language sql stable security invoker set search_path = '' as $$ select authz.can_invite(p_role) $$;
create or replace function public.admin_grant_role(p_user uuid, p_role text, p_city uuid default null, p_reason text default null) returns uuid
language sql volatile security invoker set search_path = '' as $$ select authz.admin_grant_role(p_user, p_role, p_city, p_reason) $$;
create or replace function public.admin_revoke_role(p_user_role_id uuid, p_reason text default null) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.admin_revoke_role(p_user_role_id, p_reason) $$;
create or replace function public.admin_set_user_status(p_user uuid, p_status text, p_reason text default null) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.admin_set_user_status(p_user, p_status, p_reason) $$;
create or replace function public.admin_set_membership(p_kind text, p_user uuid, p_target uuid, p_active boolean) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.admin_set_membership(p_kind, p_user, p_target, p_active) $$;
create or replace function public.cancel_profile_update_request(p_request uuid) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.cancel_profile_update_request(p_request) $$;
create or replace function public.review_profile_update_request(p_request uuid, p_approve boolean, p_note text default null) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.review_profile_update_request(p_request, p_approve, p_note) $$;
create or replace function public.review_privacy_request(p_request uuid, p_status text, p_note text default null) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.review_privacy_request(p_request, p_status, p_note) $$;
create or replace function public.commercial_set_highlight(p_kind text, p_slug text, p_featured boolean, p_sponsored boolean default false) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.commercial_set_highlight(p_kind, p_slug, p_featured, p_sponsored) $$;
create or replace function public.admin_set_require_mfa(p_required boolean) returns void
language sql volatile security invoker set search_path = '' as $$ select authz.admin_set_require_mfa(p_required) $$;
create or replace function public.accept_my_invitation() returns void
language sql volatile security invoker set search_path = '' as $$ select authz.accept_my_invitation() $$;

-- Execução: somente contas autenticadas (nunca anon).
do $$
declare
  f record;
begin
  for f in
    select p.oid::regprocedure as sig, n.nspname as ns
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'authz')
      and p.proname in ('my_access', 'can_invite', 'admin_grant_role', 'admin_revoke_role', 'admin_set_user_status',
        'admin_set_membership', 'cancel_profile_update_request', 'review_profile_update_request',
        'review_privacy_request', 'commercial_set_highlight', 'admin_set_require_mfa', 'accept_my_invitation')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

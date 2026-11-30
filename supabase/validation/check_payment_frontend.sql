-- Execute with psql -X -v ON_ERROR_STOP=1 using the preflight connection.
-- This verifies the deployed schema, without invoking the payment RPC.
begin read only;

do $$
declare
  draft_rpc regprocedure := to_regprocedure('public.crm_create_contract_draft(uuid,date,uuid)');
  payment_rpc regprocedure := to_regprocedure('public.commercial_create_payment(uuid,jsonb)');
begin
  if exists (
    select version from (values ('20261130110000'), ('20261130111000')) as expected(version)
    except select version from supabase_migrations.schema_migrations
  ) or to_regclass('public.crm_opportunities') is null
    or to_regclass('public.crm_proposals') is null
    or to_regclass('public.crm_acceptances') is null
    or to_regclass('authz.founder_places') is null
    or draft_rpc is null
    or not has_function_privilege('authenticated', draft_rpc, 'EXECUTE')
    or has_function_privilege('anon', draft_rpc, 'EXECUTE')
    or exists (
      select 1 from pg_policy where polname = 'crm_paused'
        and polrelid = to_regclass('public.crm_opportunities')
    )
    or not exists (
      select 1 from pg_trigger where tgname = 'crm_founder_contract'
        and tgrelid = to_regclass('public.commercial_contracts') and tgenabled = 'O'
    ) then
    raise exception 'A cadeia comercial e a proteção das 30 vagas Fundadores precisam estar ativas.';
  end if;

  if not exists (
    select 1 from supabase_migrations.schema_migrations where version = '20261130112000'
  ) then
    raise exception 'A migration 20261130112000 precisa constar no ledger.';
  end if;

  if not exists (
    select 1 from supabase_migrations.schema_migrations where version = '20261130113000'
  ) then
    raise exception 'A migration 20261130113000 precisa constar no ledger.';
  end if;

  if obj_description(to_regprocedure('authz.guard_payment_duplicate()'), 'pg_proc')
       is distinct from 'guia.payment_duplicate_review.20261130113000.active'
    or to_regclass('public.commercial_payments_bank_reference') is null
    or not exists (
      select 1 from pg_trigger
      where tgrelid = 'public.commercial_payments'::regclass
        and tgname = 'payment_duplicate_review' and tgenabled = 'O'
    ) then
    raise exception 'A tabela de pagamentos precisa da proteção híbrida e da unicidade bancária.';
  end if;

  if not exists (
    select 1 from supabase_migrations.schema_migrations where version = '20261130114000'
  ) then
    raise exception 'A migration 20261130114000 precisa constar no ledger.';
  end if;

  if to_regprocedure('public.commercial_create_payment_refund(uuid,uuid,numeric,date,text)') is null
    or not has_function_privilege('authenticated',
      to_regprocedure('public.commercial_create_payment_refund(uuid,uuid,numeric,date,text)'), 'EXECUTE')
    or has_function_privilege('anon',
      to_regprocedure('public.commercial_create_payment_refund(uuid,uuid,numeric,date,text)'), 'EXECUTE')
    or to_regclass('public.finance_payment_duplicate_reviews') is null then
    raise exception 'O schema de estornos e revisão financeira precisa estar ativo.';
  end if;

  if payment_rpc is null then
    raise exception 'A RPC commercial_create_payment(uuid,jsonb) precisa existir.';
  end if;

  if not has_function_privilege('authenticated', payment_rpc, 'EXECUTE')
    or has_function_privilege('anon', payment_rpc, 'EXECUTE') then
    raise exception 'As permissões da RPC de pagamentos divergem do esperado.';
  end if;

  if not exists (
    select 1 from pg_proc where oid = payment_rpc and not prosecdef and prorettype = 'uuid'::regtype
  ) then
    raise exception 'A RPC precisa retornar uuid e respeitar as permissões do chamador.';
  end if;
end;
$$;

rollback;

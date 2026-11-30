-- Etapa 13 — Área do profissional, do estabelecimento e do anunciante.
-- Leitura somente do próprio cadastro comercial e pedido de renovação/upgrade.
--
-- Decisão: em vez de views security_invoker sobre as tabelas comerciais (que exigiriam
-- abrir políticas de SELECT e expor colunas internas como notes, internal_notes,
-- bank_reference_* e duplicate_*), o titular lê por funções security definer que
-- devolvem só as colunas que ele pode ver e só das linhas às quais tem vínculo ativo.
-- Nenhuma política nova nas tabelas: a equipe continua sendo a única a ler as tabelas.
-- Nenhuma escrita em tabela pública: o pedido vira oportunidade no funil, para a equipe.

begin;

-- Contratos do titular: anunciante vinculado, ou profissional/estabelecimento do contrato.
create or replace function public.my_contracts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not authz.is_active_user(auth.uid()) then
    raise exception 'Entre para ver seu plano' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.starts_on desc, x.id)
    from (
      select c.id, c.advertiser_id, c.title, c.status, c.billing_cycle, c.amount, c.starts_on, c.ends_on, c.auto_renew,
             a.name as advertiser_name, pl.name as plan_name,
             pr.name as promotion_name, pr.kind as promotion_kind,
             (pr.kind = 'founder') as founder,
             coalesce((select jsonb_agg(b.label order by b.sort_order, b.label)
                       from public.plan_benefits b where b.plan_id = c.plan_id and b.active), '[]'::jsonb) as benefits
      from public.commercial_contracts c
      join public.advertisers a on a.id = c.advertiser_id
      left join public.commercial_plans pl on pl.id = c.plan_id
      left join public.commercial_promotions pr on pr.id = c.promotion_id
      where c.status <> 'draft'
        and (authz.is_advertiser_member(c.advertiser_id)
          or (c.professional_id is not null and authz.is_professional_member(c.professional_id))
          or (c.organization_id is not null and authz.is_organization_member(c.organization_id)))
    ) x), '[]'::jsonb);
end $$;

-- Pagamentos do anunciante: só dos contratos do próprio anunciante, com estornos somados.
create or replace function public.my_payments()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not authz.is_active_user(auth.uid()) then
    raise exception 'Entre para ver seus pagamentos' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(x)::jsonb order by x.due_date desc, x.id)
    from (
      select p.id, p.contract_id, a.name as advertiser_name, coalesce(c.title, pl.name) as contract_label, p.due_date, p.amount,
             p.status, p.paid_at, p.method,
             coalesce((select sum(r.amount) from public.commercial_payment_refunds r where r.payment_id = p.id), 0) as refunded
      from public.commercial_payments p
      join public.commercial_contracts c on c.id = p.contract_id
      join public.advertisers a on a.id = c.advertiser_id
      left join public.commercial_plans pl on pl.id = c.plan_id
      where c.status <> 'draft' and authz.is_advertiser_member(c.advertiser_id)
    ) x), '[]'::jsonb);
end $$;

-- Pedido de renovação ou de mudança de plano: entra no funil para a equipe comercial.
-- Não altera contrato, preço nem plano. Um pedido aberto por anunciante e tipo.
create or replace function public.request_plan_change(p_advertiser uuid, p_kind text, p_message text default null)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  label text;
  advertiser_name text;
  opp uuid;
  clean_message text := nullif(btrim(coalesce(p_message, '')), '');
begin
  if auth.uid() is null or not authz.has_permission('commercial.own') or not authz.is_advertiser_member(p_advertiser) then
    raise exception 'Sem vínculo com este anunciante' using errcode = '42501';
  end if;
  label := case p_kind when 'renewal' then 'renovação' when 'upgrade' then 'mudança de plano' end;
  if label is null then raise exception 'Pedido inválido' using errcode = '22023'; end if;
  if char_length(coalesce(clean_message, '')) > 400 then
    raise exception 'Mensagem muito longa' using errcode = '22001';
  end if;
  select name into strict advertiser_name from public.advertisers where id = p_advertiser;
  select id into opp from public.crm_opportunities
    where advertiser_id = p_advertiser and stage not in ('won', 'lost')
      and name = left(advertiser_name, 120) || ' — ' || label || ' (painel)';
  if found then return opp; end if;
  insert into public.crm_opportunities (name, stage, advertiser_id, next_action, follow_up_on, created_by, updated_by)
  values (left(advertiser_name, 120) || ' — ' || label || ' (painel)', 'prospecting', p_advertiser,
          left('Pedido do anunciante pelo painel' || coalesce(': ' || clean_message, '.'), 500),
          (now() at time zone 'America/Sao_Paulo')::date + 2, auth.uid(), auth.uid())
  returning id into opp;
  perform authz.write_audit('commercial.plan_change_requested', 'crm_opportunity', opp::text,
    jsonb_build_object('advertiser_id', p_advertiser, 'kind', p_kind));
  return opp;
end $$;

revoke all on function public.my_contracts(), public.my_payments(),
  public.request_plan_change(uuid, text, text) from public, anon;
grant execute on function public.my_contracts(), public.my_payments(),
  public.request_plan_change(uuid, text, text) to authenticated;

commit;

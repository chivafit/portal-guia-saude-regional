-- Etapa 9 — testes do módulo comercial/financeiro: planos com preço, benefícios,
-- promoções, contratos, pagamentos manuais, inventário publicitário e MRR/ARR.
-- Transação DESFEITA no final (resultado na mensagem "RESULTADO ...").

create temp table _r (n serial, caso text, esperado text, obtido text);

create or replace function pg_temp.cl(p_uid uuid, p_aal text default 'aal1', p_extra jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal) || p_extra
$$;

-- Executa "sql" como o usuário dos claims (null = anônimo). SELECT → conta linhas;
-- demais comandos → "ok:<linhas>". Erro → "erro". Desfaz o efeito, salvo manter=true.
create or replace function pg_temp.chk(p_caso text, p_claims jsonb, p_sql text, p_esperado text, p_manter boolean default false)
returns void language plpgsql as $$
declare
  obtido text;
  n bigint;
begin
  begin
    if p_claims is null then
      set local role anon;
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    else
      set local role authenticated;
      perform set_config('request.jwt.claims', p_claims::text, true);
    end if;
    if p_sql ~* '^\s*select' then
      execute 'select count(*) from (' || p_sql || ') x where x::text is not null' into n;  -- força a avaliação (o planner descarta colunas não usadas)
      obtido := n::text;
    else
      execute p_sql;
      get diagnostics n = row_count;
      obtido := 'ok:' || n;
    end if;
    if not p_manter then
      raise exception 'rb:%', obtido;
    end if;
    reset role;
  exception when others then
    if sqlerrm like 'rb:%' then obtido := substr(sqlerrm, 4); else obtido := 'erro'; end if;
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
  insert into _r (caso, esperado, obtido) values (p_caso, p_esperado, obtido);
end $$;

do $$
declare
  sa  uuid := '19000000-0000-4000-8000-000000000002';
  ad  uuid := '29000000-0000-4000-8000-000000000002';
  ed  uuid := '39000000-0000-4000-8000-000000000002';
  co  uuid := '49000000-0000-4000-8000-000000000002';
  pr  uuid := '59000000-0000-4000-8000-000000000002';
  adv uuid; plan uuid; con uuid; con_y uuid; inv uuid;
  total int; falhas text;
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'qa9f-' || left(u::text, 8) || '@teste.invalid', '{}'::jsonb, '{}'::jsonb, now(), now()
  from unnest(array[sa, ad, ed, co, pr]) u;
  insert into public.user_roles (user_id, role_key) values (sa, 'superadmin'), (ad, 'admin'), (ed, 'editor'), (co, 'commercial'), (pr, 'professional');
  insert into public.advertisers (name) values ('QA9F Anunciante') returning id into adv;
  insert into public.commercial_plans (name, price_monthly, price_yearly) values ('QA9F Plano', 10, 100) returning id into plan;
  insert into public.commercial_contracts (advertiser_id, plan_id, billing_cycle, amount, starts_on, status)
    values (adv, plan, 'monthly', 100, current_date - 10, 'active') returning id into con;
  insert into public.commercial_contracts (advertiser_id, plan_id, billing_cycle, amount, starts_on, ends_on, status)
    values (adv, plan, 'yearly', 1200, current_date - 10, current_date + 20, 'active') returning id into con_y;
  insert into public.commercial_payments (contract_id, due_date, amount, status) values (con, current_date - 5, 100, 'pending');
  insert into public.ad_inventory (name, channel, capacity, status) values ('QA9F Banner', 'portal_banner', 2, 'active') returning id into inv;

  -- Planos
  perform pg_temp.chk('plano novo nasce como rascunho e inativo', pg_temp.cl(co), format('select 1 from public.commercial_plans where id = %L and status = ''draft'' and not active', plan), '1');
  perform pg_temp.chk('ativar plano sincroniza "active"', pg_temp.cl(co), format('update public.commercial_plans set status = ''active'' where id = %L', plan), 'ok:1', true);
  perform pg_temp.chk('plano ativo marcado active', pg_temp.cl(co), format('select 1 from public.commercial_plans where id = %L and active', plan), '1');
  perform pg_temp.chk('preço negativo recusado', pg_temp.cl(co), format('update public.commercial_plans set price_monthly = -1 where id = %L', plan), 'erro');
  perform pg_temp.chk('público inválido recusado', pg_temp.cl(co), format('update public.commercial_plans set audience = ''x'' where id = %L', plan), 'erro');
  perform pg_temp.chk('editor: não altera preço', pg_temp.cl(ed), format('update public.commercial_plans set price_monthly = 1 where id = %L', plan), 'ok:0');
  perform pg_temp.chk('comercial: cria benefício', pg_temp.cl(co), format('insert into public.plan_benefits (plan_id, label, quantity) values (%L, ''Fotos na galeria'', 10)', plan), 'ok:1');
  perform pg_temp.chk('admin (sem comercial): não cria benefício', pg_temp.cl(ad), format('insert into public.plan_benefits (plan_id, label) values (%L, ''X benefício'')', plan), 'erro');
  perform pg_temp.chk('anon: benefícios bloqueados', null, 'select 1 from public.plan_benefits', 'erro');

  -- Promoções
  perform pg_temp.chk('comercial: cria condição de parceiro fundador', pg_temp.cl(co),
    format('insert into public.commercial_promotions (name, kind, discount_type, discount_value, plan_id, max_redemptions) values (''Fundadores'', ''founder'', ''percent'', 30, %L, 20)', plan), 'ok:1');
  perform pg_temp.chk('desconto acima de 100% recusado', pg_temp.cl(co), 'insert into public.commercial_promotions (name, discount_type, discount_value) values (''X promo'', ''percent'', 150)', 'erro');
  perform pg_temp.chk('período de promoção inválido recusado', pg_temp.cl(co), 'insert into public.commercial_promotions (name, starts_on, ends_on) values (''X promo'', ''2027-01-02'', ''2027-01-01'')', 'erro');

  -- Contratos e pagamentos
  perform pg_temp.chk('rótulo do contrato gerado', pg_temp.cl(co), format('select 1 from public.commercial_contracts where id = %L and title like ''QA9F Anunciante · QA9F Plano · Mensal%%''', con), '1');
  perform pg_temp.chk('editor: não vê contratos', pg_temp.cl(ed), 'select 1 from public.commercial_contracts', '0');
  perform pg_temp.chk('profissional: não vê pagamentos', pg_temp.cl(pr), 'select 1 from public.commercial_payments', '0');
  perform pg_temp.chk('anon: contratos bloqueados', null, 'select 1 from public.commercial_contracts', 'erro');
  perform pg_temp.chk('valor negativo recusado', pg_temp.cl(co), format('insert into public.commercial_contracts (advertiser_id, amount, starts_on) values (%L, -5, current_date)', adv), 'erro');
  perform pg_temp.chk('vigência inválida recusada', pg_temp.cl(co), format('insert into public.commercial_contracts (advertiser_id, amount, starts_on, ends_on) values (%L, 5, current_date, current_date - 1)', adv), 'erro');
  perform pg_temp.chk('comercial: registra renovação', pg_temp.cl(co), format('insert into public.commercial_contracts (advertiser_id, plan_id, amount, starts_on, renewed_from) values (%L, %L, 100, current_date + 21, %L)', adv, plan, con_y), 'ok:1');
  perform pg_temp.chk('contrato não pode ser excluído', pg_temp.cl(co), format('delete from public.commercial_contracts where id = %L', con), 'erro');
  perform pg_temp.chk('pago sem data recusado', pg_temp.cl(co), format('insert into public.commercial_payments (contract_id, due_date, amount, status) values (%L, current_date, 100, ''paid'')', con), 'erro');
  perform pg_temp.chk('comercial: lança pagamento manual', pg_temp.cl(co), format('insert into public.commercial_payments (contract_id, due_date, amount, status, paid_at, method) values (%L, current_date, 100, ''paid'', current_date, ''pix'')', con), 'ok:1');
  perform pg_temp.chk('pagamento não pode ser excluído', pg_temp.cl(co), format('delete from public.commercial_payments where contract_id = %L', con), 'erro');
  perform pg_temp.chk('forma de pagamento inválida recusada', pg_temp.cl(co), format('insert into public.commercial_payments (contract_id, due_date, amount, method) values (%L, current_date, 1, ''bitcoin'')', con), 'erro');

  -- Resumo financeiro
  perform pg_temp.chk('MRR = mensal + anual/12', pg_temp.cl(co), 'select 1 where (public.admin_finance_summary() ->> ''mrr'')::numeric >= 200', '1');
  perform pg_temp.chk('ARR = MRR × 12', pg_temp.cl(co), 'select 1 where (public.admin_finance_summary() ->> ''arr'')::numeric = (public.admin_finance_summary() ->> ''mrr'')::numeric * 12', '1');
  perform pg_temp.chk('inadimplência listada', pg_temp.cl(co), 'select 1 from jsonb_array_elements(public.admin_finance_summary() -> ''overdue'') e where e ->> ''advertiser'' = ''QA9F Anunciante''', '1');
  perform pg_temp.chk('renovação próxima listada', pg_temp.cl(co), format('select 1 from jsonb_array_elements(public.admin_finance_summary() -> ''renewals'') e where e ->> ''id'' = %L', con_y), '1');
  perform pg_temp.chk('editor: financeiro bloqueado', pg_temp.cl(ed), 'select public.admin_finance_summary()', 'erro');
  perform pg_temp.chk('admin (sem comercial): financeiro bloqueado', pg_temp.cl(ad), 'select public.admin_finance_summary()', 'erro');
  perform pg_temp.chk('anon: financeiro bloqueado', null, 'select public.admin_finance_summary()', 'erro');
  perform pg_temp.chk('superadmin: financeiro liberado', pg_temp.cl(sa), 'select public.admin_finance_summary()', '1');
  perform pg_temp.chk('comercial: histórico do contrato liberado', pg_temp.cl(co), format('select public.admin_entity_history(''commercial_contracts'', %L)', con), '1');
  perform pg_temp.chk('auditoria registra valor do contrato', pg_temp.cl(sa), format('select 1 from public.audit_logs where entity_type = ''commercial_contracts'' and entity_id = %L and details -> ''values'' ? ''amount''', con), '1');

  -- Inventário e veiculações
  perform pg_temp.chk('reserva dentro da capacidade', pg_temp.cl(co), format('insert into public.ad_bookings (inventory_id, advertiser_id, starts_on, ends_on, quantity) values (%L, %L, current_date, current_date + 30, 2)', inv, adv), 'ok:1', true);
  perform pg_temp.chk('excesso de reserva no mesmo período recusado', pg_temp.cl(co), format('insert into public.ad_bookings (inventory_id, advertiser_id, starts_on, ends_on) values (%L, %L, current_date + 10, current_date + 12)', inv, adv), 'erro');
  perform pg_temp.chk('reserva em outro período aceita', pg_temp.cl(co), format('insert into public.ad_bookings (inventory_id, advertiser_id, starts_on, ends_on) values (%L, %L, current_date + 31, current_date + 40)', inv, adv), 'ok:1');
  perform pg_temp.chk('reserva cancelada não ocupa espaço', pg_temp.cl(co), format('insert into public.ad_bookings (inventory_id, advertiser_id, starts_on, ends_on, status) values (%L, %L, current_date, current_date, ''cancelled'')', inv, adv), 'ok:1');
  perform pg_temp.chk('arte sem https recusada', pg_temp.cl(co), format('insert into public.ad_bookings (inventory_id, advertiser_id, starts_on, ends_on, creative_url) values (%L, %L, current_date + 50, current_date + 51, ''http://x.com/a.png'')', inv, adv), 'erro');
  perform pg_temp.chk('canal inválido recusado', pg_temp.cl(co), 'insert into public.ad_inventory (name, channel) values (''X espaço'', ''tv'')', 'erro');
  perform pg_temp.chk('ocupação do dia no resumo', pg_temp.cl(co), format('select 1 from jsonb_array_elements(public.admin_finance_summary() -> ''inventory'') e where e ->> ''id'' = %L and (e ->> ''in_use_today'')::int = 2', inv), '1');
  perform pg_temp.chk('reduzir capacidade abaixo das reservas recusado', pg_temp.cl(co), format('update public.ad_inventory set capacity = 1 where id = %L', inv), 'erro');
  perform pg_temp.chk('aumentar capacidade aceito', pg_temp.cl(co), format('update public.ad_inventory set capacity = 3 where id = %L', inv), 'ok:1');
  perform pg_temp.chk('editor: não cria espaço publicitário', pg_temp.cl(ed), 'insert into public.ad_inventory (name, channel) values (''X espaço'', ''magazine'')', 'erro');

  -- Nada atribuído automaticamente
  perform pg_temp.chk('nenhum plano pré-cadastrado pela migration', pg_temp.cl(sa), 'select 1 from public.commercial_plans where name <> ''QA9F Plano''', '0');

  select count(*), string_agg(format('[%s] esperado=%s obtido=%s', caso, esperado, obtido), ' | ' order by n) filter (where esperado <> obtido)
  into total, falhas from _r;
  raise exception 'RESULTADO % casos, % falhas%', total,
    (select count(*) from _r where esperado <> obtido), coalesce(': ' || falhas, '');
end $$;

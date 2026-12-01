-- Etapa 10.3 — testes da camada pública. Transação DESFEITA no final (RESULTADO na
-- mensagem). Registros QA criados só dentro da transação; nenhum dado real é alterado.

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
  ed  uuid := '3a000000-0000-4000-8000-000000000010';
  pr  uuid := '5a000000-0000-4000-8000-000000000010';
  ad  uuid := '2a000000-0000-4000-8000-000000000010';
  city uuid; spec uuid; spec_draft uuid; p_pub uuid; p_draft uuid; p_arch uuid; o_pub uuid; o_draft uuid;
  total int; falhas text;
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'qa10-' || left(u::text, 8) || '@teste.invalid', '{}'::jsonb, '{}'::jsonb, now(), now()
  from unnest(array[ed, pr, ad]) u;
  insert into public.user_roles (user_id, role_key) values (ed, 'editor'), (pr, 'professional'), (ad, 'admin');
  select id into city from public.cities where slug = 'piumhi';

  insert into public.specialties (slug, name, published, editorial_status) values ('qa10-esp', 'QA10 Especialidade', true, 'published') returning id into spec;
  insert into public.specialties (slug, name, published, editorial_status) values ('qa10-esp-rascunho', 'QA10 Especialidade rascunho', false, 'draft') returning id into spec_draft;
  insert into public.professionals (slug, name, city_id, published, editorial_status, review_note, public_profile)
    values ('qa10-publicado', 'QA10 Publicado', city, true, 'published', 'NOTA INTERNA',
            '{"slug":"qa10-publicado","name":"QA10 Publicado","sourceUrls":["https://interno"],"internalSecret":"x","locations":[{"name":"Local","phone":"1","internalNote":"y"}]}')
    returning id into p_pub;
  insert into public.professionals (slug, name, city_id, published, editorial_status) values ('qa10-rascunho', 'QA10 Rascunho', city, false, 'draft') returning id into p_draft;
  insert into public.professionals (slug, name, city_id, published, editorial_status, archived_at) values ('qa10-arquivado', 'QA10 Arquivado', city, false, 'archived', now()) returning id into p_arch;
  insert into public.professional_specialties (professional_id, specialty_id) values (p_pub, spec), (p_pub, spec_draft);
  insert into public.organizations (slug, name, category, city_id, published, editorial_status, relationship, source_urls, public_record)
    values ('qa10-org', 'QA10 Org', 'Clínica', city, true, 'published', 'organic', '{https://interno}',
            '{"slug":"qa10-org","name":"QA10 Org","publicSummary":"ok","summary":"NOTA INTERNA","source":"x","sourceUrls":["x"],"relationship":"organic","verificationStatus":"x","publicationStatus":"published"}')
    returning id into o_pub;
  insert into public.organizations (slug, name, category, city_id, published, editorial_status) values ('qa10-org-rascunho', 'QA10 Org rascunho', 'Clínica', city, false, 'draft') returning id into o_draft;

  -- Visitante anônimo: só o publicado, só campos permitidos
  perform pg_temp.chk('anon: vê o profissional publicado na view', null, 'select 1 from public.public_professionals where slug = ''qa10-publicado''', '1');
  perform pg_temp.chk('anon: não vê rascunho na view', null, 'select 1 from public.public_professionals where slug = ''qa10-rascunho''', '0');
  perform pg_temp.chk('anon: não vê arquivado na view', null, 'select 1 from public.public_professionals where slug = ''qa10-arquivado''', '0');
  perform pg_temp.chk('anon: não vê rascunho na tabela base', null, 'select id from public.professionals where slug = ''qa10-rascunho''', '0');
  perform pg_temp.chk('anon: filtro por id não contorna a RLS', null, format('select id from public.professionals where id = %L', p_draft), '0');
  perform pg_temp.chk('anon: review_note recusada', null, 'select review_note from public.professionals', 'erro');
  perform pg_temp.chk('anon: select * na tabela base recusado', null, 'select * from public.professionals', 'erro');
  perform pg_temp.chk('anon: JSON legado do profissional recusado', null, 'select public_profile from public.professionals', 'erro');
  perform pg_temp.chk('anon: telefone cru recusado', null, 'select phone from public.professionals', 'erro');
  perform pg_temp.chk('anon: updated_by recusado', null, 'select updated_by from public.organizations', 'erro');
  perform pg_temp.chk('anon: source_urls recusado', null, 'select source_urls from public.organizations', 'erro');
  perform pg_temp.chk('anon: relationship recusado', null, 'select relationship from public.organizations', 'erro');
  perform pg_temp.chk('anon: JSON legado do estabelecimento recusado', null, 'select public_record from public.organizations', 'erro');
  perform pg_temp.chk('anon: notes dos plantões recusado', null, 'select notes from public.pharmacy_shifts', 'erro');
  perform pg_temp.chk('anon: review_note de matéria recusada', null, 'select review_note from public.articles', 'erro');
  perform pg_temp.chk('anon: JSON do profissional sem campo interno', null, 'select 1 from public.public_professionals where slug = ''qa10-publicado'' and (data ? ''sourceUrls'' or data ? ''internalSecret'')', '0');
  perform pg_temp.chk('anon: locais sem campo interno', null, 'select 1 from public.public_professionals p, jsonb_array_elements(p.data -> ''locations'') l where p.slug = ''qa10-publicado'' and l ? ''internalNote''', '0');
  perform pg_temp.chk('anon: locais com campo permitido', null, 'select 1 from public.public_professionals p, jsonb_array_elements(p.data -> ''locations'') l where p.slug = ''qa10-publicado'' and l ->> ''phone'' = ''1''', '1');
  perform pg_temp.chk('anon: JSON do estabelecimento sem campos internos', null, 'select 1 from public.public_organizations where slug = ''qa10-org'' and data ?| array[''summary'',''source'',''sourceUrls'',''relationship'',''verificationStatus'',''publicationStatus'']', '0');
  perform pg_temp.chk('anon: resumo público presente', null, 'select 1 from public.public_organizations where slug = ''qa10-org'' and data ->> ''publicSummary'' = ''ok''', '1');
  perform pg_temp.chk('anon: estabelecimento rascunho invisível', null, 'select 1 from public.public_organizations where slug = ''qa10-org-rascunho''', '0');
  perform pg_temp.chk('anon: só especialidade publicada no vínculo', null, 'select 1 from public.public_professionals where slug = ''qa10-publicado'' and specialty_slugs = array[''qa10-esp'']', '1');
  perform pg_temp.chk('anon: especialidade rascunho invisível', null, 'select 1 from public.public_specialties where slug = ''qa10-esp-rascunho''', '0');
  perform pg_temp.chk('anon: não escreve na tabela', null, 'insert into public.professionals (slug, name) values (''qa10-x'', ''QA10 X'')', 'erro');
  perform pg_temp.chk('anon: não altera pela view', null, 'update public.public_professionals set slug = ''x''', 'erro');
  perform pg_temp.chk('anon: não publica', null, format('update public.professionals set published = true where id = %L', p_draft), 'erro');

  -- Dados administrativos, financeiros e privados
  perform pg_temp.chk('anon: anunciantes bloqueados', null, 'select 1 from public.advertisers', 'erro');
  perform pg_temp.chk('anon: contratos bloqueados', null, 'select 1 from public.commercial_contracts', 'erro');
  perform pg_temp.chk('anon: pagamentos bloqueados', null, 'select 1 from public.commercial_payments', 'erro');
  perform pg_temp.chk('anon: planos bloqueados', null, 'select 1 from public.commercial_plans', 'erro');
  perform pg_temp.chk('anon: espaços publicitários bloqueados', null, 'select 1 from public.ad_inventory', 'erro');
  perform pg_temp.chk('anon: veiculações bloqueadas', null, 'select 1 from public.ad_bookings', 'erro');
  perform pg_temp.chk('anon: resumo financeiro bloqueado', null, 'select public.admin_finance_summary()', 'erro');
  perform pg_temp.chk('anon: auditoria bloqueada', null, 'select 1 from public.audit_logs', 'erro');
  perform pg_temp.chk('anon: papéis bloqueados', null, 'select 1 from public.user_roles', 'erro');
  perform pg_temp.chk('anon: mídia (registro) bloqueada', null, 'select 1 from public.media_assets', 'erro');
  perform pg_temp.chk('anon: histórico de slug bloqueado', null, 'select 1 from public.slug_history', 'erro');
  perform pg_temp.chk('anon: solicitações bloqueadas', null, 'select 1 from public.inclusion_requests', 'erro');
  perform pg_temp.chk('anon: envios privados do Storage invisíveis', null, 'select 1 from storage.objects where bucket_id = ''media-submissions''', '0');
  perform pg_temp.chk('anon: dashboard bloqueado', null, 'select public.admin_dashboard()', 'erro');

  -- Usuário logado sem papel de equipe: não herda leitura de colunas internas
  perform pg_temp.chk('profissional logado: não lê review_note de publicado', pg_temp.cl(pr), 'select review_note from public.professionals where slug = ''qa10-publicado''', '0');
  perform pg_temp.chk('profissional logado: não lê JSON legado de estabelecimento', pg_temp.cl(pr), 'select public_record from public.organizations where slug = ''qa10-org''', '0');

  -- Equipe continua operando pelo painel
  perform pg_temp.chk('editor: vê rascunho na tabela base', pg_temp.cl(ed), 'select 1 from public.professionals where slug = ''qa10-rascunho''', '1');
  perform pg_temp.chk('editor: não edita o diretório (somente leitura)', pg_temp.cl(ed),
    format('update public.professionals set name = ''x'' where id = %L', p_pub), 'ok:0');
  perform pg_temp.chk('admin: edita JSON e a projeção é recalculada', pg_temp.cl(ad),
    format('update public.professionals set bio = ''novo'', public_profile = public_profile || ''{"segredo":"z"}'' where id = %L', p_pub), 'ok:1', true);
  perform pg_temp.chk('projeção recalculada só com campos permitidos', null, 'select 1 from public.public_professionals where slug = ''qa10-publicado'' and data ->> ''summary'' = ''novo'' and not data ? ''segredo''', '1');

  -- Estrutura: sem bypass de RLS
  perform pg_temp.chk('todas as views públicas são security_invoker', null,
    'select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = ''public'' and c.relkind = ''v'' and c.relname <> ''finance_payment_duplicate_reviews'' and not (''security_invoker=true'' = any (coalesce(c.reloptions, ''{}'')))', '0');
  -- Esta view financeira lê colunas com SELECT direto revogado. O isolamento
  -- dela usa security_barrier, grants e o predicado finance.manage.
  perform pg_temp.chk('view financeira: sem leitura anônima e com barreira', null,
    'select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = ''public'' and c.relname = ''finance_payment_duplicate_reviews'' and (has_table_privilege(''anon'',c.oid,''select'') or not (''security_barrier=true'' = any(coalesce(c.reloptions,''{}''))))', '0');
  perform pg_temp.chk('nenhuma função SECURITY DEFINER executável por anon no schema public', null,
    'select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = ''public'' and p.prosecdef and has_function_privilege(''anon'', p.oid, ''execute'')', '0');
  perform pg_temp.chk('anon sem SELECT de tabela inteira em conteúdo', null,
    'select 1 from unnest(array[''professionals'',''organizations'',''articles'',''podcasts'',''magazines'',''specialties'',''cities'',''insurance_plans'',''pharmacy_shifts'',''health_events'']) t where has_table_privilege(''anon'', (''public.'' || t)::regclass, ''select'')', '0');

  select count(*), string_agg(format('[%s] esperado=%s obtido=%s', caso, esperado, obtido), ' | ' order by n) filter (where esperado <> obtido)
  into total, falhas from _r;
  raise exception 'RESULTADO % casos, % falhas%', total,
    (select count(*) from _r where esperado <> obtido), coalesce(': ' || falhas, '');
end $$;

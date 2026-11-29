-- Etapa 9 — testes do painel administrativo: RPCs, fluxo editorial, slugs, HTML,
-- tabelas comerciais, solicitações. Mesma técnica da etapa 8: transação DESFEITA no
-- final (resultado na mensagem "RESULTADO ..."), cada caso como o papel real da API.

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
  sa  uuid := '19000000-0000-4000-8000-000000000001';
  ad  uuid := '29000000-0000-4000-8000-000000000001';
  ed  uuid := '39000000-0000-4000-8000-000000000001';
  co  uuid := '49000000-0000-4000-8000-000000000001';
  pr  uuid := '59000000-0000-4000-8000-000000000001';
  nr  uuid := '89000000-0000-4000-8000-000000000001';
  prof_a uuid; prof_b uuid; art uuid; req uuid; upd uuid; city uuid; adv uuid;
  total int; falhas text;
begin
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'qa9-' || left(u::text, 8) || '@teste.invalid', '{}'::jsonb, '{}'::jsonb, now(), now()
  from unnest(array[sa, ad, ed, co, pr, nr]) u;
  insert into public.user_roles (user_id, role_key) values (sa, 'superadmin'), (ad, 'admin'), (ed, 'editor'), (co, 'commercial'), (pr, 'professional');
  select id, city_id into prof_a, city from public.professionals where slug = 'dra-larissa-vaz-ginecologia-piumhi';
  select id into prof_b from public.professionals where slug = 'jaine-reis-psicologia-piumhi';
  select id into art from public.articles where slug = 'prevencao-na-rotina';
  insert into public.professional_memberships (user_id, professional_id, status) values (pr, prof_a, 'active');
  insert into public.inclusion_requests (payload) values ('{"name":"QA"}') returning id into req;
  insert into public.profile_update_requests (requester_id, target_type, target_id, changes) values (pr, 'professional', prof_a, '{"phone":"1"}') returning id into upd;
  insert into public.advertisers (name) values ('QA9 Anunciante') returning id into adv;

  -- RPCs do painel
  perform pg_temp.chk('anon: dashboard bloqueado', null, 'select public.admin_dashboard()', 'erro');
  perform pg_temp.chk('sem papel: dashboard bloqueado', pg_temp.cl(nr), 'select public.admin_dashboard()', 'erro');
  perform pg_temp.chk('profissional: dashboard bloqueado', pg_temp.cl(pr), 'select public.admin_dashboard()', 'erro');
  perform pg_temp.chk('editor: dashboard liberado', pg_temp.cl(ed), 'select public.admin_dashboard()', '1');
  perform pg_temp.chk('editor: dashboard sem seção comercial', pg_temp.cl(ed), 'select 1 where public.admin_dashboard() ? ''commercial''', '0');
  perform pg_temp.chk('comercial: dashboard sem diretório', pg_temp.cl(co), 'select 1 where public.admin_dashboard() ? ''directory''', '0');
  perform pg_temp.chk('editor: qualidade de dados liberada', pg_temp.cl(ed), 'select public.admin_data_quality()', '1');
  perform pg_temp.chk('comercial: qualidade de dados bloqueada', pg_temp.cl(co), 'select public.admin_data_quality()', 'erro');
  perform pg_temp.chk('editor: lista de usuários bloqueada', pg_temp.cl(ed), 'select public.admin_list_users(null)', 'erro');
  perform pg_temp.chk('admin: lista de usuários liberada', pg_temp.cl(ad), 'select public.admin_list_users(null)', '1');
  perform pg_temp.chk('comercial: histórico do diretório bloqueado', pg_temp.cl(co), format('select public.admin_entity_history(''professionals'', %L)', prof_a), 'erro');
  perform pg_temp.chk('editor: histórico de matérias liberado', pg_temp.cl(ed), format('select public.admin_entity_history(''articles'', %L)', art), '1');
  perform pg_temp.chk('histórico de tipo inválido recusado', pg_temp.cl(sa), 'select public.admin_entity_history(''auth.users'', ''x'')', 'erro');
  perform pg_temp.chk('anon: relatórios bloqueados', null, 'select public.admin_reports()', 'erro');
  perform pg_temp.chk('comercial: relatórios liberados', pg_temp.cl(co), 'select public.admin_reports()', '1');

  -- Fluxo editorial
  perform pg_temp.chk('editor: envia matéria para revisão', pg_temp.cl(ed), format('update public.articles set editorial_status = ''in_review'' where id = %L', art), 'ok:1');
  perform pg_temp.chk('editor: não aprova matéria', pg_temp.cl(ed), format('update public.articles set editorial_status = ''approved'' where id = %L', art), 'erro');
  perform pg_temp.chk('editor: não arquiva matéria', pg_temp.cl(ed), format('update public.articles set editorial_status = ''archived'' where id = %L', art), 'erro');
  perform pg_temp.chk('admin: aprova matéria', pg_temp.cl(ad), format('update public.articles set editorial_status = ''approved'' where id = %L', art), 'ok:1');
  perform pg_temp.chk('editor: não insere matéria publicada', pg_temp.cl(ed), 'insert into public.articles (slug, title, editorial_status) values (''qa9-x'', ''QA'', ''published'')', 'erro');
  update public.professionals set editorial_status = 'archived' where id = prof_b;
  perform pg_temp.chk('arquivado nunca fica publicado', null, format('select 1 from public.professionals where id = %L and published', prof_b), '0');
  perform pg_temp.chk('arquivamento registra data', pg_temp.cl(sa), format('select 1 from public.professionals where id = %L and archived_at is not null', prof_b), '1');

  -- HTML do corpo
  perform pg_temp.chk('banco recusa <script> no corpo', pg_temp.cl(ad), format('update public.articles set body_html = ''<p>a</p><script>x</script>'' where id = %L', art), 'erro');
  perform pg_temp.chk('banco recusa onerror no corpo', pg_temp.cl(ad), format('update public.articles set body_html = ''<img src=x onerror=alert(1)>'' where id = %L', art), 'erro');
  perform pg_temp.chk('banco recusa javascript: no corpo', pg_temp.cl(ad), format('update public.articles set body_html = ''<a href="javascript:alert(1)">x</a>'' where id = %L', art), 'erro');
  perform pg_temp.chk('banco aceita HTML do editor', pg_temp.cl(ad), format('update public.articles set body_html = ''<h2>T</h2><p><strong>a</strong></p>'' where id = %L', art), 'ok:1');

  -- Slugs
  perform pg_temp.chk('slug inválido recusado', pg_temp.cl(ad), format('update public.professionals set slug = ''Slug Inválido'' where id = %L', prof_a), 'erro');
  perform pg_temp.chk('troca de slug permitida', pg_temp.cl(ad), format('update public.professionals set slug = ''qa9-novo-endereco'' where id = %L', prof_a), 'ok:1', true);
  perform pg_temp.chk('troca de slug registrada no histórico', pg_temp.cl(ad), format('select 1 from public.slug_history where entity_id = %L and old_slug = ''dra-larissa-vaz-ginecologia-piumhi''', prof_a), '1');
  perform pg_temp.chk('slug antigo reservado para redirecionamento', pg_temp.cl(ad), format('update public.professionals set slug = ''dra-larissa-vaz-ginecologia-piumhi'' where id = %L', prof_b), 'erro');
  perform pg_temp.chk('JSON público acompanha o slug', pg_temp.cl(ad), format('select 1 from public.professionals where id = %L and public_profile ->> ''slug'' = ''qa9-novo-endereco'' and public_profile ->> ''canonicalUrl'' like ''%%/qa9-novo-endereco/''', prof_a), '1');
  perform pg_temp.chk('ninguém grava o histórico de slugs direto', pg_temp.cl(sa), format('insert into public.slug_history (entity_type, entity_id, old_slug, new_slug) values (''professionals'', %L, ''a'', ''b'')', prof_a), 'erro');
  perform pg_temp.chk('anon: histórico de slugs bloqueado', null, 'select 1 from public.slug_history', 'erro');

  -- Comercial
  perform pg_temp.chk('anon: planos bloqueados', null, 'select 1 from public.commercial_plans', 'erro');
  perform pg_temp.chk('editor: não cria plano', pg_temp.cl(ed), 'insert into public.commercial_plans (name) values (''QA9 Plano'')', 'erro');
  perform pg_temp.chk('comercial: cria plano', pg_temp.cl(co), 'insert into public.commercial_plans (name) values (''QA9 Plano'')', 'ok:1');
  perform pg_temp.chk('admin (sem comercial): não vincula anunciante', pg_temp.cl(ad), format('insert into public.advertiser_professionals (advertiser_id, professional_id) values (%L, %L)', adv, prof_a), 'erro');
  perform pg_temp.chk('período de contrato inválido recusado', pg_temp.cl(co), 'insert into public.advertisers (name, starts_on, ends_on) values (''QA9'', ''2027-01-01'', ''2026-01-01'')', 'erro');
  perform pg_temp.chk('editor: não vincula profissional a estabelecimento', pg_temp.cl(ed), format('insert into public.organization_professionals (organization_id, professional_id) select id, %L from public.organizations limit 1', prof_a), 'erro');

  -- Solicitações
  perform pg_temp.chk('admin: analisa solicitação de inclusão', pg_temp.cl(ad), format('select public.admin_set_request_status(''inclusion'', %L, ''in_review'', ''ok'')', req), '1');
  perform pg_temp.chk('editor: não analisa solicitações', pg_temp.cl(ed), format('select public.admin_set_request_status(''inclusion'', %L, ''approved'')', req), 'erro');
  perform pg_temp.chk('profissional: não analisa a própria solicitação', pg_temp.cl(pr), format('select public.admin_set_request_status(''update'', %L, ''approved'')', upd), 'erro');
  perform pg_temp.chk('situação inválida recusada', pg_temp.cl(ad), format('select public.admin_set_request_status(''inclusion'', %L, ''publicada'')', req), 'erro');
  perform pg_temp.chk('aprovar não altera o cadastro', pg_temp.cl(ad), format('select public.admin_set_request_status(''update'', %L, ''approved'', ''ok'')', upd), '1', true);
  perform pg_temp.chk('cadastro intacto após aprovação', pg_temp.cl(ad), format('select 1 from public.professionals where id = %L and coalesce(phone, '''') <> ''1''', prof_a), '1');

  -- Mídia
  perform pg_temp.chk('editor: não registra foto de profissional', pg_temp.cl(ed),
    'insert into public.media_assets (entity_type, entity_slug, role, bucket, object_path, mime_type, bytes, sha256, status) values (''professional'', ''qa9'', ''photo'', ''professional-photos'', ''qa9/x.webp'', ''image/webp'', 10, repeat(''a'', 64), ''approved'')', 'erro');
  perform pg_temp.chk('editor: registra imagem editorial', pg_temp.cl(ed),
    'insert into public.media_assets (entity_type, entity_slug, role, bucket, object_path, mime_type, bytes, sha256, status) values (''article'', ''qa9'', ''image'', ''article-media'', ''qa9/x.webp'', ''image/webp'', 10, repeat(''b'', 64), ''approved'')', 'ok:1');

  select count(*), string_agg(format('[%s] esperado=%s obtido=%s', caso, esperado, obtido), ' | ' order by n) filter (where esperado <> obtido)
  into total, falhas from _r;
  raise exception 'RESULTADO % casos, % falhas%', total,
    (select count(*) from _r where esperado <> obtido), coalesce(': ' || falhas, '');
end $$;

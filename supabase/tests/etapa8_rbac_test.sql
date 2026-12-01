-- Etapa 8 — testes automatizados de RBAC/RLS/Storage.
-- Executar como proprietário (SQL Editor ou MCP). Tudo roda numa transação que é
-- DESFEITA no final (o resultado sai na mensagem de erro "RESULTADO ..."):
-- contas de teste, papéis, vínculos e anunciantes de teste não persistem.
-- Cada caso roda como o papel real da API (anon/authenticated) com os claims do JWT.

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
  sa  uuid := '10000000-0000-4000-8000-000000000001';
  sa2 uuid := '10000000-0000-4000-8000-000000000002';
  ad  uuid := '20000000-0000-4000-8000-000000000001';
  ed  uuid := '30000000-0000-4000-8000-000000000001';
  co  uuid := '40000000-0000-4000-8000-000000000001';
  pr  uuid := '50000000-0000-4000-8000-000000000001';
  pr2 uuid := '50000000-0000-4000-8000-000000000002';
  og  uuid := '60000000-0000-4000-8000-000000000001';
  av  uuid := '70000000-0000-4000-8000-000000000001';
  av2 uuid := '70000000-0000-4000-8000-000000000002';
  nr  uuid := '80000000-0000-4000-8000-000000000001';
  adc uuid := '20000000-0000-4000-8000-000000000002';
  city_a uuid; city_qa uuid;
  prof_a uuid; prof_b uuid; org_a uuid; org_b uuid; adv_a uuid; adv_b uuid; art uuid;
  total int; falhas text;
begin
  -- ---------------- preparação (desfeita no final) ----------------
  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', u, 'authenticated', 'authenticated', 'qa-' || left(u::text, 8) || '-' || right(u::text, 2) || '@teste.invalid',
         '{"provider":"email"}'::jsonb, '{}'::jsonb, now(), now()
  from unnest(array[sa, sa2, ad, ed, co, pr, pr2, og, av, av2, nr, adc]) u;

  insert into public.user_roles (user_id, role_key) values
    (sa, 'superadmin'), (sa2, 'superadmin'), (ad, 'admin'), (ed, 'editor'), (co, 'commercial'),
    (pr, 'professional'), (pr2, 'professional'), (og, 'organization'), (av, 'advertiser'), (av2, 'advertiser');

  select id into prof_a from public.professionals where slug = 'dra-larissa-vaz-ginecologia-piumhi';
  select id into prof_b from public.professionals where slug = 'jaine-reis-psicologia-piumhi';
  select id into org_a from public.organizations where slug = 'drogaria-americana-piumhi';
  select id into org_b from public.organizations where slug = 'santa-casa-piumhi';
  select id into art from public.articles where slug = 'prevencao-na-rotina';
  -- Estas verificações de leitura privada devem independer do catálogo da instância.
  update public.professionals set editorial_status = 'draft', published = false where id in (prof_a, prof_b);
  -- Escopo por cidade: admin limitado à cidade de prof_a; prof_b passa a uma cidade de teste.
  select city_id into city_a from public.professionals where id = prof_a;
  insert into public.cities (slug, name, state) values ('qa-cidade-teste', 'QA Cidade', 'MG') returning id into city_qa;
  update public.professionals set city_id = city_qa where id = prof_b;
  insert into public.user_roles (user_id, role_key, city_id) values (adc, 'admin', city_a);
  insert into public.advertisers (name, plan, active) values ('QA Anunciante A', 'teste', true) returning id into adv_a;
  insert into public.advertisers (name, plan, active) values ('QA Anunciante B', 'teste', true) returning id into adv_b;
  insert into public.professional_memberships (user_id, professional_id, status) values (pr, prof_a, 'active'), (pr2, prof_b, 'active');
  insert into public.organization_memberships (user_id, organization_id, status) values (og, org_a, 'active');
  insert into public.advertiser_memberships (user_id, advertiser_id, status) values (av, adv_a, 'active'), (av2, adv_b, 'active');

  -- ---------------- visitante / API sem autorização ----------------
  perform pg_temp.chk('anon: profissionais não publicados invisíveis', null, format('select 1 from public.professionals where id in (%L, %L)', prof_a, prof_b), '0');
  perform pg_temp.chk('anon: papéis bloqueados', null, 'select 1 from public.user_roles', 'erro');
  perform pg_temp.chk('anon: auditoria bloqueada', null, 'select 1 from public.audit_logs', 'erro');
  perform pg_temp.chk('anon: my_access bloqueado', null, 'select public.my_access()', 'erro');
  perform pg_temp.chk('anon: grant_role bloqueado', null, format('select public.admin_grant_role(%L, %L)', nr, 'editor'), 'erro');
  perform pg_temp.chk('anon: upload bloqueado', null, 'insert into storage.objects (bucket_id, name) values (''professional-photos'', ''x/a.webp'')', 'erro');
  perform pg_temp.chk('anon: solicitação LGPD bloqueada', null, 'insert into public.privacy_requests (request_type) values (''access'')', 'erro');

  -- ---------------- superadministrador e administrador ----------------
  perform pg_temp.chk('superadmin: permissões base e finance.manage da Etapa 12', pg_temp.cl(sa), 'select jsonb_array_elements(public.my_access() -> ''permissions'')', '21');
  perform pg_temp.chk('superadmin: finance.manage explícita', pg_temp.cl(sa), 'select 1 where (public.my_access() -> ''permissions'') ? ''finance.manage''', '1');
  perform pg_temp.chk('superadmin: lê auditoria', pg_temp.cl(sa), 'select 1 from public.audit_logs limit 1', '1');
  perform pg_temp.chk('admin: lê cadastros não publicados', pg_temp.cl(ad), format('select 1 from public.professionals where id in (%L, %L)', prof_a, prof_b), '2');
  perform pg_temp.chk('admin: edita profissional', pg_temp.cl(ad), format('update public.professionals set bio = ''x'' where id = %L', prof_a), 'ok:1');
  perform pg_temp.chk('admin: publica matéria', pg_temp.cl(ad), format('update public.articles set published = true where id = %L', art), 'ok:1');
  perform pg_temp.chk('admin: não lê auditoria', pg_temp.cl(ad), 'select 1 from public.audit_logs', '0');
  perform pg_temp.chk('admin: upload em bucket público', pg_temp.cl(ad), 'insert into storage.objects (bucket_id, name) values (''professional-photos'', ''qa/a.webp'')', 'ok:1');

  -- ---------------- editor ----------------
  perform pg_temp.chk('editor: edita matéria', pg_temp.cl(ed), format('update public.articles set title = title where id = %L', art), 'ok:1');
  perform pg_temp.chk('editor: não publica matéria', pg_temp.cl(ed), format('update public.articles set published = true where id = %L', art), 'erro');
  perform pg_temp.chk('editor: não edita profissional', pg_temp.cl(ed), format('update public.professionals set bio = ''x'' where id = %L', prof_a), 'ok:0');
  perform pg_temp.chk('editor: não vê anunciantes', pg_temp.cl(ed), 'select 1 from public.advertisers', '0');
  perform pg_temp.chk('editor: upload editorial', pg_temp.cl(ed), 'insert into storage.objects (bucket_id, name) values (''article-media'', ''qa/cover.webp'')', 'ok:1');
  perform pg_temp.chk('editor: sem upload de fotos de profissionais', pg_temp.cl(ed), 'insert into storage.objects (bucket_id, name) values (''professional-photos'', ''qa/a.webp'')', 'erro');

  -- ---------------- comercial ----------------
  perform pg_temp.chk('comercial: vê anunciantes', pg_temp.cl(co), format('select 1 from public.advertisers where id in (%L, %L)', adv_a, adv_b), '2');
  perform pg_temp.chk('comercial: altera destaque comercial', pg_temp.cl(co), 'select public.commercial_set_highlight(''organization'', ''drogaria-americana-piumhi'', true, true)', '1');
  update public.organizations set featured = true, featured_kind = 'editorial' where id = org_b;  -- desfeito no fim
  perform pg_temp.chk('comercial: não remove destaque editorial', pg_temp.cl(co),
    'select public.commercial_set_highlight(''organization'', ''santa-casa-piumhi'', false, false)', 'erro');
  perform pg_temp.chk('comercial: não edita profissional', pg_temp.cl(co), format('update public.professionals set bio = ''x'' where id = %L', prof_a), 'ok:0');
  perform pg_temp.chk('comercial: não lê papéis de terceiros', pg_temp.cl(co), 'select 1 from public.user_roles', '1');
  perform pg_temp.chk('comercial: não convida', pg_temp.cl(co), 'select 1 where public.can_invite(''editor'')', '0');

  -- ---------------- elevação de privilégios ----------------
  perform pg_temp.chk('admin: não se torna superadmin', pg_temp.cl(ad), format('select public.admin_grant_role(%L, %L)', ad, 'superadmin'), 'erro');
  perform pg_temp.chk('admin: não concede admin', pg_temp.cl(ad), format('select public.admin_grant_role(%L, %L)', nr, 'admin'), 'erro');
  perform pg_temp.chk('admin: concede editor', pg_temp.cl(ad), format('select public.admin_grant_role(%L, %L)', nr, 'editor'), '1');
  perform pg_temp.chk('editor: não concede papéis', pg_temp.cl(ed), format('select public.admin_grant_role(%L, %L)', nr, 'editor'), 'erro');
  perform pg_temp.chk('admin: insert direto em user_roles negado', pg_temp.cl(ad), format('insert into public.user_roles (user_id, role_key) values (%L, ''superadmin'')', ad), 'erro');
  perform pg_temp.chk('admin: update direto em user_roles negado', pg_temp.cl(ad), format('update public.user_roles set role_key = ''superadmin'' where user_id = %L', ad), 'erro');
  perform pg_temp.chk('user_metadata forjado não dá acesso', pg_temp.cl(nr, 'aal1', '{"user_metadata":{"guia_role":"admin"}}'), 'select 1 from public.professionals', '0');
  perform pg_temp.chk('user_metadata forjado não faz upload', pg_temp.cl(nr, 'aal1', '{"user_metadata":{"guia_role":"admin"}}'), 'insert into storage.objects (bucket_id, name) values (''professional-photos'', ''qa/b.webp'')', 'erro');
  perform pg_temp.chk('usuário altera próprio status: negado', pg_temp.cl(nr), format('update public.user_profiles set status = ''active'' where user_id = %L', nr), 'erro');
  perform pg_temp.chk('superadmin: não altera os próprios papéis', pg_temp.cl(sa), format('select public.admin_grant_role(%L, %L)', sa, 'admin'), 'erro');
  perform pg_temp.chk('superadmin: revoga outro superadmin', pg_temp.cl(sa),
    format('select public.admin_revoke_role((select id from public.user_roles where user_id = %L and status = ''active''))', sa2), '1');
  perform pg_temp.chk('serviço de convite negado a usuários', pg_temp.cl(sa),
    format('select public.service_register_invitation(%L, ''x@teste.invalid'', ''editor'', %L)', sa, nr), 'erro');

  -- ---------------- profissional ----------------
  perform pg_temp.chk('profissional: vê o próprio cadastro', pg_temp.cl(pr), format('select 1 from public.professionals where id = %L', prof_a), '1');
  perform pg_temp.chk('profissional: não vê cadastro de outro', pg_temp.cl(pr), format('select 1 from public.professionals where id = %L', prof_b), '0');
  perform pg_temp.chk('profissional: não edita o cadastro direto', pg_temp.cl(pr), format('update public.professionals set bio = ''x'' where id = %L', prof_a), 'ok:0');
  perform pg_temp.chk('profissional: solicita atualização do próprio', pg_temp.cl(pr),
    format('insert into public.profile_update_requests (requester_id, target_type, target_id, changes) values (%L, ''professional'', %L, ''{"phone":"(37) 0000-0000"}'')', pr, prof_a), 'ok:1', true);
  perform pg_temp.chk('profissional: não solicita para outro', pg_temp.cl(pr),
    format('insert into public.profile_update_requests (requester_id, target_type, target_id) values (%L, ''professional'', %L)', pr, prof_b), 'erro');
  perform pg_temp.chk('profissional: não aprova a própria solicitação', pg_temp.cl(pr),
    'select public.review_profile_update_request((select id from public.profile_update_requests limit 1), true)', 'erro');
  perform pg_temp.chk('outro profissional não vê a solicitação', pg_temp.cl(pr2), 'select 1 from public.profile_update_requests', '0');
  perform pg_temp.chk('admin vê a solicitação', pg_temp.cl(ad), 'select 1 from public.profile_update_requests', '1');
  perform pg_temp.chk('profissional: envia arquivo à própria pasta privada', pg_temp.cl(pr),
    format('insert into storage.objects (bucket_id, name, owner_id) values (''media-submissions'', %L, %L)', pr || '/foto.webp', pr), 'ok:1', true);
  perform pg_temp.chk('profissional: não envia à pasta de outro', pg_temp.cl(pr),
    format('insert into storage.objects (bucket_id, name) values (''media-submissions'', %L)', pr2 || '/foto.webp'), 'erro');
  perform pg_temp.chk('profissional: não envia a bucket público', pg_temp.cl(pr), 'insert into storage.objects (bucket_id, name) values (''professional-photos'', ''qa/c.webp'')', 'erro');
  perform pg_temp.chk('outro profissional não vê o arquivo privado', pg_temp.cl(pr2), 'select 1 from storage.objects where bucket_id = ''media-submissions''', '0');
  perform pg_temp.chk('profissional vê o próprio arquivo', pg_temp.cl(pr), 'select 1 from storage.objects where bucket_id = ''media-submissions''', '1');
  perform pg_temp.chk('moderação (admin) vê o arquivo', pg_temp.cl(ad), 'select 1 from storage.objects where bucket_id = ''media-submissions''', '1');
  perform pg_temp.chk('anon não vê o arquivo privado', null, 'select 1 from storage.objects where bucket_id = ''media-submissions''', '0');

  -- ---------------- estabelecimento ----------------
  perform pg_temp.chk('estabelecimento: vê o vinculado', pg_temp.cl(og), format('select 1 from public.organizations where id = %L', org_a), '1');
  perform pg_temp.chk('estabelecimento: não vê outro', pg_temp.cl(og), format('select 1 from public.organizations where id = %L', org_b), '0');
  perform pg_temp.chk('estabelecimento: não edita outro', pg_temp.cl(og), format('update public.organizations set hours = ''x'' where id = %L', org_b), 'ok:0');
  perform pg_temp.chk('estabelecimento: não solicita para outro', pg_temp.cl(og),
    format('insert into public.profile_update_requests (requester_id, target_type, target_id) values (%L, ''organization'', %L)', og, org_b), 'erro');

  -- ---------------- anunciante ----------------
  perform pg_temp.chk('anunciante: vê só o próprio', pg_temp.cl(av), 'select 1 from public.advertisers', '1');
  perform pg_temp.chk('anunciante: não vê o de outro', pg_temp.cl(av), format('select 1 from public.advertisers where id = %L', adv_b), '0');
  perform pg_temp.chk('anunciante: não altera plano', pg_temp.cl(av), format('update public.advertisers set plan = ''premium'' where id = %L', adv_a), 'ok:0');

  perform pg_temp.chk('profissional: não preenche campos de revisão', pg_temp.cl(pr),
    format('insert into public.profile_update_requests (requester_id, target_type, target_id, changes, review_note) values (%L, ''professional'', %L, ''{"phone":"1"}'', ''aprovado'')', pr, prof_a), 'erro');
  perform pg_temp.chk('LGPD: solicitante não preenche resolução', pg_temp.cl(nr),
    format('insert into public.privacy_requests (requester_id, request_type, resolution_note) values (%L, ''access'', ''ok'')', nr), 'erro');
  perform pg_temp.chk('health_events tem trava de publicação', pg_temp.cl(ed),
    'select 1 from pg_trigger where tgname = ''enforce_content_publish'' and tgrelid = ''public.health_events''::regclass', '1');

  -- ---------------- escopo por cidade ----------------
  perform pg_temp.chk('admin de cidade: vê cadastro da sua cidade', pg_temp.cl(adc), format('select 1 from public.professionals where id = %L', prof_a), '1');
  perform pg_temp.chk('admin de cidade: não vê outra cidade', pg_temp.cl(adc), format('select 1 from public.professionals where id = %L', prof_b), '0');
  perform pg_temp.chk('admin de cidade: não edita outra cidade', pg_temp.cl(adc), format('update public.professionals set bio = ''x'' where id = %L', prof_b), 'ok:0');
  perform pg_temp.chk('admin de cidade: edita a sua cidade', pg_temp.cl(adc), format('update public.professionals set bio = ''x'' where id = %L', prof_a), 'ok:1');
  perform pg_temp.chk('admin de cidade: não move cadastro para outra cidade', pg_temp.cl(adc),
    format('update public.professionals set city_id = %L where id = %L', city_qa, prof_a), 'erro');
  perform pg_temp.chk('admin de cidade: não concede papéis', pg_temp.cl(adc), format('select public.admin_grant_role(%L, %L)', nr, 'editor'), 'erro');
  insert into public.health_events (city_id, title, starts_at) values (city_a, 'QA evento A', now() + interval '7 days'), (city_qa, 'QA evento B', now() + interval '7 days');
  perform pg_temp.chk('admin de cidade: publica evento da sua cidade', pg_temp.cl(adc),
    format('update public.health_events set published = true where city_id = %L and title like ''QA%%''', city_a), 'ok:1');
  perform pg_temp.chk('admin de cidade: não publica evento de outra cidade', pg_temp.cl(adc),
    format('update public.health_events set published = true where city_id = %L and title like ''QA%%''', city_qa), 'ok:0');
  perform pg_temp.chk('admin de cidade: sem conteúdo editorial global', pg_temp.cl(adc), format('update public.articles set title = title where id = %L', art), 'ok:0');

  -- ---------------- exclusão de conteúdo publicado ----------------
  update public.articles set published = true where id = art;  -- como proprietário, desfeito no fim
  perform pg_temp.chk('editor: não exclui matéria publicada', pg_temp.cl(ed), format('delete from public.articles where id = %L', art), 'erro');
  perform pg_temp.chk('editor: não despublica', pg_temp.cl(ed), format('update public.articles set published = false where id = %L', art), 'erro');
  perform pg_temp.chk('admin: exclusão de publicada permitida', pg_temp.cl(ad), format('delete from public.articles where id = %L', art), 'ok:1');
  update public.articles set published = false where id = art;

  -- ---------------- LGPD e auditoria ----------------
  perform pg_temp.chk('usuário registra solicitação LGPD', pg_temp.cl(nr), format('insert into public.privacy_requests (requester_id, request_type) values (%L, ''access'')', nr), 'ok:1');
  perform pg_temp.chk('auditoria não pode ser alterada', pg_temp.cl(sa), 'update public.audit_logs set action = ''x''', 'erro');
  perform pg_temp.chk('auditoria não pode ser apagada', pg_temp.cl(sa), 'delete from public.audit_logs', 'erro');
  perform pg_temp.chk('configuração de segurança só por RPC', pg_temp.cl(sa), 'update public.security_settings set require_mfa_for_staff = true', 'erro');
  perform pg_temp.chk('exigir MFA sem estar em aal2: negado', pg_temp.cl(sa), 'select public.admin_set_require_mfa(true)', 'erro');

  -- ---------------- revogação (efeito imediato, mesmo token) ----------------
  perform pg_temp.chk('superadmin suspende admin', pg_temp.cl(sa), format('select public.admin_set_user_status(%L, ''suspended'')', ad), '1', true);
  perform pg_temp.chk('admin suspenso perde leitura privada', pg_temp.cl(ad), 'select 1 from public.professionals', '0');
  perform pg_temp.chk('admin suspenso perde edição', pg_temp.cl(ad), format('update public.professionals set bio = ''x'' where id = %L', prof_a), 'ok:0');
  perform pg_temp.chk('superadmin revoga editor', pg_temp.cl(sa),
    format('select public.admin_revoke_role((select id from public.user_roles where user_id = %L and status = ''active''))', ed), '1', true);
  perform pg_temp.chk('editor revogado perde edição', pg_temp.cl(ed), format('update public.articles set title = title where id = %L', art), 'ok:0');

  -- ---------------- MFA obrigatório para a equipe ----------------
  update public.security_settings set require_mfa_for_staff = true;
  perform pg_temp.chk('MFA exigido: superadmin em aal1 sem leitura privada', pg_temp.cl(sa), format('select 1 from public.professionals where id in (%L, %L)', prof_a, prof_b), '0');
  perform pg_temp.chk('MFA exigido: superadmin em aal2 com leitura', pg_temp.cl(sa, 'aal2'), format('select 1 from public.professionals where id in (%L, %L)', prof_a, prof_b), '2');
  perform pg_temp.chk('MFA exigido: profissional (não equipe) segue com acesso', pg_temp.cl(pr), format('select 1 from public.professionals where id = %L', prof_a), '1');

  -- ---------------- resultado ----------------
  select count(*), string_agg(format('[%s] esperado=%s obtido=%s', caso, esperado, obtido), ' | ' order by n) filter (where esperado <> obtido)
  into total, falhas from _r;
  raise exception 'RESULTADO % casos, % falhas%', total,
    (select count(*) from _r where esperado <> obtido), coalesce(': ' || falhas, '');
end $$;

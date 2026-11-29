-- Etapa 10 — Edição controlada, pelo painel, dos metadados editoriais criados em
-- 20261130101000 (posição das matérias e data pública de atualização dos
-- estabelecimentos). Aditiva; depende da migration anterior. NÃO aplicada em produção.
--
-- Regras (mesmas permissões das tabelas-mãe):
--  - Posição de matéria: leitura com content.manage; gravação só com content.publish,
--    porque altera a ordem do que já está publicado.
--  - Data pública do estabelecimento: leitura com directory.read_private e gravação com
--    directory.manage, globais ou no escopo da cidade do estabelecimento.
--  - O visitante anônimo continua só lendo pelas views públicas, sem escrita.
--  - Toda alteração é auditada (audit_logs), com o identificador do registro-mãe.
begin;

grant insert, update, delete on public.article_editorial_positions, public.organization_public_update_dates to authenticated;

create policy staff_read on public.article_editorial_positions for select to authenticated
  using ((select authz.has_permission('content.manage')));
create policy staff_insert on public.article_editorial_positions for insert to authenticated
  with check ((select authz.has_permission('content.publish')));
create policy staff_update on public.article_editorial_positions for update to authenticated
  using ((select authz.has_permission('content.publish')))
  with check ((select authz.has_permission('content.publish')));
create policy staff_delete on public.article_editorial_positions for delete to authenticated
  using ((select authz.has_permission('content.publish')));

create policy staff_read on public.organization_public_update_dates for select to authenticated
  using (exists (select 1 from public.organizations o where o.id = organization_id
    and ((select authz.has_permission('directory.read_private')) or authz.has_permission('directory.read_private', o.city_id))));
create policy staff_insert on public.organization_public_update_dates for insert to authenticated
  with check (exists (select 1 from public.organizations o where o.id = organization_id
    and ((select authz.has_permission('directory.manage')) or authz.has_permission('directory.manage', o.city_id))));
create policy staff_update on public.organization_public_update_dates for update to authenticated
  using (exists (select 1 from public.organizations o where o.id = organization_id
    and ((select authz.has_permission('directory.manage')) or authz.has_permission('directory.manage', o.city_id))))
  with check (exists (select 1 from public.organizations o where o.id = organization_id
    and ((select authz.has_permission('directory.manage')) or authz.has_permission('directory.manage', o.city_id))));
create policy staff_delete on public.organization_public_update_dates for delete to authenticated
  using (exists (select 1 from public.organizations o where o.id = organization_id
    and ((select authz.has_permission('directory.manage')) or authz.has_permission('directory.manage', o.city_id))));

-- Data pública plausível: não futura e não anterior ao portal.
alter table public.organization_public_update_dates
  add constraint organization_public_update_dates_range check (public_updated_on between date '2020-01-01' and current_date + 1);

-- Auditoria. audit_row passa a reconhecer article_id no identificador composto
-- (antes ficaria vazio para a tabela de posições). Corpo idêntico ao vigente, mais article_id.
create or replace function authz.audit_row()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  safe_columns constant text[] := array['status', 'role_key', 'city_id', 'published', 'featured', 'featured_kind',
    'sponsored', 'relationship', 'active', 'plan', 'target_type', 'request_type', 'require_mfa_for_staff',
    'expires_at', 'bucket', 'object_path', 'editorial_status', 'slug', 'plan_id', 'starts_on', 'ends_on',
    'amount', 'price_monthly', 'price_yearly', 'billing_cycle', 'due_date', 'paid_at', 'discount_value', 'capacity', 'quantity', 'auto_renew',
    'editorial_position', 'public_updated_on'];
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else '{}'::jsonb end;
  new_j jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else '{}'::jsonb end;
  changed text[];
  values_j jsonb := '{}'::jsonb;
  col text;
  cur_j jsonb := case when tg_op = 'DELETE' then old_j else new_j end;
  row_id text := coalesce(new_j ->> 'id', old_j ->> 'id', new_j ->> 'user_id', old_j ->> 'user_id',
    concat_ws(':', cur_j ->> 'advertiser_id', cur_j ->> 'organization_id', cur_j ->> 'article_id',
      cur_j ->> 'professional_id', cur_j ->> 'specialty_id', cur_j ->> 'insurance_id'));
begin
  if tg_op = 'UPDATE' then
    select array_agg(k) into changed from jsonb_object_keys(new_j) k
      where k not in ('updated_at', 'updated_by') and new_j -> k is distinct from old_j -> k;
    if changed is null then return new; end if;
  else
    select array_agg(k) into changed from jsonb_object_keys(cur_j) k;
  end if;
  foreach col in array coalesce(changed, '{}') loop
    if col = any (safe_columns) then
      values_j := values_j || jsonb_build_object(col, jsonb_build_object(
        'old', case when tg_op = 'INSERT' then null else old_j -> col end,
        'new', case when tg_op = 'DELETE' then null else new_j -> col end));
    end if;
  end loop;
  perform authz.write_audit(tg_table_name || '.' || lower(tg_op), tg_table_name, row_id,
    jsonb_build_object('changed', to_jsonb(coalesce(changed, '{}')), 'values', values_j),
    nullif(cur_j ->> 'city_id', '')::uuid);
  return coalesce(new, old);
end $$;

create trigger audit_row after insert or update or delete on public.article_editorial_positions
  for each row execute function authz.audit_row();
create trigger audit_row after insert or update or delete on public.organization_public_update_dates
  for each row execute function authz.audit_row();

commit;

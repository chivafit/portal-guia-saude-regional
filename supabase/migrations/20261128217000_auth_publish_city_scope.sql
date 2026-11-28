-- Etapa 8 — trava de publicação com o escopo por cidade da linha (apontamento do Codex).
-- Tabelas com city_id (health_events) usam a cidade da linha (OLD na exclusão, NEW no
-- resto); tabelas editoriais sem city_id continuam exigindo papel global.
create or replace function authz.enforce_content_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_city uuid;
begin
  if auth.uid() is null then  -- migrations, serviço e SQL do proprietário
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if (tg_op = 'INSERT' and new.published)
     or (tg_op = 'UPDATE' and new.published is distinct from old.published)
     or (tg_op = 'DELETE' and old.published) then
    v_city := nullif(to_jsonb(case when tg_op = 'DELETE' then old else new end) ->> 'city_id', '')::uuid;
    if not (authz.has_permission('content.publish', v_city) or authz.is_legacy_admin()) then
      raise exception 'Sem permissão para publicar, despublicar ou excluir conteúdo publicado' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

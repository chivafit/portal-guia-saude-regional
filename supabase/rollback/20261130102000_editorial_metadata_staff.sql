-- Reverte 20261130102000: remove a edição pela equipe e volta ao estado da 20261130101000.
-- Os valores de posição e data são preservados. authz.audit_row mantém article_id (inofensivo).
begin;
drop trigger if exists audit_row on public.article_editorial_positions;
drop trigger if exists audit_row on public.organization_public_update_dates;
alter table public.organization_public_update_dates drop constraint if exists organization_public_update_dates_range;
drop policy if exists staff_read on public.article_editorial_positions;
drop policy if exists staff_insert on public.article_editorial_positions;
drop policy if exists staff_update on public.article_editorial_positions;
drop policy if exists staff_delete on public.article_editorial_positions;
drop policy if exists staff_read on public.organization_public_update_dates;
drop policy if exists staff_insert on public.organization_public_update_dates;
drop policy if exists staff_update on public.organization_public_update_dates;
drop policy if exists staff_delete on public.organization_public_update_dates;
revoke insert, update, delete on public.article_editorial_positions, public.organization_public_update_dates from authenticated;
commit;

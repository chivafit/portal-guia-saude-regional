-- Reverte catalogo-comercial-aprovado.sql SOMENTE se nenhum contrato usar o catálogo.
-- Com contratos existentes, não reverta: arquive planos e promoção (status = 'archived').
begin;
do $$
begin
  if exists (select 1 from public.commercial_contracts where plan_id is not null or promotion_id is not null) then
    raise exception 'Há contratos ligados ao catálogo. Arquive em vez de remover.';
  end if;
end $$;
delete from public.commercial_promotions where name = 'Profissionais Fundadores' and kind = 'founder';
delete from public.commercial_plans where name in ('Gratuito','Essencial','Destaque','Premium','Empresa Essencial','Empresa Destaque','Empresa Premium','Patrocínio institucional');
-- plan_benefits sai junto (ON DELETE CASCADE).
commit;

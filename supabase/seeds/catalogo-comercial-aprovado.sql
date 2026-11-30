-- Guia Saúde — configuração inicial do catálogo comercial aprovado.
-- PROPOSTA PARA REVISÃO E APLICAÇÃO COORDENADA PELO CODEX. NÃO APLICADA.
-- Não é migration: são dados. Executar uma única vez, como dono do banco, depois de
-- autorização específica e de backup do dia. Reversão: catalogo-comercial-aprovado.rollback.sql.
--
-- Fontes (nada foi inventado):
--   • preços mensais e textos dos benefícios: página /anuncie/ publicada
--     (site-publico/anuncie/index.html, idêntica em 690a82b e na main);
--   • preços anuais: lib/admin/approved-commercial-catalog.ts (APPROVED_CATALOG);
--   • Fundadores: FOUNDER_OFFER (R$ 69,90/mês, 12 meses, 30 vagas, base "Destaque") e a
--     regra do banco authz.guard_founder_contract (69,90 mensal, 12 meses) + founder_places (30).
--
-- Nomes dos planos = nomes que o funil oferece (APPROVED_CATALOG + "Patrocínio institucional"),
-- porque crm_create_contract_draft localiza o plano pelo nome da proposta.
-- "Benefícios do Essencial" / "do Destaque" foram expandidos em itens, como a página indica.

begin;

do $$
begin
  if exists (select 1 from public.commercial_plans)
     or exists (select 1 from public.commercial_promotions where kind = 'founder') then
    raise exception 'Catálogo já possui planos ou promoção Fundadores. Revise antes de aplicar.';
  end if;
end $$;

insert into public.commercial_plans (name, audience, price_monthly, price_yearly, description, status, active, sort_order) values
  ('Gratuito',          'professional', 0,      0,       'Presença básica na busca orgânica.', 'active', true, 10),
  ('Essencial',         'professional', 49.90,  499.00,  'Perfil personalizado.', 'active', true, 20),
  ('Destaque',          'professional', 99.90,  999.00,  'Benefícios do Essencial e espaços patrocinados identificados. Base da condição Profissionais Fundadores.', 'active', true, 30),
  ('Premium',           'professional', 199.90, 1999.00, 'Benefícios do Destaque e presença multicanal conforme disponibilidade.', 'active', true, 40),
  ('Empresa Essencial', 'organization', 149.90, null,    'Presença institucional.', 'active', true, 50),
  ('Empresa Destaque',  'organization', 299.90, null,    'Divulgação institucional ampliada.', 'active', true, 60),
  ('Empresa Premium',   'organization', 499.90, null,    'Campanhas combinadas.', 'active', true, 70),
  ('Patrocínio institucional', 'any',   null,   null,    'Patrocinador institucional: a partir de R$ 990,00/mês, com proposta personalizada.', 'active', true, 80);

insert into public.plan_benefits (plan_id, label, sort_order)
select p.id, b.label, b.ord
from (values
  ('Gratuito',  'Nome, especialidade e contato básico', 1),
  ('Gratuito',  'Presença na busca orgânica', 2),
  ('Essencial', 'Nome, especialidade e contato básico', 1),
  ('Essencial', 'Presença na busca orgânica', 2),
  ('Essencial', 'Perfil personalizado', 3),
  ('Essencial', 'Apresentação, galeria e redes sociais', 4),
  ('Destaque',  'Nome, especialidade e contato básico', 1),
  ('Destaque',  'Presença na busca orgânica', 2),
  ('Destaque',  'Perfil personalizado', 3),
  ('Destaque',  'Apresentação, galeria e redes sociais', 4),
  ('Destaque',  'Espaços patrocinados identificados', 5),
  ('Premium',   'Nome, especialidade e contato básico', 1),
  ('Premium',   'Presença na busca orgânica', 2),
  ('Premium',   'Perfil personalizado', 3),
  ('Premium',   'Apresentação, galeria e redes sociais', 4),
  ('Premium',   'Espaços patrocinados identificados', 5),
  ('Premium',   'Presença multicanal conforme disponibilidade', 6),
  ('Empresa Essencial', 'Presença institucional', 1),
  ('Empresa Destaque',  'Divulgação institucional ampliada', 1),
  ('Empresa Premium',   'Campanhas combinadas', 1),
  ('Patrocínio institucional', 'Proposta personalizada', 1)
) as b(plan, label, ord)
join public.commercial_plans p on p.name = b.plan;

-- Fundadores: condição promocional do plano Destaque (99,90 − 30,00 = 69,90).
-- O limite efetivo de 30 é imposto pelo banco (authz.founder_places); max_redemptions espelha.
insert into public.commercial_promotions (name, kind, discount_type, discount_value, plan_id, starts_on, ends_on, max_redemptions, conditions, status)
select 'Profissionais Fundadores', 'founder', 'amount', 30.00, p.id, null, null, 30,
       'Plano Destaque por R$ 69,90 mensais durante 12 meses. Limitado aos primeiros 30 contratantes.',
       'active'
from public.commercial_plans p where p.name = 'Destaque';

-- Conferências: qualquer divergência aborta a transação.
do $$
declare n_plans int; n_benefits int; destaque numeric; founder record;
begin
  select count(*) into n_plans from public.commercial_plans;
  select count(*) into n_benefits from public.plan_benefits;
  select price_monthly into destaque from public.commercial_plans where name = 'Destaque';
  select pr.*, pl.name as plan_name into founder from public.commercial_promotions pr
    join public.commercial_plans pl on pl.id = pr.plan_id where pr.kind = 'founder';
  if n_plans <> 8 then raise exception 'Esperados 8 planos, há %', n_plans; end if;
  if n_benefits <> 21 then raise exception 'Esperados 21 benefícios, há %', n_benefits; end if;
  if founder.plan_name <> 'Destaque' or destaque - founder.discount_value <> 69.90
     or founder.max_redemptions <> 30 or founder.status <> 'active' then
    raise exception 'Promoção Fundadores não corresponde a Destaque − 30,00 = 69,90 com 30 vagas';
  end if;
end $$;

commit;

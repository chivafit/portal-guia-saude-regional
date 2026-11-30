-- Pausa operacional. Conserva estornos, proteção do pagamento original e indicadores líquidos.
begin;
revoke execute on function public.commercial_create_payment_refund(uuid,uuid,numeric,date,text) from authenticated;
revoke execute on function authz.create_payment_refund(uuid,uuid,numeric,date,text) from authenticated;
revoke insert on public.commercial_bank_scopes from authenticated;
commit;

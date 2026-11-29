-- Voltar a interface antes de remover a RPC. A reversão preserva todos os pagamentos.
begin;
drop function public.commercial_create_payment(uuid, jsonb);
commit;

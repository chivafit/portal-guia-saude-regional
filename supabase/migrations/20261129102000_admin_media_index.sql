-- Etapa 9: índice para a FK media_assets.replaced_by (Performance Advisor 0001).
create index if not exists media_assets_replaced_by_idx on public.media_assets (replaced_by);

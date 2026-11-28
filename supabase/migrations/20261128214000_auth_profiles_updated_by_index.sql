-- Etapa 8: índice para a FK user_profiles.updated_by (Performance Advisor 0001).
create index if not exists user_profiles_updated_by_idx on public.user_profiles (updated_by);

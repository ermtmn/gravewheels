-- GRAVEWHEELS: tablo izinleri (yeni Supabase projelerinde otomatik verilmiyor)
-- Satır düzeyi kurallar (RLS) zaten kimin neyi göreceğini sınırlıyor; bunlar sadece kapıyı açar.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select on public.scores to anon, authenticated;
grant select on public.leaderboard to anon, authenticated;
grant select, insert, update, delete on public.saves to authenticated;
grant all on public.profiles, public.scores, public.saves, public.matches to service_role;
grant usage, select on all sequences in schema public to service_role;
grant execute on function public.add_points(uuid, text, text, int, boolean) to service_role;

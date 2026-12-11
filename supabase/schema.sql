-- GRAVEWHEELS veritabanı şeması
-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run
-- Ayrıca: Authentication → Sign In / Providers → "Allow anonymous sign-ins" AÇIK olmalı

-- ---------- oyuncu profili ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nick text not null default 'Player' check (char_length(nick) between 1 and 16),
  level int not null default 1 check (level between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
-- takma ad ve seviye herkese açık (liderlik tablosu için); kayıt verisi ayrı 'saves' tablosunda gizli
drop policy if exists "profil: herkes okur" on public.profiles;
create policy "profil: herkes okur" on public.profiles for select using (true);
drop policy if exists "profil: kendini ekle" on public.profiles;
create policy "profil: kendini ekle" on public.profiles for insert with check (auth.uid() = id);
drop policy if exists "profil: kendini güncelle" on public.profiles;
create policy "profil: kendini güncelle" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- ---------- sıralama puanları (yalnızca oyun sunucusu yazar) ----------
-- period: 'w2026-50' (ISO hafta) ya da 'm2026-12' (ay)
create table if not exists public.scores (
  user_id uuid not null references auth.users(id) on delete cascade,
  period text not null,
  pts int not null default 0,
  series int not null default 0,
  wins int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, period)
);
create index if not exists scores_period_pts on public.scores (period, pts desc);
alter table public.scores enable row level security;
-- herkes okuyabilir (liderlik tablosu), kimse doğrudan yazamaz (yalnızca service_role / RPC)
drop policy if exists "puan: herkes okur" on public.scores;
create policy "puan: herkes okur" on public.scores for select using (true);

-- ---------- maç kayıtları (hile incelemesi ve istatistik) ----------
create table if not exists public.matches (
  id bigint generated always as identity primary key,
  room text not null,
  played_at timestamptz not null default now(),
  humans int not null,
  bots int not null,
  result jsonb not null
);
alter table public.matches enable row level security; -- politika yok: yalnızca service_role

-- ---------- liderlik tablosu görünümü ----------
create or replace view public.leaderboard with (security_invoker = true) as
  select s.period, s.pts, s.wins, s.series, p.nick, p.level, s.user_id
  from public.scores s join public.profiles p on p.id = s.user_id;

-- ---------- oyuncu kaydı (envanter, ekipman, ayarlar) — yalnızca sahibi görür ----------
create table if not exists public.saves (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.saves enable row level security;
drop policy if exists "kayıt: sadece sahibi" on public.saves;
create policy "kayıt: sadece sahibi" on public.saves for all using (auth.uid() = id) with check (auth.uid() = id);

-- ---------- sunucunun çağırdığı puan ekleme (service_role) ----------
create or replace function public.add_points(p_user uuid, p_week text, p_month text, p_pts int, p_won boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_pts < 0 or p_pts > 60 then raise exception 'geçersiz puan'; end if;
  insert into scores (user_id, period, pts, series, wins) values (p_user, p_week, p_pts, 1, case when p_won then 1 else 0 end)
    on conflict (user_id, period) do update set pts = scores.pts + excluded.pts, series = scores.series + 1, wins = scores.wins + excluded.wins, updated_at = now();
  insert into scores (user_id, period, pts, series, wins) values (p_user, p_month, p_pts, 1, case when p_won then 1 else 0 end)
    on conflict (user_id, period) do update set pts = scores.pts + excluded.pts, series = scores.series + 1, wins = scores.wins + excluded.wins, updated_at = now();
end $$;
revoke all on function public.add_points(uuid, text, text, int, boolean) from public, anon, authenticated;

-- ---------- hesabımı sil (mağaza kuralı: uygulama içinden silme) ----------
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'giriş yok'; end if;
  delete from auth.users where id = auth.uid(); -- profiles, saves, scores zincirleme silinir
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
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
-- GRAVEWHEELS: oyuncu bildirimleri (yalnızca oyun sunucusu yazar, kimse okuyamaz; sen panelden görürsün)
create table if not exists public.reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter uuid references auth.users(id) on delete set null,
  target uuid references auth.users(id) on delete cascade,
  target_nick text not null,
  reason text not null check (reason in ('name', 'cheat', 'other')),
  room text,
  handled boolean not null default false
);
alter table public.reports enable row level security;
grant all on public.reports to service_role;
grant usage, select on all sequences in schema public to service_role;

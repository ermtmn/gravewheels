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

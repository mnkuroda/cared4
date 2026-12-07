-- Run in Supabase SQL Editor for phone alerts (ntfy.sh).
-- 1) Topic storage for check-in pushes
-- 2) Deduped missed-care alerts from the hourly GitHub Action

alter table public.households
  add column if not exists notify_topic text;

create table if not exists public.care_alerts (
  id uuid primary key default gen_random_uuid(),
  household_id text not null references public.households (id) on delete cascade,
  alert_key text not null,
  sent_at timestamptz not null default now(),
  unique (household_id, alert_key)
);

create index if not exists care_alerts_household_idx
  on public.care_alerts (household_id, sent_at desc);

alter table public.care_alerts enable row level security;

grant select, insert on public.care_alerts to anon, authenticated;

drop policy if exists "care_alerts_select" on public.care_alerts;
drop policy if exists "care_alerts_insert" on public.care_alerts;
create policy "care_alerts_select" on public.care_alerts for select using (true);
create policy "care_alerts_insert" on public.care_alerts for insert with check (true);

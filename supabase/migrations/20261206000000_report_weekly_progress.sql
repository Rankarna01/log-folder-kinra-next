-- Isian blok progres laporan per minggu (persentase, aktivitas, warna timeline, Update/PICA/Next Actions).
-- Satu baris per peserta per minggu (week_start = Senin). Isian template tetap jadi nilai awal.
-- Jalankan di Supabase SQL Editor.

create table if not exists public.report_weekly_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  progress jsonb not null,
  sections jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

alter table public.report_weekly_progress enable row level security;

drop policy if exists "weekly_progress_owner" on public.report_weekly_progress;
create policy "weekly_progress_owner"
  on public.report_weekly_progress
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Mentor dan admin boleh melihat (untuk pratinjau laporan anak magang)
drop policy if exists "weekly_progress_reviewers_read" on public.report_weekly_progress;
create policy "weekly_progress_reviewers_read"
  on public.report_weekly_progress
  for select
  to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('mentor', 'admin')));

grant select, insert, update, delete on public.report_weekly_progress to authenticated;
grant all on public.report_weekly_progress to service_role;

-- Problem reports (bug / feature / complaint) and comment threads.
-- Both are additive: existing tables and policies are untouched.

create table if not exists public.problem_reports (
  id uuid primary key default gen_random_uuid(),
  ticket text not null unique,
  kind text not null check (kind in ('bug', 'feature', 'complaint')),
  title text not null check (char_length(title) between 1 and 160),
  detail text not null check (char_length(detail) between 1 and 4000),
  case_id uuid references public.cases (id) on delete set null,
  area text,
  status text not null default 'open' check (status in ('open', 'in_review', 'resolved')),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  target text not null,
  body text not null check (char_length(body) between 1 and 4000),
  author text not null default 'You',
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists problem_reports_created_by_idx on public.problem_reports (created_by, created_at desc);
create index if not exists problem_reports_status_idx on public.problem_reports (status, created_at desc);
create index if not exists comments_target_idx on public.comments (target, created_at desc);

alter table public.problem_reports enable row level security;
alter table public.comments enable row level security;

-- A user files and reads their own reports; staff and admins read every report
-- and move it through the workflow.
drop policy if exists "reports: own insert" on public.problem_reports;
create policy "reports: own insert" on public.problem_reports
  for insert to authenticated with check (created_by = auth.uid());

drop policy if exists "reports: own read" on public.problem_reports;
create policy "reports: own read" on public.problem_reports
  for select to authenticated using (created_by = auth.uid() or public.is_admin());

drop policy if exists "reports: staff update" on public.problem_reports;
create policy "reports: staff update" on public.problem_reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "comments: author insert" on public.comments;
create policy "comments: author insert" on public.comments
  for insert to authenticated with check (created_by = auth.uid());

drop policy if exists "comments: read by staff or author" on public.comments;
create policy "comments: read by staff or author" on public.comments
  for select to authenticated using (created_by = auth.uid() or public.is_admin());

-- Realtime so a comment posted on one device appears on another immediately.
do $$
begin
  begin
    alter publication supabase_realtime add table public.comments;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.problem_reports;
  exception when duplicate_object then null;
  end;
end $$;

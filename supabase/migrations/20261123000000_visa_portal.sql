-- Visa applicant portal: profiles, roles, cases, documents, agent events
-- Run once in the Supabase SQL editor (or `supabase db push`).

create extension if not exists "pgcrypto";

-- ---------- roles ----------
do $$ begin
  create type public.app_role as enum ('admin', 'user');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  nationality text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null default 'user',
  created_at timestamptz not null default now(),
  unique (user_id, role)
);

-- security definer helper so policies never recurse into user_roles
create or replace function public.has_role(_role public.app_role, _user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$ select public.has_role('admin', auth.uid()); $$;

-- first account becomes admin, everyone else an applicant
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_count integer;
begin
  insert into public.profiles (id, full_name, nationality)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'nationality'
  )
  on conflict (id) do nothing;

  select count(*) into user_count from public.user_roles;
  insert into public.user_roles (user_id, role)
  values (new.id, case when user_count = 0 then 'admin'::public.app_role else 'user'::public.app_role end)
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- cases ----------
do $$ begin
  create type public.case_status as enum ('new','under_review','documents_needed','ready_to_submit','approved','rejected');
exception when duplicate_object then null; end $$;

create table if not exists public.cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  country text not null,
  visa_type text not null default 'Visitor',
  description text,
  status public.case_status not null default 'new',
  analysis jsonb,
  admin_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cases_user_idx on public.cases (user_id, created_at desc);
create index if not exists cases_status_idx on public.cases (status);

create table if not exists public.case_documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  path text not null,
  mime_type text,
  size bigint,
  verification_status text not null default 'pending',
  created_at timestamptz not null default now()
);

create index if not exists case_documents_case_idx on public.case_documents (case_id);

create table if not exists public.agent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  case_id uuid references public.cases(id) on delete cascade,
  agent text not null,
  event text not null check (event in ('start','complete','fail')),
  detail text,
  duration_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists agent_events_user_idx on public.agent_events (user_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;

drop trigger if exists cases_touch on public.cases;
create trigger cases_touch before update on public.cases
  for each row execute function public.touch_updated_at();

-- ---------- row level security ----------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.cases enable row level security;
alter table public.case_documents enable row level security;
alter table public.agent_events enable row level security;

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles
  for all using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists user_roles_read on public.user_roles;
create policy user_roles_read on public.user_roles
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists user_roles_admin_write on public.user_roles;
create policy user_roles_admin_write on public.user_roles
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists cases_owner on public.cases;
create policy cases_owner on public.cases
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists cases_owner_insert on public.cases;
create policy cases_owner_insert on public.cases
  for insert with check (user_id = auth.uid());

drop policy if exists cases_owner_update on public.cases;
create policy cases_owner_update on public.cases
  for update using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists cases_owner_delete on public.cases;
create policy cases_owner_delete on public.cases
  for delete using (user_id = auth.uid() or public.is_admin());

drop policy if exists docs_owner on public.case_documents;
create policy docs_owner on public.case_documents
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

drop policy if exists events_owner on public.agent_events;
create policy events_owner on public.agent_events
  for all using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());

-- ---------- private storage bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('case-docs', 'case-docs', false, 20971520, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists case_docs_read on storage.objects;
create policy case_docs_read on storage.objects
  for select using (
    bucket_id = 'case-docs'
    and (owner = auth.uid() or public.is_admin())
  );

drop policy if exists case_docs_write on storage.objects;
create policy case_docs_write on storage.objects
  for insert with check (bucket_id = 'case-docs' and owner = auth.uid());

drop policy if exists case_docs_delete on storage.objects;
create policy case_docs_delete on storage.objects
  for delete using (bucket_id = 'case-docs' and (owner = auth.uid() or public.is_admin()));

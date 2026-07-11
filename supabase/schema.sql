-- Crate — Supabase schema, RLS, and signup trigger.
-- Run this once in the Supabase SQL editor for a new project.

-- ── Profiles: one per auth user; holds sharing settings ──────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users on delete cascade,
  username    text unique,
  share_slug  text unique,
  is_public   boolean not null default false,
  created_at  timestamptz not null default now()
);

-- ── Records: a user's collection ─────────────────────────────────────────────
create table if not exists public.records (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  artist      text not null,
  title       text not null,
  section     text not null default 'main' check (section in ('main','best','classical')),
  year        int,
  cover_image text,
  thumb       text,
  barcode     text,
  catno       text,
  format      text,
  country     text,
  discogs_id  bigint,
  genres      text[] not null default '{}',
  created_at  timestamptz not null default now()
);
create index if not exists records_user_id_idx on public.records (user_id);

-- ── Row-Level Security ───────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.records  enable row level security;

-- Profiles: anyone can read a public profile; you can always read/edit your own.
create policy "profiles_select_public_or_own" on public.profiles
  for select using (is_public or auth.uid() = id);
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Records: you fully control your own; the world can READ records whose owner
-- has a public profile (this powers /c/:slug sharing with no login).
create policy "records_select_own_or_public" on public.records
  for select using (
    auth.uid() = user_id
    or exists (select 1 from public.profiles p
               where p.id = records.user_id and p.is_public)
  );
create policy "records_insert_own" on public.records
  for insert with check (auth.uid() = user_id);
create policy "records_update_own" on public.records
  for update using (auth.uid() = user_id);
create policy "records_delete_own" on public.records
  for delete using (auth.uid() = user_id);

-- ── Auto-create a profile on signup, with a unique slug from the email ───────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base text;
  slug text;
  n int := 0;
begin
  base := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9]+', '-', 'g'));
  base := trim(both '-' from base);
  if base = '' then base := 'user'; end if;
  slug := base;
  while exists (select 1 from public.profiles where share_slug = slug) loop
    n := n + 1;
    slug := base || '-' || n;
  end loop;
  insert into public.profiles (id, username, share_slug, is_public)
  values (new.id, base, slug, false);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

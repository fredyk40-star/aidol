-- ENGLISH AIdol - 0001 core
-- Profiles, settings, learning goals, notes and the sync journal.
-- Every table is owned by one auth user and protected by Row Level Security.

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Row version increment used for optimistic concurrency during sync.
create or replace function public.bump_row_version()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  new.version = coalesce(old.version, 0) + 1;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  native_language text not null default 'en',
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select using (auth.uid() = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists profiles_delete_own on public.profiles;
create policy profiles_delete_own on public.profiles
  for delete using (auth.uid() = id);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Creates the profile row right after sign-up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, split_part(coalesce(new.email, ''), '@', 1))
  on conflict (id) do nothing;

  insert into public.settings (user_id) values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- settings (one row per user)
-- ---------------------------------------------------------------------------

create table if not exists public.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'dark',
  locale text not null default 'en',
  ai_provider text,
  ai_model text,
  ai_fallback_enabled boolean not null default true,
  daily_goal_minutes integer not null default 20 check (daily_goal_minutes between 5 and 480),
  notifications_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.settings enable row level security;

drop policy if exists settings_select_own on public.settings;
create policy settings_select_own on public.settings for select using (auth.uid() = user_id);
drop policy if exists settings_insert_own on public.settings;
create policy settings_insert_own on public.settings for insert with check (auth.uid() = user_id);
drop policy if exists settings_update_own on public.settings;
create policy settings_update_own on public.settings for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists settings_delete_own on public.settings;
create policy settings_delete_own on public.settings for delete using (auth.uid() = user_id);

drop trigger if exists settings_set_updated_at on public.settings;
create trigger settings_set_updated_at before update on public.settings
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- learning_goals
-- ---------------------------------------------------------------------------

create table if not exists public.learning_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  target_level text,
  target_date date,
  status text not null default 'active' check (status in ('active', 'paused', 'done', 'dropped')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists learning_goals_user_status_idx
  on public.learning_goals (user_id, status, created_at desc);

alter table public.learning_goals enable row level security;

drop policy if exists learning_goals_select_own on public.learning_goals;
create policy learning_goals_select_own on public.learning_goals for select using (auth.uid() = user_id);
drop policy if exists learning_goals_insert_own on public.learning_goals;
create policy learning_goals_insert_own on public.learning_goals for insert with check (auth.uid() = user_id);
drop policy if exists learning_goals_update_own on public.learning_goals;
create policy learning_goals_update_own on public.learning_goals for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists learning_goals_delete_own on public.learning_goals;
create policy learning_goals_delete_own on public.learning_goals for delete using (auth.uid() = user_id);

drop trigger if exists learning_goals_set_updated_at on public.learning_goals;
create trigger learning_goals_set_updated_at before update on public.learning_goals
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- notes
-- ---------------------------------------------------------------------------

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  tags text[] not null default '{}',
  pinned boolean not null default false,
  archived_at timestamptz,
  deleted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notes_title_len check (char_length(title) <= 300),
  constraint notes_body_len check (char_length(body) <= 100000)
);

create index if not exists notes_user_updated_idx on public.notes (user_id, updated_at desc);
create index if not exists notes_user_active_idx on public.notes (user_id, deleted_at, archived_at);
create index if not exists notes_tags_idx on public.notes using gin (tags);
create index if not exists notes_search_idx
  on public.notes using gin (to_tsvector('english', title || ' ' || body));

alter table public.notes enable row level security;

drop policy if exists notes_select_own on public.notes;
create policy notes_select_own on public.notes for select using (auth.uid() = user_id);
drop policy if exists notes_insert_own on public.notes;
create policy notes_insert_own on public.notes for insert with check (auth.uid() = user_id);
drop policy if exists notes_update_own on public.notes;
create policy notes_update_own on public.notes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists notes_delete_own on public.notes;
create policy notes_delete_own on public.notes for delete using (auth.uid() = user_id);

drop trigger if exists notes_bump_version on public.notes;
create trigger notes_bump_version before update on public.notes
  for each row execute function public.bump_row_version();

-- ---------------------------------------------------------------------------
-- sync_devices
-- ---------------------------------------------------------------------------

create table if not exists public.sync_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null default 'Unknown device',
  platform text,
  app_version text,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists sync_devices_user_device_idx
  on public.sync_devices (user_id, id);
create index if not exists sync_devices_last_seen_idx
  on public.sync_devices (user_id, last_seen_at desc);

alter table public.sync_devices enable row level security;

drop policy if exists sync_devices_select_own on public.sync_devices;
create policy sync_devices_select_own on public.sync_devices for select using (auth.uid() = user_id);
drop policy if exists sync_devices_insert_own on public.sync_devices;
create policy sync_devices_insert_own on public.sync_devices for insert with check (auth.uid() = user_id);
drop policy if exists sync_devices_update_own on public.sync_devices;
create policy sync_devices_update_own on public.sync_devices for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists sync_devices_delete_own on public.sync_devices;
create policy sync_devices_delete_own on public.sync_devices for delete using (auth.uid() = user_id);

drop trigger if exists sync_devices_set_updated_at on public.sync_devices;
create trigger sync_devices_set_updated_at before update on public.sync_devices
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- sync_operations (idempotency journal)
-- ---------------------------------------------------------------------------

create table if not exists public.sync_operations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_operation_id uuid not null,
  entity text not null check (entity in ('note', 'vocabulary', 'flashcard', 'progress', 'session')),
  entity_id uuid not null,
  action text not null check (action in ('create', 'update', 'delete')),
  status text not null check (status in ('applied', 'duplicate', 'conflict', 'rejected')),
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- One client operation is stored once per user. A retry returns the first result.
create unique index if not exists sync_operations_idempotency_idx
  on public.sync_operations (user_id, client_operation_id);
create index if not exists sync_operations_entity_idx
  on public.sync_operations (user_id, entity, entity_id);

alter table public.sync_operations enable row level security;

drop policy if exists sync_operations_select_own on public.sync_operations;
create policy sync_operations_select_own on public.sync_operations for select using (auth.uid() = user_id);
drop policy if exists sync_operations_insert_own on public.sync_operations;
create policy sync_operations_insert_own on public.sync_operations for insert with check (auth.uid() = user_id);
-- Journal rows are append-only from the client's point of view.
drop policy if exists sync_operations_delete_own on public.sync_operations;
create policy sync_operations_delete_own on public.sync_operations for delete using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- New-user trigger
-- ---------------------------------------------------------------------------

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

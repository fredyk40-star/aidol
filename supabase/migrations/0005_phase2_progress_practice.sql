-- ENGLISH AIdol - 0005 Phase 2 progress and practice
-- Learning progress and practice (study session) records that sync offline.

-- Extend the sync journal to accept the 'practice' entity.
alter table public.sync_operations
  drop constraint if exists sync_operations_entity_check;
alter table public.sync_operations
  add constraint sync_operations_entity_check
  check (entity in ('note', 'vocabulary', 'flashcard', 'progress', 'practice', 'session'));

-- ---------------------------------------------------------------------------
-- learning_progress
-- ---------------------------------------------------------------------------

create table if not exists public.learning_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  skill text not null check (skill in ('grammar', 'vocabulary', 'reading', 'writing', 'speaking', 'listening', 'overall')),
  title text not null check (char_length(title) between 1 and 200),
  completed_units integer not null default 0 check (completed_units >= 0),
  total_units integer not null default 0 check (total_units >= 0),
  percent integer not null default 0 check (percent between 0 and 100),
  last_studied_at timestamptz,
  deleted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists learning_progress_user_skill_idx
  on public.learning_progress (user_id, skill, updated_at desc);

select public.enable_owner_rls('learning_progress');

drop trigger if exists learning_progress_bump_version on public.learning_progress;
create trigger learning_progress_bump_version before update on public.learning_progress
  for each row execute function public.bump_row_version();

-- ---------------------------------------------------------------------------
-- practice_logs
-- ---------------------------------------------------------------------------

create table if not exists public.practice_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'study'
    check (kind in ('study', 'grammar', 'vocabulary', 'reading', 'writing', 'speaking', 'listening', 'exam', 'review')),
  title text not null check (char_length(title) between 1 and 200),
  duration_minutes integer check (duration_minutes is null or duration_minutes between 0 and 1440),
  score numeric(5, 2) check (score is null or (score >= 0 and score <= 100)),
  notes text not null default '',
  performed_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists practice_logs_user_performed_idx
  on public.practice_logs (user_id, performed_at desc);

select public.enable_owner_rls('practice_logs');

drop trigger if exists practice_logs_bump_version on public.practice_logs;
create trigger practice_logs_bump_version before update on public.practice_logs
  for each row execute function public.bump_row_version();

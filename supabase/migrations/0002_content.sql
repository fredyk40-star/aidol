-- ENGLISH AIdol - 0002 learning content
-- Courses, topics, lessons, vocabulary, reading passages, audio lessons.

-- Applies owner-only RLS to a table that has a `user_id` column.
create or replace function public.enable_owner_rls(target_table text)
returns void
language plpgsql
as $$
begin
  execute format('alter table public.%I enable row level security', target_table);

  execute format('drop policy if exists %I on public.%I', target_table || '_select_own', target_table);
  execute format(
    'create policy %I on public.%I for select using (auth.uid() = user_id)',
    target_table || '_select_own', target_table
  );

  execute format('drop policy if exists %I on public.%I', target_table || '_insert_own', target_table);
  execute format(
    'create policy %I on public.%I for insert with check (auth.uid() = user_id)',
    target_table || '_insert_own', target_table
  );

  execute format('drop policy if exists %I on public.%I', target_table || '_update_own', target_table);
  execute format(
    'create policy %I on public.%I for update using (auth.uid() = user_id) with check (auth.uid() = user_id)',
    target_table || '_update_own', target_table
  );

  execute format('drop policy if exists %I on public.%I', target_table || '_delete_own', target_table);
  execute format(
    'create policy %I on public.%I for delete using (auth.uid() = user_id)',
    target_table || '_delete_own', target_table
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- courses
-- ---------------------------------------------------------------------------

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  status text not null default 'active' check (status in ('active', 'archived', 'done')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists courses_user_status_idx on public.courses (user_id, status, created_at desc);
select public.enable_owner_rls('courses');

drop trigger if exists courses_set_updated_at on public.courses;
create trigger courses_set_updated_at before update on public.courses
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- topics
-- ---------------------------------------------------------------------------

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists topics_course_position_idx on public.topics (course_id, position);
create index if not exists topics_user_idx on public.topics (user_id);
select public.enable_owner_rls('topics');

drop trigger if exists topics_set_updated_at on public.topics;
create trigger topics_set_updated_at before update on public.topics
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- lessons
-- ---------------------------------------------------------------------------

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  topic_id uuid references public.topics (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  summary text,
  content text not null default '',
  kind text not null default 'grammar'
    check (kind in ('grammar', 'vocabulary', 'reading', 'writing', 'listening', 'speaking', 'exam')),
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  estimated_minutes integer check (estimated_minutes between 1 and 480),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists lessons_topic_position_idx on public.lessons (topic_id, position);
create index if not exists lessons_user_kind_idx on public.lessons (user_id, kind);
select public.enable_owner_rls('lessons');

drop trigger if exists lessons_set_updated_at on public.lessons;
create trigger lessons_set_updated_at before update on public.lessons
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- lesson_progress
-- ---------------------------------------------------------------------------

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  percent_complete integer not null default 0 check (percent_complete between 0 and 100),
  last_position integer not null default 0,
  completed_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists lesson_progress_user_lesson_idx
  on public.lesson_progress (user_id, lesson_id);
select public.enable_owner_rls('lesson_progress');

drop trigger if exists lesson_progress_bump_version on public.lesson_progress;
create trigger lesson_progress_bump_version before update on public.lesson_progress
  for each row execute function public.bump_row_version();

-- ---------------------------------------------------------------------------
-- vocabulary + examples
-- ---------------------------------------------------------------------------

create table if not exists public.vocabulary (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  word text not null check (char_length(word) between 1 and 120),
  phonetic text,
  part_of_speech text,
  definition text,
  translation text,
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  tags text[] not null default '{}',
  source text,
  review_state text not null default 'new'
    check (review_state in ('new', 'learning', 'review', 'known')),
  ease_factor real not null default 2.5 check (ease_factor between 1.3 and 3.0),
  interval_days integer not null default 0 check (interval_days >= 0),
  due_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists vocabulary_user_word_idx
  on public.vocabulary (user_id, lower(word));
create index if not exists vocabulary_due_idx on public.vocabulary (user_id, due_at);
create index if not exists vocabulary_tags_idx on public.vocabulary using gin (tags);
select public.enable_owner_rls('vocabulary');

drop trigger if exists vocabulary_bump_version on public.vocabulary;
create trigger vocabulary_bump_version before update on public.vocabulary
  for each row execute function public.bump_row_version();

create table if not exists public.vocabulary_examples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  vocabulary_id uuid not null references public.vocabulary (id) on delete cascade,
  sentence text not null check (char_length(sentence) between 1 and 1000),
  source text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists vocabulary_examples_vocab_idx
  on public.vocabulary_examples (vocabulary_id, position);
select public.enable_owner_rls('vocabulary_examples');

drop trigger if exists vocabulary_examples_set_updated_at on public.vocabulary_examples;
create trigger vocabulary_examples_set_updated_at before update on public.vocabulary_examples
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- reading_passages
-- ---------------------------------------------------------------------------

create table if not exists public.reading_passages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  body text not null default '',
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  word_count integer check (word_count >= 0),
  estimated_minutes integer check (estimated_minutes between 1 and 480),
  questions jsonb not null default '[]'::jsonb,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reading_passages_user_idx
  on public.reading_passages (user_id, created_at desc);
select public.enable_owner_rls('reading_passages');

drop trigger if exists reading_passages_bump_version on public.reading_passages;
create trigger reading_passages_bump_version before update on public.reading_passages
  for each row execute function public.bump_row_version();

-- ---------------------------------------------------------------------------
-- audio_lessons
-- ---------------------------------------------------------------------------

create table if not exists public.audio_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  transcript text,
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  storage_path text,
  duration_seconds integer check (duration_seconds >= 0),
  downloaded_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists audio_lessons_user_idx on public.audio_lessons (user_id, created_at desc);
select public.enable_owner_rls('audio_lessons');

drop trigger if exists audio_lessons_bump_version on public.audio_lessons;
create trigger audio_lessons_bump_version before update on public.audio_lessons
  for each row execute function public.bump_row_version();

-- ---------------------------------------------------------------------------
-- bookmarks
-- ---------------------------------------------------------------------------

create table if not exists public.bookmarks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entity_type text not null
    check (entity_type in ('lesson', 'reading_passage', 'audio_lesson', 'vocabulary', 'note', 'question')),
  entity_id uuid not null,
  label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists bookmarks_unique_idx
  on public.bookmarks (user_id, entity_type, entity_id);
select public.enable_owner_rls('bookmarks');

drop trigger if exists bookmarks_set_updated_at on public.bookmarks;
create trigger bookmarks_set_updated_at before update on public.bookmarks
  for each row execute function public.set_updated_at();

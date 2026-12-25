-- ENGLISH AIdol - 0006 Phase 2 study content sync
-- Extends content and practice tables with soft deletes and row versions so the
-- offline outbox can sync vocabulary, flashcards, reading, grammar and audio.

alter table public.sync_operations
  drop constraint if exists sync_operations_entity_check;
alter table public.sync_operations
  add constraint sync_operations_entity_check
  check (entity in (
    'note', 'progress', 'practice',
    'vocabulary', 'vocabularyExample', 'readingPassage', 'readingResult',
    'lesson', 'lessonProgress', 'audioLesson',
    'deck', 'card', 'cardReview'
  ));

-- Every synced table has deleted_at, version, created_at and updated_at.
alter table public.vocabulary
  add column if not exists deleted_at timestamptz;
alter table public.vocabulary_examples
  add column if not exists deleted_at timestamptz,
  add column if not exists version integer not null default 1;
alter table public.reading_passages
  add column if not exists deleted_at timestamptz;
alter table public.lessons
  add column if not exists deleted_at timestamptz,
  add column if not exists version integer not null default 1;
alter table public.lesson_progress
  add column if not exists deleted_at timestamptz;
alter table public.audio_lessons
  add column if not exists deleted_at timestamptz;
alter table public.flashcard_decks
  add column if not exists deleted_at timestamptz;
alter table public.flashcards
  add column if not exists deleted_at timestamptz;
alter table public.flashcard_reviews
  add column if not exists deleted_at timestamptz,
  add column if not exists version integer not null default 1;

-- Unique keys ignore soft-deleted rows so a word or lesson progress can be recreated.
drop index if exists public.vocabulary_user_word_idx;
create unique index vocabulary_user_word_active_idx
  on public.vocabulary (user_id, lower(word))
  where deleted_at is null;

drop index if exists public.lesson_progress_user_lesson_idx;
create unique index lesson_progress_user_lesson_active_idx
  on public.lesson_progress (user_id, lesson_id)
  where deleted_at is null;

-- Keep row versions in step with every synced write.
do $$
declare
  t text;
begin
  foreach t in array array[
    'vocabulary', 'vocabulary_examples', 'reading_passages', 'lessons',
    'lesson_progress', 'audio_lessons', 'flashcard_decks', 'flashcards',
    'flashcard_reviews'
  ] loop
    execute format('drop trigger if exists %I on public.%I', t || '_bump_version', t);
    execute format(
      'create trigger %I before update on public.%I for each row execute function public.bump_row_version()',
      t || '_bump_version', t
    );
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- reading_results: answers and scores for reading passages
-- ---------------------------------------------------------------------------

create table if not exists public.reading_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  passage_id uuid not null references public.reading_passages (id) on delete cascade,
  score numeric(5, 2) not null default 0 check (score >= 0 and score <= 100),
  correct_count integer not null default 0 check (correct_count >= 0),
  total_count integer not null default 0 check (total_count >= 0),
  answers jsonb not null default '[]'::jsonb,
  completed_at timestamptz not null default now(),
  deleted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reading_results_user_passage_idx
  on public.reading_results (user_id, passage_id, completed_at desc);
select public.enable_owner_rls('reading_results');

drop trigger if exists reading_results_bump_version on public.reading_results;
create trigger reading_results_bump_version before update on public.reading_results
  for each row execute function public.bump_row_version();

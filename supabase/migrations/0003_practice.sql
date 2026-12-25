-- ENGLISH AIdol - 0003 practice, writing, flashcards, study sessions
-- Uses public.enable_owner_rls() defined in 0002.

-- ---------------------------------------------------------------------------
-- writing_submissions + writing_feedback
-- ---------------------------------------------------------------------------

create table if not exists public.writing_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'Untitled writing',
  prompt text,
  body text not null default '',
  kind text not null default 'essay'
    check (kind in ('essay', 'email', 'summary', 'paragraph', 'short_answer')),
  word_count integer not null default 0 check (word_count >= 0),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'reviewed')),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists writing_submissions_user_idx
  on public.writing_submissions (user_id, updated_at desc);
select public.enable_owner_rls('writing_submissions');

drop trigger if exists writing_submissions_bump_version on public.writing_submissions;
create trigger writing_submissions_bump_version before update on public.writing_submissions
  for each row execute function public.bump_row_version();

create table if not exists public.writing_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  submission_id uuid not null references public.writing_submissions (id) on delete cascade,
  provider text,
  model text,
  summary text,
  corrections jsonb not null default '[]'::jsonb,
  score integer check (score between 0 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists writing_feedback_submission_idx
  on public.writing_feedback (submission_id, created_at desc);
select public.enable_owner_rls('writing_feedback');

drop trigger if exists writing_feedback_set_updated_at on public.writing_feedback;
create trigger writing_feedback_set_updated_at before update on public.writing_feedback
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- practice_sets, questions, question_options
-- ---------------------------------------------------------------------------

create table if not exists public.practice_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  kind text not null default 'quiz'
    check (kind in ('quiz', 'exam', 'drill', 'placement')),
  level text check (level in ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')),
  time_limit_minutes integer check (time_limit_minutes between 1 and 600),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists practice_sets_user_idx
  on public.practice_sets (user_id, created_at desc);
select public.enable_owner_rls('practice_sets');

drop trigger if exists practice_sets_bump_version on public.practice_sets;
create trigger practice_sets_bump_version before update on public.practice_sets
  for each row execute function public.bump_row_version();

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  practice_set_id uuid not null references public.practice_sets (id) on delete cascade,
  prompt text not null check (char_length(prompt) between 1 and 4000),
  explanation text,
  kind text not null default 'multiple_choice'
    check (kind in ('multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'writing')),
  points integer not null default 1 check (points between 1 and 100),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_set_position_idx
  on public.questions (practice_set_id, position);
select public.enable_owner_rls('questions');

drop trigger if exists questions_set_updated_at on public.questions;
create trigger questions_set_updated_at before update on public.questions
  for each row execute function public.set_updated_at();

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  label text not null default '',
  is_correct boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists question_options_question_idx
  on public.question_options (question_id, position);
select public.enable_owner_rls('question_options');

drop trigger if exists question_options_set_updated_at on public.question_options;
create trigger question_options_set_updated_at before update on public.question_options
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- attempts + attempt_answers
-- ---------------------------------------------------------------------------

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  practice_set_id uuid not null references public.practice_sets (id) on delete cascade,
  status text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'graded')),
  score numeric(6, 2)
    check (score is null or (score >= 0 and score <= 100)),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists attempts_user_set_idx
  on public.attempts (user_id, practice_set_id, started_at desc);
select public.enable_owner_rls('attempts');

drop trigger if exists attempts_bump_version on public.attempts;
create trigger attempts_bump_version before update on public.attempts
  for each row execute function public.bump_row_version();

create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected_option_ids uuid[] not null default '{}',
  answer_text text,
  is_correct boolean,
  points_awarded numeric(6, 2),
  answered_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists attempt_answers_unique_idx
  on public.attempt_answers (attempt_id, question_id);
select public.enable_owner_rls('attempt_answers');

drop trigger if exists attempt_answers_set_updated_at on public.attempt_answers;
create trigger attempt_answers_set_updated_at before update on public.attempt_answers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- flashcard_decks, flashcards, flashcard_reviews
-- ---------------------------------------------------------------------------

create table if not exists public.flashcard_decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text,
  source text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists flashcard_decks_user_idx
  on public.flashcard_decks (user_id, created_at desc);
select public.enable_owner_rls('flashcard_decks');

drop trigger if exists flashcard_decks_bump_version on public.flashcard_decks;
create trigger flashcard_decks_bump_version before update on public.flashcard_decks
  for each row execute function public.bump_row_version();

create table if not exists public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  deck_id uuid not null references public.flashcard_decks (id) on delete cascade,
  front text not null check (char_length(front) between 1 and 2000),
  back text not null check (char_length(back) between 1 and 4000),
  tags text[] not null default '{}',
  ease_factor real not null default 2.5 check (ease_factor between 1.3 and 3.0),
  interval_days integer not null default 0 check (interval_days >= 0),
  repetitions integer not null default 0 check (repetitions >= 0),
  due_at timestamptz not null default now(),
  suspended boolean not null default false,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists flashcards_deck_due_idx on public.flashcards (deck_id, due_at);
create index if not exists flashcards_user_due_idx on public.flashcards (user_id, due_at);
select public.enable_owner_rls('flashcards');

drop trigger if exists flashcards_bump_version on public.flashcards;
create trigger flashcards_bump_version before update on public.flashcards
  for each row execute function public.bump_row_version();

create table if not exists public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  flashcard_id uuid not null references public.flashcards (id) on delete cascade,
  rating integer not null check (rating between 1 and 4),
  reviewed_at timestamptz not null default now(),
  duration_ms integer check (duration_ms >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists flashcard_reviews_card_idx
  on public.flashcard_reviews (flashcard_id, reviewed_at desc);
create index if not exists flashcard_reviews_user_idx
  on public.flashcard_reviews (user_id, reviewed_at desc);
select public.enable_owner_rls('flashcard_reviews');

drop trigger if exists flashcard_reviews_set_updated_at on public.flashcard_reviews;
create trigger flashcard_reviews_set_updated_at before update on public.flashcard_reviews
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- sessions (study sessions) + reminders
-- ---------------------------------------------------------------------------

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null default 'study'
    check (kind in ('study', 'grammar', 'vocabulary', 'reading', 'writing', 'speaking', 'listening', 'exam', 'review')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_minutes integer check (duration_minutes >= 0),
  notes text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sessions_user_started_idx
  on public.sessions (user_id, started_at desc);
select public.enable_owner_rls('sessions');

drop trigger if exists sessions_bump_version on public.sessions;
create trigger sessions_bump_version before update on public.sessions
  for each row execute function public.bump_row_version();

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  remind_at timestamptz not null,
  repeat_rule text check (repeat_rule in ('none', 'daily', 'weekly', 'monthly')),
  channel text not null default 'in_app' check (channel in ('in_app', 'email')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reminders_user_due_idx on public.reminders (user_id, remind_at);
select public.enable_owner_rls('reminders');

drop trigger if exists reminders_set_updated_at on public.reminders;
create trigger reminders_set_updated_at before update on public.reminders
  for each row execute function public.set_updated_at();

-- ENGLISH AIdol - 0007 Phase 3 lesson structure and writing
-- Adds learning objectives, examples and exercises to lessons.
-- Adds soft deletes to writing tables.

alter table public.lessons
  add column if not exists objectives text[] not null default '{}',
  add column if not exists examples jsonb not null default '[]'::jsonb,
  add column if not exists exercises jsonb not null default '[]'::jsonb;

alter table public.writing_submissions
  add column if not exists deleted_at timestamptz;

alter table public.writing_feedback
  add column if not exists deleted_at timestamptz,
  add column if not exists version integer not null default 1;

-- keep versions in step
do $$
declare t text;
begin
  foreach t in array array['writing_submissions', 'writing_feedback'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_bump_version', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.bump_row_version()', t || '_bump_version', t);
  end loop;
end;
$$;
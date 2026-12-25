-- ENGLISH AIdol - 0004 AI conversations, documents and usage
-- Uses public.enable_owner_rls() defined in 0002.

-- ---------------------------------------------------------------------------
-- conversations + messages
-- ---------------------------------------------------------------------------

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null default 'New conversation',
  task text,
  provider text,
  model text,
  archived_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);
select public.enable_owner_rls('conversations');

drop trigger if exists conversations_bump_version on public.conversations;
create trigger conversations_bump_version before update on public.conversations
  for each row execute function public.bump_row_version();

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  role text not null check (role in ('system', 'user', 'assistant')),
  content text not null default '',
  provider text,
  model text,
  token_count integer check (token_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists messages_conversation_idx
  on public.messages (conversation_id, created_at);
select public.enable_owner_rls('messages');

drop trigger if exists messages_set_updated_at on public.messages;
create trigger messages_set_updated_at before update on public.messages
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- uploaded_documents + document_chunks
-- ---------------------------------------------------------------------------

create table if not exists public.uploaded_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  storage_path text not null,
  mime_type text not null,
  byte_size bigint not null check (byte_size > 0),
  page_count integer check (page_count >= 0),
  status text not null default 'uploaded'
    check (status in ('uploaded', 'processing', 'ready', 'failed')),
  error_message text,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists uploaded_documents_user_idx
  on public.uploaded_documents (user_id, created_at desc);
select public.enable_owner_rls('uploaded_documents');

drop trigger if exists uploaded_documents_bump_version on public.uploaded_documents;
create trigger uploaded_documents_bump_version before update on public.uploaded_documents
  for each row execute function public.bump_row_version();

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  document_id uuid not null references public.uploaded_documents (id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content text not null,
  token_count integer check (token_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

create index if not exists document_chunks_document_idx
  on public.document_chunks (document_id, chunk_index);
select public.enable_owner_rls('document_chunks');

drop trigger if exists document_chunks_set_updated_at on public.document_chunks;
create trigger document_chunks_set_updated_at before update on public.document_chunks
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- ai_usage_logs
-- ---------------------------------------------------------------------------

create table if not exists public.ai_usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text,
  model text,
  task text,
  prompt_tokens integer check (prompt_tokens >= 0),
  completion_tokens integer check (completion_tokens >= 0),
  total_tokens integer check (total_tokens >= 0),
  latency_ms integer check (latency_ms >= 0),
  status text not null check (status in ('ok', 'error', 'fallback', 'aborted')),
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Usage rows are written by the server on behalf of the signed-in user.
-- There is no update or delete policy: the log is append-only from the client.
create index if not exists ai_usage_logs_user_created_idx
  on public.ai_usage_logs (user_id, created_at desc);
create index if not exists ai_usage_logs_provider_idx
  on public.ai_usage_logs (provider, created_at desc);

alter table public.ai_usage_logs enable row level security;

drop policy if exists ai_usage_logs_select_own on public.ai_usage_logs;
create policy ai_usage_logs_select_own on public.ai_usage_logs
  for select using (auth.uid() = user_id);

drop policy if exists ai_usage_logs_insert_own on public.ai_usage_logs;
create policy ai_usage_logs_insert_own on public.ai_usage_logs
  for insert with check (auth.uid() = user_id);

drop trigger if exists ai_usage_logs_set_updated_at on public.ai_usage_logs;
create trigger ai_usage_logs_set_updated_at before update on public.ai_usage_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Private storage buckets
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('audio-lessons', 'audio-lessons', false, 52428800,
    array['audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/wav', 'audio/webm']),
  ('documents', 'documents', false, 20971520,
    array['application/pdf', 'text/plain', 'text/markdown']),
  ('writing-audio', 'writing-audio', false, 20971520,
    array['audio/webm', 'audio/mpeg', 'audio/mp4', 'audio/wav'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Objects live in a folder named after the user id: <user_id>/<file>.
drop policy if exists storage_audio_select_own on storage.objects;
create policy storage_audio_select_own on storage.objects
  for select using (
    bucket_id in ('audio-lessons', 'documents', 'writing-audio')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists storage_audio_insert_own on storage.objects;
create policy storage_audio_insert_own on storage.objects
  for insert with check (
    bucket_id in ('audio-lessons', 'documents', 'writing-audio')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists storage_audio_update_own on storage.objects;
create policy storage_audio_update_own on storage.objects
  for update using (
    bucket_id in ('audio-lessons', 'documents', 'writing-audio')
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id in ('audio-lessons', 'documents', 'writing-audio')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists storage_audio_delete_own on storage.objects;
create policy storage_audio_delete_own on storage.objects
  for delete using (
    bucket_id in ('audio-lessons', 'documents', 'writing-audio')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

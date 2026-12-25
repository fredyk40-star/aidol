# Implementation plan

Repository snapshot at the start: empty. Only `.git` existed, with no commits. No existing
code, data or configuration was present to preserve. The existing `.env` file was left
unchanged.

## Phase 1 – Foundation (implemented)

Scope: platform and one complete vertical slice, so later modules follow a proven pattern.

- Next.js App Router, TypeScript strict mode, Tailwind with the charcoal and violet theme.
- Responsive shell: desktop sidebar, mobile bottom navigation, accessible targets, states.
- Supabase clients (browser, server, middleware session refresh) and auth screens.
- Full SQL schema with RLS, indexes and private storage policies.
- Dexie local database, durable outbox, idempotent sync, retry and conflict handling.
- AI provider adapters, task routing, fallback, streaming route, usage logging, rate limit.
- Serwist PWA with an offline fallback page.
- Notes module: create, edit, autosave, pin, archive, delete, search, offline and sync.
- Vitest unit tests and Playwright smoke tests.
- Documentation and `.env.example`.

Deliverables in this phase: **Notes** only as a learning module. The dashboard shows
planned modules as labels without buttons, so nothing is a dead control.

## Phase 2 – Study content and practice (implemented)

- Progress and practice log (`/progress`): skill progress bars, unit counts and study
  sessions with duration, score and notes.
- Vocabulary (`/vocabulary`): words, example sentences, SM-2 reviews and due queue.
- Flashcards (`/flashcards`): decks, cards, SM-2 review queue and review history.
- Reading (`/reading`): passages, comprehension questions and graded results.
- Lessons (`/lessons`): grammar and study lessons with saved progress.
- Listening (`/listening`): audio lessons, transcripts and local audio caching in
  Cache Storage (`aidol-audio-v1`).
- Settings → Offline storage: storage estimate, persistent storage request, explicit
  page downloads into `aidol-pages-v1`, cache and local data clearing.
- Background sync wake-up messages and navigation/protection for every module.
- Outbox and sync extended to all Phase 2 entities with FIFO operation ordering,
  schema-driven payload validation and migrations `0005` and `0006`.
- Migrations `0001`–`0006` applied to the linked Supabase project.

## Phase 3 – Writing, speaking and AI tutor

- Writing editor with submissions, AI feedback through the existing provider layer, history.
- AI tutor chat UI on top of `/api/ai/chat` with conversations and messages stored.
- Speaking practice: microphone capture, upload validation, private storage, transcript review.
- Document upload with text extraction and chunks for grounded answers.
- Usage dashboard from `ai_usage_logs`.

## Phase 4 – Exams, planner, progress and sync breadth

- Practice sets and exams: attempts, answers, scoring, timed mode.
- Study planner: sessions, reminders, learning goals.
- Progress views with real data only.
- Full multi-device sync for every queued entity.
- Optional local AI (WebLLM) on Windows only when capabilities allow, with the cached
  learning path as the fallback on iOS. Cloud AI is never presented as available offline.

## Risks to watch

- **Public Supabase values are needed in `.env.local`.** Migrations are applied; auth and
  cloud sync stay in local-only mode until the browser environment is configured.
- **Conflict handling is last-write-wins.** Fine for a single-user product; a per-field merge
  would be needed for shared editing.
- **Rate limit is per process.** Add a shared store before running several instances.
- **Model ids change.** The catalog is a default list; routing env values override it.
- **iOS storage.** Safari can evict storage under pressure. The user must export or sync.

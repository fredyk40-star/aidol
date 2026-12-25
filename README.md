# ENGLISH AIdol

An offline-first English learning workspace for personal use. It runs as an installable
progressive web app on Windows, iPhone and iPad.

Phase 1 delivers the platform: the app shell, local-first storage, the sync engine, the
AI provider layer and the database schema. Phase 2 adds Notes, Progress and practice logs,
Vocabulary with SM-2 reviews, Flashcards, Reading, Lessons, cached Listening audio, and
offline storage controls.

## Status

| Part | State |
| --- | --- |
| App shell, navigation, design system | Built |
| Local database (Dexie / IndexedDB) | Built |
| Notes module (offline create, edit, delete, search) | Built |
| Progress and practice log | Built, syncs when Supabase is configured |
| Vocabulary (words, examples, SM-2 reviews) | Built, syncs when Supabase is configured |
| Flashcards (decks, cards, SM-2 review queue) | Built, syncs when Supabase is configured |
| Reading (passages, questions, scores) | Built, syncs when Supabase is configured |
| Lessons (grammar/study lessons, lesson progress) | Built, syncs when Supabase is configured |
| Listening (audio download/cache, transcripts) | Built, audio cached in Cache Storage |
| Sync engine (outbox, retries, conflict handling) | Built for all Phase 1 and 2 entities |
| Offline page downloads and storage controls | Built |
| AI provider layer (Gemini, OpenAI, Anthropic, OpenRouter) | Built, needs at least one server key |
| Database schema (35 tables, RLS, indexes) | Applied to the linked Supabase project (`0001`–`0006`) |
| Auth (password and email link) | Built, needs public Supabase values in `.env.local` |
| Phase 3 and 4 (AI tutor, writing, speaking, exams, planner) | Not started |

## Requirements

- Node.js 20 or newer
- A Supabase project (PostgreSQL, Auth, Storage)
- At least one AI provider key for AI features (optional for offline study)

## Setup

1. Install packages.

   ```bash
   npm install
   ```

2. Create the environment file.

   ```bash
   cp .env.example .env.local
   ```

   Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and one or more provider
   keys. Keep provider keys server-side only.

3. Apply the database migrations, in order, to your Supabase project. Use the Supabase SQL
   editor or the Supabase CLI:

   ```bash
   supabase db push
   ```

   Files: `0001_core.sql`, `0002_content.sql`, `0003_practice.sql`,
   `0004_ai_and_storage.sql`, `0005_phase2_progress_practice.sql`,
   `0006_phase2_study_content_sync.sql`.

4. Check the configuration without printing secrets.

   ```bash
   npm run db:check
   ```

5. Start the app.

   ```bash
   npm run dev      # development
   npm run build && npm start   # production build, required for the service worker
   ```

6. Open `http://localhost:3000`, create the account, then install the app:
   - Windows: Chrome or Edge menu, "Install ENGLISH AIdol".
   - iPad / iPhone: Safari, Share, "Add to Home Screen".

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build, also builds the service worker |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Playwright tests (needs a build and a browser) |
| `npm run db:check` | Report which environment values are set |
| `npm run icons` | Regenerate the PWA icons |

Playwright needs a browser. If the download is blocked, point it at an installed Chromium:

```bash
PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome npx playwright test
```

## Offline behaviour

- The service worker caches the app shell. Pages you visited before open without a network.
- Notes, progress, practice logs, vocabulary, flashcards, reading, lessons and listening
  metadata are written to IndexedDB first. A durable outbox queues each change in the order
  it was made.
- Listening audio is cached in Cache Storage (`aidol-audio-v1`) so downloaded lessons play
  without a connection.
- Settings → Offline storage lets you download pages, request persistent storage and clear
  local data or caches.
- The outbox retries with exponential backoff and stops after a fixed number of attempts.
- Each sync operation carries an idempotency key, so a retried batch is never applied twice.
- A conflict keeps the newest edit by timestamp and keeps the other version as the new base.
- **Cloud AI and cloud sync need a connection.** The interface never claims otherwise. The
  offline page says this in plain words.

## Project layout

```
app/                 routes, layouts, API route handlers, service worker
components/          UI primitives, layout shell, providers
features/            feature modules (notes, progress, vocabulary, flashcards, reading, lessons, listening, dashboard, settings)
lib/                 env, supabase clients, Dexie schema, sync engine, SM-2, AI layer, offline helpers
supabase/migrations/ SQL schema, RLS policies, storage policies
tests/               Vitest unit tests
e2e/                 Playwright tests
scripts/             icon generation, environment check
docs/                architecture and phase plan
```

## Environment variables

All names are listed in `.env.example`. No real value is committed.
Provider keys are read only in server code and are never sent to the browser, IndexedDB or
ordinary database columns.

## License

Private project. All rights reserved.

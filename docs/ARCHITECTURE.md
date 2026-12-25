# Architecture

## Layers

```
Browser
  app/(app)/*            server components: session, shell layout
  features/*             client components: local-first UI
  lib/db/database.ts     Dexie (IndexedDB): notes, progress, practice, study content, downloads, outbox, meta
  lib/sync/engine.ts     push / pull / conflict resolution
        |
        | fetch (same-origin, session cookie)
        v
Next.js server
  middleware.ts          refreshes the Supabase session cookie
  app/api/*              route handlers: auth guard, Zod validation, rate limit
  lib/ai/*               provider adapters, routing, usage log
        |
        v
Supabase (Postgres, Auth, Storage, RLS)   and   AI providers (server side only)
```

## Offline-first data flow

1. A write goes to IndexedDB first (`features/notes/note-service.ts`,
   `features/progress/progress-service.ts`, `lib/study/entity-store.ts`).
2. The same write queues an operation in the `outbox` table (`lib/sync/outbox.ts`).
   Operations are sent oldest first; repeated edits to one record are merged, so a record
   that is created, edited and deleted offline never reaches the server.
   Phase 2 study entities share one schema-driven definition registry
   (`lib/sync/entities.ts`) used for Zod validation, snake_case row conversion,
   push and pull.
3. `components/providers/sync-provider.tsx` runs `runSync()` when online.
4. `pushOutbox` sends the queue to `POST /api/sync/push` with one idempotency key per
   operation. The server stores each key in `sync_operations`; a retry returns the stored
   result with status `duplicate`.
5. `pullChanges` reads `GET /api/sync/pull?since=<cursor>` and merges server rows.
   Rows with a local queued edit are skipped, so the push path decides the winner.
6. Conflicts use last-write-wins on `updatedAt`, backed by an integer `version` column for
   optimistic concurrency. The losing text is not kept; the newer version wins.
7. Failures use exponential backoff with jitter. After 8 attempts an operation is marked
   `dead` and stays visible in the sync panel.

## AI layer

- `lib/ai/types.ts` – one `AIAdapter` interface for all providers.
- `lib/ai/adapters/*` – Gemini, OpenAI, Anthropic, OpenRouter. Each streams text events
  directly over REST with `fetch`; no provider SDK is bundled.
- `lib/ai/router.ts` – builds the route plan for a task: task route, default provider, then
  the fallback chain. Fallback happens before the first token only; switching mid-answer
  would send two different answers.
- `lib/ai/registry.ts` – reads keys on the server and builds adapters. It exposes
  availability flags, never keys.
- `app/api/ai/chat/route.ts` – requires a signed-in user, applies a per-user rate limit,
  validates the body with Zod, streams newline-delimited JSON, and writes one row to
  `ai_usage_logs`.

Rate limiting is in-memory and per server process. A multi-instance deployment needs a
shared store; the code says so instead of pretending the limit is global.

## Security

- Row Level Security is enabled on every table with owner-only policies (`auth.uid() = user_id`).
  `ai_usage_logs` and `sync_operations` are append-only for the client.
- Storage buckets are private. Object paths start with the user id and policies check it.
- Route handlers call `requireUser()` before any data access.
- All request bodies are validated with Zod.
- Provider keys exist only in server environment variables. They are never logged, returned
  in an API response, stored in IndexedDB or written to a table.
- The public environment check (`/api/health`) returns status words only.

## PWA

`app/sw.ts` uses Serwist. It precaches the app shell and `/offline`, serves `/offline`
for failed document navigations, and caches visited document navigations in
`aidol-pages-v1`. Settings → Offline storage uses the same cache for explicit page
downloads, reports storage estimates and can request persistent storage. Listening audio is
cached separately in `aidol-audio-v1` by `lib/offline/audio-cache.ts`. The service worker
is disabled in development and built with `npm run build`.

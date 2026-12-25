import type { AidolDatabase } from '@/lib/db/database';
import type { NoteRecord } from '@/lib/db/types';
import { MAX_SYNC_ATTEMPTS, nextAttemptAt } from '@/lib/sync/backoff';
import { dueOperations, hasPendingOperationFor } from '@/lib/sync/outbox';
import type { PushRequest, PushResponse, PullResponse, RemoteNote } from '@/lib/sync/types';

export type PushTransport = (request: PushRequest) => Promise<PushResponse>;
export type PullTransport = (since: string | null) => Promise<PullResponse>;

export interface SyncDeps {
  db: AidolDatabase;
  push: PushTransport;
  pull: PullTransport;
  deviceId: string;
  maxBatch?: number;
  now?: () => number;
  random?: () => number;
}

export interface SyncSummary {
  applied: number;
  conflicts: number;
  failed: number;
  pulled: number;
  remaining: number;
  errors: string[];
}

const DEVICE_KEY = 'sync:deviceId';
const CURSOR_KEY = 'sync:cursor';
const CONFLICT_KEY = 'sync:lastConflict';

export async function getOrCreateDeviceId(db: AidolDatabase): Promise<string> {
  const existing = await db.meta.get(DEVICE_KEY);
  if (existing && existing.value.length >= 8) return existing.value;

  const id = crypto.randomUUID();
  await db.meta.put({ key: DEVICE_KEY, value: id });
  return id;
}

export function remoteToLocal(remote: RemoteNote): NoteRecord {
  return {
    id: remote.id,
    userId: null,
    title: remote.title,
    body: remote.body,
    tags: remote.tags,
    pinned: remote.pinned,
    archivedAt: remote.archivedAt,
    deletedAt: remote.deletedAt,
    createdAt: remote.createdAt,
    updatedAt: remote.updatedAt,
    serverUpdatedAt: remote.updatedAt,
    serverVersion: remote.version,
    syncState: 'synced',
  };
}

/**
 * Last-write-wins on `updatedAt`. The winner keeps its content.
 * When the local copy wins we still adopt the server timestamp as the new
 * base, so the next push updates instead of conflicting again.
 */
export function resolveConflict(
  local: NoteRecord,
  remote: RemoteNote,
): { winner: 'local' | 'server'; note: NoteRecord } {
  const localTime = Date.parse(local.updatedAt);
  const remoteTime = Date.parse(remote.updatedAt);

  if (Number.isFinite(localTime) && localTime > remoteTime) {
    return {
      winner: 'local',
      note: {
        ...local,
        serverUpdatedAt: remote.updatedAt,
        serverVersion: remote.version,
        syncState: 'pending',
      },
    };
  }

  return { winner: 'server', note: remoteToLocal(remote) };
}

/** Pushes due outbox operations. Each operation id is an idempotency key. */
export async function pushOutbox(deps: SyncDeps): Promise<SyncSummary> {
  const {
    db,
    push,
    deviceId,
    maxBatch = 50,
    now = Date.now,
    random = Math.random,
  } = deps;

  const summary: SyncSummary = {
    applied: 0,
    conflicts: 0,
    failed: 0,
    pulled: 0,
    remaining: 0,
    errors: [],
  };

  const operations = await dueOperations(db, maxBatch);
  if (operations.length === 0) {
    summary.remaining = 0;
    return summary;
  }

  for (const op of operations) {
    await db.outbox.update(op.id, { status: 'inflight' });
  }

  let response: PushResponse;
  try {
    response = await push({
      deviceId,
      operations: operations.map((op) => ({
        id: op.id,
        entity: op.entity,
        entityId: op.entityId,
        action: op.action,
        payload: op.payload as PushRequest['operations'][number]['payload'],
        baseServerUpdatedAt: op.baseServerUpdatedAt,
        baseServerVersion: op.baseServerVersion,
      })),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Network error';
    const timestamp = now();
    for (const op of operations) {
      const attempts = op.attempts + 1;
      await db.outbox.update(op.id, {
        status: attempts >= MAX_SYNC_ATTEMPTS ? 'dead' : 'failed',
        attempts,
        lastError: message,
        nextAttemptAt: nextAttemptAt(attempts, timestamp, random),
      });
    }
    summary.failed = operations.length;
    summary.errors.push(message);
    summary.remaining = await db.outbox.where('status').anyOf('pending', 'failed').count();
    return summary;
  }

  const byId = new Map(response.results.map((result) => [result.id, result]));

  for (const op of operations) {
    const result = byId.get(op.id);
    const timestamp = now();

    if (!result) {
      const attempts = op.attempts + 1;
      await db.outbox.update(op.id, {
        status: attempts >= MAX_SYNC_ATTEMPTS ? 'dead' : 'failed',
        attempts,
        lastError: 'No result returned for this operation.',
        nextAttemptAt: nextAttemptAt(attempts, timestamp, random),
      });
      summary.failed += 1;
      continue;
    }

    if (result.status === 'applied' || result.status === 'duplicate') {
      await db.outbox.delete(op.id);
      summary.applied += 1;

      const local = await db.notes.get(op.entityId);
      if (op.action === 'delete') {
        if (local && local.serverUpdatedAt) {
          await db.notes.delete(op.entityId);
        }
      } else if (local) {
        const serverUpdatedAt = result.serverUpdatedAt ?? local.updatedAt;
        const serverVersion = result.record?.version ?? local.serverVersion;
        // Do not overwrite content edited after this push started.
        const stillSameEdit = local.updatedAt === (op.payload?.['updatedAt'] as string | undefined);
        if (stillSameEdit) {
          await db.notes.update(op.entityId, {
            serverUpdatedAt,
            serverVersion,
            syncState: 'synced',
          });
        } else {
          await db.notes.update(op.entityId, { serverUpdatedAt, serverVersion });
        }
      }
      continue;
    }

    if (result.status === 'conflict') {
      summary.conflicts += 1;
      const local = await db.notes.get(op.entityId);

      if (local && result.record) {
        const resolved = resolveConflict(local, result.record);

        if (resolved.winner === 'server') {
          await db.notes.put(resolved.note);
          await db.outbox.delete(op.id);
          await db.meta.put({
            key: CONFLICT_KEY,
            value: JSON.stringify({
              entityId: op.entityId,
              at: new Date(timestamp).toISOString(),
              kept: 'server',
            }),
          });
        } else {
          await db.notes.put(resolved.note);
          await db.outbox.update(op.id, {
            status: 'pending',
            baseServerUpdatedAt: result.record.updatedAt,
            baseServerVersion: result.record.version,
            nextAttemptAt: new Date(timestamp).toISOString(),
            lastError: result.message ?? null,
          });
        }
      } else {
        await db.outbox.delete(op.id);
      }
      continue;
    }

    // rejected
    const attempts = op.attempts + 1;
    await db.outbox.update(op.id, {
      status: attempts >= MAX_SYNC_ATTEMPTS ? 'dead' : 'failed',
      attempts,
      lastError: result.message ?? 'The server rejected this operation.',
      nextAttemptAt: nextAttemptAt(attempts, timestamp, random),
    });
    summary.failed += 1;
    if (result.message) summary.errors.push(result.message);
  }

  summary.remaining = await db.outbox.where('status').anyOf('pending', 'failed').count();
  return summary;
}

/** Pulls server changes and merges them without touching pending local edits. */
export async function pullChanges(deps: SyncDeps): Promise<SyncSummary> {
  const { db, pull } = deps;
  const summary: SyncSummary = {
    applied: 0,
    conflicts: 0,
    failed: 0,
    pulled: 0,
    remaining: 0,
    errors: [],
  };

  const cursorRecord = await db.meta.get(CURSOR_KEY);
  const since = cursorRecord?.value ?? null;

  let page: PullResponse;
  try {
    page = await pull(since);
  } catch (error) {
    summary.errors.push(error instanceof Error ? error.message : 'Pull failed');
    return summary;
  }

  for (const remote of page.notes) {
    summary.pulled += 1;

    const local = await db.notes.get(remote.id);
    const blocked = await hasPendingOperationFor(db, remote.id);

    if (!local) {
      await db.notes.put(remoteToLocal(remote));
      continue;
    }

    if (blocked) {
      // Local edit is waiting to be pushed; the push path resolves it.
      continue;
    }

    if (remote.deletedAt) {
      await db.notes.delete(remote.id);
      continue;
    }

    const merged = resolveConflict(local, remote);
    if (merged.winner === 'local') {
      summary.conflicts += 1;
    }
    await db.notes.put(merged.winner === 'local' ? merged.note : remoteToLocal(remote));
  }

  // Only advance the cursor once every record in the page is stored.
  await db.meta.put({ key: CURSOR_KEY, value: page.cursor });
  summary.remaining = await db.outbox.where('status').anyOf('pending', 'failed').count();
  if (page.hasMore) summary.errors.push('More changes are available. Run sync again.');
  return summary;
}

export async function runSync(deps: SyncDeps): Promise<SyncSummary> {
  const pushed = await pushOutbox(deps);
  const pulled = await pullChanges(deps);

  return {
    applied: pushed.applied,
    conflicts: pushed.conflicts + pulled.conflicts,
    failed: pushed.failed,
    pulled: pulled.pulled,
    remaining: pulled.remaining,
    errors: [...pushed.errors, ...pulled.errors],
  };
}

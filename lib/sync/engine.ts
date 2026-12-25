import type { Table } from 'dexie';
import type { AidolDatabase } from '@/lib/db/database';
import type {
  NoteRecord,
  PracticeRecord,
  ProgressRecord,
  SyncedRecord,
} from '@/lib/db/types';
import {
  ENTITY_DEFINITIONS,
  genericRemoteToLocal,
  isGenericEntity,
  type GenericEntity,
} from '@/lib/sync/entities';
import { MAX_SYNC_ATTEMPTS, nextAttemptAt } from '@/lib/sync/backoff';
import {
  dueOperations,
  hasPendingOperationFor,
  recoverStaleInflight,
} from '@/lib/sync/outbox';
import type {
  PullResponse,
  PushOperation,
  PushRequest,
  PushResponse,
  RemoteNote,
  RemotePractice,
  RemoteProgress,
  RemoteRecord,
} from '@/lib/sync/types';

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

// ---------------------------------------------------------------------------
// Remote -> local
// ---------------------------------------------------------------------------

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

export function remoteToProgress(remote: RemoteProgress): ProgressRecord {
  return {
    id: remote.id,
    userId: null,
    skill: remote.skill,
    title: remote.title,
    completedUnits: remote.completedUnits,
    totalUnits: remote.totalUnits,
    percent: remote.percent,
    lastStudiedAt: remote.lastStudiedAt,
    deletedAt: remote.deletedAt,
    createdAt: remote.createdAt,
    updatedAt: remote.updatedAt,
    serverUpdatedAt: remote.updatedAt,
    serverVersion: remote.version,
    syncState: 'synced',
  };
}

export function remoteToPractice(remote: RemotePractice): PracticeRecord {
  return {
    id: remote.id,
    userId: null,
    kind: remote.kind,
    title: remote.title,
    durationMinutes: remote.durationMinutes,
    score: remote.score,
    notes: remote.notes,
    performedAt: remote.performedAt,
    deletedAt: remote.deletedAt,
    createdAt: remote.createdAt,
    updatedAt: remote.updatedAt,
    serverUpdatedAt: remote.updatedAt,
    serverVersion: remote.version,
    syncState: 'synced',
  };
}

function fromRemote(entity: PushOperation['entity'], remote: RemoteRecord): LocalRecord {
  if (isGenericEntity(entity)) return genericRemoteToLocal(ENTITY_DEFINITIONS[entity], remote);
  if (entity === 'note') return remoteToLocal(remote as RemoteNote);
  if (entity === 'progress') return remoteToProgress(remote as RemoteProgress);
  return remoteToPractice(remote as RemotePractice);
}

// ---------------------------------------------------------------------------
// Conflict resolution (last-write-wins on updatedAt)
// ---------------------------------------------------------------------------

export function resolveConflict(
  local: NoteRecord,
  remote: RemoteNote,
): { winner: 'local' | 'server'; note: NoteRecord } {
  return resolveEntityConflict('note', local, remote) as { winner: 'local' | 'server'; note: NoteRecord };
}

export function resolveProgressConflict(
  local: ProgressRecord,
  remote: RemoteProgress,
): { winner: 'local' | 'server'; note: ProgressRecord } {
  return resolveEntityConflict('progress', local, remote) as {
    winner: 'local' | 'server';
    note: ProgressRecord;
  };
}

export function resolvePracticeConflict(
  local: PracticeRecord,
  remote: RemotePractice,
): { winner: 'local' | 'server'; note: PracticeRecord } {
  return resolveEntityConflict('practice', local, remote) as {
    winner: 'local' | 'server';
    note: PracticeRecord;
  };
}

function resolveEntityConflict(
  entity: PushOperation['entity'],
  local: LocalRecord,
  remote: RemoteRecord,
): { winner: 'local' | 'server'; note: LocalRecord } {
  const localTime = Date.parse(local.updatedAt);
  const remoteTime = Date.parse(remote.updatedAt);

  if (Number.isFinite(localTime) && localTime > remoteTime) {
    const winner = {
      ...local,
      serverUpdatedAt: remote.updatedAt,
      serverVersion: remote.version,
      syncState: 'pending' as const,
    };
    return { winner: 'local', note: winner };
  }

  // server wins
  return { winner: 'server', note: fromRemote(entity, remote) };
}

// ---------------------------------------------------------------------------
// Table helpers
// ---------------------------------------------------------------------------

type LocalRecord = NoteRecord | ProgressRecord | PracticeRecord | SyncedRecord;

function genericTable(db: AidolDatabase, entity: GenericEntity): Table<SyncedRecord, string> {
  return db[ENTITY_DEFINITIONS[entity].localTable] as unknown as Table<SyncedRecord, string>;
}

async function getLocal(db: AidolDatabase, entity: PushOperation['entity'], id: string): Promise<LocalRecord | undefined> {
  if (isGenericEntity(entity)) return genericTable(db, entity).get(id);
  if (entity === 'note') return db.notes.get(id);
  if (entity === 'progress') return db.progress.get(id);
  return db.practice.get(id);
}

async function putLocal(db: AidolDatabase, entity: PushOperation['entity'], record: LocalRecord): Promise<void> {
  if (isGenericEntity(entity)) {
    await genericTable(db, entity).put(record as SyncedRecord);
  } else if (entity === 'note') await db.notes.put(record as NoteRecord);
  else if (entity === 'progress') await db.progress.put(record as ProgressRecord);
  else await db.practice.put(record as PracticeRecord);
}

async function deleteLocal(db: AidolDatabase, entity: PushOperation['entity'], id: string): Promise<void> {
  if (isGenericEntity(entity)) await genericTable(db, entity).delete(id);
  else if (entity === 'note') await db.notes.delete(id);
  else if (entity === 'progress') await db.progress.delete(id);
  else await db.practice.delete(id);
}

// ---------------------------------------------------------------------------
// Push
// ---------------------------------------------------------------------------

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

  await recoverStaleInflight(db);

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
    summary.remaining = await db.outbox.where('status').anyOf('pending', 'failed').count();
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
        payload: op.payload,
        baseServerUpdatedAt: op.baseServerUpdatedAt,
        baseServerVersion: op.baseServerVersion,
      })) as PushRequest['operations'],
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

      const local = await getLocal(db, op.entity, op.entityId);
      if (op.action === 'delete') {
        if (local && local.serverUpdatedAt) {
          await deleteLocal(db, op.entity, op.entityId);
        }
      } else if (local) {
        const serverUpdatedAt = result.serverUpdatedAt ?? local.updatedAt;
        const serverVersion = result.record?.version ?? local.serverVersion;
        const stillSameEdit =
          local.updatedAt === (op.payload?.['updatedAt'] as string | undefined);
        const update = {
          serverUpdatedAt,
          serverVersion,
          ...(stillSameEdit ? { syncState: 'synced' as const } : {}),
        };
        await putLocal(db, op.entity, { ...local, ...update });
      }
      continue;
    }

    if (result.status === 'conflict') {
      summary.conflicts += 1;
      const local = await getLocal(db, op.entity, op.entityId);

      if (local && result.record) {
        const resolved = resolveEntityConflict(op.entity, local, result.record as RemoteRecord);

        if (resolved.winner === 'server') {
          await putLocal(db, op.entity, resolved.note);
          await db.outbox.delete(op.id);
          await db.meta.put({
            key: CONFLICT_KEY,
            value: JSON.stringify({
              entityId: op.entityId,
              entity: op.entity,
              at: new Date(timestamp).toISOString(),
              kept: 'server',
            }),
          });
        } else {
          await putLocal(db, op.entity, resolved.note);
          await db.outbox.update(op.id, {
            status: 'pending',
            baseServerUpdatedAt: (result.record as RemoteRecord).updatedAt,
            baseServerVersion: (result.record as RemoteRecord).version,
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

// ---------------------------------------------------------------------------
// Pull
// ---------------------------------------------------------------------------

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

  // Notes
  for (const remote of page.notes ?? []) {
    await mergePulled(db, 'note', remote, summary);
  }
  // Progress
  for (const remote of page.progress ?? []) {
    await mergePulled(db, 'progress', remote, summary);
  }
  // Practice
  for (const remote of page.practice ?? []) {
    await mergePulled(db, 'practice', remote, summary);
  }
  // Generic Phase 2 study content
  for (const item of page.generic ?? []) {
    await mergePulled(db, item.entity, item.data, summary);
  }

  // Only advance the cursor once every record in the page is stored.
  await db.meta.put({ key: CURSOR_KEY, value: page.cursor });
  summary.remaining = await db.outbox.where('status').anyOf('pending', 'failed').count();
  if (page.hasMore) summary.errors.push('More changes are available. Run sync again.');
  return summary;
}

async function mergePulled(
  db: AidolDatabase,
  entity: PushOperation['entity'],
  remote: RemoteRecord,
  summary: SyncSummary,
): Promise<void> {
  summary.pulled += 1;

  const local = await getLocal(db, entity, remote.id);
  const blocked = await hasPendingOperationFor(db, remote.id, entity);

  if (!local) {
    await putLocal(db, entity, fromRemote(entity, remote));
    return;
  }

  if (blocked) {
    // Local edit is waiting to be pushed; the push path resolves it.
    return;
  }

  if (remote.deletedAt) {
    await deleteLocal(db, entity, remote.id);
    return;
  }

  const resolved = resolveEntityConflict(entity, local, remote);
  if (resolved.winner === 'local') {
    summary.conflicts += 1;
  }
  await putLocal(
    db,
    entity,
    resolved.winner === 'local' ? resolved.note : fromRemote(entity, remote),
  );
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

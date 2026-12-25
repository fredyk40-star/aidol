import type { AidolDatabase } from '@/lib/db/database';
import type {
  NoteRecord,
  OutboxAction,
  OutboxEntity,
  OutboxRecord,
  PracticeRecord,
  ProgressRecord,
  SyncedRecord,
} from '@/lib/db/types';
import { ENTITY_DEFINITIONS, isGenericEntity, localToGenericPayload } from '@/lib/sync/entities';

export function noteToPayload(note: NoteRecord): Record<string, unknown> {
  return {
    id: note.id,
    title: note.title,
    body: note.body,
    tags: note.tags,
    pinned: note.pinned,
    archivedAt: note.archivedAt,
    deletedAt: note.deletedAt,
    createdAt: note.createdAt,
    updatedAt: note.updatedAt,
  };
}

export function progressToPayload(progress: ProgressRecord): Record<string, unknown> {
  return {
    id: progress.id,
    skill: progress.skill,
    title: progress.title,
    completedUnits: progress.completedUnits,
    totalUnits: progress.totalUnits,
    percent: progress.percent,
    lastStudiedAt: progress.lastStudiedAt,
    deletedAt: progress.deletedAt,
    createdAt: progress.createdAt,
    updatedAt: progress.updatedAt,
  };
}

export function practiceToPayload(practice: PracticeRecord): Record<string, unknown> {
  return {
    id: practice.id,
    kind: practice.kind,
    title: practice.title,
    durationMinutes: practice.durationMinutes,
    score: practice.score,
    notes: practice.notes,
    performedAt: practice.performedAt,
    deletedAt: practice.deletedAt,
    createdAt: practice.createdAt,
    updatedAt: practice.updatedAt,
  };
}

function nowIso(): string {
  return new Date().toISOString();
}

function payloadFor(entity: OutboxEntity, record: unknown): Record<string, unknown> {
  if (entity === 'note') return noteToPayload(record as NoteRecord);
  if (entity === 'progress') return progressToPayload(record as ProgressRecord);
  if (entity === 'practice') return practiceToPayload(record as PracticeRecord);
  return localToGenericPayload(ENTITY_DEFINITIONS[entity as keyof typeof ENTITY_DEFINITIONS], record as SyncedRecord);
}

function baseFor(record: { serverUpdatedAt: string | null; serverVersion: number | null }): {
  baseServerUpdatedAt: string | null;
  baseServerVersion: number | null;
} {
  return {
    baseServerUpdatedAt: record.serverUpdatedAt,
    baseServerVersion: record.serverVersion,
  };
}

/**
 * Generic enqueue. Coalescing rules for the same entity + id:
 *  - create then update  -> keep the create, refresh the payload
 *  - create then delete  -> drop both (the server never saw the record)
 *  - update then update  -> keep one update with the newest payload
 *  - update then delete  -> replace with a delete
 *  - any op while `inflight` -> queue a new op after it
 */
export async function enqueueOperation(
  db: AidolDatabase,
  entity: OutboxEntity,
  record: NoteRecord | ProgressRecord | PracticeRecord | SyncedRecord,
  action: OutboxAction,
): Promise<OutboxRecord> {
  const pending = await db.outbox
    .where('entityId')
    .equals(record.id)
    .filter((op) => (op.entity === entity) && (op.status === 'pending' || op.status === 'failed'))
    .sortBy('createdAt');

  const existing = pending[0];

  if (existing) {
    if (existing.action === 'create' && action === 'delete') {
      await db.outbox.delete(existing.id);
      // Remove the local row so the UI stops showing it.
      if (isGenericEntity(entity)) {
        const table = db[ENTITY_DEFINITIONS[entity].localTable];
        await (table as unknown as { delete: (id: string) => Promise<number> }).delete(record.id);
      } else if (entity === 'note') await db.notes.delete(record.id);
      else if (entity === 'progress') await db.progress.delete(record.id);
      else if (entity === 'practice') await db.practice.delete(record.id);
      return existing;
    }

    const merged: OutboxRecord = {
      ...existing,
      entity,
      action: existing.action === 'create' ? 'create' : action,
      payload: payloadFor(entity, record),
      status: 'pending',
      lastError: null,
      nextAttemptAt: nowIso(),
    };
    await db.outbox.put(merged);
    return merged;
  }

  const recordBase = baseFor(record as { serverUpdatedAt: string | null; serverVersion: number | null });
  const newRecord: OutboxRecord = {
    id: crypto.randomUUID(),
    entity,
    entityId: record.id,
    action,
    payload: payloadFor(entity, record),
    baseServerUpdatedAt: recordBase.baseServerUpdatedAt,
    baseServerVersion: recordBase.baseServerVersion,
    status: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: nowIso(),
    createdAt: nowIso(),
  };

  await db.outbox.add(newRecord);
  return newRecord;
}

export async function enqueueNoteOperation(
  db: AidolDatabase,
  note: NoteRecord,
  action: OutboxAction,
): Promise<OutboxRecord> {
  return enqueueOperation(db, 'note', note, action);
}

export async function enqueueProgressOperation(
  db: AidolDatabase,
  progress: ProgressRecord,
  action: OutboxAction,
): Promise<OutboxRecord> {
  return enqueueOperation(db, 'progress', progress, action);
}

export async function enqueuePracticeOperation(
  db: AidolDatabase,
  practice: PracticeRecord,
  action: OutboxAction,
): Promise<OutboxRecord> {
  return enqueueOperation(db, 'practice', practice, action);
}

/** Enqueues a Phase 2 study content operation using the entity definition registry. */
export async function enqueueGenericOperation(
  db: AidolDatabase,
  entity: OutboxEntity,
  record: SyncedRecord,
  action: OutboxAction,
): Promise<OutboxRecord> {
  return enqueueOperation(db, entity, record, action);
}

export async function pendingOperationCount(db: AidolDatabase): Promise<number> {
  return db.outbox.where('status').anyOf('pending', 'failed', 'inflight').count();
}

export async function dueOperations(db: AidolDatabase, limit: number): Promise<OutboxRecord[]> {
  const now = nowIso();
  // Oldest operations first: a create and a later delete for the same entity
  // must reach the server in the order they were made.
  const due = await db.outbox
    .where('status')
    .anyOf('pending', 'failed')
    .filter((op) => op.nextAttemptAt <= now)
    .sortBy('createdAt');
  return due.slice(0, limit);
}

export async function hasPendingOperationFor(
  db: AidolDatabase,
  entityId: string,
  entity?: OutboxEntity,
): Promise<boolean> {
  const count = await db.outbox
    .where('entityId')
    .equals(entityId)
    .filter((op) => (entity ? op.entity === entity : true))
    .count();
  return count > 0;
}

/** Resets dead operations to pending so the user can retry them manually. */
export async function retryDeadOperations(db: AidolDatabase): Promise<number> {
  const dead = await db.outbox.where('status').equals('dead').toArray();
  const now = nowIso();
  for (const op of dead) {
    await db.outbox.update(op.id, {
      status: 'pending',
      attempts: 0,
      lastError: null,
      nextAttemptAt: now,
    });
  }
  return dead.length;
}

/** Recovers operations left inflight by a crashed tab. Idempotency keys make re-sending safe. */
export async function recoverStaleInflight(db: AidolDatabase): Promise<number> {
  const inflight = await db.outbox.where('status').equals('inflight').toArray();
  const now = nowIso();
  for (const op of inflight) {
    await db.outbox.update(op.id, { status: 'pending', nextAttemptAt: now });
  }
  return inflight.length;
}

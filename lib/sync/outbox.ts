import type { AidolDatabase } from '@/lib/db/database';
import type { OutboxAction, OutboxRecord, NoteRecord } from '@/lib/db/types';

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

function nowIso(): string {
  return new Date().toISOString();
}

/**
 * Adds an operation to the outbox.
 *
 * Coalescing rules for the same entity:
 *  - create then update  -> keep the create, refresh the payload
 *  - create then delete  -> drop both (the server never saw the record)
 *  - update then update  -> keep one update with the newest payload
 *  - update then delete  -> replace with a delete
 *  - any op while `inflight` -> queue a new op after it
 */
export async function enqueueNoteOperation(
  db: AidolDatabase,
  note: NoteRecord,
  action: OutboxAction,
): Promise<OutboxRecord> {
  const pending = await db.outbox
    .where('entityId')
    .equals(note.id)
    .filter((op) => op.status === 'pending' || op.status === 'failed')
    .sortBy('createdAt');

  const existing = pending[0];

  if (existing) {
    if (existing.action === 'create' && action === 'delete') {
      await db.outbox.delete(existing.id);
      await db.notes.delete(note.id);
      return existing;
    }

    const merged: OutboxRecord = {
      ...existing,
      action: existing.action === 'create' ? 'create' : action,
      payload: noteToPayload(note),
      status: 'pending',
      lastError: null,
      nextAttemptAt: nowIso(),
    };
    await db.outbox.put(merged);
    return merged;
  }

  const record: OutboxRecord = {
    id: crypto.randomUUID(),
    entity: 'note',
    entityId: note.id,
    action,
    payload: noteToPayload(note),
    baseServerUpdatedAt: note.serverUpdatedAt,
    baseServerVersion: note.serverVersion,
    status: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: nowIso(),
    createdAt: nowIso(),
  };

  await db.outbox.add(record);
  return record;
}

export async function pendingOperationCount(db: AidolDatabase): Promise<number> {
  return db.outbox.where('status').anyOf('pending', 'failed', 'inflight').count();
}

export async function dueOperations(db: AidolDatabase, limit: number): Promise<OutboxRecord[]> {
  const now = nowIso();
  return db.outbox
    .where('status')
    .anyOf('pending', 'failed')
    .filter((op) => op.nextAttemptAt <= now)
    .limit(limit)
    .toArray();
}

export async function hasPendingOperationFor(
  db: AidolDatabase,
  entityId: string,
): Promise<boolean> {
  const count = await db.outbox.where('entityId').equals(entityId).count();
  return count > 0;
}

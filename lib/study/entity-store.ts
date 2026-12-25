import type { Table } from 'dexie';
import { getDatabase } from '@/lib/db/database';
import type { OutboxEntity, SyncedRecord } from '@/lib/db/types';
import { enqueueGenericOperation } from '@/lib/sync/outbox';

export function nowIso(): string {
  return new Date().toISOString();
}

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

export function clampFloat(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function baseFields(): Pick<
  SyncedRecord,
  'id' | 'userId' | 'deletedAt' | 'createdAt' | 'updatedAt' | 'serverUpdatedAt' | 'serverVersion' | 'syncState'
> {
  const timestamp = nowIso();
  return {
    id: crypto.randomUUID(),
    userId: null,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    serverUpdatedAt: null,
    serverVersion: null,
    syncState: 'local',
  };
}

/** Writes a new study record locally and queues the create operation. */
export async function createStudyRecord<T extends SyncedRecord>(
  entity: OutboxEntity,
  table: Table<T, string>,
  fields: Omit<T, keyof SyncedRecord> & Partial<SyncedRecord>,
): Promise<T> {
  const db = getDatabase();
  const record = { ...baseFields(), ...fields } as T;
  await table.add(record);
  await enqueueGenericOperation(db, entity, record, 'create');
  return record;
}

/** Updates a study record locally and queues an update (or create if never synced). */
export async function updateStudyRecord<T extends SyncedRecord>(
  entity: OutboxEntity,
  table: Table<T, string>,
  id: string,
  patch: Partial<T>,
): Promise<T | null> {
  const db = getDatabase();
  const existing = await table.get(id);
  if (!existing || existing.deletedAt) return null;

  const updated: T = {
    ...existing,
    ...patch,
    updatedAt: nowIso(),
    syncState: existing.serverUpdatedAt ? 'pending' : 'local',
  };
  await table.put(updated);
  await enqueueGenericOperation(
    db,
    entity,
    updated,
    existing.serverUpdatedAt ? 'update' : 'create',
  );
  return updated;
}

/** Queues a soft delete, then removes the row from the local device. */
export async function deleteStudyRecord<T extends SyncedRecord>(
  entity: OutboxEntity,
  table: Table<T, string>,
  id: string,
): Promise<void> {
  const db = getDatabase();
  const existing = await table.get(id);
  if (!existing) return;

  const timestamp = nowIso();
  const marked: T = { ...existing, deletedAt: timestamp, updatedAt: timestamp };
  await table.put(marked);
  await enqueueGenericOperation(db, entity, marked, 'delete');
  await table.delete(id);
}

export async function activeRows<T extends SyncedRecord>(table: Table<T, string>): Promise<T[]> {
  const rows = await table.toArray();
  return rows.filter((row) => row.deletedAt === null);
}

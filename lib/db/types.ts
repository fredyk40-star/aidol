/** Local (IndexedDB) record shapes for Phase 1. */

export type SyncState = 'local' | 'pending' | 'synced' | 'conflict';

export interface NoteRecord {
  /** Client generated UUID. Stable across devices once created. */
  id: string;
  userId: string | null;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  archivedAt: string | null;
  deletedAt: string | null;
  /** Local mutation timestamp, millisecond precision ISO string. */
  updatedAt: string;
  createdAt: string;
  /** Last server timestamp known to this device. Null until first push. */
  serverUpdatedAt: string | null;
  /** Server row version, used for optimistic concurrency. Null until first push. */
  serverVersion: number | null;
  syncState: SyncState;
}

export type OutboxEntity = 'note';
export type OutboxAction = 'create' | 'update' | 'delete';
export type OutboxStatus = 'pending' | 'inflight' | 'failed' | 'dead';

export interface OutboxRecord {
  /** Idempotency key sent to the server. Unique per device. */
  id: string;
  entity: OutboxEntity;
  entityId: string;
  action: OutboxAction;
  /** Full record snapshot at the time of the edit. */
  payload: Record<string, unknown>;
  /** Server updated_at the edit was based on. Null for new records. */
  baseServerUpdatedAt: string | null;
  /** Server row version the edit was based on. Null for new records. */
  baseServerVersion: number | null;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  /** ISO timestamp for the next retry. */
  nextAttemptAt: string;
  createdAt: string;
}

export interface MetaRecord {
  key: string;
  value: string;
}

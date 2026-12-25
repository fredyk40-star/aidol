import Dexie, { type Table } from 'dexie';
import type { MetaRecord, NoteRecord, OutboxRecord } from '@/lib/db/types';

/**
 * Offline store. Every read and write the UI performs goes through here first,
 * so the app works with no network.
 *
 * Schema versions must only ever be added, never renumbered.
 * Phase 2+ adds tables (flashcards, progress, quizzes) as new versions.
 */
export class AidolDatabase extends Dexie {
  notes!: Table<NoteRecord, string>;
  outbox!: Table<OutboxRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name = 'english-aidol') {
    super(name);

    this.version(1).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      outbox: 'id, entityId, status, nextAttemptAt, createdAt',
      meta: 'key',
    });
  }
}

let instance: AidolDatabase | null = null;

/** Lazily creates the singleton database so the server bundle never opens it. */
export function getDatabase(): AidolDatabase {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is not available in this environment.');
  }
  if (!instance) {
    instance = new AidolDatabase();
  }
  return instance;
}

/** Used by tests to create an isolated database. */
export function createTestDatabase(name: string): AidolDatabase {
  return new AidolDatabase(name);
}

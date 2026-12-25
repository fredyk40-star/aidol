import { afterEach, describe, expect, it } from 'vitest';
import { AidolDatabase } from '@/lib/db/database';
import type { NoteRecord } from '@/lib/db/types';
import { enqueueNoteOperation } from '@/lib/sync/outbox';
import { pullChanges, pushOutbox, resolveConflict, type SyncDeps } from '@/lib/sync/engine';
import type { PushResponse, PullResponse, RemoteNote } from '@/lib/sync/types';

const databases: AidolDatabase[] = [];

function makeDb(): AidolDatabase {
  const db = new AidolDatabase(`test-${crypto.randomUUID()}`);
  databases.push(db);
  return db;
}

afterEach(async () => {
  for (const db of databases.splice(0)) {
    db.close();
    await db.delete();
  }
});

function makeNote(overrides: Partial<NoteRecord> = {}): NoteRecord {
  const timestamp = '2026-01-01T10:00:00.000Z';
  return {
    id: crypto.randomUUID(),
    userId: null,
    title: 'Title',
    body: 'Body',
    tags: [],
    pinned: false,
    archivedAt: null,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    serverUpdatedAt: null,
    serverVersion: null,
    syncState: 'local',
    ...overrides,
  };
}

function remoteOf(note: NoteRecord, updatedAt: string, version = 2): RemoteNote {
  return {
    id: note.id,
    title: note.title,
    body: note.body,
    tags: note.tags,
    pinned: note.pinned,
    archivedAt: note.archivedAt,
    deletedAt: note.deletedAt,
    createdAt: note.createdAt,
    updatedAt,
    version,
  };
}

describe('outbox coalescing', () => {
  it('merges create and update into one create', async () => {
    const db = makeDb();
    const note = makeNote();
    await db.notes.add(note);

    await enqueueNoteOperation(db, note, 'create');
    await enqueueNoteOperation(db, { ...note, body: 'Edited', updatedAt: '2026-01-01T11:00:00.000Z' }, 'update');

    const ops = await db.outbox.toArray();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.action).toBe('create');
    expect(ops[0]?.payload['body']).toBe('Edited');
  });

  it('drops the queue when a never-synced note is deleted', async () => {
    const db = makeDb();
    const note = makeNote();
    await db.notes.add(note);

    await enqueueNoteOperation(db, note, 'create');
    await enqueueNoteOperation(db, note, 'delete');

    expect(await db.outbox.count()).toBe(0);
    expect(await db.notes.count()).toBe(0);
  });

  it('replaces an update with a delete', async () => {
    const db = makeDb();
    const note = makeNote({ serverUpdatedAt: '2026-01-01T09:00:00.000Z', serverVersion: 1 });
    await db.notes.add(note);

    await enqueueNoteOperation(db, note, 'update');
    await enqueueNoteOperation(db, note, 'delete');

    const ops = await db.outbox.toArray();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.action).toBe('delete');
  });
});

describe('pushOutbox', () => {
  it('marks a note synced when the server applies it', async () => {
    const db = makeDb();
    const note = makeNote();
    await db.notes.add(note);
    await enqueueNoteOperation(db, note, 'create');

    const push = async (request: {
      operations: { id: string; entityId: string }[];
    }): Promise<PushResponse> => ({
      results: request.operations.map((op) => ({
        id: op.id,
        status: 'applied' as const,
        serverUpdatedAt: '2026-01-01T12:00:00.000Z',
        record: remoteOf(note, '2026-01-01T12:00:00.000Z', 1),
      })),
    });

    const deps: SyncDeps = {
      db,
      deviceId: 'device-1',
      push,
      pull: async () => ({ notes: [], cursor: '2026-01-01T00:00:00.000Z', hasMore: false }),
    };

    const summary = await pushOutbox(deps);

    expect(summary.applied).toBe(1);
    expect(await db.outbox.count()).toBe(0);
    const stored = await db.notes.get(note.id);
    expect(stored?.syncState).toBe('synced');
    expect(stored?.serverVersion).toBe(1);
    expect(stored?.serverUpdatedAt).toBe('2026-01-01T12:00:00.000Z');
  });

  it('keeps the operation and backs off when the network fails', async () => {
    const db = makeDb();
    const note = makeNote();
    await db.notes.add(note);
    await enqueueNoteOperation(db, note, 'create');

    const summary = await pushOutbox({
      db,
      deviceId: 'device-1',
      push: async () => {
        throw new Error('offline');
      },
      pull: async () => ({ notes: [], cursor: '', hasMore: false }),
      random: () => 0,
      now: () => Date.parse('2026-01-01T10:00:00.000Z'),
    });

    expect(summary.failed).toBe(1);
    const op = await db.outbox.toArray();
    expect(op[0]?.status).toBe('failed');
    expect(op[0]?.attempts).toBe(1);
    expect(Date.parse(op[0]?.nextAttemptAt ?? '')).toBeGreaterThan(
      Date.parse('2026-01-01T10:00:00.000Z'),
    );
  });

  it('does not retry before nextAttemptAt', async () => {
    const db = makeDb();
    const note = makeNote();
    await db.notes.add(note);
    await enqueueNoteOperation(db, note, 'create');
    await db.outbox.toCollection().modify({
      status: 'failed',
      nextAttemptAt: '2999-01-01T00:00:00.000Z',
    });

    let called = 0;
    const summary = await pushOutbox({
      db,
      deviceId: 'device-1',
      push: async () => {
        called += 1;
        return { results: [] };
      },
      pull: async () => ({ notes: [], cursor: '', hasMore: false }),
    });

    expect(called).toBe(0);
    expect(summary.applied).toBe(0);
    expect(await db.outbox.count()).toBe(1);
  });
});

describe('conflict resolution', () => {
  it('keeps the server copy when it is newer', async () => {
    const db = makeDb();
    const note = makeNote({ updatedAt: '2026-01-01T10:00:00.000Z', body: 'local' });
    await db.notes.add(note);
    await enqueueNoteOperation(db, note, 'create');

    const serverRecord = { ...remoteOf(note, '2026-01-01T11:00:00.000Z', 2), body: 'server' };

    const summary = await pushOutbox({
      db,
      deviceId: 'device-1',
      push: async (request) => ({
        results: request.operations.map((op) => ({
          id: op.id,
          status: 'conflict' as const,
          record: serverRecord,
          serverUpdatedAt: serverRecord.updatedAt,
        })),
      }),
      pull: async () => ({ notes: [], cursor: '', hasMore: false }),
    });

    expect(summary.conflicts).toBe(1);
    const stored = await db.notes.get(note.id);
    expect(stored?.body).toBe('server');
    expect(await db.outbox.count()).toBe(0);
  });

  it('keeps local content and requeues when local is newer', async () => {
    const db = makeDb();
    const note = makeNote({ updatedAt: '2026-01-01T12:00:00.000Z', body: 'local newer' });
    await db.notes.add(note);
    await enqueueNoteOperation(db, note, 'create');

    const serverRecord = { ...remoteOf(note, '2026-01-01T11:00:00.000Z', 2), body: 'server older' };

    await pushOutbox({
      db,
      deviceId: 'device-1',
      push: async (request) => ({
        results: request.operations.map((op) => ({
          id: op.id,
          status: 'conflict' as const,
          record: serverRecord,
        })),
      }),
      pull: async () => ({ notes: [], cursor: '', hasMore: false }),
    });

    const stored = await db.notes.get(note.id);
    expect(stored?.body).toBe('local newer');
    const ops = await db.outbox.toArray();
    expect(ops[0]?.status).toBe('pending');
    expect(ops[0]?.baseServerVersion).toBe(2);
  });

  it('resolveConflict is symmetric for equal timestamps', () => {
    const note = makeNote({ updatedAt: '2026-01-01T10:00:00.000Z' });
    const result = resolveConflict(note, remoteOf(note, '2026-01-01T10:00:00.000Z'));
    expect(result.winner).toBe('server');
  });
});

describe('pullChanges', () => {
  it('adds new server notes and stores the cursor', async () => {
    const db = makeDb();
    const remote = remoteOf(makeNote(), '2026-02-01T00:00:00.000Z');

    const page: PullResponse = {
      notes: [remote],
      cursor: '2026-02-01T00:00:00.000Z',
      hasMore: false,
    };

    const summary = await pullChanges({
      db,
      deviceId: 'device-1',
      push: async () => ({ results: [] }),
      pull: async () => page,
    });

    expect(summary.pulled).toBe(1);
    expect((await db.notes.get(remote.id))?.title).toBe(remote.title);
    expect((await db.meta.get('sync:cursor'))?.value).toBe(page.cursor);
  });

  it('does not overwrite a note with a queued local edit', async () => {
    const db = makeDb();
    const note = makeNote({ body: 'local edit', updatedAt: '2026-01-01T10:00:00.000Z' });
    await db.notes.add(note);
    await enqueueNoteOperation(db, note, 'update');

    await pullChanges({
      db,
      deviceId: 'device-1',
      push: async () => ({ results: [] }),
      pull: async () => ({
        notes: [{ ...remoteOf(note, '2026-03-01T00:00:00.000Z'), body: 'server edit' }],
        cursor: '2026-03-01T00:00:00.000Z',
        hasMore: false,
      }),
    });

    expect((await db.notes.get(note.id))?.body).toBe('local edit');
  });

  it('removes a note deleted on the server', async () => {
    const db = makeDb();
    const note = makeNote({ serverUpdatedAt: '2026-01-01T10:00:00.000Z' });
    await db.notes.add(note);

    await pullChanges({
      db,
      deviceId: 'device-1',
      push: async () => ({ results: [] }),
      pull: async () => ({
        notes: [
          { ...remoteOf(note, '2026-03-01T00:00:00.000Z'), deletedAt: '2026-03-01T00:00:00.000Z' },
        ],
        cursor: '2026-03-01T00:00:00.000Z',
        hasMore: false,
      }),
    });

    expect(await db.notes.get(note.id)).toBeUndefined();
  });
});

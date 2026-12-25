import { afterEach, describe, expect, it } from 'vitest';
import { AidolDatabase, getDatabase } from '@/lib/db/database';
import type { PracticeRecord, ProgressRecord } from '@/lib/db/types';
import {
  createProgress,
  deletePractice,
  deleteProgress,
  logPractice,
  updateProgress,
} from '@/features/progress/progress-service';
import { pullChanges, pushOutbox, type SyncDeps } from '@/lib/sync/engine';
import { dueOperations, enqueuePracticeOperation, enqueueProgressOperation } from '@/lib/sync/outbox';
import type { PullResponse, PushResponse, RemotePractice, RemoteProgress } from '@/lib/sync/types';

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

function remoteProgress(record: ProgressRecord, updatedAt: string, version = 1): RemoteProgress {
  return {
    id: record.id,
    skill: record.skill,
    title: record.title,
    completedUnits: record.completedUnits,
    totalUnits: record.totalUnits,
    percent: record.percent,
    lastStudiedAt: record.lastStudiedAt,
    deletedAt: record.deletedAt,
    createdAt: record.createdAt,
    updatedAt,
    version,
  };
}

function remotePractice(record: PracticeRecord, updatedAt: string, version = 1): RemotePractice {
  return {
    id: record.id,
    kind: record.kind,
    title: record.title,
    durationMinutes: record.durationMinutes,
    score: record.score,
    notes: record.notes,
    performedAt: record.performedAt,
    deletedAt: record.deletedAt,
    createdAt: record.createdAt,
    updatedAt,
    version,
  };
}

describe('progress service', () => {
  afterEach(async () => {
    const db = getDatabase();
    await db.delete();
    await db.open();
  });

  it('computes the percent and coalesces edits into one queued operation', async () => {
    const db = getDatabase();
    const created = await createProgress({
      userId: null,
      skill: 'grammar',
      title: 'Past tense',
      totalUnits: 4,
    });

    await updateProgress(created.id, { completedUnits: 2 });
    await updateProgress(created.id, { completedUnits: 99 });

    const updated = await db.progress.get(created.id);
    expect(updated).toBeDefined();
    expect(updated?.completedUnits).toBe(updated?.totalUnits);
    expect(updated?.percent).toBe(100);

    const ops = await db.outbox.toArray();
    expect(ops).toHaveLength(1);
    expect(ops[0]?.action).toBe('create');
    expect(ops[0]?.payload['completedUnits']).toBe(created.totalUnits);
  });

  it('clamps practice values to the server schema limits', async () => {
    const created = await logPractice({
      userId: null,
      kind: 'reading',
      title: 'x'.repeat(300),
      durationMinutes: 5000,
      score: 150,
      notes: 'y'.repeat(6000),
    });

    expect(created.title).toHaveLength(200);
    expect(created.durationMinutes).toBe(1440);
    expect(created.score).toBe(100);
    expect(created.notes).toHaveLength(5000);
  });

  it('drops the queue when an unsynced entry is deleted', async () => {
    const db = getDatabase();
    const created = await logPractice({
      userId: null,
      kind: 'study',
      title: 'Draft',
      durationMinutes: 10,
      score: null,
      notes: '',
    });
    const progress = await createProgress({
      userId: null,
      skill: 'overall',
      title: 'Draft progress',
      totalUnits: 3,
    });
    expect(await db.outbox.count()).toBe(2);

    await deletePractice(created.id);
    await deleteProgress(progress.id);
    expect(await db.outbox.count()).toBe(0);
    expect(await db.practice.count()).toBe(0);
    expect(await db.progress.count()).toBe(0);
  });
});

describe('progress and practice sync', () => {
  it('pushes progress and practice operations and stores server metadata', async () => {
    const db = makeDb();
    const timestamp = '2026-03-01T10:00:00.000Z';
    const progress: ProgressRecord = {
      id: crypto.randomUUID(),
      userId: null,
      skill: 'vocabulary',
      title: 'Unit 1',
      completedUnits: 3,
      totalUnits: 5,
      percent: 60,
      lastStudiedAt: timestamp,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      serverUpdatedAt: null,
      serverVersion: null,
      syncState: 'local',
    };
    const practice: PracticeRecord = {
      id: crypto.randomUUID(),
      userId: null,
      kind: 'writing',
      title: 'Essay',
      durationMinutes: 25,
      score: 88,
      notes: 'Good structure',
      performedAt: timestamp,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      serverUpdatedAt: null,
      serverVersion: null,
      syncState: 'local',
    };
    await db.progress.add(progress);
    await db.practice.add(practice);
    await enqueueProgressOperation(db, progress, 'create');
    await enqueuePracticeOperation(db, practice, 'create');

    const push = async (request: { operations: { id: string; entity: string }[] }): Promise<PushResponse> => ({
      results: request.operations.map((op) =>
        op.entity === 'progress'
          ? {
              id: op.id,
              status: 'applied' as const,
              serverUpdatedAt: '2026-03-01T12:00:00.000Z',
              record: remoteProgress(progress, '2026-03-01T12:00:00.000Z', 1),
            }
          : {
              id: op.id,
              status: 'applied' as const,
              serverUpdatedAt: '2026-03-01T12:00:00.000Z',
              record: remotePractice(practice, '2026-03-01T12:00:00.000Z', 1),
            },
      ),
    });

    const deps: SyncDeps = {
      db,
      deviceId: 'device-1',
      push,
      pull: async () => ({ cursor: '', hasMore: false }),
    };

    const summary = await pushOutbox(deps);
    expect(summary.applied).toBe(2);
    expect(await db.outbox.count()).toBe(0);
    expect((await db.progress.get(progress.id))?.syncState).toBe('synced');
    expect((await db.progress.get(progress.id))?.serverVersion).toBe(1);
    expect((await db.practice.get(practice.id))?.syncState).toBe('synced');
    expect((await db.practice.get(practice.id))?.score).toBe(88);
  });

  it('pulls progress and practice records without overwriting queued local edits', async () => {
    const db = makeDb();
    const timestamp = '2026-03-01T10:00:00.000Z';
    const remoteP = remoteProgress(
      {
        id: crypto.randomUUID(),
        userId: null,
        skill: 'reading',
        title: 'Chapter 1',
        completedUnits: 1,
        totalUnits: 3,
        percent: 33,
        lastStudiedAt: null,
        deletedAt: null,
        createdAt: timestamp,
        updatedAt: timestamp,
        serverUpdatedAt: null,
        serverVersion: null,
        syncState: 'local',
      },
      '2026-03-02T00:00:00.000Z',
      2,
    );
    const localP: ProgressRecord = {
      ...remoteP,
      userId: null,
      completedUnits: 2,
      percent: 67,
      updatedAt: '2026-03-02T01:00:00.000Z',
      serverUpdatedAt: remoteP.updatedAt,
      serverVersion: remoteP.version,
      syncState: 'pending',
    };
    await db.progress.add(localP);
    await enqueueProgressOperation(db, localP, 'update');

    const page: PullResponse = {
      progress: [remoteP],
      practice: [
        remotePractice(
          {
            id: crypto.randomUUID(),
            userId: null,
            kind: 'listening',
            title: 'Dialogue',
            durationMinutes: 12,
            score: null,
            notes: '',
            performedAt: timestamp,
            deletedAt: null,
            createdAt: timestamp,
            updatedAt: timestamp,
            serverUpdatedAt: null,
            serverVersion: null,
            syncState: 'local',
          },
          '2026-03-02T00:00:00.000Z',
          1,
        ),
      ],
      cursor: '2026-03-02T00:00:00.000Z',
      hasMore: false,
    };

    const summary = await pullChanges({
      db,
      deviceId: 'device-1',
      push: async () => ({ results: [] }),
      pull: async () => page,
    });

    expect(summary.pulled).toBe(2);
    expect((await db.progress.get(localP.id))?.completedUnits).toBe(2);
    const pulledPractice = page.practice ?? [];
    expect((await db.practice.get(pulledPractice[0]?.id ?? ''))?.title).toBe('Dialogue');
  });

  it('sends due operations oldest first', async () => {
    const db = makeDb();
    const timestamp = '2026-03-01T10:00:00.000Z';
    const makeProgress = (title: string): ProgressRecord => ({
      id: crypto.randomUUID(),
      userId: null,
      skill: 'overall',
      title,
      completedUnits: 0,
      totalUnits: 1,
      percent: 0,
      lastStudiedAt: null,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      serverUpdatedAt: null,
      serverVersion: null,
      syncState: 'local',
    });
    const first = makeProgress('First');
    const second = makeProgress('Second');
    await db.progress.bulkAdd([first, second]);
    const firstOp = await enqueueProgressOperation(db, first, 'create');
    const secondOp = await enqueueProgressOperation(db, second, 'create');
    // Give the operations distinct creation timestamps regardless of clock resolution.
    await db.outbox.update(firstOp.id, { createdAt: '2026-03-01T10:00:00.000Z' });
    await db.outbox.update(secondOp.id, { createdAt: '2026-03-01T11:00:00.000Z' });

    const due = await dueOperations(db, 10);
    expect(due.map((op) => op.entityId)).toEqual([first.id, second.id]);
  });
});

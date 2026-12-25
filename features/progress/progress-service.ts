'use client';

import { getDatabase } from '@/lib/db/database';
import type { PracticeRecord, ProgressRecord } from '@/lib/db/types';
import { enqueuePracticeOperation, enqueueProgressOperation } from '@/lib/sync/outbox';

function nowIso(): string {
  return new Date().toISOString();
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

// ---------------------------------------------------------------------------
// Progress
// ---------------------------------------------------------------------------

export async function listProgress(): Promise<ProgressRecord[]> {
  const db = getDatabase();
  const rows = await db.progress.toArray();
  return rows
    .filter((row) => row.deletedAt === null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function createProgress(input: {
  userId: string | null;
  skill: string;
  title: string;
  totalUnits: number;
}): Promise<ProgressRecord> {
  const db = getDatabase();
  const timestamp = nowIso();
  const record: ProgressRecord = {
    id: crypto.randomUUID(),
    userId: input.userId,
    skill: input.skill,
    title: input.title.trim().slice(0, 200) || 'Untitled progress',
    completedUnits: 0,
    totalUnits: clampInt(input.totalUnits, 1, 1_000_000),
    percent: 0,
    lastStudiedAt: timestamp,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    serverUpdatedAt: null,
    serverVersion: null,
    syncState: 'local',
  };
  await db.progress.add(record);
  await enqueueProgressOperation(db, record, 'create');
  return record;
}

export async function updateProgress(
  id: string,
  patch: Partial<Pick<ProgressRecord, 'completedUnits' | 'totalUnits' | 'title' | 'skill'>>,
): Promise<void> {
  const db = getDatabase();
  const existing = await db.progress.get(id);
  if (!existing || existing.deletedAt) return;

  const timestamp = nowIso();
  const totalUnits = clampInt(patch.totalUnits ?? existing.totalUnits, 1, 1_000_000);
  const completedUnits = clampInt(patch.completedUnits ?? existing.completedUnits, 0, totalUnits);
  const percent = Math.round((completedUnits / totalUnits) * 100);

  const updated: ProgressRecord = {
    ...existing,
    skill: patch.skill ?? existing.skill,
    title: patch.title?.trim().slice(0, 200) || existing.title,
    completedUnits,
    totalUnits,
    percent,
    lastStudiedAt: timestamp,
    updatedAt: timestamp,
    syncState: existing.serverUpdatedAt ? 'pending' : 'local',
  };

  await db.progress.put(updated);
  await enqueueProgressOperation(db, updated, existing.serverUpdatedAt ? 'update' : 'create');
}

export async function deleteProgress(id: string): Promise<void> {
  const db = getDatabase();
  const existing = await db.progress.get(id);
  if (!existing) return;

  const updated: ProgressRecord = {
    ...existing,
    deletedAt: nowIso(),
    updatedAt: nowIso(),
  };
  await db.progress.put(updated);
  await enqueueProgressOperation(db, updated, 'delete');
  await db.progress.delete(id);
}

// ---------------------------------------------------------------------------
// Practice
// ---------------------------------------------------------------------------

export async function listPractice(): Promise<PracticeRecord[]> {
  const db = getDatabase();
  const rows = await db.practice.toArray();
  return rows
    .filter((row) => row.deletedAt === null)
    .sort((a, b) => b.performedAt.localeCompare(a.performedAt));
}

export async function logPractice(input: {
  userId: string | null;
  kind: string;
  title: string;
  durationMinutes: number | null;
  score: number | null;
  notes: string;
}): Promise<PracticeRecord> {
  const db = getDatabase();
  const timestamp = nowIso();
  const record: PracticeRecord = {
    id: crypto.randomUUID(),
    userId: input.userId,
    kind: input.kind,
    title: input.title.trim().slice(0, 200) || 'Practice session',
    durationMinutes:
      input.durationMinutes === null ? null : clampInt(input.durationMinutes, 0, 1440),
    score: input.score === null || !Number.isFinite(input.score)
      ? null
      : Math.min(100, Math.max(0, input.score)),
    notes: input.notes.trim().slice(0, 5000),
    performedAt: timestamp,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    serverUpdatedAt: null,
    serverVersion: null,
    syncState: 'local',
  };
  await db.practice.add(record);
  await enqueuePracticeOperation(db, record, 'create');
  return record;
}

export async function deletePractice(id: string): Promise<void> {
  const db = getDatabase();
  const existing = await db.practice.get(id);
  if (!existing) return;

  const updated: PracticeRecord = {
    ...existing,
    deletedAt: nowIso(),
    updatedAt: nowIso(),
  };
  await db.practice.put(updated);
  await enqueuePracticeOperation(db, updated, 'delete');
  await db.practice.delete(id);
}

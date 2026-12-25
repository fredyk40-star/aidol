'use client';

import { getDatabase } from '@/lib/db/database';
import {
  activeRows,
  clamp,
  createStudyRecord,
  deleteStudyRecord,
  nowIso,
  updateStudyRecord,
} from '@/lib/study/entity-store';

export const LESSON_KINDS = ['grammar', 'vocabulary', 'reading', 'writing', 'listening', 'speaking', 'exam'] as const;

export interface CreateLessonInput {
  title: string;
  summary?: string;
  content: string;
  kind?: string;
  level?: string | null;
  estimatedMinutes?: number | null;
  position?: number;
  topicId?: string | null;
}

export async function listLessons(options?: { kind?: string }) {
  const db = getDatabase();
  const rows = await activeRows(db.lessons);
  return rows
    .filter((row) => !options?.kind || row.kind === options.kind)
    .sort((a, b) => a.position - b.position || a.title.localeCompare(b.title));
}

export async function createLesson(input: CreateLessonInput) {
  const title = input.title.trim().slice(0, 200);
  const content = input.content.trim().slice(0, 100_000);
  if (!title || !content) throw new Error('Enter a title and lesson content.');

  return createStudyRecord('lesson', getDatabase().lessons, {
    title,
    summary: input.summary?.trim().slice(0, 2000) || null,
    content,
    kind: input.kind ?? 'grammar',
    level: input.level ?? null,
    estimatedMinutes:
      input.estimatedMinutes === undefined || input.estimatedMinutes === null
        ? null
        : clamp(input.estimatedMinutes, 1, 480),
    position: clamp(input.position ?? 0, 0, 100_000),
    topicId: input.topicId ?? null,
  });
}

export async function deleteLesson(id: string) {
  const db = getDatabase();
  const progress = (await activeRows(db.lessonProgress)).filter((row) => row.lessonId === id);
  for (const row of progress) {
    await deleteStudyRecord('lessonProgress', db.lessonProgress, row.id);
  }
  await deleteStudyRecord('lesson', db.lessons, id);
}

export async function listLessonProgress() {
  return activeRows(getDatabase().lessonProgress);
}

/** Creates or updates progress for a lesson. */
export async function saveLessonProgress(
  lessonId: string,
  patch: {
    status?: 'not_started' | 'in_progress' | 'completed';
    percentComplete?: number;
    lastPosition?: number;
    completedAt?: string | null;
  },
) {
  const db = getDatabase();
  const existing = (await activeRows(db.lessonProgress)).find((row) => row.lessonId === lessonId);
  const percentComplete = clamp(patch.percentComplete ?? existing?.percentComplete ?? 0, 0, 100);
  const status =
    patch.status ?? (percentComplete >= 100 ? 'completed' : percentComplete > 0 ? 'in_progress' : 'not_started');
  const completedAt =
    status === 'completed'
      ? patch.completedAt ?? existing?.completedAt ?? nowIso()
      : null;

  if (existing) {
    return updateStudyRecord('lessonProgress', db.lessonProgress, existing.id, {
      status,
      percentComplete,
      lastPosition: clamp(patch.lastPosition ?? existing.lastPosition, 0, 1_000_000),
      completedAt,
    });
  }

  return createStudyRecord('lessonProgress', db.lessonProgress, {
    lessonId,
    status,
    percentComplete,
    lastPosition: clamp(patch.lastPosition ?? 0, 0, 1_000_000),
    completedAt,
  });
}

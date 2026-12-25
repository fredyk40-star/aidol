'use client';

import { getDatabase } from '@/lib/db/database';
import type { AssessmentAttemptRecord, AssessmentQuestion, AssessmentSetRecord } from '@/lib/db/types';
export type { AssessmentQuestion };

function nowIso() {
  return new Date().toISOString();
}

export async function listAssessmentSets() {
  const db = getDatabase();
  return (await db.assessmentSets.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export async function createAssessmentSet(input: {
  title: string;
  description?: string | null;
  level?: string | null;
  timeLimitMinutes?: number | null;
  questions: AssessmentQuestion[];
}) {
  const db = getDatabase();
  const record: AssessmentSetRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim().slice(0, 200) || 'Untitled assessment',
    description: input.description?.trim().slice(0, 2000) || null,
    level: input.level ?? null,
    timeLimitMinutes: input.timeLimitMinutes ?? null,
    questions: input.questions,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    deletedAt: null,
  };
  await db.assessmentSets.add(record);
  return record;
}

export async function deleteAssessmentSet(id: string) {
  const db = getDatabase();
  await db.assessmentSets.delete(id);
  const attempts = await db.assessmentAttempts.where('setId').equals(id).toArray();
  await db.assessmentAttempts.bulkDelete(attempts.map((item) => item.id));
}

export async function listAttempts(setId?: string) {
  const db = getDatabase();
  const rows = await db.assessmentAttempts.toArray();
  return rows
    .filter((row) => !setId || row.setId === setId)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

export async function startAttempt(setId: string) {
  const db = getDatabase();
  const record: AssessmentAttemptRecord = {
    id: crypto.randomUUID(),
    setId,
    status: 'in_progress',
    answers: {},
    score: null,
    correctCount: 0,
    totalCount: 0,
    startedAt: nowIso(),
    submittedAt: null,
    timeSpentSeconds: 0,
  };
  await db.assessmentAttempts.add(record);
  return record;
}

export async function saveAnswer(attemptId: string, questionId: string, answer: string) {
  const db = getDatabase();
  const existing = await db.assessmentAttempts.get(attemptId);
  if (!existing || existing.status !== 'in_progress') return null;
  const updated: AssessmentAttemptRecord = {
    ...existing,
    answers: { ...existing.answers, [questionId]: answer },
  };
  await db.assessmentAttempts.put(updated);
  return updated;
}

function normalize(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function submitAttempt(attemptId: string) {
  const db = getDatabase();
  const attempt = await db.assessmentAttempts.get(attemptId);
  if (!attempt || attempt.status !== 'in_progress') return null;
  const set = await db.assessmentSets.get(attempt.setId);
  if (!set) return null;

  let correctCount = 0;
  const totalCount = set.questions.length;
  for (const question of set.questions) {
    const answer = attempt.answers[question.id] ?? '';
    if (question.type === 'writing') continue;
    if (question.correctAnswer !== null && normalize(answer) === normalize(question.correctAnswer)) {
      correctCount += 1;
    }
  }
  const score = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const updated: AssessmentAttemptRecord = {
    ...attempt,
    status: 'submitted',
    score,
    correctCount,
    totalCount,
    submittedAt: nowIso(),
    timeSpentSeconds: Math.round((Date.now() - Date.parse(attempt.startedAt)) / 1000),
  };
  await db.assessmentAttempts.put(updated);
  return { attempt: updated, set };
}

export async function performanceReport() {
  const db = getDatabase();
  const attempts = await db.assessmentAttempts.filter((row) => row.status === 'submitted').toArray();
  const sets = await db.assessmentSets.toArray();
  const bySet = sets.map((set) => {
    const setAttempts = attempts.filter((item) => item.setId === set.id);
    const best = setAttempts.reduce<number | null>((current, item) => {
      if (item.score === null) return current;
      if (current === null || item.score > current) return item.score;
      return current;
    }, null);
    const average =
      setAttempts.length > 0
        ? Math.round(setAttempts.reduce((sum, item) => sum + (item.score ?? 0), 0) / setAttempts.length)
        : null;
    return { set, attempts: setAttempts.length, best, average };
  });
  const overallAverage =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, item) => sum + (item.score ?? 0), 0) / attempts.length)
      : null;
  return { attempts: attempts.length, overallAverage, bySet };
}
'use client';

import { getDatabase } from '@/lib/db/database';
import type { ReadingAnswer, ReadingQuestion } from '@/lib/db/types';
import { clamp, createStudyRecord, activeRows, deleteStudyRecord } from '@/lib/study/entity-store';

export interface CreatePassageInput {
  title: string;
  body: string;
  level?: string | null;
  questions?: ReadingQuestion[];
}

function wordCountOf(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export async function listPassages() {
  const db = getDatabase();
  return (await activeRows(db.readingPassages)).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export async function createPassage(input: CreatePassageInput) {
  const title = input.title.trim().slice(0, 200);
  const body = input.body.trim().slice(0, 100_000);
  if (!title || !body) throw new Error('Enter a title and passage text.');

  const wordCount = wordCountOf(body);
  return createStudyRecord('readingPassage', getDatabase().readingPassages, {
    title,
    body,
    level: input.level ?? null,
    wordCount,
    estimatedMinutes: clamp(Math.max(1, Math.round(wordCount / 180)), 1, 480),
    questions: (input.questions ?? []).slice(0, 50),
  });
}

export async function deletePassage(id: string) {
  await deleteStudyRecord('readingPassage', getDatabase().readingPassages, id);
}

export async function listReadingResults(passageId?: string) {
  const rows = await activeRows(getDatabase().readingResults);
  return rows
    .filter((row) => !passageId || row.passageId === passageId)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

/** Grades a passage quiz locally and stores the result for offline review. */
export async function submitReadingResult(
  passageId: string,
  selections: Record<string, number>,
) {
  const db = getDatabase();
  const passage = await db.readingPassages.get(passageId);
  if (!passage || passage.deletedAt) throw new Error('This passage is no longer available.');
  if (passage.questions.length === 0) throw new Error('This passage has no questions.');

  const answers: ReadingAnswer[] = passage.questions.map((question) => {
    const selectedIndex = selections[question.id] ?? null;
    return {
      questionId: question.id,
      selectedIndex,
      correct: selectedIndex === question.correctIndex,
    };
  });
  const correctCount = answers.filter((answer) => answer.correct).length;
  const totalCount = answers.length;
  const score = Math.round((correctCount / totalCount) * 100);

  return createStudyRecord('readingResult', db.readingResults, {
    passageId,
    score,
    correctCount,
    totalCount,
    answers,
    completedAt: new Date().toISOString(),
  });
}

'use client';

import { getDatabase } from '@/lib/db/database';
import type { WritingFeedbackRecord, WritingSubmissionRecord } from '@/lib/db/types';
import { activeRows, baseFields, clamp } from '@/lib/study/entity-store';

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export async function listWritingSubmissions() {
  const db = getDatabase();
  return (await activeRows(db.writingSubmissions)).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export async function listWritingFeedback(submissionId?: string) {
  const db = getDatabase();
  const rows = await activeRows(db.writingFeedback);
  return rows
    .filter((row) => !submissionId || row.submissionId === submissionId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function createWritingSubmission(input: {
  title?: string;
  prompt?: string | null;
  body: string;
  kind?: string;
}) {
  const db = getDatabase();
  const title = (input.title ?? 'Untitled writing').trim().slice(0, 200) || 'Untitled writing';
  const body = input.body.trim().slice(0, 100_000);
  const record: WritingSubmissionRecord = {
    ...baseFields(),
    title,
    prompt: input.prompt?.trim().slice(0, 2000) || null,
    body,
    kind: input.kind ?? 'essay',
    wordCount: wordCount(body),
    status: 'draft',
  };
  await db.writingSubmissions.add(record);
  return record;
}

export async function updateWritingSubmission(id: string, patch: Partial<Pick<WritingSubmissionRecord, 'title' | 'prompt' | 'body' | 'kind' | 'status'>>) {
  const db = getDatabase();
  const existing = await db.writingSubmissions.get(id);
  if (!existing || existing.deletedAt) return null;
  const body = patch.body !== undefined ? patch.body.trim().slice(0, 100_000) : existing.body;
  const updated: WritingSubmissionRecord = {
    ...existing,
    ...patch,
    body,
    title: patch.title !== undefined ? patch.title.trim().slice(0, 200) || existing.title : existing.title,
    wordCount: wordCount(body),
    updatedAt: new Date().toISOString(),
  };
  await db.writingSubmissions.put(updated);
  return updated;
}

export async function deleteWritingSubmission(id: string) {
  const db = getDatabase();
  const existing = await db.writingSubmissions.get(id);
  if (!existing) return;
  await db.writingSubmissions.delete(id);
  const feedback = await db.writingFeedback.where('submissionId').equals(id).toArray();
  await db.writingFeedback.bulkDelete(feedback.map((item) => item.id));
}

export async function saveWritingFeedback(input: {
  submissionId: string;
  provider: string | null;
  model: string | null;
  summary: string | null;
  corrections: { original: string; suggestion: string; explanation: string }[];
  score: number | null;
}) {
  const db = getDatabase();
  const record: WritingFeedbackRecord = {
    ...baseFields(),
    submissionId: input.submissionId,
    provider: input.provider,
    model: input.model,
    summary: input.summary,
    corrections: input.corrections,
    score: input.score === null ? null : clamp(input.score, 0, 100),
  };
  await db.writingFeedback.add(record);
  await db.writingSubmissions.update(input.submissionId, { status: 'reviewed' });
  return record;
}
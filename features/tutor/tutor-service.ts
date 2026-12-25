'use client';

import { getDatabase } from '@/lib/db/database';
import type { TutorConversationRecord, TutorMessageRecord } from '@/lib/db/types';

export const TUTOR_MODES = [
  'simple',
  'lecturer',
  'exam',
  'practical',
  'quiz',
  'revision',
  'socratic',
] as const;

export type TutorMode = (typeof TUTOR_MODES)[number];

export function modeSystemPrompt(mode: TutorMode, documentText?: string | null): string {
  const base =
    'You are an English tutor. Teach clearly, correct errors gently, and ask follow-up questions. ' +
    'Distinguish verified facts from your own suggestions. Do not only give final answers; guide the learner.';
  const modeText: Record<TutorMode, string> = {
    simple: 'Use simple words and short sentences. Explain one idea at a time.',
    lecturer: 'Use an academic tone with structured explanations and precise terms.',
    exam: 'Focus on exam skills, common mistakes and scoring tips.',
    practical: 'Use real-life examples and everyday situations.',
    quiz: 'Ask questions and wait for the learner answer before revealing the answer.',
    revision: 'Summarise key points and create a short revision checklist.',
    socratic: 'Ask guiding questions. Do not give the answer directly.',
  };
  const document = documentText?.trim()
    ? `\n\nUse this document as the learning source:\n${documentText.trim().slice(0, 12000)}`
    : '';
  return `${base} ${modeText[mode]}${document}`;
}

export async function listConversations() {
  const db = getDatabase();
  return (await db.tutorConversations.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export async function createConversation(input: {
  title?: string;
  mode?: TutorMode;
  documentTitle?: string | null;
  documentText?: string | null;
}) {
  const db = getDatabase();
  const now = new Date().toISOString();
  const record: TutorConversationRecord = {
    id: crypto.randomUUID(),
    title: (input.title ?? 'New conversation').trim().slice(0, 200) || 'New conversation',
    mode: input.mode ?? 'simple',
    documentTitle: input.documentTitle?.trim().slice(0, 200) || null,
    documentText: input.documentText?.trim().slice(0, 50000) || null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.tutorConversations.add(record);
  return record;
}

export async function deleteConversation(id: string) {
  const db = getDatabase();
  await db.tutorConversations.delete(id);
  const messages = await db.tutorMessages.where('conversationId').equals(id).toArray();
  await db.tutorMessages.bulkDelete(messages.map((item) => item.id));
}

export async function listMessages(conversationId: string) {
  const db = getDatabase();
  return db.tutorMessages
    .where('conversationId')
    .equals(conversationId)
    .sortBy('createdAt');
}

export async function addMessage(input: {
  conversationId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  provider?: string | null;
  model?: string | null;
}) {
  const db = getDatabase();
  const record: TutorMessageRecord = {
    id: crypto.randomUUID(),
    conversationId: input.conversationId,
    role: input.role,
    content: input.content.trim().slice(0, 100_000),
    provider: input.provider ?? null,
    model: input.model ?? null,
    createdAt: new Date().toISOString(),
  };
  await db.tutorMessages.add(record);
  await db.tutorConversations.update(input.conversationId, { updatedAt: new Date().toISOString() });
  return record;
}
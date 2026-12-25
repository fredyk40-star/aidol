'use client';

import { getDatabase } from '@/lib/db/database';
import type {
  BookmarkRecord,
  DocumentRecord,
  LearningGoalRecord,
  ReminderRecord,
  StudyPlanRecord,
} from '@/lib/db/types';

function nowIso() {
  return new Date().toISOString();
}

const APPROVED_MIME = new Set([
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/pdf',
]);

export function isApprovedDocument(file: File) {
  return APPROVED_MIME.has(file.type) || file.name.toLowerCase().endsWith('.md') || file.name.toLowerCase().endsWith('.txt');
}

export async function listDocuments() {
  const db = getDatabase();
  return (await db.documents.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  );
}

export async function searchDocuments(query: string) {
  const q = query.trim().toLowerCase();
  const documents = await listDocuments();
  if (!q) return documents;
  return documents.filter((doc) =>
    [doc.title, doc.kind, doc.tags.join(' '), doc.text ?? ''].join(' ').toLowerCase().includes(q),
  );
}

export async function addDocument(file: File) {
  if (!isApprovedDocument(file)) throw new Error('This file type is not approved.');
  const db = getDatabase();
  const textTypes = new Set(['text/plain', 'text/markdown', 'text/csv', 'application/json']);
  let text: string | null = null;
  if (textTypes.has(file.type) || file.name.endsWith('.md') || file.name.endsWith('.txt') || file.name.endsWith('.csv') || file.name.endsWith('.json')) {
    text = await new Response(file).text();
  }
  const record: DocumentRecord = {
    id: crypto.randomUUID(),
    title: file.name,
    kind: file.type || 'file',
    mimeType: file.type || 'application/octet-stream',
    size: file.size,
    tags: [],
    text,
    blob: file,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    deletedAt: null,
  };
  await db.documents.add(record);
  return record;
}

export async function deleteDocument(id: string) {
  const db = getDatabase();
  await db.documents.delete(id);
}

export async function getDocumentBlobUrl(id: string) {
  const db = getDatabase();
  const document = await db.documents.get(id);
  if (!document?.blob) return null;
  return URL.createObjectURL(document.blob);
}

export async function updateDocumentTags(id: string, tags: string[]) {
  const db = getDatabase();
  await db.documents.update(id, { tags, updatedAt: nowIso() });
}

// Bookmarks
export async function listBookmarks() {
  const db = getDatabase();
  return (await db.bookmarks.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export async function addBookmark(input: { title: string; href: string; note?: string | null }) {
  const db = getDatabase();
  const record: BookmarkRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim().slice(0, 200) || 'Bookmark',
    href: input.href.trim().slice(0, 2000),
    note: input.note?.trim().slice(0, 2000) || null,
    createdAt: nowIso(),
    deletedAt: null,
  };
  await db.bookmarks.add(record);
  return record;
}

export async function deleteBookmark(id: string) {
  const db = getDatabase();
  await db.bookmarks.delete(id);
}

// Study plans
export async function listStudyPlans() {
  const db = getDatabase();
  return (await db.studyPlans.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    a.scheduledFor.localeCompare(b.scheduledFor),
  );
}

export async function addStudyPlan(input: {
  title: string;
  description?: string | null;
  scheduledFor: string;
  durationMinutes?: number | null;
}) {
  const db = getDatabase();
  const record: StudyPlanRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim().slice(0, 200) || 'Study session',
    description: input.description?.trim().slice(0, 2000) || null,
    scheduledFor: input.scheduledFor,
    durationMinutes: input.durationMinutes ?? null,
    completed: false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    deletedAt: null,
  };
  await db.studyPlans.add(record);
  return record;
}

export async function toggleStudyPlan(id: string, completed: boolean) {
  const db = getDatabase();
  await db.studyPlans.update(id, { completed, updatedAt: nowIso() });
}

export async function deleteStudyPlan(id: string) {
  const db = getDatabase();
  await db.studyPlans.delete(id);
}

// Learning goals
export async function listLearningGoals() {
  const db = getDatabase();
  return (await db.learningGoals.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
}

export async function addLearningGoal(input: {
  title: string;
  target?: string | null;
  dueDate?: string | null;
}) {
  const db = getDatabase();
  const record: LearningGoalRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim().slice(0, 200) || 'Learning goal',
    target: input.target?.trim().slice(0, 2000) || null,
    progress: 0,
    dueDate: input.dueDate ?? null,
    completed: false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    deletedAt: null,
  };
  await db.learningGoals.add(record);
  return record;
}

export async function updateLearningGoalProgress(id: string, progress: number) {
  const db = getDatabase();
  const completed = progress >= 100;
  await db.learningGoals.update(id, { progress: Math.max(0, Math.min(100, progress)), completed, updatedAt: nowIso() });
}

export async function deleteLearningGoal(id: string) {
  const db = getDatabase();
  await db.learningGoals.delete(id);
}

// Reminders
export async function listReminders() {
  const db = getDatabase();
  return (await db.reminders.filter((row) => row.deletedAt === null).toArray()).sort((a, b) =>
    a.dueAt.localeCompare(b.dueAt),
  );
}

export async function addReminder(input: { title: string; message?: string | null; dueAt: string }) {
  const db = getDatabase();
  const record: ReminderRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim().slice(0, 200) || 'Reminder',
    message: input.message?.trim().slice(0, 2000) || null,
    dueAt: input.dueAt,
    done: false,
    createdAt: nowIso(),
    deletedAt: null,
  };
  await db.reminders.add(record);
  return record;
}

export async function toggleReminder(id: string, done: boolean) {
  const db = getDatabase();
  await db.reminders.update(id, { done });
}

export async function deleteReminder(id: string) {
  const db = getDatabase();
  await db.reminders.delete(id);
}
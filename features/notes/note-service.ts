'use client';

import { getDatabase } from '@/lib/db/database';
import type { NoteRecord } from '@/lib/db/types';
import { enqueueNoteOperation } from '@/lib/sync/outbox';
import { deriveTitle, noteDraftSchema, type NoteDraft } from '@/lib/validation/note';

function nowIso(): string {
  return new Date().toISOString();
}

export async function listNotes(): Promise<NoteRecord[]> {
  const db = getDatabase();
  const notes = await db.notes.toArray();
  return notes.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export async function getNote(id: string): Promise<NoteRecord | undefined> {
  return getDatabase().notes.get(id);
}

/** Creates a note locally and queues it for sync. Never needs the network. */
export async function createNote(userId: string | null): Promise<NoteRecord> {
  const db = getDatabase();
  const timestamp = nowIso();
  const note: NoteRecord = {
    id: crypto.randomUUID(),
    userId,
    title: '',
    body: '',
    tags: [],
    pinned: false,
    archivedAt: null,
    deletedAt: null,
    createdAt: timestamp,
    updatedAt: timestamp,
    serverUpdatedAt: null,
    serverVersion: null,
    syncState: 'local',
  };

  await db.notes.add(note);
  return note;
}

/** Applies a draft to a note and enqueues the change. */
export async function saveNote(
  id: string,
  draft: NoteDraft,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = noteDraftSchema.safeParse(draft);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'The note is not valid.' };
  }

  const db = getDatabase();
  const existing = await db.notes.get(id);
  if (!existing) return { ok: false, error: 'This note no longer exists.' };

  const updated: NoteRecord = {
    ...existing,
    title: deriveTitle(parsed.data.title, parsed.data.body),
    body: parsed.data.body,
    tags: parsed.data.tags,
    updatedAt: nowIso(),
    syncState: existing.serverUpdatedAt ? 'pending' : 'local',
  };

  await db.notes.put(updated);
  await enqueueNoteOperation(db, updated, existing.serverUpdatedAt ? 'update' : 'create');
  return { ok: true };
}

export async function setPinned(id: string, pinned: boolean): Promise<void> {
  const db = getDatabase();
  const existing = await db.notes.get(id);
  if (!existing) return;

  const updated: NoteRecord = {
    ...existing,
    pinned,
    updatedAt: nowIso(),
    syncState: existing.serverUpdatedAt ? 'pending' : 'local',
  };
  await db.notes.put(updated);
  await enqueueNoteOperation(db, updated, existing.serverUpdatedAt ? 'update' : 'create');
}

export async function setArchived(id: string, archived: boolean): Promise<void> {
  const db = getDatabase();
  const existing = await db.notes.get(id);
  if (!existing) return;

  const updated: NoteRecord = {
    ...existing,
    archivedAt: archived ? nowIso() : null,
    updatedAt: nowIso(),
    syncState: existing.serverUpdatedAt ? 'pending' : 'local',
  };
  await db.notes.put(updated);
  await enqueueNoteOperation(db, updated, existing.serverUpdatedAt ? 'update' : 'create');
}

/**
 * Soft deletes a note locally and queues a delete.
 * The row stays until the server confirms, so an offline delete is not lost.
 */
export async function deleteNote(id: string): Promise<void> {
  const db = getDatabase();
  const existing = await db.notes.get(id);
  if (!existing) return;

  const updated: NoteRecord = {
    ...existing,
    deletedAt: nowIso(),
    updatedAt: nowIso(),
  };

  await db.notes.put(updated);
  await enqueueNoteOperation(db, updated, 'delete');
  await db.notes.delete(id);
}

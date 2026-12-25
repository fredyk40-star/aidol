'use client';

import { getDatabase } from '@/lib/db/database';
import {
  cacheAudioBlob,
  deleteCachedAudio,
  downloadAudioUrl,
  getCachedAudioBlob,
} from '@/lib/offline/audio-cache';
import { activeRows, createStudyRecord, deleteStudyRecord, nowIso, updateStudyRecord } from '@/lib/study/entity-store';

export async function listAudioLessons() {
  const db = getDatabase();
  return (await activeRows(db.audioLessons)).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export async function createAudioLesson(input: {
  title: string;
  level?: string | null;
  transcript?: string;
  storagePath?: string | null;
  durationSeconds?: number | null;
}) {
  const title = input.title.trim().slice(0, 200);
  if (!title) throw new Error('Enter a lesson title.');
  return createStudyRecord('audioLesson', getDatabase().audioLessons, {
    title,
    level: input.level ?? null,
    transcript: input.transcript?.trim().slice(0, 50_000) || null,
    storagePath: input.storagePath?.trim().slice(0, 1000) || null,
    durationSeconds: input.durationSeconds ?? null,
    downloadedAt: null,
    downloadedBytes: null,
  });
}

export async function deleteAudioLesson(id: string) {
  await deleteCachedAudio(id);
  await deleteStudyRecord('audioLesson', getDatabase().audioLessons, id);
}

/** Caches audio from a URL, a selected local file, or a Supabase storage path. */
export async function downloadAudioLesson(id: string, source?: File | string) {
  const db = getDatabase();
  const existing = await db.audioLessons.get(id);
  if (!existing || existing.deletedAt) throw new Error('This lesson no longer exists.');

  let bytes: number;
  let storagePath = existing.storagePath;
  if (source instanceof File) {
    bytes = await cacheAudioBlob(id, source);
    storagePath = `local:${source.name.slice(0, 200)}`;
  } else {
    const url = source ?? existing.storagePath;
    if (!url) throw new Error('Add an audio URL or choose an audio file first.');
    bytes = await downloadAudioUrl(id, url);
  }

  return updateStudyRecord('audioLesson', db.audioLessons, id, {
    downloadedAt: nowIso(),
    downloadedBytes: bytes,
    storagePath,
  });
}

/** Returns a playable blob URL for cached audio, or the remote URL when uncached. */
export async function audioPlaybackUrl(id: string, remoteUrl?: string | null): Promise<string | null> {
  const blob = await getCachedAudioBlob(id);
  if (blob) return URL.createObjectURL(blob);
  return remoteUrl ?? null;
}

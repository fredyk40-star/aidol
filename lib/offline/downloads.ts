'use client';

import type { AidolDatabase } from '@/lib/db/database';
import type { DownloadRecord } from '@/lib/db/types';

export interface OfflinePage {
  url: string;
  label: string;
}

export const OFFLINE_PAGES: OfflinePage[] = [
  { url: '/dashboard', label: 'Dashboard' },
  { url: '/notes', label: 'Notes' },
  { url: '/progress', label: 'Progress' },
  { url: '/vocabulary', label: 'Vocabulary' },
  { url: '/flashcards', label: 'Flashcards' },
  { url: '/reading', label: 'Reading' },
  { url: '/lessons', label: 'Lessons' },
  { url: '/listening', label: 'Listening' },
  { url: '/writing', label: 'Writing' },
  { url: '/speaking', label: 'Speaking' },
  { url: '/tutor', label: 'Tutor' },
  { url: '/assessments', label: 'Assessments' },
  { url: '/library', label: 'Library' },
  { url: '/tools', label: 'Tools' },
  { url: '/settings', label: 'Settings' },
  { url: '/offline', label: 'Offline page' },
];

const CACHE_NAME = 'aidol-pages-v1';

export async function listDownloads(db: AidolDatabase): Promise<DownloadRecord[]> {
  return db.downloads.orderBy('cachedAt').reverse().toArray();
}

export async function downloadPage(
  db: AidolDatabase,
  url: string,
  label: string,
): Promise<void> {
  if (typeof caches === 'undefined') {
    throw new Error('Cache Storage is not available in this browser.');
  }

  const cache = await caches.open(CACHE_NAME);
  const response = await fetch(url, { credentials: 'include', cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status}.`);
  }

  await cache.put(url, response.clone());

  const sizeHeader = response.headers.get('content-length');
  const sizeBytes = sizeHeader ? Number(sizeHeader) : null;

  const record: DownloadRecord = {
    id: url,
    url,
    label,
    kind: 'page',
    sizeBytes: Number.isFinite(sizeBytes as number) ? (sizeBytes as number) : null,
    cachedAt: new Date().toISOString(),
    status: 'cached',
    error: null,
  };

  await db.downloads.put(record);
}

export async function removeDownload(db: AidolDatabase, url: string): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(url);
    } catch {
      // Ignore cache errors; metadata is still removed.
    }
  }
  await db.downloads.delete(url);
}

export async function isPageCached(url: string): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(url);
    return Boolean(match);
  } catch {
    return false;
  }
}

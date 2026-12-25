'use client';

/** Cache Storage namespace for downloaded listening audio. */
export const AUDIO_CACHE = 'aidol-audio-v1';

export function audioCacheKey(id: string): string {
  return `/offline-audio/${id}`;
}

export async function cacheAudioBlob(id: string, blob: Blob): Promise<number> {
  if (typeof caches === 'undefined') {
    throw new Error('This browser does not support caching audio for offline use.');
  }
  const store = await caches.open(AUDIO_CACHE);
  const response = new Response(blob, {
    headers: { 'Content-Type': blob.type || 'audio/mpeg' },
  });
  await store.put(audioCacheKey(id), response);
  return blob.size;
}

/** Downloads a remote audio URL into Cache Storage so it plays without a connection. */
export async function downloadAudioUrl(id: string, url: string): Promise<number> {
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('Enter a valid http(s) audio URL.');
  }
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) throw new Error(`Could not download the audio (${response.status}).`);
  const blob = await response.blob();
  if (blob.size === 0) throw new Error('The downloaded audio file is empty.');
  return cacheAudioBlob(id, blob);
}

export async function getCachedAudioBlob(id: string): Promise<Blob | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const store = await caches.open(AUDIO_CACHE);
    const match = await store.match(audioCacheKey(id));
    return match ? await match.blob() : null;
  } catch {
    return null;
  }
}

export async function deleteCachedAudio(id: string): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const store = await caches.open(AUDIO_CACHE);
    await store.delete(audioCacheKey(id));
  } catch {
    // Ignore cache errors.
  }
}

export async function clearAudioCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    await caches.delete(AUDIO_CACHE);
  } catch {
    // Ignore cache errors.
  }
}

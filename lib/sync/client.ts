import type { AidolDatabase } from '@/lib/db/database';
import { runSync, type SyncDeps, type SyncSummary } from '@/lib/sync/engine';
import { getOrCreateDeviceId } from '@/lib/sync/engine';
import {
  pushResponseSchema,
  pullResponseSchema,
  type PullResponse,
  type PushRequest,
  type PushResponse,
} from '@/lib/sync/types';

export class SyncHttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'SyncHttpError';
    this.status = status;
  }
}

async function postPush(request: PushRequest): Promise<PushResponse> {
  const response = await fetch('/api/sync/push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    cache: 'no-store',
  });

  if (!response.ok) {
    let message = `Sync failed with status ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      // keep the status message
    }
    throw new SyncHttpError(response.status, message);
  }

  const parsed = pushResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new SyncHttpError(502, 'The server returned an unexpected response.');
  return parsed.data;
}

async function getPull(since: string | null): Promise<PullResponse> {
  const query = since ? `?since=${encodeURIComponent(since)}` : '';
  const response = await fetch(`/api/sync/pull${query}`, { cache: 'no-store' });

  if (!response.ok) {
    let message = `Pull failed with status ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: { message?: string } };
      if (body.error?.message) message = body.error.message;
    } catch {
      // keep the status message
    }
    throw new SyncHttpError(response.status, message);
  }

  const parsed = pullResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new SyncHttpError(502, 'The server returned an unexpected response.');
  return parsed.data;
}

/** Runs one full sync cycle for the given database. */
export async function syncNow(db: AidolDatabase): Promise<SyncSummary> {
  const deviceId = await getOrCreateDeviceId(db);
  const deps: SyncDeps = {
    db,
    deviceId,
    push: postPush,
    pull: getPull,
  };
  return runSync(deps);
}

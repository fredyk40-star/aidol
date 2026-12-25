export const MAX_SYNC_ATTEMPTS = 8;
export const BASE_DELAY_MS = 1_000;
export const MAX_DELAY_MS = 5 * 60 * 1_000;

/**
 * Exponential backoff with full jitter.
 * `random` is injectable so tests are deterministic.
 */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const capped = Math.min(BASE_DELAY_MS * 2 ** safeAttempt, MAX_DELAY_MS);
  return Math.round(capped * (0.5 + random() * 0.5));
}

export function nextAttemptAt(attempt: number, now: number, random?: () => number): string {
  return new Date(now + backoffDelay(attempt, random)).toISOString();
}

/** Classifies an HTTP status into "retry later" or "give up". */
export function isRetryableStatus(status: number): boolean {
  if (status === 408 || status === 425 || status === 429) return true;
  return status >= 500;
}

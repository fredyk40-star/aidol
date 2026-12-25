/** Fixed-window, in-memory rate limiter.
 *
 * Limits are per server process. A multi-instance deployment needs a shared
 * store (for example a database table or Redis); this module documents that
 * limitation instead of pretending the limit is global.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export function checkRateLimit(
  key: string,
  max: number,
  windowSeconds: number,
  now: number = Date.now(),
): RateLimitResult {
  const windowMs = windowSeconds * 1000;
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const fresh: Bucket = { count: 1, resetAt: now + windowMs };
    buckets.set(key, fresh);
    return { allowed: true, remaining: Math.max(0, max - 1), resetAt: fresh.resetAt };
  }

  if (existing.count >= max) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return { allowed: true, remaining: Math.max(0, max - existing.count), resetAt: existing.resetAt };
}

/** Removes expired buckets. Called opportunistically to bound memory. */
export function pruneRateLimitBuckets(now: number = Date.now()): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Test helper. */
export function resetRateLimits(): void {
  buckets.clear();
}

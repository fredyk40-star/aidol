import { describe, expect, it } from 'vitest';
import { deriveTitle, noteDraftSchema, parseTags } from '@/lib/validation/note';
import { backoffDelay, isRetryableStatus, MAX_DELAY_MS } from '@/lib/sync/backoff';
import { checkRateLimit, resetRateLimits } from '@/lib/rate-limit';

describe('parseTags', () => {
  it('splits, trims and removes duplicates', () => {
    expect(parseTags(' grammar, #Grammar , past tense')).toEqual(['grammar', 'past tense']);
  });

  it('ignores empty parts and caps the list', () => {
    const tags = parseTags(Array.from({ length: 40 }, (_, index) => `tag${index}`).join(','));
    expect(tags).toHaveLength(30);
    expect(parseTags(' , , ')).toEqual([]);
  });
});

describe('deriveTitle', () => {
  it('prefers the title field', () => {
    expect(deriveTitle('  My title ', 'Body')).toBe('My title');
  });

  it('falls back to the first non-empty body line', () => {
    expect(deriveTitle('', '\n\n  First line\nSecond')).toBe('First line');
  });

  it('uses a default when everything is empty', () => {
    expect(deriveTitle('', '   ')).toBe('Untitled note');
  });
});

describe('noteDraftSchema', () => {
  it('rejects an over-long title', () => {
    const result = noteDraftSchema.safeParse({ title: 'a'.repeat(301), body: '', tags: [] });
    expect(result.success).toBe(false);
  });

  it('accepts a normal draft', () => {
    const result = noteDraftSchema.safeParse({ title: 'Hi', body: 'Body', tags: ['a'] });
    expect(result.success).toBe(true);
  });
});

describe('backoffDelay', () => {
  it('grows with each attempt', () => {
    expect(backoffDelay(0, () => 1)).toBe(1000);
    expect(backoffDelay(1, () => 1)).toBe(2000);
    expect(backoffDelay(3, () => 1)).toBe(8000);
  });

  it('caps the delay', () => {
    expect(backoffDelay(40, () => 1)).toBe(MAX_DELAY_MS);
  });

  it('applies jitter', () => {
    expect(backoffDelay(0, () => 0)).toBe(500);
  });
});

describe('isRetryableStatus', () => {
  it('retries server errors and rate limits', () => {
    expect(isRetryableStatus(500)).toBe(true);
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(408)).toBe(true);
  });

  it('does not retry client errors', () => {
    expect(isRetryableStatus(400)).toBe(false);
    expect(isRetryableStatus(401)).toBe(false);
  });
});

describe('checkRateLimit', () => {
  it('blocks after the limit and resets after the window', () => {
    resetRateLimits();
    const start = 1_000_000;

    expect(checkRateLimit('user-1', 2, 60, start).allowed).toBe(true);
    expect(checkRateLimit('user-1', 2, 60, start + 1).allowed).toBe(true);

    const blocked = checkRateLimit('user-1', 2, 60, start + 2);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);

    expect(checkRateLimit('user-1', 2, 60, start + 61_000).allowed).toBe(true);
  });

  it('keeps separate buckets per key', () => {
    resetRateLimits();
    expect(checkRateLimit('a', 1, 60, 0).allowed).toBe(true);
    expect(checkRateLimit('a', 1, 60, 0).allowed).toBe(false);
    expect(checkRateLimit('b', 1, 60, 0).allowed).toBe(true);
  });
});

/**
 * SuperMemo SM-2 spaced repetition scheduler.
 * Ratings: 1 = Again, 2 = Hard, 3 = Good, 4 = Easy.
 * All times are UTC ISO strings; intervals are in whole days.
 */

export type ReviewRating = 1 | 2 | 3 | 4;

export interface Sm2State {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
}

export interface Sm2Result extends Sm2State {
  dueAt: string;
  quality: number;
}

const QUALITY: Record<ReviewRating, number> = { 1: 1, 2: 3, 3: 4, 4: 5 };
const DAY_MS = 24 * 60 * 60 * 1000;
const RELEARN_MS = 10 * 60 * 1000;

export const DEFAULT_EASE_FACTOR = 2.5;

export function scheduleSm2(
  state: Sm2State,
  rating: ReviewRating,
  now: Date = new Date(),
): Sm2Result {
  const quality = QUALITY[rating];
  const easeFactor = Math.min(
    3.0,
    Math.max(1.3, state.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02))),
  );

  if (rating === 1) {
    return {
      easeFactor,
      intervalDays: 0,
      repetitions: 0,
      dueAt: new Date(now.getTime() + RELEARN_MS).toISOString(),
      quality,
    };
  }

  const repetitions = state.repetitions + 1;
  let intervalDays: number;
  if (repetitions === 1) intervalDays = 1;
  else if (repetitions === 2) intervalDays = 6;
  else intervalDays = Math.min(36500, Math.max(1, Math.round(state.intervalDays * easeFactor)));

  // Hard reviews do not stretch the interval; Easy gives a small bonus.
  if (rating === 2) intervalDays = Math.max(1, Math.round(intervalDays * 0.8));
  if (rating === 4) intervalDays = Math.min(36500, Math.round(intervalDays * 1.3));

  return {
    easeFactor,
    intervalDays,
    repetitions,
    dueAt: new Date(now.getTime() + intervalDays * DAY_MS).toISOString(),
    quality,
  };
}

export function isDue(dueAt: string | null, now: number = Date.now()): boolean {
  if (!dueAt) return true;
  const due = Date.parse(dueAt);
  return !Number.isFinite(due) || due <= now;
}

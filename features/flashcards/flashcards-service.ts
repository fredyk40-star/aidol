'use client';

import { getDatabase } from '@/lib/db/database';
import type { CardRecord } from '@/lib/db/types';
import type { ReviewRating } from '@/lib/review/sm2';
import { DEFAULT_EASE_FACTOR, isDue, scheduleSm2 } from '@/lib/review/sm2';
import {
  activeRows,
  clamp,
  clampFloat,
  createStudyRecord,
  deleteStudyRecord,
  nowIso,
  updateStudyRecord,
} from '@/lib/study/entity-store';

export async function listDecks() {
  const db = getDatabase();
  return (await activeRows(db.decks)).sort((a, b) => a.title.localeCompare(b.title));
}

export async function createDeck(input: { title: string; description?: string; source?: string }) {
  const title = input.title.trim().slice(0, 200);
  if (!title) throw new Error('Enter a deck title.');
  return createStudyRecord('deck', getDatabase().decks, {
    title,
    description: input.description?.trim().slice(0, 2000) || null,
    source: input.source?.trim().slice(0, 200) || null,
  });
}

export async function deleteDeck(id: string) {
  const db = getDatabase();
  const cards = (await activeRows(db.cards)).filter((card) => card.deckId === id);
  for (const card of cards) {
    await deleteCard(card.id);
  }
  await deleteStudyRecord('deck', db.decks, id);
}

export async function listCards(options?: { deckId?: string; dueOnly?: boolean }) {
  const rows = await activeRows(getDatabase().cards);
  return rows
    .filter((card) => {
      if (options?.deckId && card.deckId !== options.deckId) return false;
      if (card.suspended) return false;
      if (options?.dueOnly && !isDue(card.dueAt)) return false;
      return true;
    })
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));
}

export async function createCard(input: {
  deckId: string;
  front: string;
  back: string;
  tags?: string[];
}) {
  const front = input.front.trim().slice(0, 2000);
  const back = input.back.trim().slice(0, 4000);
  if (!front || !back) throw new Error('Enter both the front and back of the card.');
  return createStudyRecord('card', getDatabase().cards, {
    deckId: input.deckId,
    front,
    back,
    tags: (input.tags ?? []).map((tag) => tag.trim().slice(0, 40)).filter(Boolean).slice(0, 30),
    easeFactor: DEFAULT_EASE_FACTOR,
    intervalDays: 0,
    repetitions: 0,
    dueAt: nowIso(),
    suspended: false,
  });
}

export async function updateCard(
  id: string,
  patch: Partial<{ front: string; back: string; tags: string[]; suspended: boolean }>,
) {
  return updateStudyRecord<CardRecord>('card', getDatabase().cards, id, patch);
}

export async function deleteCard(id: string) {
  const db = getDatabase();
  for (const review of await listCardReviews(id)) {
    await deleteStudyRecord('cardReview', db.cardReviews, review.id);
  }
  await deleteStudyRecord('card', db.cards, id);
}

/** Grades a card with SM-2, updates its schedule and records the review result. */
export async function reviewCard(id: string, rating: ReviewRating, durationMs?: number) {
  const db = getDatabase();
  const existing = await db.cards.get(id);
  if (!existing || existing.deletedAt) return null;

  const result = scheduleSm2(
    {
      easeFactor: clampFloat(existing.easeFactor, 1.3, 3.0),
      intervalDays: clamp(existing.intervalDays, 0, 36500),
      repetitions: clamp(existing.repetitions, 0, 1000),
    },
    rating,
  );

  const updated = await updateStudyRecord('card', db.cards, id, {
    easeFactor: result.easeFactor,
    intervalDays: result.intervalDays,
    repetitions: result.repetitions,
    dueAt: result.dueAt,
  });

  await createStudyRecord('cardReview', db.cardReviews, {
    cardId: id,
    rating,
    reviewedAt: nowIso(),
    durationMs: durationMs === undefined ? null : clamp(durationMs, 0, 3_600_000),
  });

  return updated;
}

export async function listCardReviews(cardId?: string) {
  const rows = await activeRows(getDatabase().cardReviews);
  return rows
    .filter((row) => !cardId || row.cardId === cardId)
    .sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt));
}

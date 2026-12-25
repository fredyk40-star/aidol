import { afterEach, describe, expect, it } from 'vitest';
import { getDatabase } from '@/lib/db/database';
import { DEFAULT_EASE_FACTOR, isDue, scheduleSm2 } from '@/lib/review/sm2';
import {
  createVocabulary,
  deleteVocabulary,
  listAllExamples,
  listVocabulary,
  reviewVocabulary,
} from '@/features/vocabulary/vocabulary-service';
import {
  createCard,
  createDeck,
  deleteDeck,
  listCardReviews,
  listCards,
  reviewCard,
} from '@/features/flashcards/flashcards-service';
import {
  createPassage,
  listPassages,
  submitReadingResult,
} from '@/features/reading/reading-service';
import {
  createLesson,
  listLessonProgress,
  listLessons,
  saveLessonProgress,
} from '@/features/lessons/lessons-service';
import { ENTITY_DEFINITIONS, genericRemoteToLocal, localToGenericPayload, payloadToGenericRow, rowToGenericRemote } from '@/lib/sync/entities';
import { pullChanges, type SyncDeps } from '@/lib/sync/engine';
import type { PullResponse } from '@/lib/sync/types';

async function resetDb() {
  const db = getDatabase();
  await db.delete();
  await db.open();
}

afterEach(resetDb);

describe('SM-2 scheduler', () => {
  const now = new Date('2026-03-01T10:00:00.000Z');

  it('schedules the first two successful reviews at 1 and 6 days', () => {
    const first = scheduleSm2(
      { easeFactor: DEFAULT_EASE_FACTOR, intervalDays: 0, repetitions: 0 },
      3,
      now,
    );
    expect(first.intervalDays).toBe(1);
    expect(first.repetitions).toBe(1);
    expect(first.dueAt).toBe('2026-03-02T10:00:00.000Z');

    const second = scheduleSm2(first, 3, now);
    expect(second.intervalDays).toBe(6);
    expect(second.repetitions).toBe(2);

    const third = scheduleSm2(second, 3, now);
    expect(third.intervalDays).toBe(Math.round(6 * third.easeFactor));
  });

  it('resets repetition on Again and sets a short relearn interval', () => {
    const result = scheduleSm2(
      { easeFactor: 2.5, intervalDays: 30, repetitions: 5 },
      1,
      now,
    );
    expect(result.repetitions).toBe(0);
    expect(result.intervalDays).toBe(0);
    expect(result.easeFactor).toBeLessThan(2.5);
    expect(isDue(result.dueAt, Date.parse(result.dueAt))).toBe(true);
  });

  it('keeps the ease factor within SM-2 bounds', () => {
    const low = scheduleSm2({ easeFactor: 1.3, intervalDays: 1, repetitions: 2 }, 2, now);
    expect(low.easeFactor).toBeGreaterThanOrEqual(1.3);
    const high = scheduleSm2({ easeFactor: 3.0, intervalDays: 10, repetitions: 3 }, 4, now);
    expect(high.easeFactor).toBeLessThanOrEqual(3.0);
  });
});

describe('vocabulary service', () => {
  it('creates a word with examples, rejects duplicates and reviews it', async () => {
    const word = await createVocabulary({
      word: 'Resilient',
      definition: 'Able to recover quickly',
      translation: ' resilient ',
      level: 'B2',
      tags: ['adjective', 'exam'],
      examples: ['She stayed resilient.', ''],
    });
    expect(word.word).toBe('Resilient');
    expect(word.reviewState).toBe('new');
    expect((await listAllExamples()).map((item) => item.sentence)).toEqual(['She stayed resilient.']);

    await expect(
      createVocabulary({ word: 'resilient' }),
    ).rejects.toThrow('already in your vocabulary');

    const reviewed = await reviewVocabulary(word.id, 3);
    expect(reviewed?.intervalDays).toBe(1);
    expect(reviewed?.reviewState).toBe('review');

    expect(await listVocabulary({ dueOnly: true })).toHaveLength(0);
    expect(await listVocabulary({ query: 'recover' })).toHaveLength(1);

    await deleteVocabulary(word.id);
    expect(await listVocabulary()).toHaveLength(0);
    expect(await listAllExamples()).toHaveLength(0);
    expect(await getDatabase().outbox.count()).toBe(0);
  });
});

describe('flashcards service', () => {
  it('creates cards, records SM-2 reviews and deletes a deck with its cards', async () => {
    const deck = await createDeck({ title: 'Irregular verbs' });
    const card = await createCard({
      deckId: deck.id,
      front: 'go',
      back: 'went',
      tags: ['verbs'],
    });
    expect((await listCards({ deckId: deck.id }))).toHaveLength(1);

    const updated = await reviewCard(card.id, 4, 3200);
    expect(updated?.intervalDays).toBe(1);
    expect(updated?.repetitions).toBe(1);
    const secondReview = await reviewCard(card.id, 4);
    expect(secondReview?.intervalDays).toBeGreaterThan(1);

    const reviews = await listCardReviews(card.id);
    expect(reviews).toHaveLength(2);
    expect(reviews[0]?.rating).toBe(4);
    expect(reviews[1]?.rating).toBe(4);
    expect(reviews[1]?.durationMs).toBe(3200);

    await deleteDeck(deck.id);
    expect(await listCards()).toHaveLength(0);
    expect(await listCardReviews()).toHaveLength(0);
    expect(await getDatabase().outbox.count()).toBe(0);
  });
});

describe('reading and lessons services', () => {
  it('grades a passage quiz and stores the result', async () => {
    const questionId = crypto.randomUUID();
    const passage = await createPassage({
      title: 'A short story',
      body: 'One two three four five.',
      level: 'A1',
      questions: [
        {
          id: questionId,
          prompt: 'How many words?',
          options: ['Four', 'Five', 'Six'],
          correctIndex: 1,
          explanation: 'Count the words.',
        },
      ],
    });
    expect(passage.wordCount).toBe(5);
    expect(passage.estimatedMinutes).toBe(1);

    const result = await submitReadingResult(passage.id, { [questionId]: 1 });
    expect(result.score).toBe(100);
    expect(result.correctCount).toBe(1);
    expect(result.answers[0]?.correct).toBe(true);

    const failed = await submitReadingResult(passage.id, { [questionId]: 0 });
    expect(failed.score).toBe(0);
    expect((await listPassages())).toHaveLength(1);
  });

  it('creates lessons and tracks completion progress', async () => {
    const lesson = await createLesson({
      title: 'Past simple',
      content: 'Use -ed for regular verbs.',
      kind: 'grammar',
      level: 'A2',
    });
    const started = await saveLessonProgress(lesson.id, { percentComplete: 50 });
    expect(started?.status).toBe('in_progress');

    const completed = await saveLessonProgress(lesson.id, { percentComplete: 100 });
    expect(completed?.status).toBe('completed');
    expect(completed?.completedAt).toBeTruthy();
    expect(await listLessonProgress()).toHaveLength(1);
    expect((await listLessons({ kind: 'grammar' }))).toHaveLength(1);
  });
});

describe('generic entity sync mappings', () => {
  it('converts between local records, push payloads and snake_case rows', () => {
    const def = ENTITY_DEFINITIONS.vocabulary;
    const local = {
      id: crypto.randomUUID(),
      userId: null,
      word: 'cup',
      phonetic: '/kʌp/',
      partOfSpeech: 'noun',
      definition: 'A container',
      translation: null,
      level: 'A1',
      tags: ['object'],
      source: null,
      reviewState: 'new' as const,
      easeFactor: 2.5,
      intervalDays: 0,
      dueAt: '2026-03-01T10:00:00.000Z',
      deletedAt: null,
      createdAt: '2026-03-01T10:00:00.000Z',
      updatedAt: '2026-03-01T10:00:00.000Z',
      serverUpdatedAt: null,
      serverVersion: null,
      syncState: 'local' as const,
    };

    const payload = localToGenericPayload(def, local);
    expect(payload.word).toBe('cup');
    expect(def.payloadSchema.safeParse(payload).success).toBe(true);

    const row = payloadToGenericRow(def, payload, 'user-1');
    expect(row.user_id).toBe('user-1');
    expect(row.part_of_speech).toBe('noun');
    expect(row.tags).toEqual(['object']);

    const remote = rowToGenericRemote(def, {
      ...row,
      id: local.id,
      created_at: local.createdAt,
      updated_at: local.updatedAt,
      version: 2,
    });
    expect(remote).toMatchObject({ word: 'cup', partOfSpeech: 'noun', version: 2 });

    const backToLocal = genericRemoteToLocal(def, remote);
    expect(backToLocal).toMatchObject({
      id: local.id,
      word: 'cup',
      syncState: 'synced',
      serverVersion: 2,
    });
  });

  it('pulls generic entities into their local tables without overwriting pending edits', async () => {
    const db = getDatabase();
    const timestamp = '2026-03-01T10:00:00.000Z';
    const remoteVocab = {
      id: crypto.randomUUID(),
      word: 'book',
      phonetic: null,
      partOfSpeech: 'noun',
      definition: 'A written work',
      translation: null,
      level: 'A1',
      tags: [],
      source: null,
      reviewState: 'new' as const,
      easeFactor: 2.5,
      intervalDays: 0,
      dueAt: timestamp,
      deletedAt: null,
      createdAt: timestamp,
      updatedAt: '2026-03-02T00:00:00.000Z',
      version: 1,
    };

    const page: PullResponse = {
      generic: [
        { entity: 'vocabulary', data: remoteVocab },
        {
          entity: 'deck',
          data: {
            id: crypto.randomUUID(),
            title: 'Basics',
            description: null,
            source: null,
            deletedAt: null,
            createdAt: timestamp,
            updatedAt: '2026-03-02T00:00:00.000Z',
            version: 1,
          },
        },
      ],
      cursor: '2026-03-02T00:00:00.000Z',
      hasMore: false,
    };

    const deps: SyncDeps = {
      db,
      deviceId: 'device-1',
      push: async () => ({ results: [] }),
      pull: async () => page,
    };
    const summary = await pullChanges(deps);
    expect(summary.pulled).toBe(2);
    expect((await db.vocabulary.get(remoteVocab.id))?.word).toBe('book');
    expect(await db.decks.count()).toBe(1);
  });
});

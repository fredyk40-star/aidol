'use client';

import { getDatabase } from '@/lib/db/database';
import type { ReviewRating } from '@/lib/review/sm2';
import { DEFAULT_EASE_FACTOR, isDue, scheduleSm2 } from '@/lib/review/sm2';
import { clamp, clampFloat, createStudyRecord, activeRows, deleteStudyRecord, nowIso, updateStudyRecord } from '@/lib/study/entity-store';

export interface CreateVocabularyInput {
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition?: string;
  translation?: string;
  level?: string | null;
  tags?: string[];
  source?: string;
  examples?: string[];
}

function reviewStateFor(intervalDays: number, rating: ReviewRating) {
  if (rating === 1 || intervalDays === 0) return 'learning' as const;
  if (intervalDays >= 21) return 'known' as const;
  return 'review' as const;
}

export async function listVocabulary(options?: { dueOnly?: boolean; query?: string }) {
  const db = getDatabase();
  const rows = (await activeRows(db.vocabulary)).sort((a, b) =>
    a.word.localeCompare(b.word),
  );
  const query = options?.query?.trim().toLowerCase();
  return rows.filter((row) => {
    if (options?.dueOnly && !isDue(row.dueAt)) return false;
    if (!query) return true;
    return (
      row.word.toLowerCase().includes(query) ||
      (row.definition ?? '').toLowerCase().includes(query) ||
      (row.translation ?? '').toLowerCase().includes(query) ||
      row.tags.some((tag) => tag.toLowerCase().includes(query))
    );
  });
}

export async function listExamples(vocabularyId: string) {
  const db = getDatabase();
  const rows = await activeRows(db.vocabularyExamples);
  return rows
    .filter((row) => row.vocabularyId === vocabularyId)
    .sort((a, b) => a.position - b.position);
}

export async function listAllExamples() {
  return activeRows(getDatabase().vocabularyExamples);
}

export async function createVocabulary(input: CreateVocabularyInput) {
  const db = getDatabase();
  const word = input.word.trim().slice(0, 120);
  if (!word) throw new Error('Enter a word.');

  const duplicate = (await activeRows(db.vocabulary)).some(
    (row) => row.word.toLowerCase() === word.toLowerCase(),
  );
  if (duplicate) throw new Error('This word is already in your vocabulary.');

  const timestamp = nowIso();
  const record = await createStudyRecord(
    'vocabulary',
    db.vocabulary,
    {
      word,
      phonetic: input.phonetic?.trim().slice(0, 120) || null,
      partOfSpeech: input.partOfSpeech?.trim().slice(0, 40) || null,
      definition: input.definition?.trim().slice(0, 2000) || null,
      translation: input.translation?.trim().slice(0, 2000) || null,
      level: input.level ?? null,
      tags: (input.tags ?? []).map((tag) => tag.trim().slice(0, 40)).filter(Boolean).slice(0, 30),
      source: input.source?.trim().slice(0, 200) || null,
      reviewState: 'new',
      easeFactor: DEFAULT_EASE_FACTOR,
      intervalDays: 0,
      dueAt: timestamp,
    },
  );

  for (const [position, sentence] of (input.examples ?? []).entries()) {
    const trimmed = sentence.trim().slice(0, 1000);
    if (!trimmed) continue;
    await createStudyRecord('vocabularyExample', db.vocabularyExamples, {
      vocabularyId: record.id,
      sentence: trimmed,
      source: input.source?.trim().slice(0, 200) || null,
      position,
    });
  }

  return record;
}

export async function updateVocabulary(
  id: string,
  patch: Partial<{
    definition: string | null;
    translation: string | null;
    phonetic: string | null;
    partOfSpeech: string | null;
    level: string | null;
    tags: string[];
  }>,
) {
  return updateStudyRecord('vocabulary', getDatabase().vocabulary, id, {
    ...patch,
    ...(patch.tags ? { tags: patch.tags.map((t) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 30) } : {}),
  });
}

export async function addVocabularyExample(vocabularyId: string, sentence: string) {
  const db = getDatabase();
  const trimmed = sentence.trim().slice(0, 1000);
  if (!trimmed) throw new Error('Enter an example sentence.');
  const examples = await listExamples(vocabularyId);
  return createStudyRecord('vocabularyExample', db.vocabularyExamples, {
    vocabularyId,
    sentence: trimmed,
    source: null,
    position: examples.length,
  });
}

export async function importVocabularyPack(text: string) {
  const db = getDatabase();
  const lines = text.split(/\r?\n/);
  let topic = 'General';
  let imported = 0;
  let skipped = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const headingMatch = line.match(/^\d+\.?\s*([A-Za-z][A-Za-z &/,'-]{2,})$/);
    if (headingMatch && !line.includes(':')) {
      topic = (headingMatch[1] ?? topic).trim();
      continue;
    }

    const colonIndex = line.indexOf(':');
    if (colonIndex <= 0) {
      skipped += 1;
      continue;
    }

    const word = line.slice(0, colonIndex).trim().slice(0, 120);
    const definition = line.slice(colonIndex + 1).trim().slice(0, 2000);
    if (!word || !definition) {
      skipped += 1;
      continue;
    }

    const duplicate = (await activeRows(db.vocabulary)).some(
      (row) => row.word.toLowerCase() === word.toLowerCase(),
    );
    if (duplicate) {
      skipped += 1;
      continue;
    }

    await createVocabulary({
      word,
      definition,
      tags: [topic],
      source: 'Vocabulary pack',
    });
    imported += 1;
  }

  return { imported, skipped };
}

export async function deleteVocabulary(id: string) {
  const db = getDatabase();
  for (const example of await listExamples(id)) {
    await deleteStudyRecord('vocabularyExample', db.vocabularyExamples, example.id);
  }
  await deleteStudyRecord('vocabulary', db.vocabulary, id);
}

/** Runs one SM-2 review and stores the updated scheduling state. */
export async function reviewVocabulary(id: string, rating: ReviewRating) {
  const db = getDatabase();
  const existing = await db.vocabulary.get(id);
  if (!existing || existing.deletedAt) return null;

  const result = scheduleSm2(
    {
      easeFactor: clampFloat(existing.easeFactor, 1.3, 3.0),
      intervalDays: clamp(existing.intervalDays, 0, 36500),
      repetitions: 0,
    },
    rating,
  );

  return updateStudyRecord('vocabulary', db.vocabulary, id, {
    easeFactor: result.easeFactor,
    intervalDays: result.intervalDays,
    dueAt: result.dueAt,
    reviewState: reviewStateFor(result.intervalDays, rating),
  });
}

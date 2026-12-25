'use client';

import { z } from 'zod';
import { getDatabase } from '@/lib/db/database';
import type { OutboxRecord, VocabularyExampleRecord, VocabularyRecord } from '@/lib/db/types';
import type { ReviewRating } from '@/lib/review/sm2';
import { DEFAULT_EASE_FACTOR, isDue, scheduleSm2 } from '@/lib/review/sm2';
import { ENTITY_DEFINITIONS, localToGenericPayload } from '@/lib/sync/entities';
import {
  activeRows,
  baseFields,
  clamp,
  clampFloat,
  createStudyRecord,
  deleteStudyRecord,
  nowIso,
  updateStudyRecord,
} from '@/lib/study/entity-store';
import SAMPLE_VOCABULARY from '@/features/vocabulary/sample-vocabulary.json';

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

function buildVocabularyData(input: CreateVocabularyInput, word: string): {
  record: VocabularyRecord;
  examples: VocabularyExampleRecord[];
} {
  const base = baseFields();
  const source = input.source?.trim().slice(0, 200) || null;
  const record: VocabularyRecord = {
    ...base,
    word,
    phonetic: input.phonetic?.trim().slice(0, 120) || null,
    partOfSpeech: input.partOfSpeech?.trim().slice(0, 40) || null,
    definition: input.definition?.trim().slice(0, 2000) || null,
    translation: input.translation?.trim().slice(0, 2000) || null,
    level: input.level ?? null,
    tags: (input.tags ?? []).map((tag) => tag.trim().slice(0, 40)).filter(Boolean).slice(0, 30),
    source,
    reviewState: 'new',
    easeFactor: DEFAULT_EASE_FACTOR,
    intervalDays: 0,
    dueAt: base.createdAt,
  };

  const examples: VocabularyExampleRecord[] = [];
  for (const [position, sentence] of (input.examples ?? []).entries()) {
    const trimmed = sentence.trim().slice(0, 1000);
    if (!trimmed) continue;
    examples.push({
      ...baseFields(),
      vocabularyId: record.id,
      sentence: trimmed,
      source,
      position,
    });
  }

  return { record, examples };
}

function buildCreateOutboxRecord(
  entity: 'vocabulary' | 'vocabularyExample',
  record: VocabularyRecord | VocabularyExampleRecord,
): OutboxRecord {
  const timestamp = nowIso();
  return {
    id: crypto.randomUUID(),
    entity,
    entityId: record.id,
    action: 'create',
    payload: localToGenericPayload(ENTITY_DEFINITIONS[entity], record),
    baseServerUpdatedAt: null,
    baseServerVersion: null,
    status: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: timestamp,
    createdAt: timestamp,
  };
}

export async function createVocabulary(input: CreateVocabularyInput) {
  const db = getDatabase();
  const word = input.word.trim().slice(0, 120);
  if (!word) throw new Error('Enter a word.');

  const duplicate = (await activeRows(db.vocabulary)).some(
    (row) => row.word.toLowerCase() === word.toLowerCase(),
  );
  if (duplicate) throw new Error('This word is already in your vocabulary.');

  const { record, examples } = buildVocabularyData(input, word);
  const outboxRows: OutboxRecord[] = [
    buildCreateOutboxRecord('vocabulary', record),
    ...examples.map((example) => buildCreateOutboxRecord('vocabularyExample', example)),
  ];

  await db.transaction('rw', [db.vocabulary, db.vocabularyExamples, db.outbox], async () => {
    await db.vocabulary.add(record);
    if (examples.length > 0) await db.vocabularyExamples.bulkAdd(examples);
    await db.outbox.bulkAdd(outboxRows);
  });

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

const vocabularyJsonSchema = z.array(
  z.object({
    word: z.string().min(1),
    phonetic: z.string().optional(),
    partOfSpeech: z.string().optional(),
    definition: z.string().optional(),
    translation: z.string().optional(),
    level: z.string().nullable().optional(),
    tags: z.array(z.string()).optional(),
    source: z.string().optional(),
    examples: z.array(z.string()).optional(),
  }),
);

async function importVocabularyEntries(entries: CreateVocabularyInput[]) {
  const db = getDatabase();
  return db.transaction('rw', [db.vocabulary, db.vocabularyExamples, db.outbox], async () => {
    const existing = new Set((await activeRows(db.vocabulary)).map((row) => row.word.toLowerCase()));
    const vocabRows: VocabularyRecord[] = [];
    const exampleRows: VocabularyExampleRecord[] = [];
    const outboxRows: OutboxRecord[] = [];
    let skipped = 0;

    for (const entry of entries) {
      const word = entry.word.trim().slice(0, 120);
      if (!word || existing.has(word.toLowerCase())) {
        skipped += 1;
        continue;
      }

      const { record, examples } = buildVocabularyData(entry, word);
      vocabRows.push(record);
      exampleRows.push(...examples);
      outboxRows.push(buildCreateOutboxRecord('vocabulary', record));
      for (const example of examples) {
        outboxRows.push(buildCreateOutboxRecord('vocabularyExample', example));
      }
      existing.add(word.toLowerCase());
    }

    if (vocabRows.length > 0) await db.vocabulary.bulkAdd(vocabRows);
    if (exampleRows.length > 0) await db.vocabularyExamples.bulkAdd(exampleRows);
    if (outboxRows.length > 0) await db.outbox.bulkAdd(outboxRows);

    return { imported: vocabRows.length, skipped };
  });
}

const STARTER_SEEDED_KEY = 'vocabulary:starterSeeded';

/** Loads the built-in CEFR starter vocabulary JSON, skipping words already saved. */
export async function seedSampleVocabulary() {
  return importVocabularyEntries(SAMPLE_VOCABULARY as CreateVocabularyInput[]);
}

/**
 * Seeds starter vocabulary once when a device has no saved words yet.
 * Records a local meta flag so words deleted by the user are not re-added.
 */
export async function ensureStarterVocabularySeeded() {
  const db = getDatabase();
  const alreadySeeded = await db.meta.get(STARTER_SEEDED_KEY);
  if (alreadySeeded) return { imported: 0, skipped: 0 };

  const existing = await activeRows(db.vocabulary);
  if (existing.length > 0) {
    await db.meta.put({ key: STARTER_SEEDED_KEY, value: nowIso() });
    return { imported: 0, skipped: 0 };
  }

  const result = await seedSampleVocabulary();
  await db.meta.put({ key: STARTER_SEEDED_KEY, value: nowIso() });
  return result;
}

/** Parses and imports a JSON array of vocabulary entries. */
export async function importVocabularyJson(jsonText: string) {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON. Expected an array of vocabulary word objects.');
  }

  const parsed = vocabularyJsonSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('JSON must be an array of objects, each with at least a "word" string.');
  }

  return importVocabularyEntries(parsed.data);
}

export async function importVocabularyPack(text: string) {
  const trimmed = text.trim();
  if (trimmed.startsWith('[')) {
    return importVocabularyJson(trimmed);
  }

  const lines = text.split(/\r?\n/);
  const entries: CreateVocabularyInput[] = [];
  let topic = 'General';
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

    entries.push({
      word,
      definition,
      tags: [topic],
      source: 'Vocabulary pack',
    });
  }

  const result = await importVocabularyEntries(entries);
  return { imported: result.imported, skipped: skipped + result.skipped };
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

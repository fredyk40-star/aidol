import { z } from 'zod';
import type { AidolDatabase } from '@/lib/db/database';
import type { SyncedRecord } from '@/lib/db/types';

/**
 * Schema-driven definitions for Phase 2 study entities. One definition drives
 * Zod validation, payload conversion, remote row conversion and server-side
 * push/pull so every new entity follows the same offline-first rules.
 */

export const GENERIC_ENTITIES = [
  'vocabulary',
  'vocabularyExample',
  'readingPassage',
  'readingResult',
  'lesson',
  'lessonProgress',
  'audioLesson',
  'deck',
  'card',
  'cardReview',
] as const;

export type GenericEntity = (typeof GENERIC_ENTITIES)[number];

export const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

const isoString = z.string().max(40);
const nullableText = (max: number) => z.string().max(max).nullable();
const levelSchema = z.enum(LEVELS).nullable();
const tagSchema = z.array(z.string().max(40)).max(30);

const commonPayload = {
  id: z.string().uuid(),
  deletedAt: isoString.nullable(),
  createdAt: isoString,
  updatedAt: isoString,
};

function baseFromRemote(row: Record<string, unknown>) {
  const updatedAt = String(row.updatedAt);
  return {
    id: String(row.id),
    userId: null as string | null,
    deletedAt: (row.deletedAt as string | null) ?? null,
    createdAt: String(row.createdAt),
    updatedAt,
    serverUpdatedAt: updatedAt,
    serverVersion: Number(row.version),
    syncState: 'synced' as const,
  };
}

export interface FieldDef {
  column: string;
  decode?: (value: unknown) => unknown;
}

export type FieldMap = Record<string, FieldDef>;

const asNumber = (value: unknown) => (value === null || value === undefined ? 0 : Number(value));
const asNullableNumber = (value: unknown) =>
  value === null || value === undefined ? null : Number(value);
const asStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
};
const asJson = <T>(fallback: T) => (value: unknown): T => {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
};

export interface EntityDefinition {
  entity: GenericEntity;
  localTable: keyof AidolDatabase;
  remoteTable: string;
  fields: FieldMap;
  payloadSchema: z.ZodObject<z.ZodRawShape>;
}

function defineEntity(config: EntityDefinition): EntityDefinition {
  return config;
}

export const ENTITY_DEFINITIONS: Record<GenericEntity, EntityDefinition> = {
  vocabulary: defineEntity({
    entity: 'vocabulary',
    localTable: 'vocabulary',
    remoteTable: 'vocabulary',
    fields: {
      word: { column: 'word' },
      phonetic: { column: 'phonetic' },
      partOfSpeech: { column: 'part_of_speech' },
      definition: { column: 'definition' },
      translation: { column: 'translation' },
      level: { column: 'level' },
      tags: { column: 'tags', decode: asStringArray },
      source: { column: 'source' },
      reviewState: { column: 'review_state' },
      easeFactor: { column: 'ease_factor', decode: asNumber },
      intervalDays: { column: 'interval_days', decode: asNumber },
      dueAt: { column: 'due_at' },
    },
    payloadSchema: z.object({
      ...commonPayload,
      word: z.string().min(1).max(120),
      phonetic: nullableText(120),
      partOfSpeech: nullableText(40),
      definition: nullableText(2000),
      translation: nullableText(2000),
      level: levelSchema,
      tags: tagSchema,
      source: nullableText(200),
      reviewState: z.enum(['new', 'learning', 'review', 'known']),
      easeFactor: z.number().min(1.3).max(3.0),
      intervalDays: z.number().int().min(0).max(36500),
      dueAt: isoString.nullable(),
    }),
  }),

  vocabularyExample: defineEntity({
    entity: 'vocabularyExample',
    localTable: 'vocabularyExamples',
    remoteTable: 'vocabulary_examples',
    fields: {
      vocabularyId: { column: 'vocabulary_id' },
      sentence: { column: 'sentence' },
      source: { column: 'source' },
      position: { column: 'position', decode: asNumber },
    },
    payloadSchema: z.object({
      ...commonPayload,
      vocabularyId: z.string().uuid(),
      sentence: z.string().min(1).max(1000),
      source: nullableText(200),
      position: z.number().int().min(0).max(1000),
    }),
  }),

  readingPassage: defineEntity({
    entity: 'readingPassage',
    localTable: 'readingPassages',
    remoteTable: 'reading_passages',
    fields: {
      title: { column: 'title' },
      body: { column: 'body' },
      level: { column: 'level' },
      wordCount: { column: 'word_count', decode: asNullableNumber },
      estimatedMinutes: { column: 'estimated_minutes', decode: asNullableNumber },
      questions: { column: 'questions', decode: asJson([]) },
    },
    payloadSchema: z.object({
      ...commonPayload,
      title: z.string().min(1).max(200),
      body: z.string().max(100_000),
      level: levelSchema,
      wordCount: z.number().int().min(0).max(1_000_000).nullable(),
      estimatedMinutes: z.number().int().min(1).max(480).nullable(),
      questions: z.array(
        z.object({
          id: z.string().uuid(),
          prompt: z.string().min(1).max(4000),
          options: z.array(z.string().max(1000)).min(2).max(6),
          correctIndex: z.number().int().min(0).max(5),
          explanation: z.string().max(2000),
        }),
      ).max(50),
    }),
  }),

  readingResult: defineEntity({
    entity: 'readingResult',
    localTable: 'readingResults',
    remoteTable: 'reading_results',
    fields: {
      passageId: { column: 'passage_id' },
      score: { column: 'score', decode: asNumber },
      correctCount: { column: 'correct_count', decode: asNumber },
      totalCount: { column: 'total_count', decode: asNumber },
      answers: { column: 'answers', decode: asJson([]) },
      completedAt: { column: 'completed_at' },
    },
    payloadSchema: z.object({
      ...commonPayload,
      passageId: z.string().uuid(),
      score: z.number().min(0).max(100),
      correctCount: z.number().int().min(0).max(1000),
      totalCount: z.number().int().min(0).max(1000),
      answers: z.array(
        z.object({
          questionId: z.string().uuid(),
          selectedIndex: z.number().int().min(0).max(5).nullable(),
          correct: z.boolean(),
        }),
      ).max(50),
      completedAt: isoString,
    }),
  }),

  lesson: defineEntity({
    entity: 'lesson',
    localTable: 'lessons',
    remoteTable: 'lessons',
    fields: {
      title: { column: 'title' },
      summary: { column: 'summary' },
      content: { column: 'content' },
      objectives: { column: 'objectives', decode: asJson([]) },
      examples: { column: 'examples', decode: asJson([]) },
      exercises: { column: 'exercises', decode: asJson([]) },
      kind: { column: 'kind' },
      level: { column: 'level' },
      estimatedMinutes: { column: 'estimated_minutes', decode: asNullableNumber },
      position: { column: 'position', decode: asNumber },
      topicId: { column: 'topic_id' },
    },
    payloadSchema: z.object({
      ...commonPayload,
      title: z.string().min(1).max(200),
      summary: nullableText(2000),
      content: z.string().max(100_000),
      objectives: z.array(z.string().max(500)).max(20),
      examples: z.array(z.object({ title: z.string().max(200).nullable(), text: z.string().max(5000) })).max(20),
      exercises: z.array(z.object({ prompt: z.string().max(2000), answer: z.string().max(5000).nullable() })).max(50),
      kind: z.enum(['grammar', 'vocabulary', 'reading', 'writing', 'listening', 'speaking', 'exam']),
      level: levelSchema,
      estimatedMinutes: z.number().int().min(1).max(480).nullable(),
      position: z.number().int().min(0).max(100_000),
      topicId: z.string().uuid().nullable(),
    }),
  }),

  lessonProgress: defineEntity({
    entity: 'lessonProgress',
    localTable: 'lessonProgress',
    remoteTable: 'lesson_progress',
    fields: {
      lessonId: { column: 'lesson_id' },
      status: { column: 'status' },
      percentComplete: { column: 'percent_complete', decode: asNumber },
      lastPosition: { column: 'last_position', decode: asNumber },
      completedAt: { column: 'completed_at' },
    },
    payloadSchema: z.object({
      ...commonPayload,
      lessonId: z.string().uuid(),
      status: z.enum(['not_started', 'in_progress', 'completed']),
      percentComplete: z.number().int().min(0).max(100),
      lastPosition: z.number().int().min(0).max(1_000_000),
      completedAt: isoString.nullable(),
    }),
  }),

  audioLesson: defineEntity({
    entity: 'audioLesson',
    localTable: 'audioLessons',
    remoteTable: 'audio_lessons',
    fields: {
      title: { column: 'title' },
      transcript: { column: 'transcript' },
      level: { column: 'level' },
      storagePath: { column: 'storage_path' },
      durationSeconds: { column: 'duration_seconds', decode: asNullableNumber },
      downloadedAt: { column: 'downloaded_at' },
    },
    payloadSchema: z.object({
      ...commonPayload,
      title: z.string().min(1).max(200),
      transcript: nullableText(50_000),
      level: levelSchema,
      storagePath: nullableText(1000),
      durationSeconds: z.number().int().min(0).max(86_400).nullable(),
      downloadedAt: isoString.nullable(),
    }),
  }),

  deck: defineEntity({
    entity: 'deck',
    localTable: 'decks',
    remoteTable: 'flashcard_decks',
    fields: {
      title: { column: 'title' },
      description: { column: 'description' },
      source: { column: 'source' },
    },
    payloadSchema: z.object({
      ...commonPayload,
      title: z.string().min(1).max(200),
      description: nullableText(2000),
      source: nullableText(200),
    }),
  }),

  card: defineEntity({
    entity: 'card',
    localTable: 'cards',
    remoteTable: 'flashcards',
    fields: {
      deckId: { column: 'deck_id' },
      front: { column: 'front' },
      back: { column: 'back' },
      tags: { column: 'tags', decode: asStringArray },
      easeFactor: { column: 'ease_factor', decode: asNumber },
      intervalDays: { column: 'interval_days', decode: asNumber },
      repetitions: { column: 'repetitions', decode: asNumber },
      dueAt: { column: 'due_at' },
      suspended: { column: 'suspended', decode: Boolean },
    },
    payloadSchema: z.object({
      ...commonPayload,
      deckId: z.string().uuid(),
      front: z.string().min(1).max(2000),
      back: z.string().min(1).max(4000),
      tags: tagSchema,
      easeFactor: z.number().min(1.3).max(3.0),
      intervalDays: z.number().int().min(0).max(36500),
      repetitions: z.number().int().min(0).max(1000),
      dueAt: isoString,
      suspended: z.boolean(),
    }),
  }),

  cardReview: defineEntity({
    entity: 'cardReview',
    localTable: 'cardReviews',
    remoteTable: 'flashcard_reviews',
    fields: {
      cardId: { column: 'flashcard_id' },
      rating: { column: 'rating', decode: asNumber },
      reviewedAt: { column: 'reviewed_at' },
      durationMs: { column: 'duration_ms', decode: asNullableNumber },
    },
    payloadSchema: z.object({
      ...commonPayload,
      cardId: z.string().uuid(),
      rating: z.number().int().min(1).max(4),
      reviewedAt: isoString,
      durationMs: z.number().int().min(0).max(3_600_000).nullable(),
    }),
  }),
};

export function isGenericEntity(value: string): value is GenericEntity {
  return Object.prototype.hasOwnProperty.call(ENTITY_DEFINITIONS, value);
}

/** Builds a camelCase remote record from a snake_case Supabase row. */
export function rowToGenericRemote(
  def: EntityDefinition,
  row: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: row.id,
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
  for (const [key, field] of Object.entries(def.fields)) {
    const value = row[field.column];
    out[key] = field.decode ? field.decode(value) : value;
  }
  return out;
}

/** Builds a camelCase local record from a validated camelCase remote record. */
export function genericRemoteToLocal(
  def: EntityDefinition,
  remote: Record<string, unknown>,
): SyncedRecord {
  const record: Record<string, unknown> = { ...baseFromRemote(remote) };
  for (const key of Object.keys(def.fields)) {
    record[key] = remote[key];
  }
  return record as unknown as SyncedRecord;
}

/** Builds a camelCase push payload from a local record. */
export function localToGenericPayload(
  def: EntityDefinition,
  record: SyncedRecord,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    id: record.id,
    deletedAt: record.deletedAt,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
  for (const key of Object.keys(def.fields)) {
    payload[key] = (record as unknown as Record<string, unknown>)[key];
  }
  return payload;
}

/** Builds a snake_case Supabase insert/update row from a validated payload. */
export function payloadToGenericRow(
  def: EntityDefinition,
  payload: Record<string, unknown>,
  userId: string,
): Record<string, unknown> {
  const row: Record<string, unknown> = { user_id: userId };
  for (const [key, field] of Object.entries(def.fields)) {
    row[field.column] = payload[key];
  }
  return row;
}

/** Snake_case column list for a generic entity's remote table. */
export function genericColumns(def: EntityDefinition): string {
  return [
    'id',
    'deleted_at',
    'created_at',
    'updated_at',
    'version',
    ...Object.values(def.fields).map((field) => field.column),
  ].join(', ');
}

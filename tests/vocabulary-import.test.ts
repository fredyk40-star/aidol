import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.setConfig({ testTimeout: 60000 });
import { getDatabase } from '@/lib/db/database';
import {
  deleteVocabulary,
  ensureStarterVocabularySeeded,
  importVocabularyJson,
  importVocabularyPack,
  listAllExamples,
  listVocabulary,
  seedSampleVocabulary,
} from '@/features/vocabulary/vocabulary-service';

async function resetDb() {
  const db = getDatabase();
  await db.delete();
  await db.open();
}

beforeEach(resetDb);
afterEach(resetDb);

describe('vocabulary starter seeding and JSON import', () => {
  it('seeds the sample vocabulary once and skips duplicates on re-run', async () => {
    const first = await seedSampleVocabulary();
    expect(first.imported).toBe(5200);
    expect(first.skipped).toBe(0);

    const words = await listVocabulary();
    const examples = await listAllExamples();
    expect(words).toHaveLength(5200);
    expect(examples.length).toBeGreaterThanOrEqual(48);

    const second = await seedSampleVocabulary();
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(5200);
  });

  it('auto-seeds once on a fresh device and does not re-add deleted starter words', async () => {
    const first = await ensureStarterVocabularySeeded();
    expect(first.imported).toBe(5200);

    const words = await listVocabulary();
    await deleteVocabulary(words[0]!.id);
    expect(await listVocabulary()).toHaveLength(5199);

    const second = await ensureStarterVocabularySeeded();
    expect(second).toEqual({ imported: 0, skipped: 0 });
    expect(await listVocabulary()).toHaveLength(5199);
  });

  it('imports valid JSON arrays via importVocabularyJson and importVocabularyPack', async () => {
    const jsonResult = await importVocabularyJson(
      JSON.stringify([
        {
          word: 'clarity',
          phonetic: '/ˈklærəti/',
          partOfSpeech: 'noun',
          definition: 'The quality of being coherent and intelligible.',
          level: 'B2',
          tags: ['writing'],
          examples: ['Write with clarity so every reader follows your point.'],
        },
        {
          word: 'clarity',
          definition: 'Duplicate should be skipped.',
        },
      ]),
    );
    expect(jsonResult).toEqual({ imported: 1, skipped: 1 });

    const packResult = await importVocabularyPack(
      JSON.stringify([{ word: 'fluent', definition: 'Able to express oneself easily.' }]),
    );
    expect(packResult).toEqual({ imported: 1, skipped: 0 });
    expect(await listVocabulary()).toHaveLength(2);
  });

  it('rejects invalid JSON with a clear error', async () => {
    await expect(importVocabularyJson('{bad json')).rejects.toThrow(/Invalid JSON/i);
    await expect(importVocabularyJson(JSON.stringify([{ definition: 'missing word' }]))).rejects.toThrow(
      /array of objects/i,
    );
  });
});

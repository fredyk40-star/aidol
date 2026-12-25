import { afterEach, describe, expect, it } from 'vitest';
import { getDatabase } from '@/lib/db/database';
import { importVocabularyPack, listVocabulary } from '@/features/vocabulary/vocabulary-service';

async function resetDb() {
  const db = getDatabase();
  await db.delete();
  await db.open();
}

afterEach(resetDb);

describe('vocabulary pack import', () => {
  it('imports colon-separated entries and topics', async () => {
    const text = `1. Holiday\nAll-in package: a holiday where travel and accommodation are purchased together\nTo go sightseeing: to look around tourist sites\n`;
    const result = await importVocabularyPack(text);
    expect(result.imported).toBe(2);
    const words = await listVocabulary();
    expect(words).toHaveLength(2);
    expect(words[0]?.tags).toContain('Holiday');
  });
});
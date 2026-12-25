import { afterEach, describe, expect, it } from 'vitest';
import { getDatabase } from '@/lib/db/database';
import {
  addBookmark,
  addDocument,
  isApprovedDocument,
  listBookmarks,
  listDocuments,
  searchDocuments,
} from '@/features/library/library-service';

async function resetDb() {
  const db = getDatabase();
  await db.delete();
  await db.open();
}

afterEach(resetDb);

describe('Phase 7 library', () => {
  it('accepts approved text files and rejects others', () => {
    const textFile = new File(['hello'], 'note.txt', { type: 'text/plain' });
    const pdfFile = new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' });
    const exeFile = new File(['x'], 'app.exe', { type: 'application/x-msdownload' });
    expect(isApprovedDocument(textFile)).toBe(true);
    expect(isApprovedDocument(pdfFile)).toBe(true);
    expect(isApprovedDocument(exeFile)).toBe(false);
  });

  it('stores and searches documents', async () => {
    const file = new File(['English grammar notes'], 'grammar.txt', { type: 'text/plain' });
    await addDocument(file);
    const docs = await listDocuments();
    expect(docs).toHaveLength(1);
    const results = await searchDocuments('grammar');
    expect(results).toHaveLength(1);
    const none = await searchDocuments('maths');
    expect(none).toHaveLength(0);
  });

  it('saves bookmarks', async () => {
    await addBookmark({ title: 'Lesson', href: '/lessons', note: 'Important' });
    const bookmarks = await listBookmarks();
    expect(bookmarks).toHaveLength(1);
    expect(bookmarks[0]?.href).toBe('/lessons');
  });
});
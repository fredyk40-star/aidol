import { afterEach, describe, expect, it } from 'vitest';
import { getDatabase } from '@/lib/db/database';
import { createLesson, listLessons, seedSampleLessons } from '@/features/lessons/lessons-service';

async function resetDb() {
  const db = getDatabase();
  await db.delete();
  await db.open();
}

afterEach(resetDb);

describe('Phase 3 lessons', () => {
  it('stores objectives, examples and exercises', async () => {
    const lesson = await createLesson({
      title: 'Test lesson',
      content: 'Content',
      kind: 'grammar',
      level: 'A1',
      objectives: ['Objective 1'],
      examples: [{ title: 'Example', text: 'Example text' }],
      exercises: [{ prompt: 'Question', answer: 'Answer' }],
    });
    expect(lesson.objectives).toEqual(['Objective 1']);
    expect(lesson.examples[0]?.text).toBe('Example text');
    expect(lesson.exercises[0]?.answer).toBe('Answer');

    const listed = await listLessons();
    expect(listed[0]?.objectives).toEqual(['Objective 1']);
  });

  it('seeds sample lessons once', async () => {
    const first = await seedSampleLessons();
    expect(first).toBeGreaterThan(0);
    const second = await seedSampleLessons();
    expect(second).toBe(0);
    const lessons = await listLessons();
    expect(lessons.length).toBe(first);
  });
});
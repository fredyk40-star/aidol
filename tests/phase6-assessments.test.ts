import { afterEach, describe, expect, it } from 'vitest';
import { getDatabase } from '@/lib/db/database';
import {
  createAssessmentSet,
  saveAnswer,
  startAttempt,
  submitAttempt,
} from '@/features/assessments/assessment-service';

async function resetDb() {
  const db = getDatabase();
  await db.delete();
  await db.open();
}

afterEach(resetDb);

describe('Phase 6 assessments', () => {
  it('marks objective answers and hides nothing locally', async () => {
    const set = await createAssessmentSet({
      title: 'Quiz',
      description: null,
      level: 'A1',
      timeLimitMinutes: null,
      questions: [
        {
          id: crypto.randomUUID(),
          type: 'mcq',
          prompt: '2 + 2 = ?',
          options: ['3', '4'],
          correctAnswer: '4',
          points: 1,
          explanation: null,
        },
        {
          id: crypto.randomUUID(),
          type: 'short_answer',
          prompt: 'Capital of France?',
          options: [],
          correctAnswer: 'Paris',
          points: 1,
          explanation: null,
        },
      ],
    });

    const attempt = await startAttempt(set.id);
    const first = set.questions[0]!;
    const second = set.questions[1]!;
    await saveAnswer(attempt.id, first.id, '4');
    await saveAnswer(attempt.id, second.id, 'paris');

    const result = await submitAttempt(attempt.id);
    expect(result?.attempt.score).toBe(100);
    expect(result?.attempt.correctCount).toBe(2);
    expect(result?.attempt.status).toBe('submitted');
  });

  it('recovers an in-progress attempt after reload', async () => {
    const set = await createAssessmentSet({
      title: 'Quiz 2',
      description: null,
      level: null,
      timeLimitMinutes: null,
      questions: [
        {
          id: crypto.randomUUID(),
          type: 'true_false',
          prompt: 'The sky is blue.',
          options: ['True', 'False'],
          correctAnswer: 'True',
          points: 1,
          explanation: null,
        },
      ],
    });
    const attempt = await startAttempt(set.id);
    const question = set.questions[0]!;
    await saveAnswer(attempt.id, question.id, 'True');
    const db = getDatabase();
    const stored = await db.assessmentAttempts.get(attempt.id);
    expect(stored?.status).toBe('in_progress');
    expect(stored?.answers[question.id]).toBe('True');
  });
});
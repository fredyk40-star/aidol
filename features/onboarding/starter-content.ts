'use client';

import { getDatabase } from '@/lib/db/database';
import { createNote, saveNote } from '@/features/notes/note-service';
import { createVocabulary } from '@/features/vocabulary/vocabulary-service';
import { createDeck, createCard } from '@/features/flashcards/flashcards-service';
import { createPassage } from '@/features/reading/reading-service';
import { createAudioLesson } from '@/features/listening/listening-service';

export async function seedStarterContent() {
  const db = getDatabase();
  let created = 0;

  if ((await db.notes.count()) === 0) {
    const note = await createNote(null);
    await saveNote(note.id, {
      title: 'Welcome to ENGLISH AIdol',
      body: 'This note is starter content. Edit or delete it at any time.',
      tags: ['starter'],
    });
    created += 1;
  }

  if ((await db.vocabulary.count()) === 0) {
    const words = [
      { word: 'resilient', definition: 'able to recover quickly from difficulties' },
      { word: 'curious', definition: 'eager to know or learn something' },
      { word: 'fluent', definition: 'able to speak or write smoothly' },
    ];
    for (const item of words) {
      await createVocabulary({ word: item.word, definition: item.definition, tags: ['starter'] });
      created += 1;
    }
  }

  if ((await db.decks.count()) === 0) {
    const deck = await createDeck({ title: 'Starter deck', description: 'Sample flashcards' });
    await createCard({ deckId: deck.id, front: 'resilient', back: 'able to recover quickly from difficulties' });
    await createCard({ deckId: deck.id, front: 'curious', back: 'eager to know or learn something' });
    created += 1;
  }

  if ((await db.readingPassages.count()) === 0) {
    await createPassage({
      title: 'A short morning walk',
      body: 'Every morning, Ana walks to the park. She listens to the birds and plans her day. Small habits like this help her stay calm and focused.',
      level: 'A1',
      questions: [
        {
          id: crypto.randomUUID(),
          prompt: 'Where does Ana walk?',
          options: ['To the park', 'To school', 'To work'],
          correctIndex: 0,
          explanation: 'Ana walks to the park every morning.',
        },
      ],
    });
    created += 1;
  }

  if ((await db.audioLessons.count()) === 0) {
    await createAudioLesson({
      title: 'Starter listening lesson',
      level: 'A1',
      transcript: 'Hello. Welcome to your first listening lesson.',
    });
    created += 1;
  }

  return created;
}
import Dexie, { type Table } from 'dexie';
import type {
  AudioLessonRecord,
  CardRecord,
  CardReviewRecord,
  DeckRecord,
  DownloadRecord,
  LessonProgressRecord,
  LessonRecord,
  MetaRecord,
  NoteRecord,
  OutboxRecord,
  PracticeRecord,
  ProgressRecord,
  ReadingPassageRecord,
  ReadingResultRecord,
  VocabularyExampleRecord,
  VocabularyRecord,
  WritingFeedbackRecord,
  WritingSubmissionRecord,
  TutorConversationRecord,
  TutorMessageRecord,
  AssessmentSetRecord,
  AssessmentAttemptRecord,
  DocumentRecord,
  BookmarkRecord,
  StudyPlanRecord,
  LearningGoalRecord,
  ReminderRecord,
} from '@/lib/db/types';

/**
 * Offline store. Every read and write the UI performs goes through here first,
 * so the app works with no network.
 *
 * Schema versions must only ever be added, never renumbered.
 */
export class AidolDatabase extends Dexie {
  notes!: Table<NoteRecord, string>;
  progress!: Table<ProgressRecord, string>;
  practice!: Table<PracticeRecord, string>;
  downloads!: Table<DownloadRecord, string>;
  vocabulary!: Table<VocabularyRecord, string>;
  vocabularyExamples!: Table<VocabularyExampleRecord, string>;
  readingPassages!: Table<ReadingPassageRecord, string>;
  readingResults!: Table<ReadingResultRecord, string>;
  lessons!: Table<LessonRecord, string>;
  lessonProgress!: Table<LessonProgressRecord, string>;
  writingSubmissions!: Table<WritingSubmissionRecord, string>;
  writingFeedback!: Table<WritingFeedbackRecord, string>;
  tutorConversations!: Table<TutorConversationRecord, string>;
  tutorMessages!: Table<TutorMessageRecord, string>;
  assessmentSets!: Table<AssessmentSetRecord, string>;
  assessmentAttempts!: Table<AssessmentAttemptRecord, string>;
  documents!: Table<DocumentRecord, string>;
  bookmarks!: Table<BookmarkRecord, string>;
  studyPlans!: Table<StudyPlanRecord, string>;
  learningGoals!: Table<LearningGoalRecord, string>;
  reminders!: Table<ReminderRecord, string>;
  audioLessons!: Table<AudioLessonRecord, string>;
  decks!: Table<DeckRecord, string>;
  cards!: Table<CardRecord, string>;
  cardReviews!: Table<CardReviewRecord, string>;
  outbox!: Table<OutboxRecord, string>;
  meta!: Table<MetaRecord, string>;

  constructor(name = 'english-aidol') {
    super(name);

    this.version(1).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      outbox: 'id, entityId, status, nextAttemptAt, createdAt',
      meta: 'key',
    });

    // Phase 2 adds learning progress, practice data and cached content.
    this.version(2).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      progress: 'id, skill, updatedAt, createdAt, syncState, deletedAt',
      practice: 'id, kind, performedAt, updatedAt, createdAt, syncState, deletedAt',
      downloads: 'id, url, kind, status, cachedAt',
      outbox: 'id, entityId, entity, status, nextAttemptAt, createdAt',
      meta: 'key',
    });

    // Phase 2 study content: vocabulary, flashcards, reading, grammar and audio.
    this.version(3).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      progress: 'id, skill, updatedAt, createdAt, syncState, deletedAt',
      practice: 'id, kind, performedAt, updatedAt, createdAt, syncState, deletedAt',
      downloads: 'id, url, kind, status, cachedAt',
      vocabulary: 'id, word, dueAt, reviewState, updatedAt, createdAt, syncState, deletedAt, *tags',
      vocabularyExamples: 'id, vocabularyId, position, updatedAt, deletedAt, syncState',
      readingPassages: 'id, level, updatedAt, createdAt, syncState, deletedAt',
      readingResults: 'id, passageId, completedAt, updatedAt, syncState, deletedAt',
      lessons: 'id, kind, level, position, updatedAt, syncState, deletedAt',
      lessonProgress: 'id, lessonId, status, updatedAt, syncState, deletedAt',
      audioLessons: 'id, level, downloadedAt, updatedAt, syncState, deletedAt',
      decks: 'id, updatedAt, createdAt, syncState, deletedAt',
      cards: 'id, deckId, dueAt, updatedAt, syncState, deletedAt, *tags',
      cardReviews: 'id, cardId, reviewedAt, updatedAt, syncState, deletedAt',
      outbox: 'id, entityId, entity, status, nextAttemptAt, createdAt',
      meta: 'key',
    });

    // Phase 3: structured lessons and writing submissions.
    this.version(4).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      progress: 'id, skill, updatedAt, createdAt, syncState, deletedAt',
      practice: 'id, kind, performedAt, updatedAt, createdAt, syncState, deletedAt',
      downloads: 'id, url, kind, status, cachedAt',
      vocabulary: 'id, word, dueAt, reviewState, updatedAt, createdAt, syncState, deletedAt, *tags',
      vocabularyExamples: 'id, vocabularyId, position, updatedAt, deletedAt, syncState',
      readingPassages: 'id, level, updatedAt, createdAt, syncState, deletedAt',
      readingResults: 'id, passageId, completedAt, updatedAt, syncState, deletedAt',
      lessons: 'id, kind, level, position, updatedAt, syncState, deletedAt',
      lessonProgress: 'id, lessonId, status, updatedAt, syncState, deletedAt',
      audioLessons: 'id, level, downloadedAt, updatedAt, syncState, deletedAt',
      decks: 'id, updatedAt, createdAt, syncState, deletedAt',
      cards: 'id, deckId, dueAt, updatedAt, syncState, deletedAt, *tags',
      cardReviews: 'id, cardId, reviewedAt, updatedAt, syncState, deletedAt',
      writingSubmissions: 'id, status, kind, updatedAt, createdAt, syncState, deletedAt',
      writingFeedback: 'id, submissionId, createdAt, syncState, deletedAt',
      outbox: 'id, entityId, entity, status, nextAttemptAt, createdAt',
      meta: 'key',
    });

    // Phase 5 and 6: tutor conversations and assessments.
    this.version(5).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      progress: 'id, skill, updatedAt, createdAt, syncState, deletedAt',
      practice: 'id, kind, performedAt, updatedAt, createdAt, syncState, deletedAt',
      downloads: 'id, url, kind, status, cachedAt',
      vocabulary: 'id, word, dueAt, reviewState, updatedAt, createdAt, syncState, deletedAt, *tags',
      vocabularyExamples: 'id, vocabularyId, position, updatedAt, deletedAt, syncState',
      readingPassages: 'id, level, updatedAt, createdAt, syncState, deletedAt',
      readingResults: 'id, passageId, completedAt, updatedAt, syncState, deletedAt',
      lessons: 'id, kind, level, position, updatedAt, syncState, deletedAt',
      lessonProgress: 'id, lessonId, status, updatedAt, syncState, deletedAt',
      audioLessons: 'id, level, downloadedAt, updatedAt, syncState, deletedAt',
      decks: 'id, updatedAt, createdAt, syncState, deletedAt',
      cards: 'id, deckId, dueAt, updatedAt, syncState, deletedAt, *tags',
      cardReviews: 'id, cardId, reviewedAt, updatedAt, syncState, deletedAt',
      writingSubmissions: 'id, status, kind, updatedAt, createdAt, syncState, deletedAt',
      writingFeedback: 'id, submissionId, createdAt, syncState, deletedAt',
      tutorConversations: 'id, updatedAt, createdAt, deletedAt',
      tutorMessages: 'id, conversationId, createdAt',
      assessmentSets: 'id, level, updatedAt, createdAt, deletedAt',
      assessmentAttempts: 'id, setId, status, startedAt, submittedAt',
      outbox: 'id, entityId, entity, status, nextAttemptAt, createdAt',
      meta: 'key',
    });

    this.version(6).stores({
      notes: 'id, updatedAt, createdAt, syncState, archivedAt, pinned, *tags',
      progress: 'id, skill, updatedAt, createdAt, syncState, deletedAt',
      practice: 'id, kind, performedAt, updatedAt, createdAt, syncState, deletedAt',
      downloads: 'id, url, kind, status, cachedAt',
      vocabulary: 'id, word, dueAt, reviewState, updatedAt, createdAt, syncState, deletedAt, *tags',
      vocabularyExamples: 'id, vocabularyId, position, updatedAt, deletedAt, syncState',
      readingPassages: 'id, level, updatedAt, createdAt, syncState, deletedAt',
      readingResults: 'id, passageId, completedAt, updatedAt, syncState, deletedAt',
      lessons: 'id, kind, level, position, updatedAt, syncState, deletedAt',
      lessonProgress: 'id, lessonId, status, updatedAt, syncState, deletedAt',
      audioLessons: 'id, level, downloadedAt, updatedAt, syncState, deletedAt',
      decks: 'id, updatedAt, createdAt, syncState, deletedAt',
      cards: 'id, deckId, dueAt, updatedAt, syncState, deletedAt, *tags',
      cardReviews: 'id, cardId, reviewedAt, updatedAt, syncState, deletedAt',
      writingSubmissions: 'id, status, kind, updatedAt, createdAt, syncState, deletedAt',
      writingFeedback: 'id, submissionId, createdAt, syncState, deletedAt',
      tutorConversations: 'id, updatedAt, createdAt, deletedAt',
      tutorMessages: 'id, conversationId, createdAt',
      assessmentSets: 'id, level, updatedAt, createdAt, deletedAt',
      assessmentAttempts: 'id, setId, status, startedAt, submittedAt',
      documents: 'id, kind, mimeType, updatedAt, createdAt, deletedAt, *tags',
      bookmarks: 'id, href, createdAt, deletedAt',
      studyPlans: 'id, scheduledFor, completed, createdAt, deletedAt',
      learningGoals: 'id, dueDate, completed, createdAt, deletedAt',
      reminders: 'id, dueAt, done, createdAt, deletedAt',
      outbox: 'id, entityId, entity, status, nextAttemptAt, createdAt',
      meta: 'key',
    });
  }
}

let instance: AidolDatabase | null = null;

/** Lazily creates the singleton database so the server bundle never opens it. */
export function getDatabase(): AidolDatabase {
  if (typeof indexedDB === 'undefined') {
    throw new Error('IndexedDB is not available in this environment.');
  }
  if (!instance) {
    instance = new AidolDatabase();
  }
  return instance;
}

/** Used by tests to create an isolated database. */
export function createTestDatabase(name: string): AidolDatabase {
  return new AidolDatabase(name);
}

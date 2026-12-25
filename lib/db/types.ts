/** Local (IndexedDB) record shapes. */

export type SyncState = 'local' | 'pending' | 'synced' | 'conflict';

export interface NoteRecord {
  /** Client generated UUID. Stable across devices once created. */
  id: string;
  userId: string | null;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  archivedAt: string | null;
  deletedAt: string | null;
  /** Local mutation timestamp, millisecond precision ISO string. */
  updatedAt: string;
  createdAt: string;
  /** Last server timestamp known to this device. Null until first push. */
  serverUpdatedAt: string | null;
  /** Server row version, used for optimistic concurrency. Null until first push. */
  serverVersion: number | null;
  syncState: SyncState;
}

export interface ProgressRecord {
  id: string;
  userId: string | null;
  /** Skill area, e.g. grammar, vocabulary, reading, writing, speaking, listening. */
  skill: string;
  title: string;
  completedUnits: number;
  totalUnits: number;
  percent: number;
  lastStudiedAt: string | null;
  deletedAt: string | null;
  updatedAt: string;
  createdAt: string;
  serverUpdatedAt: string | null;
  serverVersion: number | null;
  syncState: SyncState;
}

export interface PracticeRecord {
  id: string;
  userId: string | null;
  /** Practice kind, e.g. study, grammar, vocabulary, reading, writing, speaking, listening, exam, review. */
  kind: string;
  title: string;
  durationMinutes: number | null;
  score: number | null;
  notes: string;
  performedAt: string;
  deletedAt: string | null;
  updatedAt: string;
  createdAt: string;
  serverUpdatedAt: string | null;
  serverVersion: number | null;
  syncState: SyncState;
}

export interface SyncedRecord {
  id: string;
  userId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  serverUpdatedAt: string | null;
  serverVersion: number | null;
  syncState: SyncState;
}

export type ReviewState = 'new' | 'learning' | 'review' | 'known';

export interface VocabularyRecord extends SyncedRecord {
  word: string;
  phonetic: string | null;
  partOfSpeech: string | null;
  definition: string | null;
  translation: string | null;
  level: string | null;
  tags: string[];
  source: string | null;
  reviewState: ReviewState;
  easeFactor: number;
  intervalDays: number;
  dueAt: string | null;
}

export interface VocabularyExampleRecord extends SyncedRecord {
  vocabularyId: string;
  sentence: string;
  source: string | null;
  position: number;
}

export interface ReadingQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ReadingAnswer {
  questionId: string;
  selectedIndex: number | null;
  correct: boolean;
}

export interface ReadingPassageRecord extends SyncedRecord {
  title: string;
  body: string;
  level: string | null;
  wordCount: number | null;
  estimatedMinutes: number | null;
  questions: ReadingQuestion[];
}

export interface ReadingResultRecord extends SyncedRecord {
  passageId: string;
  score: number;
  correctCount: number;
  totalCount: number;
  answers: ReadingAnswer[];
  completedAt: string;
}

export interface LessonRecord extends SyncedRecord {
  title: string;
  summary: string | null;
  content: string;
  objectives: string[];
  examples: { title: string | null; text: string }[];
  exercises: { prompt: string; answer: string | null }[];
  kind: string;
  level: string | null;
  estimatedMinutes: number | null;
  position: number;
  topicId: string | null;
}

export interface WritingSubmissionRecord extends SyncedRecord {
  title: string;
  prompt: string | null;
  body: string;
  kind: string;
  wordCount: number;
  status: string;
}

export interface WritingFeedbackRecord extends SyncedRecord {
  submissionId: string;
  provider: string | null;
  model: string | null;
  summary: string | null;
  corrections: { original: string; suggestion: string; explanation: string }[];
  score: number | null;
}

export interface TutorConversationRecord {
  id: string;
  title: string;
  mode: string;
  documentTitle: string | null;
  documentText: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface TutorMessageRecord {
  id: string;
  conversationId: string;
  role: 'system' | 'user' | 'assistant';
  content: string;
  provider: string | null;
  model: string | null;
  createdAt: string;
}

export interface AssessmentQuestion {
  id: string;
  type: 'mcq' | 'true_false' | 'short_answer' | 'writing';
  prompt: string;
  options: string[];
  correctAnswer: string | null;
  points: number;
  explanation: string | null;
}

export interface AssessmentSetRecord {
  id: string;
  title: string;
  description: string | null;
  level: string | null;
  timeLimitMinutes: number | null;
  questions: AssessmentQuestion[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AssessmentAttemptRecord {
  id: string;
  setId: string;
  status: 'in_progress' | 'submitted';
  answers: Record<string, string>;
  score: number | null;
  correctCount: number;
  totalCount: number;
  startedAt: string;
  submittedAt: string | null;
  timeSpentSeconds: number;
}

export interface DocumentRecord {
  id: string;
  title: string;
  kind: string;
  mimeType: string;
  size: number;
  tags: string[];
  text: string | null;
  blob: Blob | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BookmarkRecord {
  id: string;
  title: string;
  href: string;
  note: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface StudyPlanRecord {
  id: string;
  title: string;
  description: string | null;
  scheduledFor: string;
  durationMinutes: number | null;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface LearningGoalRecord {
  id: string;
  title: string;
  target: string | null;
  progress: number;
  dueDate: string | null;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ReminderRecord {
  id: string;
  title: string;
  message: string | null;
  dueAt: string;
  done: boolean;
  createdAt: string;
  deletedAt: string | null;
}

export interface LessonProgressRecord extends SyncedRecord {
  lessonId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  percentComplete: number;
  lastPosition: number;
  completedAt: string | null;
}

export interface AudioLessonRecord extends SyncedRecord {
  title: string;
  transcript: string | null;
  level: string | null;
  storagePath: string | null;
  durationSeconds: number | null;
  downloadedAt: string | null;
  downloadedBytes: number | null;
}

export interface DeckRecord extends SyncedRecord {
  title: string;
  description: string | null;
  source: string | null;
}

export interface CardRecord extends SyncedRecord {
  deckId: string;
  front: string;
  back: string;
  tags: string[];
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  dueAt: string;
  suspended: boolean;
}

export interface CardReviewRecord extends SyncedRecord {
  cardId: string;
  rating: number;
  reviewedAt: string;
  durationMs: number | null;
}

export interface DownloadRecord {
  /** Cache key, usually the route URL. */
  id: string;
  url: string;
  label: string;
  kind: 'page' | 'content';
  sizeBytes: number | null;
  cachedAt: string;
  status: 'cached' | 'downloading' | 'failed';
  error: string | null;
}

export type OutboxEntity =
  | 'note'
  | 'progress'
  | 'practice'
  | 'vocabulary'
  | 'vocabularyExample'
  | 'readingPassage'
  | 'readingResult'
  | 'lesson'
  | 'lessonProgress'
  | 'audioLesson'
  | 'deck'
  | 'card'
  | 'cardReview';
export type OutboxAction = 'create' | 'update' | 'delete';
export type OutboxStatus = 'pending' | 'inflight' | 'failed' | 'dead';

export interface OutboxRecord {
  /** Idempotency key sent to the server. Unique per device. */
  id: string;
  entity: OutboxEntity;
  entityId: string;
  action: OutboxAction;
  /** Full record snapshot at the time of the edit. */
  payload: Record<string, unknown>;
  /** Server updated_at the edit was based on. Null for new records. */
  baseServerUpdatedAt: string | null;
  /** Server row version the edit was based on. Null for new records. */
  baseServerVersion: number | null;
  status: OutboxStatus;
  attempts: number;
  lastError: string | null;
  /** ISO timestamp for the next retry. */
  nextAttemptAt: string;
  createdAt: string;
}

export interface MetaRecord {
  key: string;
  value: string;
}
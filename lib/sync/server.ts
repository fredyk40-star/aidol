import 'server-only';

import type { RemoteNote, RemoteProgress, RemotePractice } from '@/lib/sync/types';

export interface NoteRow {
  id: string;
  user_id: string;
  title: string;
  body: string;
  tags: string[] | null;
  pinned: boolean;
  archived_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export const NOTE_COLUMNS =
  'id, user_id, title, body, tags, pinned, archived_at, deleted_at, created_at, updated_at, version';

export function rowToRemote(row: NoteRow): RemoteNote {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    tags: row.tags ?? [],
    pinned: row.pinned,
    archivedAt: row.archived_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

// ---------------------------------------------------------------------------
// Progress (learning_progress table)
// ---------------------------------------------------------------------------

export interface ProgressRow {
  id: string;
  user_id: string;
  skill: string;
  title: string;
  completed_units: number;
  total_units: number;
  percent: number;
  last_studied_at: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export const PROGRESS_COLUMNS =
  'id, user_id, skill, title, completed_units, total_units, percent, last_studied_at, deleted_at, created_at, updated_at, version';

export function progressRowToRemote(row: ProgressRow): RemoteProgress {
  return {
    id: row.id,
    skill: row.skill,
    title: row.title,
    completedUnits: row.completed_units,
    totalUnits: row.total_units,
    percent: row.percent,
    lastStudiedAt: row.last_studied_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

// ---------------------------------------------------------------------------
// Practice (practice_logs table)
// ---------------------------------------------------------------------------

export interface PracticeRow {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  duration_minutes: number | null;
  score: number | null;
  notes: string;
  performed_at: string;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  version: number;
}

export const PRACTICE_COLUMNS =
  'id, user_id, kind, title, duration_minutes, score, notes, performed_at, deleted_at, created_at, updated_at, version';

export function practiceRowToRemote(row: PracticeRow): RemotePractice {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    durationMinutes: row.duration_minutes,
    score: row.score,
    notes: row.notes,
    performedAt: row.performed_at,
    deletedAt: row.deleted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    version: row.version,
  };
}

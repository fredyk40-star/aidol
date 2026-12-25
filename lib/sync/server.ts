import 'server-only';

import type { RemoteNote } from '@/lib/sync/types';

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

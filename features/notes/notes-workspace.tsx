'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '@/components/ui/button';
import { SearchIcon, PlusIcon, NotesIcon } from '@/components/ui/icons';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';
import { cn } from '@/lib/utils/cn';
import type { NoteRecord } from '@/lib/db/types';
import { createNote, listNotes } from '@/features/notes/note-service';
import { NoteEditor } from '@/features/notes/note-editor';

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = Date.now();
  const diff = now - date.getTime();
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} min ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} h ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function preview(note: NoteRecord): string {
  const body = note.body.replace(/\s+/g, ' ').trim();
  if (body.length === 0) return 'Empty note';
  return body.length > 90 ? `${body.slice(0, 90)}…` : body;
}

export function NotesWorkspace({ userId }: { userId: string | null }) {
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(true);
  const [creating, setCreating] = useState(false);

  const notes = useLiveQuery(() => listNotes(), []);

  const filtered = useMemo(() => {
    if (!notes) return [];
    const term = search.trim().toLowerCase();

    return notes
      .filter((note) => note.deletedAt === null)
      .filter((note) => (showArchived ? note.archivedAt !== null : note.archivedAt === null))
      .filter((note) => {
        if (term.length === 0) return true;
        return (
          note.title.toLowerCase().includes(term) ||
          note.body.toLowerCase().includes(term) ||
          note.tags.some((tag) => tag.toLowerCase().includes(term))
        );
      });
  }, [notes, search, showArchived]);

  const selected = notes?.find((note) => note.id === selectedId) ?? null;

  const handleCreate = async () => {
    setCreating(true);
    try {
      const note = await createNote(userId);
      setSelectedId(note.id);
      setListOpen(false);
    } finally {
      setCreating(false);
    }
  };

  if (notes === undefined) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className={cn('space-y-3', !listOpen && 'hidden lg:block')}>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <SearchIcon
              width={16}
              height={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-content-faint"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search notes"
              aria-label="Search notes"
              className="h-11 w-full rounded-xl border border-line bg-base-sunken pl-9 pr-3 text-sm text-content placeholder:text-content-faint focus:border-emerald-500/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            />
          </div>
          <Button onClick={() => void handleCreate()} disabled={creating} aria-label="New note">
            <PlusIcon width={16} height={16} />
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            aria-pressed={!showArchived}
            className={cn(
              'rounded-full border px-3 py-1 font-medium transition-colors',
              !showArchived
                ? 'border-emerald-500/40 bg-emerald-500/15 text-blue-200'
                : 'border-line text-content-muted hover:text-content',
            )}
          >
            Active
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            aria-pressed={showArchived}
            className={cn(
              'rounded-full border px-3 py-1 font-medium transition-colors',
              showArchived
                ? 'border-emerald-500/40 bg-emerald-500/15 text-blue-200'
                : 'border-line text-content-muted hover:text-content',
            )}
          >
            Archived
          </button>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<NotesIcon width={26} height={26} />}
            title={search.length > 0 ? 'No notes match your search' : 'No notes yet'}
            description={
              search.length > 0
                ? 'Try another word, or clear the search field.'
                : 'Create your first note. It saves on this device and syncs later.'
            }
            action={
              search.length === 0 ? (
                <Button size="sm" onClick={() => void handleCreate()}>
                  New note
                </Button>
              ) : null
            }
          />
        ) : (
          <ul className="space-y-2">
            {filtered.map((note) => (
              <li key={note.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(note.id);
                    setListOpen(false);
                  }}
                  aria-current={note.id === selectedId ? 'true' : undefined}
                  className={cn(
                    'w-full rounded-xl border px-3.5 py-3 text-left transition-colors',
                    note.id === selectedId
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-line bg-surface/60 hover:border-line-strong hover:bg-surface-hover',
                  )}
                >
                  <div className="flex items-center gap-2">
                    {note.pinned ? (
                      <span aria-label="Pinned" className="text-blue-300">
                        ★
                      </span>
                    ) : null}
                    <span className="truncate text-sm font-medium text-content">
                      {note.title || 'Untitled note'}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-content-muted">{preview(note)}</p>
                  <p className="mt-1.5 text-2xs text-content-faint">
                    {formatDate(note.updatedAt)}
                    {note.serverUpdatedAt ? '' : ' · not synced'}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={cn('min-h-[60vh]', listOpen && 'hidden lg:block')}>
        {selected ? (
          <NoteEditor
            note={selected}
            onDeleted={() => {
              setSelectedId(null);
              setListOpen(true);
            }}
            onClose={() => setListOpen(true)}
          />
        ) : (
          <EmptyState
            className="h-full"
            icon={<NotesIcon width={26} height={26} />}
            title="Select a note"
            description="Choose a note from the list, or create a new one."
            action={
              <Button size="sm" variant="secondary" onClick={() => void handleCreate()}>
                New note
              </Button>
            }
          />
        )}
      </div>
    </div>
  );
}

export function NotesErrorBoundaryFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <ErrorState
      title="Notes could not load"
      description="This browser may block local storage. Check that IndexedDB is available and reload."
      onRetry={onRetry}
    />
  );
}

'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { NoteRecord } from '@/lib/db/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { PinIcon, TrashIcon } from '@/components/ui/icons';
import { Spinner } from '@/components/ui/states';
import { cn } from '@/lib/utils/cn';
import type { NoteDraft } from '@/lib/validation/note';
import { deleteNote, saveNote, setArchived, setPinned } from '@/features/notes/note-service';

type SavePhase = 'idle' | 'saving' | 'saved' | 'error';

function syncBadge(note: NoteRecord) {
  if (note.serverUpdatedAt) {
    return <Badge tone="success">Synced</Badge>;
  }
  return <Badge tone="warning">On this device</Badge>;
}

export function NoteEditor({
  note,
  onDeleted,
  onClose,
}: {
  note: NoteRecord;
  onDeleted: () => void;
  onClose?: () => void;
}) {
  const [draft, setDraft] = useState<NoteDraft>({
    title: note.title,
    body: note.body,
    tags: note.tags,
  });
  const [tagsText, setTagsText] = useState(note.tags.join(', '));
  const [phase, setPhase] = useState<SavePhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const dirty = useRef(false);
  const noteId = note.id;

  // Load the selected note only when the selection changes, so typing is never
  // overwritten by a background refresh.
  useEffect(() => {
    setDraft({ title: note.title, body: note.body, tags: note.tags });
    setTagsText(note.tags.join(', '));
    setPhase('idle');
    setError(null);
    setConfirmDelete(false);
    dirty.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId]);

  const persist = useCallback(
    async (next: NoteDraft) => {
      setPhase('saving');
      const result = await saveNote(noteId, next);
      if (result.ok) {
        setPhase('saved');
        setError(null);
      } else {
        setPhase('error');
        setError(result.error);
      }
    },
    [noteId],
  );

  useEffect(() => {
    if (!dirty.current) return;

    const timer = window.setTimeout(() => {
      void persist(draft);
    }, 700);

    return () => window.clearTimeout(timer);
  }, [draft, persist]);

  const update = (patch: Partial<NoteDraft>) => {
    dirty.current = true;
    setDraft((previous) => ({ ...previous, ...patch }));
  };

  const handleDelete = async () => {
    await deleteNote(noteId);
    onDeleted();
  };

  return (
    <section className="surface-panel flex h-full flex-col" aria-label="Note editor">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          {onClose ? (
            <Button variant="ghost" size="sm" onClick={onClose} className="lg:hidden">
              Back
            </Button>
          ) : null}
          {syncBadge(note)}
          {note.archivedAt ? <Badge>Archived</Badge> : null}
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={note.pinned}
            onClick={() => void setPinned(note.id, !note.pinned)}
            title={note.pinned ? 'Unpin note' : 'Pin note'}
          >
            <PinIcon
              width={16}
              height={16}
              className={note.pinned ? 'text-violet-300' : undefined}
            />
            {note.pinned ? 'Pinned' : 'Pin'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void setArchived(note.id, !note.archivedAt)}
          >
            {note.archivedAt ? 'Unarchive' : 'Archive'}
          </Button>
          {confirmDelete ? (
            <div className="flex items-center gap-1">
              <Button variant="danger" size="sm" onClick={() => void handleDelete()}>
                Delete
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmDelete(true)}
              title="Delete note"
            >
              <TrashIcon width={16} height={16} />
              <span className="sr-only">Delete note</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <Input
          label="Title"
          placeholder="Optional. The first line is used if empty."
          value={draft.title}
          maxLength={300}
          onChange={(event) => update({ title: event.target.value })}
        />

        <Textarea
          label="Note"
          placeholder="Write your note. It saves on this device as you type."
          value={draft.body}
          className="min-h-[240px]"
          maxLength={100000}
          onChange={(event) => update({ body: event.target.value })}
        />

        <Input
          label="Tags"
          hint="Separate tags with commas."
          placeholder="grammar, past tense"
          value={tagsText}
          onChange={(event) => {
            const text = event.target.value;
            setTagsText(text);
            update({
              tags: text
                .split(',')
                .map((tag) => tag.trim().replace(/^#/, ''))
                .filter((tag) => tag.length > 0 && tag.length <= 40)
                .slice(0, 30),
            });
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-xs">
        <span
          aria-live="polite"
          className={cn(
            phase === 'error' ? 'text-danger' : 'text-content-faint',
            'inline-flex items-center gap-2',
          )}
        >
          {phase === 'saving' ? <Spinner label="Saving" /> : null}
          {phase === 'saved' ? 'Saved on this device' : null}
          {phase === 'idle' ? 'Changes save automatically' : null}
          {phase === 'error' ? (error ?? 'Could not save') : null}
        </span>
        <span className="text-content-faint">
          {draft.body.trim().length > 0
            ? `${draft.body.trim().split(/\s+/).length} words`
            : 'Empty note'}
        </span>
      </div>
    </section>
  );
}

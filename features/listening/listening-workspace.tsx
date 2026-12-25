'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { PlusIcon, TrashIcon } from '@/components/ui/icons';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { formatBytes } from '@/lib/offline/storage';
import {
  audioPlaybackUrl,
  createAudioLesson,
  deleteAudioLesson,
  downloadAudioLesson,
  listAudioLessons,
} from '@/features/listening/listening-service';

const LEVELS = ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function ListeningWorkspace() {
  const lessons = useLiveQuery(() => listAudioLessons(), []);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [transcript, setTranscript] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [playbackUrl, setPlaybackUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (playbackUrl?.startsWith('blob:')) URL.revokeObjectURL(playbackUrl);
    };
  }, [playbackUrl]);

  if (lessons === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const handleCreate = async () => {
    setError(null);
    try {
      await createAudioLesson({
        title,
        level: level || null,
        transcript,
        storagePath: audioUrl.trim() || null,
      });
      setTitle('');
      setLevel('');
      setAudioUrl('');
      setTranscript('');
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this lesson.');
    }
  };

  const handleDownload = async (id: string, file?: File) => {
    setError(null);
    setBusyId(id);
    try {
      await downloadAudioLesson(id, file);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not cache this audio.');
    } finally {
      setBusyId(null);
    }
  };

  const handlePlay = async (id: string, remoteUrl: string | null) => {
    if (playbackUrl?.startsWith('blob:')) URL.revokeObjectURL(playbackUrl);
    setError(null);
    try {
      const url = await audioPlaybackUrl(id, remoteUrl);
      if (!url) {
        setError('Download the audio first, or add an audio URL.');
        return;
      }
      setPlaybackUrl(url);
      setActiveId(id);
    } catch {
      setError('Could not open the audio.');
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <Card>
        <CardHeader
          title="Audio lessons"
          description={`${lessons.length} lesson${lessons.length === 1 ? '' : 's'} saved.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
              <PlusIcon width={14} height={14} /> Add lesson
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {showForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Level</span>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {LEVELS.map((value) => (
                      <option key={value} value={value}>{value || 'Any level'}</option>
                    ))}
                  </select>
                </label>
              </div>
              <Input
                label="Audio URL (optional)"
                value={audioUrl}
                onChange={(e) => setAudioUrl(e.target.value)}
                placeholder="https://…/lesson.mp3"
                hint="You can also attach a local audio file after saving the lesson."
              />
              <Textarea
                label="Transcript (optional)"
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleCreate()}>Save lesson</Button>
                <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </div>
          ) : null}

          {lessons.length === 0 ? (
            <EmptyState
              title="No audio lessons yet"
              description="Add a lesson, then cache its audio so you can listen and read the transcript offline."
            />
          ) : (
            <ul className="space-y-3">
              {lessons.map((lesson) => (
                <li key={lesson.id} className="rounded-xl border border-line p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-content">{lesson.title}</p>
                      <p className="text-xs text-content-muted">
                        {lesson.level ? `${lesson.level} · ` : ''}
                        {lesson.downloadedAt
                          ? `Cached offline${lesson.downloadedBytes ? ` (${formatBytes(lesson.downloadedBytes)})` : ''}`
                          : 'Not cached offline'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {lesson.downloadedAt ? <Badge tone="success">Offline ready</Badge> : null}
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${lesson.title}`}
                        onClick={() => {
                          if (activeId === lesson.id) {
                            setActiveId(null);
                            setPlaybackUrl(null);
                          }
                          void deleteAudioLesson(lesson.id);
                        }}
                      >
                        <TrashIcon width={15} height={15} />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void handlePlay(lesson.id, lesson.storagePath)}>
                      Play
                    </Button>
                    <Button size="sm" disabled={busyId === lesson.id} onClick={() => void handleDownload(lesson.id)}>
                      {busyId === lesson.id ? 'Downloading…' : 'Download audio'}
                    </Button>
                    <label className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-line px-3 text-sm font-medium text-content-muted transition-colors hover:bg-surface-hover hover:text-content">
                      Attach file
                      <input
                        type="file"
                        accept="audio/*"
                        className="sr-only"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void handleDownload(lesson.id, file);
                          event.target.value = '';
                        }}
                      />
                    </label>
                    <Button size="sm" variant="ghost" onClick={() => setActiveId(activeId === lesson.id ? null : lesson.id)}>
                      {activeId === lesson.id ? 'Hide transcript' : 'Transcript'}
                    </Button>
                  </div>

                  {activeId === lesson.id ? (
                    <div className="mt-3 space-y-3 border-t border-line pt-3">
                      {playbackUrl ? (
                        <audio controls src={playbackUrl} className="w-full" aria-label={lesson.title} />
                      ) : null}
                      <p className="whitespace-pre-wrap text-sm leading-7 text-content-muted">
                        {lesson.transcript ?? 'No transcript added for this lesson.'}
                      </p>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { PlusIcon, TrashIcon } from '@/components/ui/icons';
import { EmptyState, Skeleton } from '@/components/ui/states';
import {
  createLesson,
  deleteLesson,
  LESSON_KINDS,
  listLessonProgress,
  listLessons,
  saveLessonProgress,
  seedSampleLessons,
} from '@/features/lessons/lessons-service';

const LEVELS = ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function LessonsWorkspace() {
  const lessons = useLiveQuery(() => listLessons(), []);
  const progress = useLiveQuery(() => listLessonProgress(), []);

  const [kindFilter, setKindFilter] = useState('all');
  const [pathLevel, setPathLevel] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [showForm, setShowForm] = useState(false);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // New lesson form
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [kind, setKind] = useState('grammar');
  const [level, setLevel] = useState('');
  const [minutes, setMinutes] = useState('10');

  if (lessons === undefined || progress === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const inPath = (lesson: (typeof lessons)[number]) => {
    if (pathLevel === 'all') return true;
    const level = lesson.level ?? '';
    if (pathLevel === 'beginner') return level === 'A1' || level === 'A2';
    if (pathLevel === 'intermediate') return level === 'B1' || level === 'B2';
    return level === 'C1' || level === 'C2';
  };
  const visible = lessons.filter(
    (lesson) =>
      (kindFilter === 'all' || lesson.kind === kindFilter) && inPath(lesson),
  );
  const activeLesson = lessons.find((lesson) => lesson.id === activeLessonId) ?? null;
  const activeProgress = progress.find((item) => item.lessonId === activeLessonId) ?? null;

  const handleCreate = async () => {
    setError(null);
    try {
      const lesson = await createLesson({
        title,
        summary,
        content,
        kind,
        level: level || null,
        estimatedMinutes: minutes === '' ? null : Number(minutes),
        position: lessons.length,
      });
      setActiveLessonId(lesson.id);
      setTitle('');
      setSummary('');
      setContent('');
      setLevel('');
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this lesson.');
    }
  };

  const handleProgress = async (percent: number) => {
    if (!activeLesson) return;
    await saveLessonProgress(activeLesson.id, { percentComplete: percent });
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError(null);
    try {
      await seedSampleLessons();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load sample lessons.');
    } finally {
      setSeeding(false);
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
          title="Lesson library"
          description={`${lessons.length} lesson${lessons.length === 1 ? '' : 's'} on this device.`}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => void handleSeed()} disabled={seeding}>
                {seeding ? 'Loading…' : 'Load sample lessons'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
                <PlusIcon width={14} height={14} /> Add lesson
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-4">
          {showForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Past simple vs present perfect" />
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Kind</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {LESSON_KINDS.map((value) => (
                      <option key={value} value={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <Input label="Summary" value={summary} onChange={(e) => setSummary(e.target.value)} />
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
                <Input label="Estimated minutes" type="number" min={1} max={480} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
              </div>
              <Textarea
                label="Lesson content"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the explanation, rules and examples…"
                className="min-h-40"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleCreate()}>Save lesson</Button>
                <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wide text-content-faint">Learning path</p>
            <div className="flex flex-wrap gap-2">
              {(['all', 'beginner', 'intermediate', 'advanced'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPathLevel(value)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    pathLevel === value
                      ? 'border-emerald-500/40 bg-emerald-600 text-white'
                      : 'border-line text-content-muted hover:text-content'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {['all', ...LESSON_KINDS].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setKindFilter(value)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  kindFilter === value
                    ? 'border-emerald-500/40 bg-emerald-600 text-white'
                    : 'border-line text-content-muted hover:text-content'
                }`}
              >
                {value}
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title="No lessons yet"
              description="Add a grammar or study lesson to read it offline and track your progress."
            />
          ) : (
            <ul className="space-y-2">
              {visible.map((lesson) => {
                const itemProgress = progress.find((item) => item.lessonId === lesson.id);
                return (
                  <li key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
                    <div>
                      <p className="text-sm font-semibold text-content">{lesson.title}</p>
                      <p className="text-xs text-content-muted">
                        <span className="capitalize">{lesson.kind}</span>
                        {lesson.level ? ` · ${lesson.level}` : ''}
                        {lesson.estimatedMinutes ? ` · ${lesson.estimatedMinutes} min` : ''}
                        {itemProgress ? ` · ${itemProgress.percentComplete}% complete` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {itemProgress?.status === 'completed' ? <Badge tone="success">Completed</Badge> : null}
                      <Button size="sm" variant="secondary" onClick={() => setActiveLessonId(lesson.id)}>
                        Open
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={`Delete ${lesson.title}`} onClick={() => void deleteLesson(lesson.id)}>
                        <TrashIcon width={15} height={15} />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      {activeLesson ? (
        <Card>
          <CardHeader
            title={activeLesson.title}
            description={activeLesson.summary ?? undefined}
            action={<Button size="sm" variant="ghost" onClick={() => setActiveLessonId(null)}>Close</Button>}
          />
          <CardBody className="space-y-5">
            {activeLesson.objectives.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-content">Learning objectives</p>
                <ul className="list-disc space-y-1 pl-5 text-sm text-content-muted">
                  {activeLesson.objectives.map((objective, index) => (
                    <li key={index}>{objective}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="space-y-3 whitespace-pre-wrap text-sm leading-7 text-content">
              {activeLesson.content.split(/\n\s*\n/).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            {activeLesson.examples.length > 0 ? (
              <div className="space-y-2 border-t border-line pt-4">
                <p className="text-sm font-semibold text-content">Examples</p>
                <ul className="space-y-2">
                  {activeLesson.examples.map((example, index) => (
                    <li key={index} className="rounded-lg border border-line p-3 text-sm">
                      {example.title ? <p className="font-medium text-content">{example.title}</p> : null}
                      <p className="text-content-muted">{example.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {activeLesson.exercises.length > 0 ? (
              <div className="space-y-2 border-t border-line pt-4">
                <p className="text-sm font-semibold text-content">Exercises</p>
                <ul className="space-y-2">
                  {activeLesson.exercises.map((exercise, index) => (
                    <li key={index} className="rounded-lg border border-line p-3 text-sm">
                      <p className="text-content">{index + 1}. {exercise.prompt}</p>
                      {exercise.answer ? (
                        <p className="mt-1 text-xs text-content-faint">Answer: {exercise.answer}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              {(() => {
                const index = visible.findIndex((item) => item.id === activeLesson.id);
                const prev = index > 0 ? visible[index - 1] : null;
                const next = index >= 0 && index < visible.length - 1 ? visible[index + 1] : null;
                return (
                  <>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!prev}
                      onClick={() => prev && setActiveLessonId(prev.id)}
                    >
                      Previous lesson
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!next}
                      onClick={() => next && setActiveLessonId(next.id)}
                    >
                      Next lesson
                    </Button>
                  </>
                );
              })()}
            </div>

            <div className="space-y-2 border-t border-line pt-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-content-muted">Progress</span>
                <span className="text-content">{activeProgress?.percentComplete ?? 0}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-surface-strong">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${activeProgress?.percentComplete ?? 0}%` }}
                />
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Button size="sm" variant="secondary" onClick={() => void handleProgress(50)}>
                  Mark in progress
                </Button>
                <Button size="sm" onClick={() => void handleProgress(100)}>
                  Mark complete
                </Button>
                <Button size="sm" variant="ghost" onClick={() => void handleProgress(0)}>
                  Reset
                </Button>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/field';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { TrashIcon, PlusIcon } from '@/components/ui/icons';
import {
  createProgress,
  deletePractice,
  deleteProgress,
  listPractice,
  listProgress,
  logPractice,
  updateProgress,
} from '@/features/progress/progress-service';

const SKILLS = ['grammar', 'vocabulary', 'reading', 'writing', 'speaking', 'listening', 'overall'];
const KINDS = ['study', 'grammar', 'vocabulary', 'reading', 'writing', 'speaking', 'listening', 'exam', 'review'];

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function ProgressWorkspace({ userId }: { userId: string | null }) {
  const progress = useLiveQuery(() => listProgress(), []);
  const practice = useLiveQuery(() => listPractice(), []);

  const [showProgressForm, setShowProgressForm] = useState(false);
  const [showPracticeForm, setShowPracticeForm] = useState(false);

  // progress form state
  const [skill, setSkill] = useState('grammar');
  const [progressTitle, setProgressTitle] = useState('');
  const [totalUnits, setTotalUnits] = useState('10');
  const [savingProgress, setSavingProgress] = useState(false);

  // practice form state
  const [kind, setKind] = useState('study');
  const [practiceTitle, setPracticeTitle] = useState('');
  const [duration, setDuration] = useState('15');
  const [score, setScore] = useState('');
  const [notes, setNotes] = useState('');
  const [savingPractice, setSavingPractice] = useState(false);

  const handleCreateProgress = async () => {
    setSavingProgress(true);
    try {
      await createProgress({
        userId,
        skill,
        title: progressTitle,
        totalUnits: Number(totalUnits) || 10,
      });
      setProgressTitle('');
      setShowProgressForm(false);
    } finally {
      setSavingProgress(false);
    }
  };

  const handleLogPractice = async () => {
    setSavingPractice(true);
    try {
      await logPractice({
        userId,
        kind,
        title: practiceTitle,
        durationMinutes: duration === '' ? null : Number(duration),
        score: score === '' ? null : Number(score),
        notes,
      });
      setPracticeTitle('');
      setNotes('');
      setShowPracticeForm(false);
    } finally {
      setSavingPractice(false);
    }
  };

  if (progress === undefined || practice === undefined) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Progress */}
      <Card>
        <CardHeader
          title="Learning progress"
          description="Track units you have completed for each skill. Saved on this device."
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowProgressForm((v) => !v)}>
              <PlusIcon width={14} height={14} /> Add
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {showProgressForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Skill</span>
                  <select
                    value={skill}
                    onChange={(e) => setSkill(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {SKILLS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <Input
                  label="Title"
                  value={progressTitle}
                  onChange={(e) => setProgressTitle(e.target.value)}
                  placeholder="e.g. Past tense exercises"
                />
                <Input
                  label="Total units"
                  type="number"
                  min={1}
                  value={totalUnits}
                  onChange={(e) => setTotalUnits(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => void handleCreateProgress()}
                  disabled={savingProgress}
                >
                  {savingProgress ? 'Saving…' : 'Save'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowProgressForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {progress.length === 0 ? (
            <EmptyState
              title="No progress tracked yet"
              description="Add a progress item to see how far you have come."
            />
          ) : (
            <ul className="space-y-3">
              {progress.map((item) => (
                <li key={item.id} className="rounded-xl border border-line bg-surface/60 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-content">{item.title}</p>
                      <p className="text-xs text-content-faint">{item.skill}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={item.syncState === 'synced' ? 'success' : 'neutral'}>
                        {item.syncState}
                      </Badge>
                      <button
                        type="button"
                        aria-label="Delete progress"
                        onClick={() => void deleteProgress(item.id)}
                        className="text-content-faint hover:text-danger"
                      >
                        <TrashIcon width={16} height={16} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs text-content-muted">
                      <span>
                        {item.completedUnits} / {item.totalUnits} units
                      </span>
                      <span>{item.percent}%</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-base-sunken">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        void updateProgress(item.id, {
                          completedUnits: item.completedUnits + 1,
                        })
                      }
                      disabled={item.completedUnits >= item.totalUnits}
                    >
                      +1 unit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void updateProgress(item.id, { completedUnits: item.totalUnits })
                      }
                      disabled={item.completedUnits >= item.totalUnits}
                    >
                      Mark complete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {/* Practice */}
      <Card>
        <CardHeader
          title="Practice log"
          description="Record practice sessions. They stay on this device and sync when online."
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowPracticeForm((v) => !v)}>
              <PlusIcon width={14} height={14} /> Log
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {showPracticeForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Kind</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {KINDS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>
                <Input
                  label="Title"
                  value={practiceTitle}
                  onChange={(e) => setPracticeTitle(e.target.value)}
                  placeholder="e.g. Reading comprehension set 2"
                />
                <Input
                  label="Minutes"
                  type="number"
                  min={0}
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
                <Input
                  label="Score (0-100, optional)"
                  type="number"
                  min={0}
                  max={100}
                  value={score}
                  onChange={(e) => setScore(e.target.value)}
                />
              </div>
              <label className="space-y-1.5 text-sm">
                <span className="block font-medium text-content">Notes</span>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full rounded-xl border border-line bg-base-sunken px-3.5 py-3 text-content"
                  placeholder="What went well, what to review…"
                />
              </label>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  onClick={() => void handleLogPractice()}
                  disabled={savingPractice}
                >
                  {savingPractice ? 'Saving…' : 'Save'}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowPracticeForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {practice.length === 0 ? (
            <EmptyState
              title="No practice logged yet"
              description="Log a session to build a record of your study."
            />
          ) : (
            <ul className="space-y-2">
              {practice.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface/60 p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-content">{entry.title}</p>
                    <p className="text-xs text-content-faint">
                      {entry.kind} · {entry.durationMinutes ?? 0} min
                      {entry.score !== null ? ` · ${entry.score}/100` : ''}
                    </p>
                    {entry.notes ? (
                      <p className="mt-1 text-xs text-content-muted">{entry.notes}</p>
                    ) : null}
                    <p className="mt-1 text-2xs text-content-faint">
                      {formatDate(entry.performedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={entry.syncState === 'synced' ? 'success' : 'neutral'}>
                      {entry.syncState}
                    </Badge>
                    <button
                      type="button"
                      aria-label="Delete practice entry"
                      onClick={() => void deletePractice(entry.id)}
                      className="text-content-faint hover:text-danger"
                    >
                      <TrashIcon width={16} height={16} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

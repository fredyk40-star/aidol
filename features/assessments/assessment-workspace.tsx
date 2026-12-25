'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { EmptyState, Skeleton } from '@/components/ui/states';
import {
  createAssessmentSet,
  deleteAssessmentSet,
  listAssessmentSets,
  listAttempts,
  performanceReport,
  saveAnswer,
  startAttempt,
  submitAttempt,
  type AssessmentQuestion,
} from '@/features/assessments/assessment-service';

const QUESTION_TYPES = ['mcq', 'true_false', 'short_answer', 'writing'] as const;

export function AssessmentWorkspace() {
  const sets = useLiveQuery(() => listAssessmentSets(), []);
  const attempts = useLiveQuery(() => listAttempts(), []);
  const report = useLiveQuery(() => performanceReport(), []);
  const [activeSetId, setActiveSetId] = useState<string | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [level, setLevel] = useState('');
  const [timeLimit, setTimeLimit] = useState('');
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [qPrompt, setQPrompt] = useState('');
  const [qType, setQType] = useState<(typeof QUESTION_TYPES)[number]>('mcq');
  const [qOptions, setQOptions] = useState('');
  const [qAnswer, setQAnswer] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!activeAttemptId) {
      setRemaining(null);
      return;
    }
    const attempt = attempts?.find((item) => item.id === activeAttemptId);
    const set = sets?.find((item) => item.id === attempt?.setId);
    if (!set?.timeLimitMinutes) return;
    const end = Date.parse(attempt!.startedAt) + set.timeLimitMinutes * 60_000;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.round((end - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds <= 0) {
        window.clearInterval(timer);
        void handleSubmit();
      }
    }, 1000);
    return () => window.clearInterval(timer);
      }, [activeAttemptId, attempts, sets]); // eslint-disable-line react-hooks/exhaustive-deps

  if (sets === undefined || attempts === undefined || report === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const activeSet = sets.find((item) => item.id === activeSetId) ?? null;
  const activeAttempt = attempts.find((item) => item.id === activeAttemptId) ?? null;
  const submittedAttempt = activeAttempt?.status === 'submitted' ? activeAttempt : null;

  const handleAddQuestion = () => {
    const options = qType === 'mcq'
      ? qOptions.split('\n').map((line) => line.trim()).filter(Boolean)
      : qType === 'true_false'
        ? ['True', 'False']
        : [];
    if (!qPrompt.trim()) {
      setError('Enter a question prompt.');
      return;
    }
    if (qType === 'mcq' && options.length < 2) {
      setError('Enter at least two options.');
      return;
    }
    setError(null);
    setQuestions((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        type: qType,
        prompt: qPrompt.trim().slice(0, 4000),
        options,
        correctAnswer: qAnswer.trim() || null,
        points: 1,
        explanation: null,
      },
    ]);
    setQPrompt('');
    setQOptions('');
    setQAnswer('');
  };

  const handleCreate = async () => {
    if (questions.length === 0) {
      setError('Add at least one question.');
      return;
    }
    setError(null);
    try {
      const set = await createAssessmentSet({
        title,
        description,
        level: level || null,
        timeLimitMinutes: timeLimit ? Number(timeLimit) : null,
        questions,
      });
      setActiveSetId(set.id);
      setTitle('');
      setDescription('');
      setLevel('');
      setTimeLimit('');
      setQuestions([]);
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this assessment.');
    }
  };

  const handleStart = async (setId: string) => {
    setError(null);
    try {
      const attempt = await startAttempt(setId);
      setActiveSetId(setId);
      setActiveAttemptId(attempt.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start this attempt.');
    }
  };

  const handleAnswer = async (questionId: string, answer: string) => {
    if (!activeAttemptId) return;
    await saveAnswer(activeAttemptId, questionId, answer);
  };

  const handleSubmit = async () => {
    if (!activeAttemptId) return;
    setError(null);
    try {
      await submitAttempt(activeAttemptId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not submit this attempt.');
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
          title="Assessments"
          description={`${sets.length} set${sets.length === 1 ? '' : 's'} on this device.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
              New assessment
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
                    <option value="">Any level</option>
                    {['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <Input label="Time limit (minutes)" type="number" value={timeLimit} onChange={(e) => setTimeLimit(e.target.value)} />
              </div>
              <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />

              <div className="space-y-3 rounded-xl border border-line p-3">
                <p className="text-sm font-medium text-content">Questions ({questions.length})</p>
                {questions.map((question, index) => (
                  <div key={question.id} className="rounded-lg border border-line p-3 text-sm">
                    <p className="font-medium text-content">
                      {index + 1}. {question.prompt}
                    </p>
                    <p className="text-xs text-content-faint">{question.type}</p>
                  </div>
                ))}
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Type</span>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as (typeof QUESTION_TYPES)[number])}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {QUESTION_TYPES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <Input label="Question" value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} />
                {qType === 'mcq' ? (
                  <Textarea
                    label="Options (one per line)"
                    value={qOptions}
                    onChange={(e) => setQOptions(e.target.value)}
                  />
                ) : null}
                <Input
                  label="Correct answer (hidden until submission)"
                  value={qAnswer}
                  onChange={(e) => setQAnswer(e.target.value)}
                />
                <Button size="sm" variant="secondary" onClick={handleAddQuestion}>
                  Add question
                </Button>
              </div>

              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleCreate()}>
                  Save assessment
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {sets.length === 0 ? (
            <EmptyState title="No assessments yet" description="Create an assessment to practise offline." />
          ) : (
            <ul className="space-y-2">
              {sets.map((set) => (
                <li key={set.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
                  <div>
                    <p className="text-sm font-semibold text-content">{set.title}</p>
                    <p className="text-xs text-content-muted">
                      {set.questions.length} question(s)
                      {set.level ? ` · ${set.level}` : ''}
                      {set.timeLimitMinutes ? ` · ${set.timeLimitMinutes} min` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => void handleStart(set.id)}>
                      Start
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (activeSetId === set.id) setActiveSetId(null);
                        void deleteAssessmentSet(set.id);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {activeSet && activeAttempt && activeAttempt.status === 'in_progress' ? (
        <Card>
          <CardHeader
            title={activeSet.title}
            description={remaining !== null ? `Time remaining: ${remaining}s` : 'No time limit'}
            action={<Button size="sm" variant="ghost" onClick={() => setActiveAttemptId(null)}>Close</Button>}
          />
          <CardBody className="space-y-4">
            {activeSet.questions.map((question, index) => (
              <div key={question.id} className="space-y-2 rounded-xl border border-line p-3">
                <p className="text-sm font-medium text-content">
                  {index + 1}. {question.prompt}
                </p>
                {question.type === 'mcq' ? (
                  <div className="space-y-1">
                    {question.options.map((option, optionIndex) => (
                      <label key={optionIndex} className="flex items-center gap-2 text-sm text-content-muted">
                        <input
                          type="radio"
                          name={question.id}
                          checked={activeAttempt.answers[question.id] === option}
                          onChange={() => void handleAnswer(question.id, option)}
                          className="accent-emerald-500"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                ) : question.type === 'true_false' ? (
                  <div className="flex gap-3">
                    {['True', 'False'].map((option) => (
                      <label key={option} className="flex items-center gap-2 text-sm text-content-muted">
                        <input
                          type="radio"
                          name={question.id}
                          checked={activeAttempt.answers[question.id] === option}
                          onChange={() => void handleAnswer(question.id, option)}
                          className="accent-emerald-500"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                ) : (
                  <Textarea
                    label="Your answer"
                    value={activeAttempt.answers[question.id] ?? ''}
                    onChange={(e) => void handleAnswer(question.id, e.target.value)}
                  />
                )}
              </div>
            ))}
            <Button size="sm" onClick={() => void handleSubmit()}>
              Submit
            </Button>
          </CardBody>
        </Card>
      ) : null}

      {submittedAttempt && activeSet ? (
        <Card>
          <CardHeader title="Result" description={`${submittedAttempt.score ?? 0}%`} />
          <CardBody className="space-y-3">
            <p className="text-sm text-content">
              {submittedAttempt.correctCount} of {submittedAttempt.totalCount} correct
            </p>
            {activeSet.questions.map((question, index) => {
              const answer = submittedAttempt.answers[question.id] ?? '';
              const correct = question.correctAnswer !== null && answer.trim().toLowerCase() === question.correctAnswer.trim().toLowerCase();
              return (
                <div key={question.id} className="rounded-xl border border-line p-3 text-sm">
                  <p className="font-medium text-content">{index + 1}. {question.prompt}</p>
                  <p className="text-content-muted">Your answer: {answer || '—'}</p>
                  {question.correctAnswer ? (
                    <p className={correct ? 'text-success' : 'text-danger'}>
                      Correct answer: {question.correctAnswer}
                    </p>
                  ) : null}
                  {question.explanation ? <p className="text-content-faint">{question.explanation}</p> : null}
                </div>
              );
            })}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader title="Performance report" />
        <CardBody className="space-y-2 text-sm">
          <p className="text-content">Attempts: {report.attempts}</p>
          <p className="text-content">Average score: {report.overallAverage === null ? '—' : `${report.overallAverage}%`}</p>
          <ul className="space-y-1">
            {report.bySet.map((item) => (
              <li key={item.set.id} className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
                <span className="text-content">{item.set.title}</span>
                <span className="text-content-muted">
                  {item.attempts} attempt(s) · best {item.best === null ? '—' : `${item.best}%`} · avg {item.average === null ? '—' : `${item.average}%`}
                </span>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}
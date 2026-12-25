'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { PlusIcon, TrashIcon } from '@/components/ui/icons';
import { EmptyState, Skeleton } from '@/components/ui/states';
import type { ReadingQuestion } from '@/lib/db/types';
import {
  createPassage,
  deletePassage,
  listPassages,
  listReadingResults,
  submitReadingResult,
} from '@/features/reading/reading-service';

const LEVELS = ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function ReadingWorkspace() {
  const passages = useLiveQuery(() => listPassages(), []);
  const results = useLiveQuery(() => listReadingResults(), []);

  const [showForm, setShowForm] = useState(false);
  const [activePassageId, setActivePassageId] = useState<string | null>(null);
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [latestResultId, setLatestResultId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New passage form
  const [title, setTitle] = useState('');
  const [level, setLevel] = useState('');
  const [body, setBody] = useState('');
  const [questions, setQuestions] = useState<ReadingQuestion[]>([]);
  const [qPrompt, setQPrompt] = useState('');
  const [qOptions, setQOptions] = useState('');
  const [qCorrect, setQCorrect] = useState('1');
  const [qExplanation, setQExplanation] = useState('');

  if (passages === undefined || results === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const activePassage = passages.find((item) => item.id === activePassageId) ?? null;
  const activeResult = results.find((item) => item.id === latestResultId) ?? null;

  const handleAddQuestion = () => {
    const options = qOptions.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 6);
    const correctIndex = Number(qCorrect) - 1;
    if (!qPrompt.trim() || options.length < 2 || correctIndex < 0 || correctIndex >= options.length) {
      setError('Enter a question, at least two options and a valid correct option number.');
      return;
    }
    setError(null);
    setQuestions((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        prompt: qPrompt.trim().slice(0, 4000),
        options: options.map((option) => option.slice(0, 1000)),
        correctIndex,
        explanation: qExplanation.trim().slice(0, 2000),
      },
    ]);
    setQPrompt('');
    setQOptions('');
    setQCorrect('1');
    setQExplanation('');
  };

  const handleCreate = async () => {
    setError(null);
    try {
      const passage = await createPassage({
        title,
        body,
        level: level || null,
        questions,
      });
      setActivePassageId(passage.id);
      setTitle('');
      setBody('');
      setLevel('');
      setQuestions([]);
      setSelections({});
      setLatestResultId(null);
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this passage.');
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activePassage) return;
    setError(null);
    try {
      const result = await submitReadingResult(activePassage.id, selections);
      setLatestResultId(result.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not grade the quiz.');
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
          title="Passages"
          description={`${passages.length} passage${passages.length === 1 ? '' : 's'} on this device.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
              <PlusIcon width={14} height={14} /> Add passage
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
              <Textarea
                label="Passage text"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Paste or write an English passage…"
                className="min-h-40"
              />

              <div className="space-y-3 rounded-xl border border-line p-3">
                <p className="text-sm font-medium text-content">Questions ({questions.length})</p>
                {questions.map((question, index) => (
                  <div key={question.id} className="rounded-lg border border-line p-3 text-sm">
                    <p className="font-medium text-content">{index + 1}. {question.prompt}</p>
                    <ul className="mt-1 space-y-0.5 text-content-muted">
                      {question.options.map((option, optionIndex) => (
                        <li key={optionIndex} className={optionIndex === question.correctIndex ? 'text-success' : ''}>
                          {optionIndex + 1}. {option}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <Input label="Question" value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} />
                <Textarea
                  label="Options (one per line)"
                  value={qOptions}
                  onChange={(e) => setQOptions(e.target.value)}
                  placeholder={'True\nFalse\nNot given'}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Correct option number"
                    type="number"
                    min={1}
                    max={6}
                    value={qCorrect}
                    onChange={(e) => setQCorrect(e.target.value)}
                  />
                  <Input label="Explanation" value={qExplanation} onChange={(e) => setQExplanation(e.target.value)} />
                </div>
                <Button size="sm" variant="secondary" onClick={handleAddQuestion}>
                  Add question
                </Button>
              </div>

              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleCreate()}>Save passage</Button>
                <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>Cancel</Button>
              </div>
            </div>
          ) : null}

          {passages.length === 0 ? (
            <EmptyState
              title="No passages yet"
              description="Add a passage with comprehension questions to read and quiz yourself offline."
            />
          ) : (
            <ul className="space-y-2">
              {passages.map((passage) => {
                const best = results.filter((result) => result.passageId === passage.id)
                  .sort((a, b) => b.score - a.score)[0];
                return (
                  <li key={passage.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
                    <div>
                      <p className="text-sm font-semibold text-content">{passage.title}</p>
                      <p className="text-xs text-content-muted">
                        {passage.wordCount ?? 0} words · {passage.estimatedMinutes ?? 1} min · {passage.questions.length} question(s)
                        {best ? ` · Best ${best.score}%` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {passage.level ? <Badge tone="emerald">{passage.level}</Badge> : null}
                      <Button size="sm" variant="secondary" onClick={() => {
                        setActivePassageId(passage.id);
                        setSelections({});
                        setLatestResultId(null);
                      }}>
                        Read
                      </Button>
                      <Button size="sm" variant="ghost" aria-label={`Delete ${passage.title}`} onClick={() => void deletePassage(passage.id)}>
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

      {activePassage ? (
        <Card>
          <CardHeader
            title={activePassage.title}
            description={`${activePassage.wordCount ?? 0} words · ${activePassage.estimatedMinutes ?? 1} min read`}
            action={<Button size="sm" variant="ghost" onClick={() => setActivePassageId(null)}>Close</Button>}
          />
          <CardBody className="space-y-6">
            <div className="space-y-3 whitespace-pre-wrap text-sm leading-7 text-content">
              {activePassage.body.split(/\n\s*\n/).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>

            {activePassage.questions.length > 0 ? (
              <div className="space-y-4 border-t border-line pt-5">
                <p className="text-sm font-semibold text-content">Comprehension</p>
                {activePassage.questions.map((question, index) => (
                  <fieldset key={question.id} className="space-y-2">
                    <legend className="text-sm font-medium text-content">
                      {index + 1}. {question.prompt}
                    </legend>
                    {question.options.map((option, optionIndex) => (
                      <label key={optionIndex} className="flex items-center gap-2 text-sm text-content-muted">
                        <input
                          type="radio"
                          name={question.id}
                          checked={selections[question.id] === optionIndex}
                          onChange={() => setSelections((current) => ({ ...current, [question.id]: optionIndex }))}
                          className="accent-emerald-500"
                        />
                        {option}
                      </label>
                    ))}
                    {activeResult ? (
                      <p className="text-xs text-content-faint">
                        Correct answer: {question.options[question.correctIndex]}
                        {question.explanation ? ` — ${question.explanation}` : ''}
                      </p>
                    ) : null}
                  </fieldset>
                ))}
                <Button size="sm" onClick={() => void handleSubmitQuiz()}>
                  Check answers
                </Button>
                {activeResult ? (
                  <p className="text-sm font-medium text-blue-200" role="status">
                    Score: {activeResult.score}% ({activeResult.correctCount} of {activeResult.totalCount} correct)
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}

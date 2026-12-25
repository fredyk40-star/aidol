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
  createWritingSubmission,
  deleteWritingSubmission,
  listWritingFeedback,
  listWritingSubmissions,
  saveWritingFeedback,
  updateWritingSubmission,
} from '@/features/writing/writing-service';

const KINDS = ['essay', 'email', 'summary', 'paragraph', 'short_answer'];

export function WritingWorkspace() {
  const submissions = useLiveQuery(() => listWritingSubmissions(), []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const feedback = useLiveQuery(
    () => (activeId ? listWritingFeedback(activeId) : Promise.resolve([])),
    [activeId],
  );
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [body, setBody] = useState('');
  const [kind, setKind] = useState('essay');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedbackText, setFeedbackText] = useState<string | null>(null);

  if (submissions === undefined || feedback === undefined) return <Skeleton className="h-48 w-full" />;

  const active = submissions.find((item) => item.id === activeId) ?? null;

  const handleCreate = async () => {
    setError(null);
    try {
      const submission = await createWritingSubmission({ title, prompt, body, kind });
      setActiveId(submission.id);
      setTitle('');
      setPrompt('');
      setBody('');
      setKind('essay');
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this writing.');
    }
  };

  const handleSave = async () => {
    if (!active) return;
    setError(null);
    try {
      await updateWritingSubmission(active.id, { title: active.title, prompt: active.prompt, body, kind: active.kind });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this writing.');
    }
  };

  const handleFeedback = async () => {
    if (!active) return;
    setBusy(true);
    setError(null);
    setFeedbackText(null);
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'writing',
          messages: [
            {
              role: 'system',
              content:
                'You are an English writing tutor. Give concise feedback: strengths, corrections, and a suggested revision. Do not invent scores.',
            },
            {
              role: 'user',
              content: `Prompt: ${active.prompt ?? 'None'}\n\nText:\n${active.body}`,
            },
          ],
        }),
      });
      if (!response.ok || !response.body) {
        throw new Error('AI feedback is not available.');
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line) as { type: string; text?: string; message?: string };
            if (parsed.type === 'text' && parsed.text) text += parsed.text;
            if (parsed.type === 'error' && parsed.message) throw new Error(parsed.message);
          } catch {
            // Ignore malformed lines.
          }
        }
      }
      setFeedbackText(text || 'No feedback returned.');
      await saveWritingFeedback({
        submissionId: active.id,
        provider: null,
        model: null,
        summary: text || null,
        corrections: [],
        score: null,
      });
      await updateWritingSubmission(active.id, { status: 'submitted' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not get feedback.');
    } finally {
      setBusy(false);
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
          title="Writing submissions"
          description={`${submissions.length} submission${submissions.length === 1 ? '' : 's'} on this device.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
              <PlusIcon width={14} height={14} /> New writing
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {showForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Kind</span>
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {KINDS.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <Input label="Prompt (optional)" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
              <Textarea label="Your writing" value={body} onChange={(e) => setBody(e.target.value)} className="min-h-40" />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleCreate()}>
                  Save draft
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          {submissions.length === 0 ? (
            <EmptyState title="No writing yet" description="Write a draft and request AI feedback." />
          ) : (
            <ul className="space-y-2">
              {submissions.map((submission) => (
                <li
                  key={submission.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-content">{submission.title}</p>
                    <p className="text-xs text-content-muted">
                      {submission.kind} · {submission.wordCount} words · {submission.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {submission.status === 'reviewed' ? <Badge tone="success">Reviewed</Badge> : null}
                    <Button size="sm" variant="secondary" onClick={() => {
                      setActiveId(submission.id);
                      setBody(submission.body);
                      setFeedbackText(null);
                    }}>
                      Open
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${submission.title}`}
                      onClick={() => {
                        if (activeId === submission.id) setActiveId(null);
                        void deleteWritingSubmission(submission.id);
                      }}
                    >
                      <TrashIcon width={15} height={15} />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {active ? (
        <Card>
          <CardHeader
            title={active.title}
            description={`${active.wordCount} words`}
            action={<Button size="sm" variant="ghost" onClick={() => setActiveId(null)}>Close</Button>}
          />
          <CardBody className="space-y-4">
            <Textarea
              label="Your writing"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="min-h-40"
            />
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void handleSave()}>
                Save
              </Button>
              <Button size="sm" onClick={() => void handleFeedback()} disabled={busy}>
                {busy ? 'Getting feedback…' : 'Get AI feedback'}
              </Button>
            </div>
            {feedbackText ? (
              <div className="rounded-xl border border-line bg-base-sunken p-4 text-sm text-content-muted whitespace-pre-wrap">
                {feedbackText}
              </div>
            ) : null}
            {feedback && feedback.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-content">Feedback history</p>
                {feedback.map((item) => (
                  <div key={item.id} className="rounded-lg border border-line p-3 text-sm text-content-muted whitespace-pre-wrap">
                    {item.summary}
                  </div>
                ))}
              </div>
            ) : null}
          </CardBody>
        </Card>
      ) : null}
    </div>
  );
}
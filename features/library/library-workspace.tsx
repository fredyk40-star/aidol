'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { EmptyState, Skeleton } from '@/components/ui/states';
import {
  addBookmark,
  addDocument,
  addLearningGoal,
  addReminder,
  addStudyPlan,
  deleteBookmark,
  deleteDocument,
  deleteLearningGoal,
  deleteReminder,
  deleteStudyPlan,
  getDocumentBlobUrl,
  isApprovedDocument,
  listBookmarks,
  listDocuments,
  listLearningGoals,
  listReminders,
  listStudyPlans,
  searchDocuments,
  toggleReminder,
  toggleStudyPlan,
  updateLearningGoalProgress,
} from '@/features/library/library-service';
import { getDatabase } from '@/lib/db/database';

export function LibraryWorkspace() {
  const documents = useLiveQuery(() => listDocuments(), []);
  const bookmarks = useLiveQuery(() => listBookmarks(), []);
  const plans = useLiveQuery(() => listStudyPlans(), []);
  const goals = useLiveQuery(() => listLearningGoals(), []);
  const reminders = useLiveQuery(() => listReminders(), []);
  const analytics = useLiveQuery(async () => {
    const db = getDatabase();
    return {
      notes: await db.notes.count(),
      documents: await db.documents.count(),
      lessons: await db.lessonProgress.where('status').equals('completed').count(),
      cards: await db.cards.count(),
      attempts: await db.assessmentAttempts.count(),
    };
  }, []);

  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Awaited<ReturnType<typeof searchDocuments>>>([]);
  const [docError, setDocError] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Bookmarks
  const [bookmarkTitle, setBookmarkTitle] = useState('');
  const [bookmarkHref, setBookmarkHref] = useState('');
  const [bookmarkNote, setBookmarkNote] = useState('');

  // Study plans
  const [planTitle, setPlanTitle] = useState('');
  const [planDate, setPlanDate] = useState('');
  const [planDuration, setPlanDuration] = useState('');

  // Goals
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalDue, setGoalDue] = useState('');

  // Reminders
  const [reminderTitle, setReminderTitle] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [reminderDue, setReminderDue] = useState('');

  useEffect(() => {
    void searchDocuments(query).then(setSearchResults);
  }, [query, documents]);

  if (documents === undefined || bookmarks === undefined || plans === undefined || goals === undefined || reminders === undefined || analytics === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const selectedDoc = documents.find((item) => item.id === selectedDocId) ?? null;

  const handleUpload = async (file: File) => {
    setDocError(null);
    try {
      if (!isApprovedDocument(file)) throw new Error('Unsupported file type.');
      await addDocument(file);
    } catch (cause) {
      setDocError(cause instanceof Error ? cause.message : 'Upload failed.');
    }
  };

  const handleOpen = async (id: string) => {
    const url = await getDocumentBlobUrl(id);
    if (url) window.open(url, '_blank', 'noopener');
  };

  const handleSummary = async () => {
    if (!selectedDoc?.text) {
      setSummary('No text is available for this document.');
      return;
    }
    setBusy(true);
    setSummary(null);
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'summarise',
          messages: [
            { role: 'system', content: 'Summarise this document for an English learner. Use clear headings.' },
            { role: 'user', content: selectedDoc.text.slice(0, 12000) },
          ],
        }),
      });
      if (!response.ok || !response.body) throw new Error('AI is not available.');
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
            const parsed = JSON.parse(line) as { type: string; text?: string };
            if (parsed.type === 'text' && parsed.text) text += parsed.text;
          } catch {
            // Ignore malformed lines.
          }
        }
      }
      setSummary(text || 'No summary returned.');
    } catch (cause) {
      setSummary(cause instanceof Error ? cause.message : 'Summary failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAsk = async () => {
    if (!selectedDoc?.text || !question.trim()) return;
    setBusy(true);
    setAnswer(null);
    try {
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: 'tutor',
          messages: [
            { role: 'system', content: 'Answer questions about the document. Say when the answer is not in the document.' },
            { role: 'user', content: `Document:\n${selectedDoc.text.slice(0, 12000)}\n\nQuestion: ${question}` },
          ],
        }),
      });
      if (!response.ok || !response.body) throw new Error('AI is not available.');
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
            const parsed = JSON.parse(line) as { type: string; text?: string };
            if (parsed.type === 'text' && parsed.text) text += parsed.text;
          } catch {
            // Ignore malformed lines.
          }
        }
      }
      setAnswer(text || 'No answer returned.');
    } catch (cause) {
      setAnswer(cause instanceof Error ? cause.message : 'Question failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Documents" description={`${documents.length} on this device.`} />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".txt,.md,.csv,.json,.pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUpload(file);
                e.target.value = '';
              }}
            />
            <Input
              label="Search documents"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {docError ? (
            <p role="alert" className="text-sm text-danger">{docError}</p>
          ) : null}
          {searchResults.length === 0 ? (
            <EmptyState title="No documents" description="Upload a supported file." />
          ) : (
            <ul className="space-y-2">
              {searchResults.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3">
                  <div>
                    <p className="text-sm font-semibold text-content">{doc.title}</p>
                    <p className="text-xs text-content-muted">
                      {doc.mimeType} · {Math.round(doc.size / 1024)} KB
                      {doc.text ? ' · text available' : ' · binary only'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setSelectedDocId(doc.id)}>
                      Select
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void handleOpen(doc.id)}>
                      Open
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void deleteDocument(doc.id)}>
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {selectedDoc ? (
        <Card>
          <CardHeader title={selectedDoc.title} description="AI features use document text when available." />
          <CardBody className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void handleSummary()} disabled={busy}>
                Summarise
              </Button>
            </div>
            {summary ? <p className="whitespace-pre-wrap text-sm text-content">{summary}</p> : null}
            <div className="space-y-2">
              <Input label="Ask a question" value={question} onChange={(e) => setQuestion(e.target.value)} />
              <Button size="sm" onClick={() => void handleAsk()} disabled={busy}>
                Ask
              </Button>
              {answer ? <p className="whitespace-pre-wrap text-sm text-content">{answer}</p> : null}
            </div>
          </CardBody>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Bookmarks" />
          <CardBody className="space-y-3">
            <Input label="Title" value={bookmarkTitle} onChange={(e) => setBookmarkTitle(e.target.value)} />
            <Input label="URL or path" value={bookmarkHref} onChange={(e) => setBookmarkHref(e.target.value)} />
            <Textarea label="Note" value={bookmarkNote} onChange={(e) => setBookmarkNote(e.target.value)} />
            <Button
              size="sm"
              onClick={async () => {
                if (!bookmarkHref.trim()) return;
                await addBookmark({ title: bookmarkTitle, href: bookmarkHref, note: bookmarkNote });
                setBookmarkTitle('');
                setBookmarkHref('');
                setBookmarkNote('');
              }}
            >
              Add bookmark
            </Button>
            {bookmarks.length === 0 ? (
              <EmptyState title="No bookmarks" description="Save useful links." />
            ) : (
              <ul className="space-y-2">
                {bookmarks.map((bookmark) => (
                  <li key={bookmark.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-2">
                    <a href={bookmark.href} className="truncate text-sm text-violet-300">
                      {bookmark.title}
                    </a>
                    <Button size="sm" variant="ghost" onClick={() => void deleteBookmark(bookmark.id)}>
                      Delete
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Study planner" />
          <CardBody className="space-y-3">
            <Input label="Title" value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} />
            <Input label="Scheduled for" type="datetime-local" value={planDate} onChange={(e) => setPlanDate(e.target.value)} />
            <Input label="Duration (minutes)" type="number" value={planDuration} onChange={(e) => setPlanDuration(e.target.value)} />
            <Button
              size="sm"
              onClick={async () => {
                if (!planTitle.trim() || !planDate) return;
                await addStudyPlan({
                  title: planTitle,
                  description: null,
                  scheduledFor: new Date(planDate).toISOString(),
                  durationMinutes: planDuration ? Number(planDuration) : null,
                });
                setPlanTitle('');
                setPlanDate('');
                setPlanDuration('');
              }}
            >
              Add session
            </Button>
            {plans.length === 0 ? (
              <EmptyState title="No sessions" description="Plan study time." />
            ) : (
              <ul className="space-y-2">
                {plans.map((plan) => (
                  <li key={plan.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-2">
                    <div>
                      <p className="text-sm text-content">{plan.title}</p>
                      <p className="text-xs text-content-muted">{new Date(plan.scheduledFor).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void toggleStudyPlan(plan.id, !plan.completed)}>
                        {plan.completed ? 'Undo' : 'Done'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void deleteStudyPlan(plan.id)}>
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Learning goals" />
          <CardBody className="space-y-3">
            <Input label="Title" value={goalTitle} onChange={(e) => setGoalTitle(e.target.value)} />
            <Input label="Target" value={goalTarget} onChange={(e) => setGoalTarget(e.target.value)} />
            <Input label="Due date" type="date" value={goalDue} onChange={(e) => setGoalDue(e.target.value)} />
            <Button
              size="sm"
              onClick={async () => {
                if (!goalTitle.trim()) return;
                await addLearningGoal({ title: goalTitle, target: goalTarget, dueDate: goalDue || null });
                setGoalTitle('');
                setGoalTarget('');
                setGoalDue('');
              }}
            >
              Add goal
            </Button>
            {goals.length === 0 ? (
              <EmptyState title="No goals" description="Set a learning goal." />
            ) : (
              <ul className="space-y-2">
                {goals.map((goal) => (
                  <li key={goal.id} className="rounded-xl border border-line p-2">
                    <div className="flex items-center justify-between">
                      <p className="text-sm text-content">{goal.title}</p>
                      <Button size="sm" variant="ghost" onClick={() => void deleteLearningGoal(goal.id)}>
                        Delete
                      </Button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={goal.progress}
                      onChange={(e) => void updateLearningGoalProgress(goal.id, Number(e.target.value))}
                      className="mt-2 w-full"
                    />
                    <p className="text-xs text-content-muted">{goal.progress}%</p>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Reminders" />
          <CardBody className="space-y-3">
            <Input label="Title" value={reminderTitle} onChange={(e) => setReminderTitle(e.target.value)} />
            <Textarea label="Message" value={reminderMessage} onChange={(e) => setReminderMessage(e.target.value)} />
            <Input label="Due at" type="datetime-local" value={reminderDue} onChange={(e) => setReminderDue(e.target.value)} />
            <Button
              size="sm"
              onClick={async () => {
                if (!reminderTitle.trim() || !reminderDue) return;
                await addReminder({ title: reminderTitle, message: reminderMessage, dueAt: new Date(reminderDue).toISOString() });
                setReminderTitle('');
                setReminderMessage('');
                setReminderDue('');
              }}
            >
              Add reminder
            </Button>
            {reminders.length === 0 ? (
              <EmptyState title="No reminders" description="Set a reminder." />
            ) : (
              <ul className="space-y-2">
                {reminders.map((reminder) => (
                  <li key={reminder.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-2">
                    <div>
                      <p className="text-sm text-content">{reminder.title}</p>
                      <p className="text-xs text-content-muted">{new Date(reminder.dueAt).toLocaleString()}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={() => void toggleReminder(reminder.id, !reminder.done)}>
                        {reminder.done ? 'Undo' : 'Done'}
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void deleteReminder(reminder.id)}>
                        Delete
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Progress analytics" />
        <CardBody className="grid gap-3 sm:grid-cols-5">
          <div className="rounded-xl border border-line p-3 text-center">
            <p className="text-2xl font-bold text-content">{analytics.notes}</p>
            <p className="text-xs text-content-muted">Notes</p>
          </div>
          <div className="rounded-xl border border-line p-3 text-center">
            <p className="text-2xl font-bold text-content">{analytics.documents}</p>
            <p className="text-xs text-content-muted">Documents</p>
          </div>
          <div className="rounded-xl border border-line p-3 text-center">
            <p className="text-2xl font-bold text-content">{analytics.lessons}</p>
            <p className="text-xs text-content-muted">Lessons completed</p>
          </div>
          <div className="rounded-xl border border-line p-3 text-center">
            <p className="text-2xl font-bold text-content">{analytics.cards}</p>
            <p className="text-xs text-content-muted">Flashcards</p>
          </div>
          <div className="rounded-xl border border-line p-3 text-center">
            <p className="text-2xl font-bold text-content">{analytics.attempts}</p>
            <p className="text-xs text-content-muted">Assessments</p>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
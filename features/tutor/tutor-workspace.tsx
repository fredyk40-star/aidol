'use client';

import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { EmptyState, Skeleton } from '@/components/ui/states';
import {
  TUTOR_MODES,
  addMessage,
  createConversation,
  deleteConversation,
  listConversations,
  listMessages,
  modeSystemPrompt,
  type TutorMode,
} from '@/features/tutor/tutor-service';

export function TutorWorkspace() {
  const conversations = useLiveQuery(() => listConversations(), []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [mode, setMode] = useState<TutorMode>('simple');
  const [input, setInput] = useState('');
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentText, setDocumentText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messages = useLiveQuery(
    () => (activeId ? listMessages(activeId) : Promise.resolve([])),
    [activeId],
  );

  useEffect(() => {
    if (conversations && conversations.length > 0 && !activeId) {
      const first = conversations[0];
      if (first) setActiveId(first.id);
    }
  }, [conversations, activeId]);

  if (conversations === undefined || messages === undefined) return <Skeleton className="h-48 w-full" />;

  const activeConversation = conversations.find((item) => item.id === activeId) ?? null;

  const handleNew = async () => {
    setError(null);
    try {
      const conversation = await createConversation({
        title: 'New conversation',
        mode,
        documentTitle: documentTitle || null,
        documentText: documentText || null,
      });
      setActiveId(conversation.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create a conversation.');
    }
  };

  const sendPrompt = async (text: string) => {
    if (!activeId || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addMessage({ conversationId: activeId, role: 'user', content: text });
      const history = await listMessages(activeId);
      const payload = [
        { role: 'system', content: modeSystemPrompt(mode, activeConversation?.documentText ?? documentText) },
        ...history.map((item) => ({ role: item.role, content: item.content })),
      ];
      const response = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ task: 'tutor', messages: payload }),
      });
      if (!response.ok || !response.body) throw new Error('Tutor is not available.');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assistantText = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line) as { type: string; text?: string; message?: string; provider?: string; model?: string };
            if (parsed.type === 'text' && parsed.text) assistantText += parsed.text;
            if (parsed.type === 'error' && parsed.message) throw new Error(parsed.message);
          } catch {
            // Ignore malformed lines.
          }
        }
      }
      await addMessage({
        conversationId: activeId,
        role: 'assistant',
        content: assistantText || 'No response returned.',
        provider: activeConversation?.mode ?? null,
        model: null,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The tutor request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSend = async () => {
    const text = input.trim();
    setInput('');
    await sendPrompt(text);
  };

  const quickAction = async (label: string) => {
    const text = input.trim();
    const prompt = text
      ? `${label}: ${text}`
      : `${label}. Ask me to provide the text first if needed.`;
    setInput('');
    await sendPrompt(prompt);
  };

  return (
    <div className="space-y-6">
      {error ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        <Card>
          <CardHeader title="Conversations" action={<Button size="sm" onClick={() => void handleNew()}>New</Button>} />
          <CardBody className="space-y-2">
            <label className="space-y-1.5 text-sm">
              <span className="block font-medium text-content">Mode</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as TutorMode)}
                className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
              >
                {TUTOR_MODES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
            <Input
              label="Document title"
              value={documentTitle}
              onChange={(e) => setDocumentTitle(e.target.value)}
            />
            <Textarea
              label="Document text (optional)"
              value={documentText}
              onChange={(e) => setDocumentText(e.target.value)}
              className="min-h-24"
            />
            {conversations.length === 0 ? (
              <EmptyState title="No conversations" description="Start a new conversation." />
            ) : (
              <ul className="space-y-2">
                {conversations.map((conversation) => (
                  <li key={conversation.id} className="flex items-center justify-between gap-2 rounded-xl border border-line p-2">
                    <button
                      type="button"
                      className={`truncate text-left text-sm ${activeId === conversation.id ? 'text-violet-300' : 'text-content'}`}
                      onClick={() => setActiveId(conversation.id)}
                    >
                      {conversation.title}
                    </button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (activeId === conversation.id) setActiveId(null);
                        void deleteConversation(conversation.id);
                      }}
                    >
                      Delete
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Tutor" description="AI answers are generated and may be wrong. Verify important facts." />
          <CardBody className="space-y-4">
            <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-xl border border-line p-3">
              {messages.length === 0 ? (
                <p className="text-sm text-content-faint">No messages yet.</p>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`rounded-xl border p-3 text-sm ${
                      message.role === 'assistant' ? 'border-violet-500/30 bg-violet-500/5' : 'border-line'
                    }`}
                  >
                    <div className="mb-1 flex items-center gap-2">
                      <span className="text-xs font-medium text-content-muted">{message.role}</span>
                      {message.role === 'assistant' ? <Badge tone="warning">AI-generated</Badge> : null}
                    </div>
                    <p className="whitespace-pre-wrap text-content">{message.content}</p>
                  </div>
                ))
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void quickAction('Correct the grammar in this sentence')} disabled={busy}>
                Grammar correction
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void quickAction('Explain this vocabulary word')} disabled={busy}>
                Vocabulary explanation
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void quickAction('Evaluate this writing')} disabled={busy}>
                Writing evaluation
              </Button>
            </div>

            <Textarea
              label="Your message"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="min-h-24"
            />
            <Button size="sm" onClick={() => void handleSend()} disabled={busy || !activeId}>
              {busy ? 'Thinking…' : 'Send'}
            </Button>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
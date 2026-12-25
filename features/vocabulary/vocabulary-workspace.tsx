'use client';

import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { PlusIcon, SearchIcon, TrashIcon } from '@/components/ui/icons';
import { EmptyState, Skeleton } from '@/components/ui/states';
import { isDue, type ReviewRating } from '@/lib/review/sm2';
import {
  addVocabularyExample,
  createVocabulary,
  deleteVocabulary,
  ensureStarterVocabularySeeded,
  importVocabularyJson,
  importVocabularyPack,
  listAllExamples,
  listVocabulary,
  reviewVocabulary,
  seedSampleVocabulary,
} from '@/features/vocabulary/vocabulary-service';

const LEVELS = ['', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const RATINGS: { rating: ReviewRating; label: string }[] = [
  { rating: 1, label: 'Again' },
  { rating: 2, label: 'Hard' },
  { rating: 3, label: 'Good' },
  { rating: 4, label: 'Easy' },
];

function dueLabel(dueAt: string | null): string {
  if (!dueAt) return 'Due now';
  const diff = Date.parse(dueAt) - Date.now();
  if (diff <= 0) return 'Due now';
  return `Due in ${Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)))} day(s)`;
}

export function VocabularyWorkspace() {
  const words = useLiveQuery(() => listVocabulary(), []);
  const examples = useLiveQuery(() => listAllExamples(), []);

  const [query, setQuery] = useState('');
  const [dueOnly, setDueOnly] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Add word form
  const [word, setWord] = useState('');
  const [phonetic, setPhonetic] = useState('');
  const [partOfSpeech, setPartOfSpeech] = useState('');
  const [definition, setDefinition] = useState('');
  const [translation, setTranslation] = useState('');
  const [level, setLevel] = useState('');
  const [tags, setTags] = useState('');
  const [exampleLines, setExampleLines] = useState('');
  const [packText, setPackText] = useState('');
  const [packResult, setPackResult] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const autoSeedStartedRef = useRef(false);

  useEffect(() => {
    if (autoSeedStartedRef.current) return;
    autoSeedStartedRef.current = true;
    void ensureStarterVocabularySeeded().catch(() => {
      // IndexedDB can be unavailable in restricted browser modes.
    });
  }, []);

  if (words === undefined || examples === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const dueWords = words.filter((item) => isDue(item.dueAt));
  const activeReview = reviewId ? words.find((item) => item.id === reviewId) ?? null : null;
  const visible = words.filter((item) => {
    if (dueOnly && !isDue(item.dueAt)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.word.toLowerCase().includes(q) ||
      (item.definition ?? '').toLowerCase().includes(q) ||
      (item.translation ?? '').toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.toLowerCase().includes(q))
    );
  });

  const handleCreate = async () => {
    setError(null);
    setBusy(true);
    try {
      await createVocabulary({
        word,
        phonetic,
        partOfSpeech,
        definition,
        translation,
        level: level || null,
        tags: tags.split(','),
        examples: exampleLines.split('\n'),
      });
      setWord('');
      setPhonetic('');
      setPartOfSpeech('');
      setDefinition('');
      setTranslation('');
      setLevel('');
      setTags('');
      setExampleLines('');
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this word.');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (rating: ReviewRating) => {
    if (!activeReview) return;
    setBusy(true);
    setError(null);
    try {
      await reviewVocabulary(activeReview.id, rating);
      setReviewId(null);
      setRevealed(false);
    } catch {
      setError('Could not save the review.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddExample = async (vocabularyId: string) => {
    const sentence = window.prompt('Add an example sentence');
    if (!sentence?.trim()) return;
    try {
      await addVocabularyExample(vocabularyId, sentence);
    } catch {
      setError('Could not add the example sentence.');
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError(null);
    setPackResult(null);
    try {
      const result = await seedSampleVocabulary();
      setPackResult(`Loaded ${result.imported} starter word(s). Skipped ${result.skipped}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load sample words.');
    } finally {
      setSeeding(false);
    }
  };

  const handleJsonFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    setPackResult(null);
    try {
      const content = await file.text();
      const result = await importVocabularyJson(content);
      setPackResult(`Imported ${result.imported} word(s) from ${file.name}. Skipped ${result.skipped}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'JSON import failed.');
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

      {/* Review queue */}
      <Card>
        <CardHeader
          title="Review queue"
          description={`${dueWords.length} word${dueWords.length === 1 ? '' : 's'} due for review.`}
          action={
            dueWords.length > 0 && !activeReview ? (
              <Button size="sm" variant="secondary" onClick={() => setReviewId(dueWords[0]!.id)}>
                Start review
              </Button>
            ) : null
          }
        />
        <CardBody>
          {activeReview ? (
            <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-base-sunken p-4">
              <div>
                <p className="text-2xl font-semibold text-content">{activeReview.word}</p>
                {activeReview.phonetic ? (
                  <p className="text-sm text-content-muted">{activeReview.phonetic}</p>
                ) : null}
              </div>
              {revealed ? (
                <div className="space-y-2 text-sm">
                  <p className="text-content">
                    {activeReview.partOfSpeech ? `${activeReview.partOfSpeech} · ` : ''}
                    {activeReview.definition ?? 'No definition added.'}
                  </p>
                  {activeReview.translation ? (
                    <p className="text-content-muted">{activeReview.translation}</p>
                  ) : null}
                  {examples
                    .filter((item) => item.vocabularyId === activeReview.id)
                    .map((item) => (
                      <p key={item.id} className="border-l-2 border-emerald-500/40 pl-3 italic text-content-muted">
                        {item.sentence}
                      </p>
                    ))}
                </div>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => setRevealed(true)}>
                  Show answer
                </Button>
              )}
              {revealed ? (
                <div className="flex flex-wrap gap-2">
                  {RATINGS.map(({ rating, label }) => (
                    <Button key={rating} size="sm" disabled={busy} onClick={() => void handleReview(rating)}>
                      {label}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="Nothing due right now"
              description="Add words or come back when their SM-2 review interval is due."
            />
          )}
        </CardBody>
      </Card>

      {/* Word list */}
      <Card>
        <CardHeader
          title="Your words"
          description={`${words.length} saved word${words.length === 1 ? '' : 's'}.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void handleSeed()} disabled={seeding || busy}>
                {seeding ? 'Loading…' : 'Load sample words'}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setShowForm((v) => !v)}>
                <PlusIcon width={14} height={14} /> Add word
              </Button>
            </div>
          }
        />
        <CardBody className="space-y-4">
          {showForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Word" value={word} onChange={(e) => setWord(e.target.value)} placeholder="e.g. resilient" />
                <Input label="Phonetic" value={phonetic} onChange={(e) => setPhonetic(e.target.value)} placeholder="/rɪˈzɪliənt/" />
                <Input label="Part of speech" value={partOfSpeech} onChange={(e) => setPartOfSpeech(e.target.value)} placeholder="adjective" />
                <label className="space-y-1.5 text-sm">
                  <span className="block font-medium text-content">Level</span>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="h-11 w-full rounded-xl border border-line bg-base-sunken px-3 text-content"
                  >
                    {LEVELS.map((value) => (
                      <option key={value} value={value}>
                        {value || 'Any level'}
                      </option>
                    ))}
                  </select>
                </label>
                <Input label="Definition" value={definition} onChange={(e) => setDefinition(e.target.value)} />
                <Input label="Translation" value={translation} onChange={(e) => setTranslation(e.target.value)} />
                <Input label="Tags (comma separated)" value={tags} onChange={(e) => setTags(e.target.value)} />
              </div>
              <Textarea
                label="Example sentences (one per line)"
                value={exampleLines}
                onChange={(e) => setExampleLines(e.target.value)}
                placeholder="She stayed resilient through the exam."
              />
              <div className="flex gap-2">
                <Button size="sm" disabled={busy} onClick={() => void handleCreate()}>
                  Save word
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-48 flex-1">
              <SearchIcon width={16} height={16} className="pointer-events-none absolute left-3 top-3.5 text-content-faint" />
              <Input
                label="Search words"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9"
                placeholder="Word, definition or tag"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-content-muted">
              <input
                type="checkbox"
                checked={dueOnly}
                onChange={(e) => setDueOnly(e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
              Due only
            </label>
          </div>

          {visible.length === 0 ? (
            <EmptyState
              title={words.length === 0 ? 'No words yet' : 'No matching words'}
              description={
                words.length === 0
                  ? 'Add your first word to start building an offline vocabulary with spaced repetition.'
                  : 'Try a different search or clear the due-only filter.'
              }
            />
          ) : (
            <ul className="space-y-3">
              {visible.map((item) => {
                const itemExamples = examples.filter((example) => example.vocabularyId === item.id);
                return (
                  <li key={item.id} className="rounded-xl border border-line p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-base font-semibold text-content">
                          {item.word}
                          {item.phonetic ? (
                            <span className="ml-2 text-sm font-normal text-content-muted">{item.phonetic}</span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-sm text-content-muted">
                          {item.partOfSpeech ? `${item.partOfSpeech} · ` : ''}
                          {item.definition ?? 'No definition'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={isDue(item.dueAt) ? 'emerald' : 'neutral'}>{item.reviewState}</Badge>
                        <span className="text-xs text-content-faint">{dueLabel(item.dueAt)}</span>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${item.word}`}
                          onClick={() => void deleteVocabulary(item.id)}
                        >
                          <TrashIcon width={15} height={15} />
                        </Button>
                      </div>
                    </div>
                    {item.translation ? (
                      <p className="mt-1 text-sm text-blue-200">{item.translation}</p>
                    ) : null}
                    {itemExamples.length > 0 ? (
                      <ul className="mt-2 space-y-1">
                        {itemExamples.map((example) => (
                          <li key={example.id} className="border-l-2 border-line-strong pl-3 text-sm italic text-content-muted">
                            {example.sentence}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setReviewId(item.id);
                          setRevealed(false);
                        }}
                      >
                        Review
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void handleAddExample(item.id)}>
                        Add example
                      </Button>
                      {item.tags.map((tag) => (
                        <Badge key={tag}>{tag}</Badge>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Vocabulary pack import"
          description="Paste a 'term: definition' list, paste a JSON array, or upload a .json vocabulary file."
        />
        <CardBody className="space-y-3">
          <Textarea
            label="Pack text or JSON"
            value={packText}
            onChange={(e) => setPackText(e.target.value)}
            className="min-h-40"
            placeholder={'Holiday\nAll-in package: a holiday where...\n\nOr JSON: [{"word": "resilient", "definition": "..."}]'}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleJsonFile(e)}
            className="sr-only"
            aria-label="Import vocabulary JSON file"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              disabled={busy || !packText.trim()}
              onClick={async () => {
                setBusy(true);
                setError(null);
                setPackResult(null);
                try {
                  const result = await importVocabularyPack(packText);
                  setPackResult(`Imported ${result.imported} word(s). Skipped ${result.skipped}.`);
                  setPackText('');
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : 'Import failed.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Import pack
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy || seeding}
              onClick={() => fileInputRef.current?.click()}
            >
              Upload JSON file
            </Button>
            {packResult ? <p className="text-sm text-content-muted">{packResult}</p> : null}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

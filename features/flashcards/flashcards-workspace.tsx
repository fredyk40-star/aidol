'use client';

import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/field';
import { PlusIcon, TrashIcon } from '@/components/ui/icons';
import { EmptyState, Skeleton } from '@/components/ui/states';
import type { ReviewRating } from '@/lib/review/sm2';
import {
  createCard,
  createDeck,
  deleteCard,
  deleteDeck,
  listCards,
  listDecks,
  reviewCard,
} from '@/features/flashcards/flashcards-service';

const RATINGS: { rating: ReviewRating; label: string }[] = [
  { rating: 1, label: 'Again' },
  { rating: 2, label: 'Hard' },
  { rating: 3, label: 'Good' },
  { rating: 4, label: 'Easy' },
];

export function FlashcardsWorkspace() {
  const decks = useLiveQuery(() => listDecks(), []);
  const cards = useLiveQuery(() => listCards(), []);
  const dueCards = useLiveQuery(() => listCards({ dueOnly: true }), []);

  const [selectedDeck, setSelectedDeck] = useState<string | null>(null);
  const [showDeckForm, setShowDeckForm] = useState(false);
  const [showCardForm, setShowCardForm] = useState(false);
  const [deckTitle, setDeckTitle] = useState('');
  const [deckDescription, setDeckDescription] = useState('');
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [cardTags, setCardTags] = useState('');
  const [reviewIndex, setReviewIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (decks === undefined || cards === undefined || dueCards === undefined) {
    return <Skeleton className="h-48 w-full" />;
  }

  const deckCards = cards.filter((card) => !selectedDeck || card.deckId === selectedDeck);
  const activeCard = dueCards[reviewIndex] ?? null;

  const handleCreateDeck = async () => {
    setError(null);
    try {
      const deck = await createDeck({ title: deckTitle, description: deckDescription });
      setSelectedDeck(deck.id);
      setDeckTitle('');
      setDeckDescription('');
      setShowDeckForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the deck.');
    }
  };

  const handleCreateCard = async () => {
    if (!selectedDeck) return;
    setError(null);
    try {
      await createCard({
        deckId: selectedDeck,
        front,
        back,
        tags: cardTags.split(','),
      });
      setFront('');
      setBack('');
      setCardTags('');
      setShowCardForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the card.');
    }
  };

  const handleReview = async (rating: ReviewRating) => {
    if (!activeCard) return;
    setBusy(true);
    try {
      await reviewCard(activeCard.id, rating);
      setRevealed(false);
      setReviewIndex((index) => (index >= dueCards.length - 2 ? 0 : index));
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
          title="Review queue"
          description={`${dueCards.length} card${dueCards.length === 1 ? '' : 's'} due.`}
        />
        <CardBody>
          {activeCard ? (
            <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-base-sunken p-5">
              <div className="flex items-center justify-between text-xs text-content-faint">
                <span>Card {reviewIndex + 1} of {dueCards.length}</span>
                <span>Ease {activeCard.easeFactor.toFixed(2)} · interval {activeCard.intervalDays}d</span>
              </div>
              <p className="text-lg font-semibold text-content">{activeCard.front}</p>
              {revealed ? (
                <p className="border-t border-line pt-4 text-base text-content-muted">{activeCard.back}</p>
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
              title="No cards due"
              description="Create a deck and add cards to start reviewing."
            />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Decks"
          description={`${decks.length} deck${decks.length === 1 ? '' : 's'}.`}
          action={
            <Button size="sm" variant="secondary" onClick={() => setShowDeckForm((v) => !v)}>
              <PlusIcon width={14} height={14} /> Add deck
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {showDeckForm ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <Input label="Deck title" value={deckTitle} onChange={(e) => setDeckTitle(e.target.value)} />
              <Input label="Description" value={deckDescription} onChange={(e) => setDeckDescription(e.target.value)} />
              <div className="flex gap-2">
                <Button size="sm" onClick={() => void handleCreateDeck()}>Save deck</Button>
                <Button size="sm" variant="ghost" onClick={() => setShowDeckForm(false)}>Cancel</Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedDeck(null)}
              className={`rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                selectedDeck === null
                  ? 'border-emerald-500/40 bg-emerald-600 text-white'
                  : 'border-line text-content-muted hover:text-content'
              }`}
            >
              All cards
            </button>
            {decks.map((deck) => (
              <div key={deck.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedDeck(deck.id)}
                  className={`rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors ${
                    selectedDeck === deck.id
                      ? 'border-emerald-500/40 bg-emerald-600 text-white'
                      : 'border-line text-content-muted hover:text-content'
                  }`}
                >
                  {deck.title}
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${deck.title}`}
                  onClick={() => {
                    if (window.confirm(`Delete "${deck.title}" and its cards?`)) {
                      void deleteDeck(deck.id);
                      if (selectedDeck === deck.id) setSelectedDeck(null);
                    }
                  }}
                  className="rounded-lg p-1.5 text-content-faint hover:text-danger"
                >
                  <TrashIcon width={14} height={14} />
                </button>
              </div>
            ))}
          </div>

          {selectedDeck ? (
            <div className="space-y-3 rounded-xl border border-line bg-base-sunken p-4">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-content">Add a card to this deck</p>
                <Button size="sm" variant="secondary" onClick={() => setShowCardForm((v) => !v)}>
                  <PlusIcon width={14} height={14} /> Add card
                </Button>
              </div>
              {showCardForm ? (
                <div className="space-y-3">
                  <Input label="Front" value={front} onChange={(e) => setFront(e.target.value)} placeholder="Question or word" />
                  <Textarea label="Back" value={back} onChange={(e) => setBack(e.target.value)} placeholder="Answer or meaning" />
                  <Input label="Tags (comma separated)" value={cardTags} onChange={(e) => setCardTags(e.target.value)} />
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => void handleCreateCard()}>Save card</Button>
                    <Button size="sm" variant="ghost" onClick={() => setShowCardForm(false)}>Cancel</Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {deckCards.length === 0 ? (
            <EmptyState
              title="No cards here yet"
              description="Select a deck and add cards, then grade them in the review queue."
            />
          ) : (
            <ul className="space-y-2">
              {deckCards.map((card) => {
                const deck = decks.find((d) => d.id === card.deckId);
                return (
                  <li key={card.id} className="flex items-start justify-between gap-3 rounded-xl border border-line p-3">
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-content">{card.front}</p>
                      <p className="text-sm text-content-muted">{card.back}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {deck ? <Badge tone="emerald">{deck.title}</Badge> : null}
                        <Badge>Interval {card.intervalDays}d</Badge>
                        {card.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Delete card"
                      onClick={() => void deleteCard(card.id)}
                    >
                      <TrashIcon width={15} height={15} />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

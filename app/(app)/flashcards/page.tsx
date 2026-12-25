import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { FlashcardsWorkspace } from '@/features/flashcards/flashcards-workspace';

export const metadata: Metadata = { title: 'Flashcards' };

export default function FlashcardsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Flashcards"
        description="Decks, spaced repetition reviews and review history. Works offline."
      />
      <FlashcardsWorkspace />
    </>
  );
}

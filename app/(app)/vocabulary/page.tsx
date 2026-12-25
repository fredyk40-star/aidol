import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { VocabularyWorkspace } from '@/features/vocabulary/vocabulary-workspace';

export const metadata: Metadata = { title: 'Vocabulary' };

export default function VocabularyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Vocabulary"
        description="Words, example sentences and SM-2 reviews. Stored on this device first and synced when connected."
      />
      <VocabularyWorkspace />
    </>
  );
}

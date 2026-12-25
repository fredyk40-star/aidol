import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { ReadingWorkspace } from '@/features/reading/reading-workspace';

export const metadata: Metadata = { title: 'Reading' };

export default function ReadingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Reading"
        description="Passages, comprehension questions and scores, saved for offline reading."
      />
      <ReadingWorkspace />
    </>
  );
}

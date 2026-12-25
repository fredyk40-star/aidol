import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { WritingWorkspace } from '@/features/writing/writing-workspace';

export const metadata: Metadata = { title: 'Writing' };

export default function WritingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Writing"
        description="Drafts, submissions and AI feedback. Saved on this device first."
      />
      <WritingWorkspace />
    </>
  );
}
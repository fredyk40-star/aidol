import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { SpeakingWorkspace } from '@/features/speaking/speaking-workspace';

export const metadata: Metadata = { title: 'Speaking' };

export default function SpeakingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Speaking"
        description="Record, review and save speaking practice. Works offline for saved attempts."
      />
      <SpeakingWorkspace />
    </>
  );
}
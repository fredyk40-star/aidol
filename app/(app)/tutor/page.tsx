import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { TutorWorkspace } from '@/features/tutor/tutor-workspace';

export const metadata: Metadata = { title: 'Tutor' };

export default function TutorPage() {
  return (
    <>
      <PageHeader
        eyebrow="AI"
        title="AI Tutor"
        description="Teaching-focused English tutor with saved conversations. AI answers may be inaccurate."
      />
      <TutorWorkspace />
    </>
  );
}
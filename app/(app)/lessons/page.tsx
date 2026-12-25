import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { LessonsWorkspace } from '@/features/lessons/lessons-workspace';

export const metadata: Metadata = { title: 'Lessons' };

export default function LessonsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Lessons"
        description="Grammar and study lessons with saved progress. Works offline."
      />
      <LessonsWorkspace />
    </>
  );
}

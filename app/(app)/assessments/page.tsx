import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { AssessmentWorkspace } from '@/features/assessments/assessment-workspace';

export const metadata: Metadata = { title: 'Assessments' };

export default function AssessmentsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Practice"
        title="Assessments"
        description="Timed quizzes, automatic marking and performance reports. Works offline."
      />
      <AssessmentWorkspace />
    </>
  );
}
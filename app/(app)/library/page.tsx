import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { LibraryWorkspace } from '@/features/library/library-workspace';

export const metadata: Metadata = { title: 'Library' };

export default function LibraryPage() {
  return (
    <>
      <PageHeader
        eyebrow="Organise"
        title="Library"
        description="Documents, bookmarks, planner, goals, reminders and analytics."
      />
      <LibraryWorkspace />
    </>
  );
}
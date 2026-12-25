import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { NotesWorkspace } from '@/features/notes/notes-workspace';
import { getServerUser } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Notes' };

export default async function NotesPage() {
  const { user } = await getServerUser();

  return (
    <>
      <PageHeader
        eyebrow="Study library"
        title="Notes"
        description="Write notes in Markdown-style plain text. Everything is saved on this device first, then synced when a connection is available."
      />
      <NotesWorkspace userId={user?.id ?? null} />
    </>
  );
}

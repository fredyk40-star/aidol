import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { ProgressWorkspace } from '@/features/progress/progress-workspace';
import { getServerUser } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Progress' };

export default async function ProgressPage() {
  const { user } = await getServerUser();

  return (
    <>
      <PageHeader
        eyebrow="Study tracking"
        title="Progress"
        description="Track learning progress and practice sessions. Everything is stored on this device first and synced when a connection is available."
      />
      <ProgressWorkspace userId={user?.id ?? null} />
    </>
  );
}

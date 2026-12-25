import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { ListeningWorkspace } from '@/features/listening/listening-workspace';

export const metadata: Metadata = { title: 'Listening' };

export default function ListeningPage() {
  return (
    <>
      <PageHeader
        eyebrow="Study"
        title="Listening"
        description="Listening lessons with transcripts and audio cached on this device for offline playback."
      />
      <ListeningWorkspace />
    </>
  );
}

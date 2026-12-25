import type { Metadata } from 'next';
import { PageHeader } from '@/components/layout/page-header';
import { ToolsWorkspace } from '@/features/tools/tools-workspace';

export const metadata: Metadata = { title: 'Tools' };

export default function ToolsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Device"
        title="Tools"
        description="Voice, speech and other device features where supported."
      />
      <ToolsWorkspace />
    </>
  );
}
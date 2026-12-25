import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { AISettingsPanel, SyncSettingsPanel } from '@/features/settings/settings-panels';
import { isSupabaseConfigured } from '@/lib/env';
import { getServerUser } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const configured = isSupabaseConfigured();
  const { user } = await getServerUser();

  return (
    <>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Account, storage and AI routing for this installation."
      />

      <div className="space-y-4">
        <Card>
          <CardHeader title="Account" description="Supabase Auth manages the account." />
          <CardBody className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-content-muted">Signed in as</span>
              <span className="truncate text-content">{user?.email ?? 'Not signed in'}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-content-muted">Auth service</span>
              <Badge tone={configured ? 'success' : 'warning'}>
                {configured ? 'Configured' : 'Not configured'}
              </Badge>
            </div>
            {user ? (
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-xs font-medium text-content-muted hover:border-line-strong hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/70"
                >
                  Sign out
                </button>
              </form>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg border border-violet-500/40 bg-violet-600 px-3 text-xs font-medium text-white hover:bg-violet-500"
              >
                Go to sign in
              </Link>
            )}
          </CardBody>
        </Card>

        <AISettingsPanel />
        <SyncSettingsPanel />

        <Card>
          <CardHeader title="Offline storage" description="Data that stays on this device." />
          <CardBody className="space-y-2 text-sm text-content-muted">
            <p>
              Notes, the sync queue and preferences are stored in IndexedDB on this device. Clearing
              site data removes them. Cloud sync is the backup.
            </p>
            <p className="text-xs text-content-faint">
              The service worker caches the app shell so the app opens without a connection. Cloud AI
              and cloud sync need a connection and never claim to work offline.
            </p>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

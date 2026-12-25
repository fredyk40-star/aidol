import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import {
  AISettingsPanel,
  OfflineStoragePanel,
  SyncSettingsPanel,
} from '@/features/settings/settings-panels';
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
                  className="inline-flex h-9 items-center rounded-lg border border-line px-3 text-xs font-medium text-content-muted hover:border-line-strong hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
                >
                  Sign out
                </button>
              </form>
            ) : (
              <Link
                href="/login"
                className="inline-flex h-9 items-center rounded-lg border border-emerald-500/40 bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-500"
              >
                Go to sign in
              </Link>
            )}
          </CardBody>
        </Card>

        <AISettingsPanel />
        <SyncSettingsPanel />
        <OfflineStoragePanel />
      </div>
    </>
  );
}

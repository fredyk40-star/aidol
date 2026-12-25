'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { useSyncStatus } from '@/components/providers/sync-provider';
import { Skeleton } from '@/components/ui/states';
import { getDatabase } from '@/lib/db/database';
import { seedStarterContent } from '@/features/onboarding/starter-content';

interface ProviderSummary {
  provider: string;
  label: string;
  configured: boolean;
  defaultModel: string;
}

interface ProviderResponse {
  providers: ProviderSummary[];
  configuredCount: number;
  routing: {
    defaultProvider: string | null;
    defaultModel: string | null;
    fallback: string[];
    tasks: Record<string, { provider: string; model: string }>;
  };
}

type AIState =
  | { status: 'loading' }
  | { status: 'ready'; data: ProviderResponse }
  | { status: 'unavailable'; message: string };

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-content-faint">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-content">{value}</p>
      {hint ? <p className="mt-1 text-xs text-content-muted">{hint}</p> : null}
    </Card>
  );
}

function useAIStatus(): AIState {
  const [state, setState] = useState<AIState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const response = await fetch('/api/ai/providers', { cache: 'no-store' });
        const body = (await response.json()) as ProviderResponse & {
          error?: { message?: string };
        };

        if (cancelled) return;

        if (!response.ok) {
          setState({
            status: 'unavailable',
            message: body.error?.message ?? 'AI status is not available yet.',
          });
          return;
        }

        setState({ status: 'ready', data: body });
      } catch {
        if (!cancelled) {
          setState({ status: 'unavailable', message: 'Could not reach the AI status route.' });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}

export function DashboardOverview({ email }: { email: string | null }) {
  const sync = useSyncStatus();
  const ai = useAIStatus();

  const counts = useLiveQuery(async () => {
    try {
      const db = getDatabase();
      const all = await db.notes.toArray();
      const active = all.filter((note) => note.deletedAt === null && note.archivedAt === null);
      const local = all.filter((note) => note.serverUpdatedAt === null).length;
      return { active: active.length, local, total: all.length };
    } catch {
      return { active: 0, local: 0, total: 0 };
    }
  }, []);

  const [greeting, setGreeting] = useState('Welcome back');
  const [starterStatus, setStarterStatus] = useState<string | null>(null);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 18) setGreeting('Good afternoon');
    else setGreeting('Good evening');
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">Overview</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-content">
          {greeting}
          {email ? `, ${email.split('@')[0]}` : ''}
        </h1>
        <p className="mt-1.5 text-sm text-content-muted">
          Everything you write is stored on this device first. Sync is a backup, not a requirement.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {counts === undefined ? (
          <>
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
            <Skeleton className="h-28" />
          </>
        ) : (
          <>
            <StatCard
              label="Active notes"
              value={String(counts.active)}
              hint={`${counts.total} saved in total`}
            />
            <StatCard
              label="Waiting to sync"
              value={String(sync.pending)}
              hint={sync.configured ? 'Queued changes' : 'Sync is not configured'}
            />
            <StatCard
              label="Last sync"
              value={sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleTimeString() : 'Never'}
              hint={sync.online ? 'Connection available' : 'You are offline'}
            />
            <StatCard
              label="Local only"
              value={String(counts.local)}
              hint="Notes that exist only on this device"
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Sync"
            description="Changes are pushed and pulled when you are online."
            action={
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void sync.sync()}
                disabled={sync.phase === 'syncing' || !sync.configured}
              >
                {sync.phase === 'syncing' ? 'Syncing…' : 'Sync now'}
              </Button>
            }
          />
          <CardBody className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-content-muted">Connection</span>
              <Badge tone={sync.online ? 'success' : 'warning'}>
                {sync.online ? 'Online' : 'Offline'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-content-muted">Cloud sync</span>
              <Badge tone={sync.configured ? 'emerald' : 'neutral'}>
                {sync.configured ? 'Configured' : 'Not configured'}
              </Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-content-muted">Queued changes</span>
              <span className="text-content">{sync.pending}</span>
            </div>
            {sync.dead > 0 ? (
              <div className="flex items-center justify-between">
                <span className="text-content-muted">Failed changes</span>
                <Badge tone="danger">{sync.dead}</Badge>
              </div>
            ) : null}
            {sync.lastError ? (
              <p className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
                {sync.lastError}
              </p>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="AI tutor"
            description="Providers run on the server. Keys never reach this device."
            action={
              <Link
                href="/settings"
                className="text-xs font-medium text-blue-300 hover:text-blue-200"
              >
                Manage
              </Link>
            }
          />
          <CardBody className="space-y-3 text-sm">
            {ai.status === 'loading' ? (
              <Skeleton className="h-16 w-full" />
            ) : ai.status === 'unavailable' ? (
              <p className="text-sm text-content-muted">{ai.message}</p>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-content-muted">Providers ready</span>
                  <Badge tone={ai.data.configuredCount > 0 ? 'success' : 'warning'}>
                    {ai.data.configuredCount} of {ai.data.providers.length}
                  </Badge>
                </div>
                <ul className="space-y-1.5">
                  {ai.data.providers.map((provider) => (
                    <li
                      key={provider.provider}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className="text-content">{provider.label}</span>
                      <span className={provider.configured ? 'text-success' : 'text-content-faint'}>
                        {provider.configured ? 'Ready' : 'No key'}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-content-faint">
                  Default route: {ai.data.routing.defaultProvider ?? 'not set'} ·{' '}
                  {ai.data.routing.defaultModel ?? 'no model'}
                </p>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title="Quick actions" />
        <CardBody className="flex flex-wrap gap-2">
          <Link
            href="/notes"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-600 px-3 text-sm font-medium text-white transition-colors hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-base"
          >
            Open notes
          </Link>
          <Link
            href="/progress"
            className="inline-flex h-9 items-center justify-center rounded-xl border border-line px-3 text-sm font-medium text-content transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-base"
          >
            Open progress
          </Link>
          {[
            { href: '/vocabulary', label: 'Vocabulary' },
            { href: '/flashcards', label: 'Flashcards' },
            { href: '/reading', label: 'Reading' },
            { href: '/lessons', label: 'Lessons' },
            { href: '/listening', label: 'Listening' },
            { href: '/writing', label: 'Writing' },
            { href: '/speaking', label: 'Speaking' },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-line px-3 text-sm font-medium text-content transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2 focus-visible:ring-offset-base"
            >
              {item.label}
            </Link>
          ))}
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void sync.sync()}
            disabled={!sync.configured || sync.phase === 'syncing'}
          >
            Sync now
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={async () => {
              const count = await seedStarterContent();
              setStarterStatus(count > 0 ? `Loaded ${count} starter item(s).` : 'Starter content is already loaded.');
            }}
          >
            Load starter content
          </Button>
          {starterStatus ? <p className="w-full text-xs text-content-muted">{starterStatus}</p> : null}
          <Link
            href="/settings"
            className="inline-flex h-9 items-center justify-center rounded-xl px-3 text-sm font-medium text-content-muted transition-colors hover:bg-surface-hover hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70"
          >
            Settings
          </Link>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Coming next"
          description="Planned modules. They are not built yet, so no buttons are shown."
        />
        <CardBody>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {[
              'AI tutor chat',
              'Practice sets and timed exams',
              'Study planner and reminders',
            ].map((item) => (
              <li
                key={item}
                className="flex items-center justify-between rounded-lg border border-line px-3 py-2"
              >
                <span className="text-content-muted">{item}</span>
                <Badge>Planned</Badge>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}

'use client';

import { useEffect, useState } from 'react';
import { useSyncStatus } from '@/components/providers/sync-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/states';

interface ProviderSummary {
  provider: string;
  label: string;
  configured: boolean;
  defaultModel: string;
  models: { id: string; label: string }[];
}

interface RoutingInfo {
  defaultProvider: string | null;
  defaultModel: string | null;
  fallback: string[];
  tasks: Record<string, { provider: string; model: string }>;
}

interface ProviderResponse {
  providers: ProviderSummary[];
  configuredCount: number;
  routing: RoutingInfo;
}

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; data: ProviderResponse }
  | { status: 'error'; message: string };

export function AISettingsPanel() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });

  const load = async () => {
    setState({ status: 'loading' });
    try {
      const response = await fetch('/api/ai/providers', { cache: 'no-store' });
      const body = (await response.json()) as ProviderResponse & {
        error?: { message?: string };
      };
      if (!response.ok) {
        setState({
          status: 'error',
          message: body.error?.message ?? 'AI settings are not available.',
        });
        return;
      }
      setState({ status: 'ready', data: body });
    } catch {
      setState({ status: 'error', message: 'Could not reach the AI settings route.' });
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <Card>
      <CardHeader
        title="AI providers"
        description="Provider keys live on the server only. This panel shows what is available."
        action={
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            Refresh
          </Button>
        }
      />
      <CardBody className="space-y-4 text-sm">
        {state.status === 'loading' ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : state.status === 'error' ? (
          <p className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
            {state.message}
          </p>
        ) : (
          <>
            <ul className="space-y-2">
              {state.data.providers.map((provider) => (
                <li
                  key={provider.provider}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5"
                >
                  <div>
                    <p className="font-medium text-content">{provider.label}</p>
                    <p className="text-xs text-content-faint">
                      Default model: {provider.defaultModel}
                    </p>
                  </div>
                  <Badge tone={provider.configured ? 'success' : 'neutral'}>
                    {provider.configured ? 'Key set' : 'No key'}
                  </Badge>
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-line px-3 py-2.5">
              <p className="font-medium text-content">Routing</p>
              <dl className="mt-2 grid gap-1.5 text-xs text-content-muted">
                <div className="flex justify-between gap-3">
                  <dt>Default provider</dt>
                  <dd className="text-content">{state.data.routing.defaultProvider ?? 'not set'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Default model</dt>
                  <dd className="text-content">{state.data.routing.defaultModel ?? 'not set'}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Fallback order</dt>
                  <dd className="text-content">
                    {state.data.routing.fallback.length > 0
                      ? state.data.routing.fallback.join(' → ')
                      : 'none'}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt>Task routes</dt>
                  <dd className="text-right text-content">
                    {Object.keys(state.data.routing.tasks).length > 0
                      ? Object.entries(state.data.routing.tasks)
                          .map(([task, target]) => `${task}: ${target.provider}`)
                          .join(', ')
                      : 'none'}
                  </dd>
                </div>
              </dl>
            </div>

            <p className="text-xs text-content-faint">
              Change providers and models in the server environment. The app never stores keys in the
              browser, IndexedDB or normal database fields.
            </p>
          </>
        )}
      </CardBody>
    </Card>
  );
}

export function SyncSettingsPanel() {
  const sync = useSyncStatus();
  const [deviceId, setDeviceId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { getDatabase } = await import('@/lib/db/database');
        const record = await getDatabase().meta.get('sync:deviceId');
        if (!cancelled) setDeviceId(record?.value ?? null);
      } catch {
        if (!cancelled) setDeviceId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card>
      <CardHeader
        title="Sync"
        description="Queued edits are retried with backoff. Conflicting edits keep the newest change."
        action={
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void sync.sync()}
            disabled={!sync.configured || sync.phase === 'syncing'}
          >
            {sync.phase === 'syncing' ? 'Syncing…' : 'Sync now'}
          </Button>
        }
      />
      <CardBody className="space-y-2.5 text-sm">
        <Row label="Connection" value={sync.online ? 'Online' : 'Offline'} />
        <Row label="Cloud sync" value={sync.configured ? 'Configured' : 'Not configured'} />
        <Row label="Queued changes" value={String(sync.pending)} />
        <Row label="Failed changes" value={String(sync.dead)} />
        <Row
          label="Last sync"
          value={sync.lastSyncedAt ? new Date(sync.lastSyncedAt).toLocaleString() : 'Never'}
        />
        <Row label="Device id" value={deviceId ?? 'Created on first sync'} mono />
        {sync.lastError ? (
          <p className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
            {sync.lastError}
          </p>
        ) : null}
      </CardBody>
    </Card>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-content-muted">{label}</span>
      <span className={mono ? 'truncate font-mono text-xs text-content' : 'text-content'}>
        {value}
      </span>
    </div>
  );
}

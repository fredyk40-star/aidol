'use client';

import { useEffect, useState } from 'react';
import { useSyncStatus } from '@/components/providers/sync-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/states';
import { getDatabase } from '@/lib/db/database';
import {
  clearAppCaches,
  formatBytes,
  getStorageEstimate,
  isStoragePersisted,
  requestPersistentStorage,
  type StorageEstimate,
} from '@/lib/offline/storage';
import {
  OFFLINE_PAGES,
  downloadPage,
  isPageCached,
  listDownloads,
  removeDownload,
} from '@/lib/offline/downloads';
import type { DownloadRecord } from '@/lib/db/types';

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
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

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

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={testing}
                onClick={async () => {
                  setTesting(true);
                  setTestResult(null);
                  try {
                    const response = await fetch('/api/ai/test', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({}),
                    });
                    const body = await response.json();
                    if (!response.ok) {
                      setTestResult(body.error?.message ?? 'Connection test failed.');
                    } else {
                      setTestResult(`Connected to ${body.target?.provider ?? 'provider'} in ${body.latencyMs} ms.`);
                    }
                  } catch {
                    setTestResult('Could not reach the connection test route.');
                  } finally {
                    setTesting(false);
                  }
                }}
              >
                {testing ? 'Testing…' : 'Test connection'}
              </Button>
              {testResult ? <span className="text-xs text-content-muted">{testResult}</span> : null}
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
          label="Background sync"
          value={
            sync.backgroundSyncSupported
              ? 'Supported in this browser'
              : 'Not supported; foreground sync is used'
          }
        />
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
        {sync.dead > 0 ? (
          <Button size="sm" variant="secondary" onClick={() => void sync.retryDead()}>
            Retry failed changes
          </Button>
        ) : null}
      </CardBody>
    </Card>
  );
}

export function OfflineStoragePanel() {
  const [estimate, setEstimate] = useState<StorageEstimate | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [cachedFlags, setCachedFlags] = useState<Record<string, boolean>>({});
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = async () => {
    try {
      const db = getDatabase();
      const [est, persist, list] = await Promise.all([
        getStorageEstimate(),
        isStoragePersisted(),
        listDownloads(db),
      ]);
      setEstimate(est);
      setPersisted(persist);
      setDownloads(list);
      const flags: Record<string, boolean> = {};
      for (const page of OFFLINE_PAGES) {
        flags[page.url] = await isPageCached(page.url);
      }
      setCachedFlags(flags);
    } catch {
      setMessage('Could not read storage information.');
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleDownload = async (url: string, label: string) => {
    setBusyUrl(url);
    setMessage(null);
    try {
      const db = getDatabase();
      await downloadPage(db, url, label);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Download failed.');
    } finally {
      setBusyUrl(null);
    }
  };

  const handleRemove = async (url: string) => {
    setBusyUrl(url);
    setMessage(null);
    try {
      const db = getDatabase();
      await removeDownload(db, url);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Remove failed.');
    } finally {
      setBusyUrl(null);
    }
  };

  const handlePersist = async () => {
    setMessage(null);
    try {
      const granted = await requestPersistentStorage();
      setPersisted(granted);
      setMessage(
        granted
          ? 'Persistent storage granted. The browser will not evict this data under pressure.'
          : 'Persistent storage was not granted. The browser may evict data under pressure.',
      );
    } catch {
      setMessage('Could not request persistent storage.');
    }
  };

  const handleClearCaches = async () => {
    if (!window.confirm('Remove all cached pages? You can download them again later.')) return;
    setClearing(true);
    setMessage(null);
    try {
      await clearAppCaches();
      const db = getDatabase();
      await db.downloads.clear();
      await refresh();
      setMessage('Cached pages removed.');
    } catch {
      setMessage('Could not clear cached pages.');
    } finally {
      setClearing(false);
    }
  };

  const handleClearLocalData = async () => {
    if (
      !window.confirm(
        'Delete all local data on this device? Unsynced changes will be lost. This cannot be undone.',
      )
    ) {
      return;
    }
    setClearing(true);
    setMessage(null);
    try {
      const db = getDatabase();
      db.close();
      await db.delete();
      window.location.reload();
    } catch {
      setMessage('Could not clear local data.');
      setClearing(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Offline storage"
        description="Manage what is stored on this device and how much space it uses."
        action={
          <Button size="sm" variant="secondary" onClick={() => void refresh()}>
            Refresh
          </Button>
        }
      />
      <CardBody className="space-y-4 text-sm">
        {/* Storage estimate */}
        <div className="rounded-xl border border-line px-3 py-3">
          <p className="font-medium text-content">Storage usage</p>
          {estimate ? (
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-content-muted">
                <span>
                  {formatBytes(estimate.usage)} of {formatBytes(estimate.quota)}
                </span>
                <span>{estimate.percent}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-base-sunken">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${estimate.percent}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="mt-1 text-xs text-content-faint">
              This browser does not report storage usage.
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-content-muted">
              Persistent storage: {persisted === null ? 'Unknown' : persisted ? 'Granted' : 'Not granted'}
            </span>
            <Button size="sm" variant="secondary" onClick={() => void handlePersist()}>
              Request persistent storage
            </Button>
          </div>
        </div>

        {/* Content downloads */}
        <div>
          <p className="mb-2 font-medium text-content">Offline pages</p>
          <p className="mb-3 text-xs text-content-faint">
            Download pages so they open without a connection. Pages you visit are also cached
            automatically.
          </p>
          <ul className="space-y-2">
            {OFFLINE_PAGES.map((page) => {
              const cached = cachedFlags[page.url] ?? false;
              const record = downloads.find((d) => d.url === page.url);
              return (
                <li
                  key={page.url}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-content">{page.label}</p>
                    <p className="text-xs text-content-faint">
                      {cached
                        ? `Cached${record?.sizeBytes ? ` · ${formatBytes(record.sizeBytes)}` : ''}${
                            record?.cachedAt ? ` · ${new Date(record.cachedAt).toLocaleDateString()}` : ''
                          }`
                        : 'Not downloaded'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={cached ? 'success' : 'neutral'}>
                      {cached ? 'Cached' : 'Not cached'}
                    </Badge>
                    {cached ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void handleRemove(page.url)}
                        disabled={busyUrl === page.url}
                      >
                        Remove
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void handleDownload(page.url, page.label)}
                        disabled={busyUrl === page.url}
                      >
                        {busyUrl === page.url ? 'Downloading…' : 'Download'}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        {message ? (
          <p className="rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
            {message}
          </p>
        ) : null}

        {/* Danger zone */}
        <div className="space-y-2 rounded-xl border border-danger/30 bg-danger/5 p-3">
          <p className="text-sm font-medium text-danger">Danger zone</p>
          <p className="text-xs text-content-muted">
            These actions affect only this device. Cloud data is not deleted.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleClearCaches()}
              disabled={clearing}
            >
              {clearing ? 'Working…' : 'Clear cached pages'}
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={() => void handleClearLocalData()}
              disabled={clearing}
            >
              Clear all local data
            </Button>
          </div>
        </div>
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

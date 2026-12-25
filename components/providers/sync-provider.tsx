'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDatabase } from '@/lib/db/database';
import { syncNow } from '@/lib/sync/client';

export type SyncPhase = 'idle' | 'syncing' | 'error' | 'disabled';

export interface SyncContextValue {
  online: boolean;
  configured: boolean;
  phase: SyncPhase;
  pending: number;
  dead: number;
  lastSyncedAt: string | null;
  lastError: string | null;
  sync: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

const LAST_SYNC_KEY = 'sync:lastSyncedAt';

export function SyncProvider({
  configured,
  children,
}: {
  configured: boolean;
  children: ReactNode;
}) {
  const [online, setOnline] = useState(true);
  const [phase, setPhase] = useState<SyncPhase>(configured ? 'idle' : 'disabled');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const running = useRef(false);

  const pending = useLiveQuery(async () => {
    try {
      return await getDatabase().outbox.where('status').anyOf('pending', 'failed').count();
    } catch {
      return 0;
    }
  }, []) ?? 0;

  const dead = useLiveQuery(async () => {
    try {
      return await getDatabase().outbox.where('status').equals('dead').count();
    } catch {
      return 0;
    }
  }, []) ?? 0;

  useEffect(() => {
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const record = await getDatabase().meta.get(LAST_SYNC_KEY);
        if (!cancelled && record) setLastSyncedAt(record.value);
      } catch {
        // IndexedDB can be unavailable in private modes; the UI stays usable.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sync = useCallback(async () => {
    if (!configured) {
      setPhase('disabled');
      setLastError('Sync needs a Supabase project. Add the public values to the environment.');
      return;
    }
    if (!navigator.onLine) {
      setLastError('You are offline. Changes stay on this device until the connection returns.');
      return;
    }
    if (running.current) return;

    running.current = true;
    setPhase('syncing');
    setLastError(null);

    try {
      const db = getDatabase();
      const summary = await syncNow(db);

      if (summary.errors.length > 0) {
        setLastError(summary.errors.join(' '));
      }

      if (summary.applied > 0 || summary.pulled > 0) {
        const stamp = new Date().toISOString();
        setLastSyncedAt(stamp);
        await db.meta.put({ key: LAST_SYNC_KEY, value: stamp });
      }

      setPhase(summary.errors.length > 0 ? 'error' : 'idle');
    } catch (error) {
      setPhase('error');
      setLastError(error instanceof Error ? error.message : 'Sync failed.');
    } finally {
      running.current = false;
    }
  }, [configured]);

  // Run at most once per interval, when there is work or the app is open.
  useEffect(() => {
    if (!configured || !online) return;

    const timer = window.setInterval(() => {
      void sync();
    }, 120_000);

    return () => window.clearInterval(timer);
  }, [configured, online, sync]);

  useEffect(() => {
    if (!configured || !online) return;
    void sync();
  }, [configured, online, sync]);

  const value = useMemo<SyncContextValue>(
    () => ({
      online,
      configured,
      phase,
      pending,
      dead,
      lastSyncedAt,
      lastError,
      sync,
    }),
    [online, configured, phase, pending, dead, lastSyncedAt, lastError, sync],
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSyncStatus(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) throw new Error('useSyncStatus must be used inside SyncProvider.');
  return context;
}

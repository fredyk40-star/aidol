/// <reference lib="webworker" />

import { defaultCache } from '@serwist/next/worker';
import {
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  type PrecacheEntry,
  type SerwistGlobalConfig,
} from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

function isNonCacheablePath(pathname: string): boolean {
  return pathname.startsWith('/auth/') || pathname.startsWith('/api/') || pathname === '/login';
}

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST ?? [],
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    {
      matcher: ({ url }) => isNonCacheablePath(url.pathname),
      handler: new NetworkOnly(),
    },
    {
      matcher: ({ request, url }) =>
        request.mode === 'navigate' && !isNonCacheablePath(url.pathname),
      handler: new NetworkFirst({
        cacheName: 'aidol-pages-v2',
        networkTimeoutSeconds: 10,
        plugins: [new ExpirationPlugin({ maxEntries: 50, maxAgeSeconds: 7 * 24 * 60 * 60 })],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher({ request }) {
          return request.destination === 'document';
        },
      },
    ],
  },
});

serwist.setCatchHandler(async ({ request }) => {
  if (request.destination === 'document' || request.mode === 'navigate') {
    const offlineResponse = await serwist.matchPrecache('/offline');
    if (offlineResponse) return offlineResponse;
  }
  return Response.error();
});

serwist.addEventListeners();

// Background Sync is not available in every browser. Where it is, we only use
// it to wake open clients so the foreground sync engine can run. We never
// claim that sync works while the app is closed.
self.addEventListener('sync', (event: ExtendableEvent & { tag?: string }) => {
  if (event.tag !== 'aidol-sync') return;
  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
      for (const client of clients) {
        client.postMessage({ type: 'aidol:sync' });
      }
    })(),
  );
});

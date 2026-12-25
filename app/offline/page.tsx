import Link from 'next/link';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Offline',
};

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-6 py-16">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-300">Offline</p>
        <h1 className="mt-2 text-2xl font-semibold text-content">This page is not cached yet</h1>
      </div>
      <p className="text-sm leading-relaxed text-content-muted">
        The app shell is cached, so the dashboard and your notes keep working without a connection.
        Pages you have not opened before need a connection once.
      </p>
      <div className="rounded-2xl border border-line bg-surface/70 p-4 text-sm text-content-muted">
        <p className="font-medium text-content">What still works offline</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Opening a note and writing new notes</li>
          <li>Saving changes on this device</li>
          <li>Reading content you opened earlier</li>
        </ul>
        <p className="mt-3 text-xs text-content-faint">
          Cloud AI and cloud sync need a connection. They never claim to work offline.
        </p>
      </div>
      <Link
        href="/dashboard"
        className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-500"
      >
        Go to dashboard
      </Link>
    </main>
  );
}

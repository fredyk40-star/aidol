'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { NAV_ITEMS } from '@/lib/navigation';
import { cn } from '@/lib/utils/cn';
import { SyncProvider, useSyncStatus } from '@/components/providers/sync-provider';
import { useOnlineStatus } from '@/lib/offline/use-online';
import {
  CloudIcon,
  CloudOffIcon,
  FlashcardsIcon,
  HomeIcon,
  LessonsIcon,
  ListeningIcon,
  NotesIcon,
  ProgressIcon,
  ReadingIcon,
  SettingsIcon,
  SparkIcon,
  SpeakingIcon,
  TutorIcon,
  AssessmentsIcon,
  LibraryIcon,
  ToolsIcon,
  VocabularyIcon,
  WritingIcon,
} from '@/components/ui/icons';

const ICONS = {
  home: HomeIcon,
  notes: NotesIcon,
  progress: ProgressIcon,
  vocabulary: VocabularyIcon,
  flashcards: FlashcardsIcon,
  reading: ReadingIcon,
  lessons: LessonsIcon,
  listening: ListeningIcon,
  writing: WritingIcon,
  speaking: SpeakingIcon,
  tutor: TutorIcon,
  assessments: AssessmentsIcon,
  library: LibraryIcon,
  tools: ToolsIcon,
  settings: SettingsIcon,
} as const;

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-violet-800 text-white shadow-glow">
        <SparkIcon width={18} height={18} />
      </span>
      {!compact ? (
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold tracking-wide text-content">ENGLISH</span>
          <span className="text-sm font-semibold tracking-wide text-violet-300">AIdol</span>
        </span>
      ) : null}
    </span>
  );
}

function StatusLine() {
  const { online, pending, phase, configured } = useSyncStatus();

  const tone = !online ? 'text-warning' : phase === 'error' ? 'text-danger' : 'text-content-muted';
  const label = !online
    ? 'Offline'
    : !configured
      ? 'Sync not configured'
      : phase === 'syncing'
        ? 'Syncing'
        : pending > 0
          ? `${pending} change${pending === 1 ? '' : 's'} waiting`
          : 'Up to date';

  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs', tone)}>
      {online ? <CloudIcon width={14} height={14} /> : <CloudOffIcon width={14} height={14} />}
      {label}
    </span>
  );
}

function NavLinks({ variant }: { variant: 'sidebar' | 'bottom' }) {
  const pathname = usePathname();

  if (variant === 'bottom') {
    return (
      <nav aria-label="Main" className="flex gap-1 overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.icon];
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'touch-target flex min-w-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-2xs font-medium transition-colors',
                active ? 'text-violet-300' : 'text-content-muted hover:text-content',
              )}
            >
              <Icon width={22} height={22} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Main" className="space-y-1">
      {NAV_ITEMS.map((item) => {
        const Icon = ICONS[item.icon];
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            title={item.description}
            className={cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
              active
                ? 'bg-violet-500/12 text-violet-200 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.25)]'
                : 'text-content-muted hover:bg-surface-hover hover:text-content',
            )}
          >
            <Icon width={18} height={18} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function SignOutButton({ email }: { email: string | null }) {
  return (
    <form action="/auth/signout" method="post">
      <div className="space-y-1.5">
        {email ? (
          <p className="truncate text-xs text-content-faint" title={email}>
            {email}
          </p>
        ) : null}
        <button
          type="submit"
          className="w-full rounded-lg border border-line px-3 py-2 text-left text-xs font-medium text-content-muted transition-colors hover:border-line-strong hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/70"
        >
          Sign out
        </button>
      </div>
    </form>
  );
}

function Sidebar({ email, showSignOut }: { email: string | null; showSignOut: boolean }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-line bg-base-raised/80 px-4 py-6 backdrop-blur lg:flex">
      <Link href="/dashboard" className="mb-8 rounded-lg px-2 focus-visible:outline-none">
        <Brand />
      </Link>

      <NavLinks variant="sidebar" />

      <div className="mt-auto space-y-4 border-t border-line pt-4">
        <StatusLine />
        {showSignOut ? <SignOutButton email={email} /> : null}
        <p className="text-2xs leading-relaxed text-content-faint">
          Your study data is stored on this device first. Sync is optional.
        </p>
      </div>
    </aside>
  );
}

function MobileHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-base/85 px-4 py-3 backdrop-blur lg:hidden">
      <div className="flex items-center justify-between">
        <Link href="/dashboard" className="rounded-lg focus-visible:outline-none">
          <Brand />
        </Link>
        <StatusLine />
      </div>
    </header>
  );
}

function BottomNav() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-base-raised/95 pb-safe-b backdrop-blur lg:hidden">
      <div className="mx-auto max-w-lg px-2 py-1.5">
        <NavLinks variant="bottom" />
      </div>
    </div>
  );
}

function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-20 border-b border-warning/40 bg-warning/10 px-4 py-2 text-center text-xs font-medium text-warning lg:top-0"
    >
      You are offline. Changes are saved on this device and sync when the connection returns. Cloud AI and
      cloud sync need a connection.
    </div>
  );
}

export interface AppShellProps {
  children: ReactNode;
  email: string | null;
  supabaseConfigured: boolean;
  signedIn: boolean;
}

export function AppShell({ children, email, supabaseConfigured, signedIn }: AppShellProps) {
  return (
    <SyncProvider configured={supabaseConfigured && signedIn}>
      <div className="min-h-dvh lg:pl-[264px]">
        <Sidebar email={email} showSignOut={signedIn} />
        <MobileHeader />
        <OfflineBanner />
        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 lg:px-8 lg:pb-14 lg:pt-10">
          {children}
        </main>
        <BottomNav />
      </div>
    </SyncProvider>
  );
}

'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  MOBILE_PRIMARY_ITEMS,
  MOBILE_SECONDARY_ITEMS,
  NAV_SECTIONS,
  type NavItem,
} from '@/lib/navigation';
import { cn } from '@/lib/utils/cn';
import { SyncProvider, useSyncStatus } from '@/components/providers/sync-provider';
import { useOnlineStatus } from '@/lib/offline/use-online';
import { listVocabulary } from '@/features/vocabulary/vocabulary-service';
import { listCards } from '@/features/flashcards/flashcards-service';
import {
  AssessmentsIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  CloudIcon,
  CloudOffIcon,
  FlashcardsIcon,
  HomeIcon,
  LessonsIcon,
  LibraryIcon,
  ListeningIcon,
  LogInIcon,
  LogOutIcon,
  MoreHorizontalIcon,
  NotesIcon,
  ProgressIcon,
  ReadingIcon,
  SettingsIcon,
  SpeakingIcon,
  ToolsIcon,
  TutorIcon,
  VocabularyIcon,
  WritingIcon,
} from '@/components/ui/icons';

const SIDEBAR_STORAGE_KEY = 'aidol:sidebar-collapsed';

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

type DueCounts = {
  '/vocabulary': number;
  '/flashcards': number;
};

function isItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function formatDueCount(count: number): string {
  return count > 99 ? '99+' : String(count);
}

function useDueCounts(): DueCounts {
  const counts = useLiveQuery(async () => {
    try {
      const [dueWords, dueCards] = await Promise.all([
        listVocabulary({ dueOnly: true }),
        listCards({ dueOnly: true }),
      ]);
      return {
        '/vocabulary': dueWords.length,
        '/flashcards': dueCards.length,
      };
    } catch {
      return { '/vocabulary': 0, '/flashcards': 0 };
    }
  }, []);

  return counts ?? { '/vocabulary': 0, '/flashcards': 0 };
}

function getDueCountForHref(dueCounts: DueCounts, href: string): number {
  if (href === '/vocabulary') return dueCounts['/vocabulary'];
  if (href === '/flashcards') return dueCounts['/flashcards'];
  return 0;
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-base-sunken shadow-glow">
        <Image src="/logo.png" alt="ENGLISH AIdol" width={36} height={36} className="h-full w-full object-cover" />
      </span>
      {!compact ? (
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold tracking-wide text-content">ENGLISH</span>
          <span className="text-sm font-semibold tracking-wide text-blue-300">AIdol</span>
        </span>
      ) : null}
    </span>
  );
}

function StatusLine({ compact = false }: { compact?: boolean }) {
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
    <span
      className={cn('inline-flex items-center gap-1.5 text-xs', tone, compact && 'justify-center')}
      title={label}
    >
      {online ? <CloudIcon width={14} height={14} /> : <CloudOffIcon width={14} height={14} />}
      {!compact ? <span>{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );
}

function DueBadge({ count, compact = false }: { count: number; compact?: boolean }) {
  if (count <= 0) return null;
  if (compact) {
    return (
      <span
        aria-label={`${count} due`}
        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-base-raised"
      />
    );
  }
  return (
    <span
      aria-label={`${count} due`}
      className="ml-auto rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-blue-200"
    >
      {formatDueCount(count)}
    </span>
  );
}

function SidebarNav({
  collapsed,
  dueCounts,
}: {
  collapsed: boolean;
  dueCounts: DueCounts;
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1"
    >
      {NAV_SECTIONS.map((section) => (
        <div key={section.id} className="space-y-1">
          {!collapsed ? (
            <p className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-content-faint">
              {section.label}
            </p>
          ) : (
            <div className="mx-2 my-1 border-t border-line/60" aria-hidden="true" />
          )}

          {section.items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isItemActive(pathname, item.href);
            const dueCount = getDueCountForHref(dueCounts, item.href);
            const tooltip = dueCount > 0 ? `${item.label} (${dueCount} due)` : item.description;

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? tooltip : item.description}
                className={cn(
                  'relative flex items-center rounded-xl text-sm font-medium transition-colors',
                  collapsed ? 'justify-center px-2 py-2.5' : 'gap-3 px-3 py-2',
                  active
                    ? 'bg-emerald-500/12 text-blue-200 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.25)]'
                    : 'text-content-muted hover:bg-surface-hover hover:text-content',
                )}
              >
                <Icon width={18} height={18} className="shrink-0" />
                {!collapsed ? (
                  <>
                    <span className="truncate">{item.label}</span>
                    <DueBadge count={dueCount} />
                  </>
                ) : (
                  <>
                    <span className="sr-only">{item.label}</span>
                    <DueBadge count={dueCount} compact />
                  </>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function AccountAction({
  email,
  signedIn,
  supabaseConfigured,
  compact = false,
}: {
  email: string | null;
  signedIn: boolean;
  supabaseConfigured: boolean;
  compact?: boolean;
}) {
  if (signedIn) {
    return (
      <form action="/auth/signout" method="post">
        <div className="space-y-1.5">
          {email && !compact ? (
            <p className="truncate text-xs text-content-faint" title={email}>
              {email}
            </p>
          ) : null}
          <button
            type="submit"
            title={compact ? `Sign out${email ? ` (${email})` : ''}` : undefined}
            aria-label="Sign out"
            className={cn(
              'flex w-full items-center rounded-lg border border-line text-xs font-medium text-content-muted transition-colors hover:border-line-strong hover:text-content focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
              compact ? 'justify-center px-2 py-2' : 'gap-2 px-3 py-2 text-left',
            )}
          >
            <LogOutIcon width={15} height={15} className="shrink-0" />
            {!compact ? <span>Sign out</span> : null}
          </button>
        </div>
      </form>
    );
  }

  if (!supabaseConfigured) return null;

  return (
    <Link
      href="/login"
      title={compact ? 'Sign in' : undefined}
      aria-label="Sign in"
      className={cn(
        'flex w-full items-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-xs font-medium text-blue-200 transition-colors hover:bg-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70',
        compact ? 'justify-center px-2 py-2' : 'gap-2 px-3 py-2',
      )}
    >
      <LogInIcon width={15} height={15} className="shrink-0" />
      {!compact ? <span>Sign in</span> : null}
    </Link>
  );
}

function Sidebar({
  email,
  signedIn,
  supabaseConfigured,
  collapsed,
  onToggleCollapse,
  dueCounts,
}: {
  email: string | null;
  signedIn: boolean;
  supabaseConfigured: boolean;
  collapsed: boolean;
  onToggleCollapse: () => void;
  dueCounts: DueCounts;
}) {
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-base-raised/80 py-5 backdrop-blur transition-[width,padding] duration-200 lg:flex',
        collapsed ? 'w-[76px] px-2.5' : 'w-[264px] px-4',
      )}
    >
      <div
        className={cn(
          'mb-5 flex shrink-0 items-center',
          collapsed ? 'flex-col gap-3' : 'justify-between px-2',
        )}
      >
        <Link href="/dashboard" className="rounded-lg focus-visible:outline-none" title="ENGLISH AIdol">
          <Brand compact={collapsed} />
        </Link>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line/80 text-content-muted transition-colors hover:border-line-strong hover:bg-surface-hover hover:text-content"
        >
          {collapsed ? <ChevronRightIcon width={16} height={16} /> : <ChevronLeftIcon width={16} height={16} />}
        </button>
      </div>

      <SidebarNav collapsed={collapsed} dueCounts={dueCounts} />

      <div
        className={cn(
          'mt-4 shrink-0 space-y-3 border-t border-line pt-4',
          collapsed && 'flex flex-col items-center',
        )}
      >
        <StatusLine compact={collapsed} />
        <div className="w-full">
          <AccountAction
            email={email}
            signedIn={signedIn}
            supabaseConfigured={supabaseConfigured}
            compact={collapsed}
          />
        </div>
        {!collapsed ? (
          <p className="text-2xs leading-relaxed text-content-faint">
            Your study data is stored on this device first. Sync is optional.
          </p>
        ) : null}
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

function MoreSheet({
  open,
  onClose,
  pathname,
  email,
  signedIn,
  supabaseConfigured,
  dueCounts,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  email: string | null;
  signedIn: boolean;
  supabaseConfigured: boolean;
  dueCounts: DueCounts;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end bg-black/60 backdrop-blur-xs lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="All navigation"
      onClick={onClose}
    >
      <div
        className="max-h-[82dvh] w-full overflow-y-auto rounded-t-2xl border-t border-line bg-base-raised px-4 pb-8 pt-4 shadow-panel"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-content">All sections</p>
            <StatusLine />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-content-muted hover:text-content"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {MOBILE_SECONDARY_ITEMS.map((item: NavItem) => {
            const Icon = ICONS[item.icon];
            const active = isItemActive(pathname, item.href);
            const dueCount = getDueCountForHref(dueCounts, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                  active
                    ? 'border-emerald-500/40 bg-emerald-500/12 text-blue-200'
                    : 'border-line bg-surface/60 text-content-muted hover:text-content',
                )}
              >
                <Icon width={18} height={18} className="shrink-0" />
                <span className="truncate">{item.label}</span>
                <DueBadge count={dueCount} />
              </Link>
            );
          })}
        </div>

        {(signedIn || supabaseConfigured) ? (
          <div className="mt-4 border-t border-line pt-4">
            <AccountAction
              email={email}
              signedIn={signedIn}
              supabaseConfigured={supabaseConfigured}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BottomNav({
  email,
  signedIn,
  supabaseConfigured,
  dueCounts,
}: {
  email: string | null;
  signedIn: boolean;
  supabaseConfigured: boolean;
  dueCounts: DueCounts;
}) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const secondaryActive = MOBILE_SECONDARY_ITEMS.some((item) => isItemActive(pathname, item.href));

  return (
    <>
      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        pathname={pathname}
        email={email}
        signedIn={signedIn}
        supabaseConfigured={supabaseConfigured}
        dueCounts={dueCounts}
      />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-base-raised/95 pb-safe-b backdrop-blur lg:hidden">
        <nav aria-label="Main" className="mx-auto grid max-w-lg grid-cols-5 gap-1 px-2 py-1.5">
          {MOBILE_PRIMARY_ITEMS.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isItemActive(pathname, item.href);
            const dueCount = getDueCountForHref(dueCounts, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'touch-target relative flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-2xs font-medium transition-colors',
                  active ? 'text-blue-300' : 'text-content-muted hover:text-content',
                )}
              >
                <Icon width={21} height={21} />
                <span className="truncate">{item.label}</span>
                <DueBadge count={dueCount} compact />
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-expanded={moreOpen}
            aria-haspopup="dialog"
            className={cn(
              'touch-target flex flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-2xs font-medium transition-colors',
              moreOpen || secondaryActive ? 'text-blue-300' : 'text-content-muted hover:text-content',
            )}
          >
            <MoreHorizontalIcon width={21} height={21} />
            <span>More</span>
          </button>
        </nav>
      </div>
    </>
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
  const [collapsed, setCollapsed] = useState(false);
  const dueCounts = useDueCounts();

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true');
    } catch {
      // localStorage can be unavailable in restricted contexts.
    }
  }, []);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  };

  return (
    <SyncProvider configured={supabaseConfigured && signedIn}>
      <div
        className={cn(
          'min-h-dvh transition-[padding] duration-200',
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-[264px]',
        )}
      >
        <Sidebar
          email={email}
          signedIn={signedIn}
          supabaseConfigured={supabaseConfigured}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
          dueCounts={dueCounts}
        />
        <MobileHeader />
        <OfflineBanner />
        <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-5 lg:px-8 lg:pb-14 lg:pt-10">
          {children}
        </main>
        <BottomNav
          email={email}
          signedIn={signedIn}
          supabaseConfigured={supabaseConfigured}
          dueCounts={dueCounts}
        />
      </div>
    </SyncProvider>
  );
}

export type NavGroup = 'overview' | 'study' | 'practice' | 'app';

export type NavItem = {
  href: string;
  label: string;
  icon:
    | 'home'
    | 'notes'
    | 'progress'
    | 'vocabulary'
    | 'flashcards'
    | 'reading'
    | 'lessons'
    | 'listening'
    | 'writing'
    | 'speaking'
    | 'tutor'
    | 'assessments'
    | 'library'
    | 'tools'
    | 'settings';
  description: string;
  group: NavGroup;
  mobilePrimary?: boolean;
};

/**
 * Only modules that are implemented appear here. Later phases add entries
 * together with their working screens, so navigation never points at a
 * placeholder.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    icon: 'home',
    description: 'Your study overview and offline status.',
    group: 'overview',
    mobilePrimary: true,
  },
  {
    href: '/progress',
    label: 'Progress',
    icon: 'progress',
    description: 'Track learning progress and practice sessions. Works offline.',
    group: 'overview',
  },
  {
    href: '/vocabulary',
    label: 'Vocabulary',
    icon: 'vocabulary',
    description: 'Words, examples and SM-2 reviews. Works offline.',
    group: 'study',
    mobilePrimary: true,
  },
  {
    href: '/flashcards',
    label: 'Flashcards',
    icon: 'flashcards',
    description: 'Decks, review queue and saved reviews. Works offline.',
    group: 'study',
    mobilePrimary: true,
  },
  {
    href: '/reading',
    label: 'Reading',
    icon: 'reading',
    description: 'Passages, questions and scores. Works offline.',
    group: 'study',
  },
  {
    href: '/lessons',
    label: 'Lessons',
    icon: 'lessons',
    description: 'Grammar and study lessons with progress. Works offline.',
    group: 'study',
  },
  {
    href: '/listening',
    label: 'Listening',
    icon: 'listening',
    description: 'Audio lessons and transcripts cached offline.',
    group: 'study',
  },
  {
    href: '/notes',
    label: 'Notes',
    icon: 'notes',
    description: 'Write and organise notes. Works offline.',
    group: 'study',
    mobilePrimary: true,
  },
  {
    href: '/writing',
    label: 'Writing',
    icon: 'writing',
    description: 'Drafts, submissions and AI feedback. Works offline.',
    group: 'practice',
  },
  {
    href: '/speaking',
    label: 'Speaking',
    icon: 'speaking',
    description: 'Recording practice and saved attempts. Works offline.',
    group: 'practice',
  },
  {
    href: '/tutor',
    label: 'Tutor',
    icon: 'tutor',
    description: 'AI English tutor with saved conversations.',
    group: 'practice',
  },
  {
    href: '/assessments',
    label: 'Assessments',
    icon: 'assessments',
    description: 'Quizzes, timed tests and performance reports.',
    group: 'practice',
  },
  {
    href: '/library',
    label: 'Library',
    icon: 'library',
    description: 'Documents, bookmarks, planner, goals and analytics.',
    group: 'app',
  },
  {
    href: '/tools',
    label: 'Tools',
    icon: 'tools',
    description: 'Voice, speech, OCR and mind maps where supported.',
    group: 'app',
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: 'settings',
    description: 'Account, AI providers and sync.',
    group: 'app',
  },
];

export const NAV_SECTIONS: { id: NavGroup; label: string; items: NavItem[] }[] = [
  { id: 'overview', label: 'Overview', items: NAV_ITEMS.filter((item) => item.group === 'overview') },
  { id: 'study', label: 'Study', items: NAV_ITEMS.filter((item) => item.group === 'study') },
  { id: 'practice', label: 'Practice & AI', items: NAV_ITEMS.filter((item) => item.group === 'practice') },
  { id: 'app', label: 'Workspace', items: NAV_ITEMS.filter((item) => item.group === 'app') },
];

export const MOBILE_PRIMARY_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => item.mobilePrimary);
export const MOBILE_SECONDARY_ITEMS: NavItem[] = NAV_ITEMS.filter((item) => !item.mobilePrimary);

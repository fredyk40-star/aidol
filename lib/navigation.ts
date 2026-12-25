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
  },
  {
    href: '/notes',
    label: 'Notes',
    icon: 'notes',
    description: 'Write and organise notes. Works offline.',
  },
  {
    href: '/vocabulary',
    label: 'Vocabulary',
    icon: 'vocabulary',
    description: 'Words, examples and SM-2 reviews. Works offline.',
  },
  {
    href: '/flashcards',
    label: 'Flashcards',
    icon: 'flashcards',
    description: 'Decks, review queue and saved reviews. Works offline.',
  },
  {
    href: '/reading',
    label: 'Reading',
    icon: 'reading',
    description: 'Passages, questions and scores. Works offline.',
  },
  {
    href: '/lessons',
    label: 'Lessons',
    icon: 'lessons',
    description: 'Grammar and study lessons with progress. Works offline.',
  },
  {
    href: '/listening',
    label: 'Listening',
    icon: 'listening',
    description: 'Audio lessons and transcripts cached offline.',
  },
  {
    href: '/writing',
    label: 'Writing',
    icon: 'writing',
    description: 'Drafts, submissions and AI feedback. Works offline.',
  },
  {
    href: '/speaking',
    label: 'Speaking',
    icon: 'speaking',
    description: 'Recording practice and saved attempts. Works offline.',
  },
  {
    href: '/tutor',
    label: 'Tutor',
    icon: 'tutor',
    description: 'AI English tutor with saved conversations.',
  },
  {
    href: '/assessments',
    label: 'Assessments',
    icon: 'assessments',
    description: 'Quizzes, timed tests and performance reports.',
  },
  {
    href: '/library',
    label: 'Library',
    icon: 'library',
    description: 'Documents, bookmarks, planner, goals and analytics.',
  },
  {
    href: '/tools',
    label: 'Tools',
    icon: 'tools',
    description: 'Voice, speech, OCR and mind maps where supported.',
  },
  {
    href: '/progress',
    label: 'Progress',
    icon: 'progress',
    description: 'Track learning progress and practice sessions. Works offline.',
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: 'settings',
    description: 'Account, AI providers and sync.',
  },
];

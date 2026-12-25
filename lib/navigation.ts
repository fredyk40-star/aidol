export type NavItem = {
  href: string;
  label: string;
  icon: 'home' | 'notes' | 'settings';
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
    href: '/settings',
    label: 'Settings',
    icon: 'settings',
    description: 'Account, AI providers and sync.',
  },
];

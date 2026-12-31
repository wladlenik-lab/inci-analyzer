import { Compass, Droplets, FlaskConical, Trophy, User } from 'lucide-react';

export interface MainNavItem {
  id: string;
  labelKey: string;
  icon: typeof FlaskConical;
  testId: string;
}

/**
 * Single source of truth for the 5 primary navigation destinations,
 * rendered as BottomTabs on mobile (<1024px) and DesktopSidebar on desktop (>=1024px).
 */
export const MAIN_NAV_ITEMS: readonly MainNavItem[] = [
  { id: '/', labelKey: 'tabs.analysis', icon: FlaskConical, testId: 'nav-tab-analysis' },
  { id: '/match', labelKey: 'tabs.match', icon: Compass, testId: 'nav-tab-match' },
  { id: '/tops', labelKey: 'tabs.tops', icon: Trophy, testId: 'nav-tab-tops' },
  { id: '/cosmeticbag', labelKey: 'tabs.shelf', icon: Droplets, testId: 'nav-tab-shelf' },
  { id: '/profile', labelKey: 'tabs.profile', icon: User, testId: 'nav-tab-profile' },
] as const;

export const MAIN_NAV_PATHS = new Set<string>(MAIN_NAV_ITEMS.map((i) => i.id));

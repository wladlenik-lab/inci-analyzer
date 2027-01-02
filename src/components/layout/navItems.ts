import { Compass, FlaskConical, History, Trophy, User } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { announceTabReselect } from '../../hooks/useTabReselect';

export interface MainNavItem {
  id: string;
  labelKey: string;
  icon: typeof FlaskConical;
  testId: string;
}

/**
 * Single source of truth for the 5 primary navigation destinations,
 * rendered as BottomTabs on mobile (<1024px) and DesktopSidebar on desktop (>=1024px).
 *
 * «Уход» живёт островком на главном экране; если островок скрыт, туда ведёт
 * строка в профиле.
 */
export const MAIN_NAV_ITEMS: readonly MainNavItem[] = [
  { id: '/', labelKey: 'tabs.analysis', icon: FlaskConical, testId: 'nav-tab-analysis' },
  { id: '/match', labelKey: 'tabs.match', icon: Compass, testId: 'nav-tab-match' },
  { id: '/tops', labelKey: 'tabs.tops', icon: Trophy, testId: 'nav-tab-tops' },
  { id: '/history', labelKey: 'tabs.history', icon: History, testId: 'nav-tab-history' },
  { id: '/profile', labelKey: 'tabs.profile', icon: User, testId: 'nav-tab-profile' },
] as const;

export const MAIN_NAV_PATHS = new Set<string>(MAIN_NAV_ITEMS.map((i) => i.id));

/** К какой вкладке относится вложенный экран, открытый по прямой ссылке. */
const SECTION_OF: readonly [prefix: string, tab: string][] = [
  ['/brand', '/match'],
  ['/product', '/match'],
  ['/article', '/tops'],
  ['/admin', '/profile'],
];

/** Вне компонента: меню прячется под клавиатурой и не должно забывать раздел. */
let lastTab: string | null = null;

/**
 * Какая вкладка подсвечена и что делает нажатие. Средство, открытое из «Топов»,
 * остаётся в «Топах»: вложенный экран относится к вкладке, откуда пришли.
 */
export function useMainNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  if (MAIN_NAV_PATHS.has(pathname)) lastTab = pathname;
  const activeTab =
    lastTab ?? SECTION_OF.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? '/';

  const openTab = (id: string) => {
    if (pathname === id) announceTabReselect(id);
    else navigate(id);
  };

  return { activeTab, openTab };
}

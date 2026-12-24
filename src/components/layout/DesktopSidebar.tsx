import React from 'react';
import { History, Plus, Search } from 'lucide-react';
import { clsx } from 'clsx';
import { useLocation, useNavigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { MAIN_NAV_ITEMS } from './navItems';

/**
 * Clean desktop sidebar (>= 1024px) that replaces the mobile bottom tab bar.
 * Keeps a single semantic navigation tree for the 5 primary destinations plus
 * quick access to Universal Analysis, Ingredient Search, and History.
 */
export function DesktopSidebar() {
  const { profile, selectSubcategory, historyCount } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      selectSubcategory: s.selectSubcategory,
      historyCount: s.historyMeta?.length ?? 0,
    })),
  );
  const { t } = useTranslation(profile.language);
  const location = useLocation();
  const navigate = useNavigate();

  const openQuickAnalysis = () => {
    selectSubcategory({
      id: 'universal',
      title: String(t('home.universalAnalysis')),
      description: '',
      icon: '',
      type: 'face',
    });
    navigate('/input');
  };

  return (
    <aside
      aria-label={profile.language === 'en' ? 'Main navigation' : 'Основная навигация'}
      data-testid="desktop-sidebar"
      className="bg-surface border-border-light scroll-stable hidden w-56 shrink-0 flex-col border-r px-3.5 py-5 select-none lg:flex"
    >
      {/* Brand header */}
      <button
        type="button"
        onClick={() => navigate('/')}
        className="hover:bg-surface-secondary mb-5 flex items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors"
      >
        <img
          src="/cream-icon-128.png"
          alt=""
          className="h-8 w-8 shrink-0 rounded-xl object-cover"
        />
        <div className="min-w-0">
          <div className="heading-editorial text-text-primary truncate text-[16px] leading-tight">
            INCI Analyzer
          </div>
          <div className="text-text-tertiary truncate font-sans text-[11px]">
            {profile.language === 'en' ? 'Formula Lab' : 'Разбор составов'}
          </div>
        </div>
      </button>

      {/* Primary action CTA */}
      <button
        type="button"
        onClick={openQuickAnalysis}
        data-testid="sidebar-quick-analyze"
        className="bg-primary hover:bg-primary-dark text-text-on-primary mb-5 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl px-3 py-2 font-sans text-[13px] font-semibold transition-colors active:scale-[0.98]"
      >
        <Plus size={16} />
        <span className="truncate">{t('home.universalAnalysis')}</span>
      </button>

      {/* 5 Primary destinations */}
      <nav aria-label={profile.language === 'en' ? 'Primary' : 'Разделы'} className="space-y-1">
        {MAIN_NAV_ITEMS.map((tab) => {
          const isActive =
            tab.id === '/'
              ? location.pathname === '/'
              : location.pathname === tab.id || location.pathname.startsWith(`${tab.id}/`);
          const Icon = tab.icon;

          return (
            <button
              key={tab.id}
              type="button"
              data-testid={`sidebar-${tab.testId}`}
              onClick={() => navigate(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={clsx(
                'relative flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2 font-sans text-[13px] transition-colors',
                isActive
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-text-secondary hover:bg-surface-secondary hover:text-text-primary font-medium',
              )}
            >
              {isActive && (
                <span
                  aria-hidden
                  className="bg-primary absolute left-0 h-5 w-[3px] rounded-r-full"
                />
              )}
              <Icon size={18} className="shrink-0" strokeWidth={isActive ? 2.25 : 1.9} />
              <span className="truncate">{t(tab.labelKey)}</span>
            </button>
          );
        })}
      </nav>

      {/* Utility shortcuts at bottom */}
      <div className="border-border-light mt-auto space-y-1 border-t pt-3">
        <button
          type="button"
          onClick={() => navigate('/search')}
          aria-current={location.pathname === '/search' ? 'page' : undefined}
          className={clsx(
            'flex min-h-9 w-full items-center gap-2.5 rounded-xl px-3 py-1.5 font-sans text-[12px] font-medium transition-colors',
            location.pathname === '/search'
              ? 'bg-primary-soft text-primary font-semibold'
              : 'text-text-tertiary hover:bg-surface-secondary hover:text-text-primary',
          )}
        >
          <Search size={15} className="shrink-0" />
          <span className="truncate">{t('common.search')}</span>
        </button>
        <button
          type="button"
          onClick={() => navigate('/history')}
          aria-current={location.pathname === '/history' ? 'page' : undefined}
          className={clsx(
            'flex min-h-9 w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 font-sans text-[12px] font-medium transition-colors',
            location.pathname === '/history'
              ? 'bg-primary-soft text-primary font-semibold'
              : 'text-text-tertiary hover:bg-surface-secondary hover:text-text-primary',
          )}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <History size={15} className="shrink-0" />
            <span className="truncate">{t('tabs.history')}</span>
          </span>
          {historyCount > 0 && (
            <span className="metric-value text-text-tertiary text-[11px]">{historyCount}</span>
          )}
        </button>
      </div>
    </aside>
  );
}

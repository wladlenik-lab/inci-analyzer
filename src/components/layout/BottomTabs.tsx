import React from 'react';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useLocation, useNavigate } from 'react-router';
import { MAIN_NAV_ITEMS } from './navItems';

export function BottomTabs() {
  const { profile } = useAppStore(useShallow((s) => ({ profile: s.profile })));
  const { t } = useTranslation(profile.language);
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <nav
      aria-label={profile.language === 'en' ? 'Main' : 'Основная'}
      className="pointer-events-none absolute bottom-0 z-50 flex w-full justify-center select-none lg:hidden"
    >
      {/* Elevated opaque bar: prevents underlying red/accent rows from bleeding through. */}
      <div className="bg-surface-elevated border-border-light pb-safe pointer-events-auto mx-3 mb-3 flex h-[68px] w-full max-w-md items-center justify-around overflow-hidden rounded-2xl border shadow-[0_-2px_16px_rgba(0,0,0,0.06),0_4px_12px_rgba(0,0,0,0.04)]">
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
              data-testid={tab.testId}
              onClick={() => navigate(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex h-full flex-1 flex-col items-center justify-center transition-colors duration-150"
            >
              {/* Non-color-only active indicator bar (WCAG 1.4.1) */}
              {isActive && (
                <span
                  aria-hidden
                  className="bg-primary absolute top-0 h-[2.5px] w-7 rounded-b-full"
                />
              )}

              <div
                className={clsx(
                  'flex h-8 w-10 items-center justify-center rounded-xl transition-colors duration-150',
                  isActive ? 'bg-primary-soft text-primary' : 'text-text-tertiary',
                )}
              >
                <Icon size={19} className="shrink-0" strokeWidth={isActive ? 2.25 : 1.9} />
              </div>

              <span
                className={clsx(
                  'mt-0.5 font-sans text-[10px] tracking-[0.01em] transition-colors duration-150',
                  isActive ? 'text-text-primary font-semibold' : 'text-text-tertiary font-medium',
                )}
              >
                {t(tab.labelKey)}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

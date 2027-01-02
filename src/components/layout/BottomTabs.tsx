import { useLayoutEffect } from 'react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { MAIN_NAV_ITEMS, useMainNav } from './navItems';

/**
 * Нижнее меню. Стоит в потоке под содержимым, а не поверх него: ни одна кнопка
 * экрана под ним не прячется. Полноэкранные окна узнают его высоту из
 * `--tabbar-h` и останавливаются над ним.
 */
export function BottomTabs() {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const { activeTab, openTab } = useMainNav();

  useLayoutEffect(() => {
    document.documentElement.classList.add('has-tabbar');
    return () => document.documentElement.classList.remove('has-tabbar');
  }, []);

  return (
    <nav
      aria-label={language === 'en' ? 'Main' : 'Основная'}
      data-testid="bottom-tabs"
      className="bg-surface-elevated border-border-light relative z-50 flex h-(--tabbar-h) w-full shrink-0 justify-center border-t pb-[env(safe-area-inset-bottom)] select-none lg:hidden"
    >
      <div className="flex w-full max-w-md items-stretch justify-around px-1">
        {MAIN_NAV_ITEMS.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              data-testid={tab.testId}
              onClick={() => openTab(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5"
            >
              <span
                className={clsx(
                  'flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-150',
                  isActive ? 'bg-primary-soft text-primary' : 'text-text-tertiary',
                )}
              >
                <Icon size={20} className="shrink-0" strokeWidth={isActive ? 2.25 : 1.9} />
              </span>
              <span
                className={clsx(
                  'font-sans text-[10.5px] leading-tight',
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

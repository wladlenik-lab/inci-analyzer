import React from 'react';
import { FlaskConical, History, User, Package } from 'lucide-react';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useLocation, useNavigate } from 'react-router';
import { SpiritIcon } from '../match/SpiritIcon';

export function BottomTabs() {
  const { profile } = useAppStore(useShallow((s) => ({ profile: s.profile })));
  const { t } = useTranslation(profile.language);
  const location = useLocation();
  const navigate = useNavigate();

  const tabs = [
    { id: '/', icon: FlaskConical, label: t('tabs.analysis'), isSpirit: false },
    { id: '/cosmeticbag', icon: Package, label: t('tabs.bag'), isSpirit: false },
    { id: '/match', icon: null, label: t('tabs.match'), isSpirit: true },
    { id: '/history', icon: History, label: t('tabs.history'), isSpirit: false },
    { id: '/profile', icon: User, label: t('tabs.profile'), isSpirit: false },
  ];

  return (
    <nav
      aria-label={profile.language === 'en' ? 'Main' : 'Основная'}
      className="pointer-events-none absolute bottom-0 z-50 flex w-full justify-center select-none"
    >
      {/* Elevated background with shadow for depth. Непрозрачный фон:
          сквозь frosted-glass просвечивала красная строка «Удалить аккаунт»
          розовым пятном (админ-аудит 12.08.2026). */}
      <div className="bg-surface-elevated border-border-light pb-safe pointer-events-auto mx-3 mb-3 flex h-19 w-full max-w-md items-center justify-around overflow-hidden rounded-2xl border shadow-[0_-4px_20px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.05)]">
        {tabs.map((tab) => {
          const isActive = location.pathname === tab.id;
          const Icon = tab.icon;
          const isCenter = tab.id === '/match';

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.id)}
              aria-current={isActive ? 'page' : undefined}
              className={clsx(
                'relative flex h-full flex-1 flex-col items-center justify-center',
                'transition-all duration-200 ease-out',
              )}
            >
              {/* Premium active indicator line */}
              {isActive && !isCenter && (
                <span className="bg-primary absolute top-2 h-1 w-1 rounded-full" />
              )}

              <div
                className={clsx(
                  'flex items-center justify-center transition-all duration-200',
                  isCenter
                    ? clsx(
                        'h-12 w-12 rounded-full shadow-lg',
                        isActive
                          ? 'bg-primary shadow-primary/30 text-text-on-primary'
                          : 'bg-primary-light text-primary shadow-primary/10',
                      )
                    : 'h-9 w-9 rounded-xl',
                  !isCenter && isActive && 'bg-primary-soft',
                )}
              >
                {isCenter ? (
                  <SpiritIcon state={isActive ? 'active' : 'idle'} size={26} />
                ) : Icon ? (
                  <Icon
                    size={20}
                    className={clsx(
                      'shrink-0 transition-colors duration-200',
                      isActive ? 'text-primary' : 'text-text-tertiary',
                    )}
                    strokeWidth={isActive ? 2.5 : 2}
                  />
                ) : null}
              </div>

              <span
                className={clsx(
                  'mt-1.5 font-sans text-[10px] font-medium tracking-wide transition-colors duration-200',
                  isActive ? 'text-text-primary' : 'text-text-tertiary',
                  isCenter && 'font-semibold',
                )}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

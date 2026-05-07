import React from 'react';
import { FlaskConical, History, User, Package } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useLocation, useNavigate } from 'react-router-dom';
import { SpiritIcon } from '../spirit/SpiritIcon';

export function BottomTabs() {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const location = useLocation();
  const navigate = useNavigate();

  const tabs = [
    { id: '/', icon: FlaskConical, label: t('tabs.analysis'), isSpirit: false },
    { id: '/cosmeticbag', icon: Package, label: t('tabs.bag'), isSpirit: false },
    { id: '/spirit', icon: null, label: t('tabs.spirit'), isSpirit: true },
    { id: '/history', icon: History, label: t('tabs.history'), isSpirit: false },
    { id: '/profile', icon: User, label: t('tabs.profile'), isSpirit: false },
  ];

  return (
    <div className="absolute bottom-0 w-full z-50">
      {/* Elevated background with shadow for depth */}
      <div 
        className="mx-3 mb-3 rounded-2xl bg-surface-elevated/95 backdrop-blur-md 
                   shadow-[0_-4px_20px_rgba(0,0,0,0.08),0_4px_12px_rgba(0,0,0,0.05)]
                   border border-border-light h-[76px] pb-safe
                   flex items-center justify-around overflow-hidden"
      >
        {tabs.map((tab) => {
          const isActive = location.pathname === tab.id;
          const Icon = tab.icon;
          const isCenter = tab.id === '/spirit';

          return (
            <button
              key={tab.id}
              onClick={() => navigate(tab.id)}
              className={clsx(
                "relative flex flex-col items-center justify-center flex-1 h-full",
                "transition-all duration-200 ease-out"
              )}
            >
              {/* Premium active indicator line */}
              {isActive && !isCenter && (
                <span className="absolute top-2 w-1 h-1 rounded-full bg-primary" />
              )}

              <div className={clsx(
                "flex items-center justify-center transition-all duration-200",
                isCenter 
                  ? clsx(
                      "w-12 h-12 rounded-full shadow-lg",
                      isActive 
                        ? "bg-primary text-white shadow-primary/30" 
                        : "bg-primary-light text-primary shadow-primary/10"
                    )
                  : "w-9 h-9 rounded-xl",
                !isCenter && isActive && "bg-primary-soft"
              )}>
                {isCenter ? (
                  <SpiritIcon 
                    state={isActive ? 'active' : 'idle'} 
                    size={26}
                  />
                ) : (
                  <Icon 
                    size={20} 
                    className={clsx(
                      'shrink-0 transition-colors duration-200',
                      isActive ? 'text-primary' : 'text-text-tertiary'
                    )} 
                    strokeWidth={isActive ? 2.5 : 2} 
                  />
                )}
              </div>

              <span className={clsx(
                'text-[10px] font-medium font-sans mt-1.5 transition-colors duration-200 tracking-wide',
                isActive ? 'text-text-primary' : 'text-text-tertiary',
                isCenter && 'font-semibold'
              )}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

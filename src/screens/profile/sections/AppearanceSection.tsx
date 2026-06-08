import { Sun, Moon, Smartphone } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
}

type ThemeOption = { value: NonNullable<UserProfile['theme']>; labelKey: string; Icon: typeof Sun };

const OPTIONS: ThemeOption[] = [
  { value: 'light', labelKey: 'profile.themeLight', Icon: Sun },
  { value: 'dark', labelKey: 'profile.themeDark', Icon: Moon },
  { value: 'system', labelKey: 'profile.themeSystem', Icon: Smartphone },
];

/**
 * "Внешний вид" group: theme picker (light / dark / system).
 *
 * The actual theme application is owned by the parent (the orchestrator
 * applies the chosen mode to ``document.documentElement`` via an
 * effect).  This component is a stateless segmented control over the
 * three valid backend theme values.
 */
export function AppearanceSection({ profile, updateProfile, t }: Props) {
  const current = profile.theme || 'system';

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.appearance')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3">
          <div className="font-sans font-medium text-[15px] text-text-primary mb-2">{t('profile.theme')}</div>
          <div className="grid grid-cols-3 gap-2">
            {OPTIONS.map(({ value, labelKey, Icon }) => {
              const active = current === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                    updateProfile({ theme: value });
                  }}
                  className={`flex-1 flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                    active
                      ? 'bg-primary/10 border-primary text-primary'
                      : 'bg-surface border-border-main text-text-secondary'
                  }`}
                >
                  <div className="w-10 h-10 rounded-full bg-surface-secondary flex items-center justify-center">
                    <Icon size={20} />
                  </div>
                  <span className="text-[12px] font-medium">{t(labelKey)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

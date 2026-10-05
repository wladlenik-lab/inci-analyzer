import { Sun, Moon, Smartphone } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => string;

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
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.appearance')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        <div className="px-4 py-3">
          <div className="text-text-primary mb-2 font-sans text-[15px] font-medium">
            {t('profile.theme')}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {OPTIONS.map(({ value, labelKey, Icon }) => {
              const active = current === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    updateProfile({ theme: value });
                  }}
                  className={`flex flex-1 flex-col items-center gap-2 rounded-xl border p-3 transition-all ${
                    active
                      ? 'bg-primary/10 border-primary text-primary'
                      : 'bg-surface border-border-main text-text-secondary'
                  }`}
                >
                  <div className="bg-surface-secondary flex h-10 w-10 items-center justify-center rounded-full">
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

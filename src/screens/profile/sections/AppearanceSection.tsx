import { Sun, Moon, Smartphone } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  t: Translator;
}

const OPTIONS: { value: NonNullable<UserProfile['theme']>; label: string; Icon: typeof Sun }[] = [
  { value: 'light', label: 'Светлая', Icon: Sun },
  { value: 'dark', label: 'Тёмная', Icon: Moon },
  { value: 'system', label: 'Системная', Icon: Smartphone },
];

/**
 * "Внешний вид" group: theme picker (light / dark / system).
 *
 * The actual theme application is owned by the parent (the orchestrator
 * applies the chosen mode to ``document.documentElement`` via an
 * effect).  This component is a stateless segmented control over the
 * three valid backend theme values.
 */
export function AppearanceSection({ profile, updateProfile }: Props) {
  const current = profile.theme || 'system';

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        Внешний вид
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="px-4 py-3">
          <div className="font-sans font-medium text-[15px] text-text-primary mb-2">Тема</div>
          <div className="grid grid-cols-3 gap-2">
            {OPTIONS.map(({ value, label, Icon }) => {
              const active = current === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                    updateProfile({ theme: value });
                  }}
                  className={`flex flex-col items-center justify-center h-[68px] rounded-xl border transition-colors ${
                    active
                      ? 'bg-primary-light border-primary text-primary'
                      : 'bg-white border-border-main text-text-secondary'
                  }`}
                >
                  <Icon size={18} className="mb-1" />
                  <span className="font-sans text-[12px]">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

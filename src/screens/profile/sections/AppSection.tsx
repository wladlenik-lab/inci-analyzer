import { Volume2 } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  t: Translator;
}

/**
 * "Приложение" group: haptics toggle (sounds & vibration row).
 */
export function AppSection({ profile, updateProfile, t }: Props) {
  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.app')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="h-[64px] px-4 flex justify-between items-center">
          <div className="flex-1 flex items-start">
            <Volume2 size={18} className="text-primary mr-2.5 mt-0.5" />
            <div>
              <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.haptics')}</span>
              <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.hapticsSub')}</span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-4">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={profile.haptics ?? true}
              onChange={(e) => {
                if (e.target.checked && navigator.vibrate) navigator.vibrate(15);
                updateProfile({ haptics: e.target.checked });
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        <div className="h-[64px] px-4 flex justify-between items-center border-t border-border-main/70">
          <div>
            <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.pinTimeoutLabel')}</span>
            <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">
              {t('profile.pinTimeoutSub')}
            </span>
          </div>

          <select
            value={profile.appLockTimeoutMinutes ?? 0}
            onChange={(e) => {
              const value = Number(e.target.value) as 0 | 5 | 15;
              updateProfile({ appLockTimeoutMinutes: value });
            }}
            className="h-9 px-3 rounded-lg border border-border-main bg-background text-text-primary font-sans text-[13px]"
          >
            <option value={0}>{t('profile.timeoutImmediate')}</option>
            <option value={5}>{t('profile.timeout5Min')}</option>
            <option value={15}>{t('profile.timeout15Min')}</option>
          </select>
        </div>
      </div>
    </div>
  );
}

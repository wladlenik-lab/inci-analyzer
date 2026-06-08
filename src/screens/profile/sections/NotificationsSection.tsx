import { Bell } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  updateProfile: (updates: Partial<UserProfile>) => void;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  t: Translator;
}

/**
 * "Уведомления" group: master toggle for push/in-app notifications.
 *
 * Reminder schedule controls (am/pm routine reminders, weekly summary)
 * will land alongside the routine editor in Section 10 — this PR only
 * surfaces the master switch, which already round-trips through the
 * existing ``notifications_enabled`` profile column.
 */
export function NotificationsSection({ profile, updateProfile, t }: Props) {
  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.notificationsTitle')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <div className="h-[64px] px-4 flex justify-between items-center">
          <div className="flex-1 flex items-start">
            <Bell size={18} className="text-primary mr-2.5 mt-0.5" />
            <div>
              <span className="font-sans font-medium text-[15px] text-text-primary block">
                {t('profile.notificationsEnable')}
              </span>
              <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">
                {t('profile.notificationsEnableSub')}
              </span>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer ml-4">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={!!profile.notificationsEnabled}
              onChange={(e) => {
                if (profile.haptics && navigator.vibrate) navigator.vibrate(15);
                updateProfile({ notificationsEnabled: e.target.checked });
              }}
            />
            <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>
      </div>
    </div>
  );
}

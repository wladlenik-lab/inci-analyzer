import { ChevronRight, Download, Trash, Eraser } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  profile: UserProfile;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  t: Translator;
  onClearCache: () => void;
  onExportData: () => void;
  onDeleteAccount: () => void;
  onManagePin: () => void;
}

/**
 * "Конфиденциальность и данные" group.
 *
 * Re-surfaces the GDPR self-service entry points (export + delete)
 * already exposed in ``AccountSection``, plus a local "clear cache"
 * action.  Two homes for export/delete is intentional — the audit
 * (TZ §2) calls them out separately under "Мой аккаунт" and
 * "Конфиденциальность и данные" because users hunt for them under
 * either label.
 */
export function PrivacySection({
  profile,
  t,
  onClearCache,
  onExportData,
  onDeleteAccount,
  onManagePin,
}: Props) {
  const haptic = (ms: number = 10) => {
    if (profile.haptics && navigator.vibrate) navigator.vibrate(ms);
  };

  return (
    <div className="mt-6">
      <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">
        {t('profile.privacyTitle')}
      </h3>
      <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
        <button
          type="button"
          onClick={() => {
            haptic();
            onExportData();
          }}
          className="w-full h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors text-left border-b border-[#F5F5F0]"
        >
          <div className="flex items-center">
            <Download size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">
              {t('profile.exportData')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic();
            onClearCache();
          }}
          className="w-full h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors text-left border-b border-[#F5F5F0]"
        >
          <div className="flex items-center">
            <Eraser size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">
              {t('profile.clearCache')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic();
            onManagePin();
          }}
          className="w-full h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors text-left border-b border-[#F5F5F0]"
        >
          <div className="flex items-center">
            <Eraser size={18} className="text-primary mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-text-primary">
              {profile.appLockEnabled ? t('profile.changePin') : t('profile.setPin')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        <button
          type="button"
          onClick={() => {
            haptic();
            onDeleteAccount();
          }}
          className="w-full h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors text-left"
        >
          <div className="flex items-center">
            <Trash size={18} className="text-[#C62828] mr-2.5" />
            <span className="font-sans font-medium text-[15px] text-[#C62828]">
              {t('profile.deleteAccount')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>
      </div>
    </div>
  );
}

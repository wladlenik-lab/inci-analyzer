import { ChevronRight, Download, Trash, Eraser, Info } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => string;

interface Props {
  profile: UserProfile;

  t: Translator;
  onClearCache: () => void;
  onExportData: () => void;
  onDeleteAccount: () => void;
  /** У гостя нет серверного аккаунта: строка «Удалить аккаунт» здесь вела бы
      в модалку с паролем, которого нет (бета-аудит 11.12.2026). */
  hasAccount: boolean;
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
  t,
  onClearCache,
  onExportData,
  onDeleteAccount,
  hasAccount,
}: Props) {
  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.privacyTitle')}
      </h3>
      {/* Где хранятся данные + удержание: история локальна и не синхронизируется. */}
      <div className="bg-primary/5 border-primary/10 mx-4 mb-3 flex items-start gap-2 rounded-xl border p-3">
        <Info size={15} className="text-primary mt-0.5 shrink-0" />
        <p className="text-text-secondary text-[11.5px] leading-relaxed">
          <span className="text-text-primary font-semibold">{t('profile.storageNoteTitle')}</span>{' '}
          {t('profile.storageNoteBody')}
        </p>
      </div>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        <button
          type="button"
          onClick={() => {
            onExportData();
          }}
          className="active:bg-surface-secondary border-surface-secondary flex h-13.5 w-full items-center justify-between border-b px-4 text-left transition-colors"
        >
          <div className="flex items-center">
            <Download size={18} className="text-primary mr-2.5" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.exportData')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        <button
          type="button"
          onClick={() => {
            onClearCache();
          }}
          className="active:bg-surface-secondary border-surface-secondary flex h-13.5 w-full items-center justify-between border-b px-4 text-left transition-colors"
        >
          <div className="flex items-center">
            <Eraser size={18} className="text-primary mr-2.5" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.clearCache')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        {hasAccount && (
          <button
            type="button"
            onClick={() => {
              onDeleteAccount();
            }}
            className="active:bg-surface-secondary flex h-13.5 w-full items-center justify-between px-4 text-left transition-colors"
          >
            <div className="flex items-center">
              <Trash size={18} className="text-status-danger mr-2.5" />
              <span className="text-status-danger font-sans text-[15px] font-medium">
                {t('profile.deleteAccount')}
              </span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </button>
        )}
      </div>
    </div>
  );
}

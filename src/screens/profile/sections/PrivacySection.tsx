import type { ReactNode } from 'react';
import { Download, Eraser, LogOut, Trash2 } from 'lucide-react';

type Translator = (key: string) => string;

interface Props {
  t: Translator;
  onExportData: () => void;
  onClearCache: () => void;
  onLogout: () => void;
  onDeleteAccount: () => void;
  /** У гостя нет серверного аккаунта: выходить и удалять ему нечего. */
  hasAccount: boolean;
}

/**
 * «Данные и аккаунт»: всё, что делают редко, в одном месте и по возрастанию
 * необратимости. Раньше выгрузка и удаление стояли на экране дважды.
 */
export function PrivacySection({
  t,
  onExportData,
  onClearCache,
  onLogout,
  onDeleteAccount,
  hasAccount,
}: Props) {
  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.privacyTitle')}
      </h3>
      <div className="bg-surface border-border-main divide-border-light mx-4 divide-y overflow-hidden rounded-2xl border">
        <Row icon={<Download size={18} />} onClick={onExportData}>
          {t('profile.exportData')}
        </Row>
        <Row icon={<Eraser size={18} />} onClick={onClearCache}>
          {t('profile.clearCache')}
        </Row>
        {hasAccount && (
          <>
            <Row icon={<LogOut size={18} />} onClick={onLogout}>
              {t('profile.accountLogout')}
            </Row>
            <Row icon={<Trash2 size={18} />} onClick={onDeleteAccount} danger>
              {t('profile.accountDeleteAccount')}
            </Row>
          </>
        )}
      </div>
      {/* Где хранятся данные: история разборов локальная и не синхронизируется. */}
      <p className="text-text-tertiary mx-4 mt-2 px-1 text-[12px] leading-relaxed">
        {t('profile.storageNoteTitle')} {t('profile.storageNoteBody')}
      </p>
    </div>
  );
}

function Row({
  icon,
  onClick,
  danger = false,
  children,
}: {
  icon: ReactNode;
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`active:bg-surface-secondary flex min-h-13 w-full items-center gap-2.5 px-4 text-left text-[15px] font-medium transition-colors ${
        danger ? 'text-status-danger' : 'text-text-primary'
      }`}
    >
      <span className={danger ? '' : 'text-text-tertiary'}>{icon}</span>
      {children}
    </button>
  );
}

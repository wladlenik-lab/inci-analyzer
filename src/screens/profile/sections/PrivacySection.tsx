import { Download, Eraser, LogOut, Trash2 } from 'lucide-react';
import { Row, RowGroup, SectionTitle } from '../../../components/ui';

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
    <section className="space-y-3">
      <SectionTitle>{t('profile.privacyTitle')}</SectionTitle>
      <RowGroup>
        <Row icon={Download} title={t('profile.exportData')} onClick={onExportData} />
        <Row icon={Eraser} title={t('profile.clearCache')} onClick={onClearCache} />
        {hasAccount && (
          <>
            <Row icon={LogOut} title={t('profile.accountLogout')} onClick={onLogout} />
            <Row
              icon={Trash2}
              title={t('profile.accountDeleteAccount')}
              onClick={onDeleteAccount}
              danger
            />
          </>
        )}
      </RowGroup>
      {/* Где хранятся данные: история разборов локальная и не синхронизируется. */}
      <p className="text-text-tertiary px-1 text-[13px] leading-snug">
        {t('profile.storageNoteTitle')} {t('profile.storageNoteBody')}
      </p>
    </section>
  );
}

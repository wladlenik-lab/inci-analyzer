import { LogOut, Trash2 } from 'lucide-react';
import { Row, RowGroup, SectionTitle } from '../../../components/ui';

interface Props {
  t: (key: string) => string;
  onLogout: () => void;
  onDeleteAccount: () => void;
  /** У гостя нет серверного аккаунта: выходить и удалять ему нечего. */
  hasAccount: boolean;
}

/** Выход и удаление, а под ними одной фразой, где лежат данные. */
export function PrivacySection({ t, onLogout, onDeleteAccount, hasAccount }: Props) {
  return (
    <section className="space-y-3">
      {hasAccount && (
        <>
          <SectionTitle>{t('profile.privacyTitle')}</SectionTitle>
          <RowGroup>
            <Row icon={LogOut} title={t('profile.accountLogout')} onClick={onLogout} />
            <Row
              icon={Trash2}
              title={t('profile.accountDeleteAccount')}
              onClick={onDeleteAccount}
              danger
            />
          </RowGroup>
        </>
      )}
      <p className="text-text-tertiary px-1 text-[13px] leading-snug">{t('profile.storageNote')}</p>
    </section>
  );
}

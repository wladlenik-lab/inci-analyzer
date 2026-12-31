import { FileText, Shield } from 'lucide-react';
import { Row, RowGroup, SectionTitle } from '../../../components/ui';

type Translator = (key: string) => string;

interface Props {
  t: Translator;
  onOpenLegal: (which: 'privacy' | 'terms') => void;
}

/** «О приложении»: политика и соглашение. */
export function AboutSection({ t, onOpenLegal }: Props) {
  return (
    <section className="space-y-3">
      <SectionTitle>{t('profile.aboutApp')}</SectionTitle>
      <RowGroup>
        <Row
          icon={Shield}
          title={t('profile.privacyPolicy')}
          onClick={() => onOpenLegal('privacy')}
        />
        <Row
          icon={FileText}
          title={t('profile.termsOfService')}
          onClick={() => onOpenLegal('terms')}
        />
      </RowGroup>
    </section>
  );
}

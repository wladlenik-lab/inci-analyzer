import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { WeeklyDayPlan } from '../../services/routine';
import { FullScreenDialog } from '../fit/FullScreenDialog';
import { AnswerCard } from '../ui/AnswerCard';

type EveningKind = WeeklyDayPlan['eveningKind'];
const KINDS: EveningKind[] = [
  'retinoid',
  'exfoliant',
  'brightening',
  'hydrating',
  'support',
  'rest',
];

export function EveningSheet({
  value,
  onChange,
  onClose,
}: {
  value: EveningKind;
  onChange: (kind: EveningKind) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  return (
    <FullScreenDialog
      title={t('care.eveningTitle')}
      backLabel={t('common.back')}
      onClose={onClose}
      testId="care-evening"
    >
      <p className="text-text-secondary mb-4 text-[15px] leading-snug">{t('care.eveningHint')}</p>
      <div className="space-y-2.5">
        {KINDS.map((kind) => (
          <AnswerCard
            key={kind}
            title={t(`cosmeticBag.cards.eveningKind.${kind}`)}
            selected={kind === value}
            testId={`weekly-edit-${kind}`}
            onClick={() => onChange(kind)}
          />
        ))}
      </div>
    </FullScreenDialog>
  );
}

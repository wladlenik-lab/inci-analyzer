import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface UpdateBannerProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export function UpdateBanner({ onUpdate, onDismiss }: UpdateBannerProps) {
  const { language } = useAppStore(useShallow((s) => ({ language: s.profile?.language ?? 'ru' })));
  const { t } = useTranslation(language);

  return (
    <div className="absolute top-3 right-3 left-3 z-60" role="status" aria-live="polite">
      <div className="bg-surface border-primary/30 flex items-center justify-between gap-3 rounded-2xl border p-3 shadow-lg">
        <div>
          <p className="text-text-primary font-sans text-[14px] font-semibold">
            {t('shell.updateTitle')}
          </p>
          <p className="text-text-secondary font-sans text-[12px]">{t('shell.updateDesc')}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="bg-surface-secondary text-text-secondary h-9 rounded-lg px-3 font-sans text-[13px]"
          >
            {t('shell.updateLater')}
          </button>
          <button
            type="button"
            onClick={onUpdate}
            className="bg-primary text-text-on-primary h-9 rounded-lg px-3 font-sans text-[13px] font-semibold"
          >
            {t('shell.updateNow')}
          </button>
        </div>
      </div>
    </div>
  );
}

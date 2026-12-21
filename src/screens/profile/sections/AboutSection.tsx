import { ChevronRight, Shield, FileText } from 'lucide-react';

type Translator = (key: string) => string;

interface Props {
  t: Translator;
  onOpenLegal: (which: 'privacy' | 'terms') => void;
}

/**
 * "О приложении" group: privacy / terms.
 *
 * "База знаний" was removed — it now lives as a pinned shortcut in the
 * Spirit chat (PR-K).  "Что нового" was removed — release notes show
 * once as a splash on first launch after an update (PR-K).
 * Feedback / rate-app rows were removed together with the haptics
 * toggle (15.08.2026 cleanup).
 */
export function AboutSection({ t, onOpenLegal }: Props) {
  return (
    <div className="mt-6">
      <h3 className="text-text-tertiary px-4 pb-2 font-sans text-[11px] font-semibold tracking-[1.4px] uppercase">
        {t('profile.aboutApp')}
      </h3>
      <div className="bg-surface border-border-main mx-4 overflow-hidden rounded-2xl border shadow-sm">
        <button
          type="button"
          onClick={() => onOpenLegal('privacy')}
          className="active:bg-surface-secondary border-border-light flex h-13.5 w-full cursor-pointer items-center justify-between border-b px-4 text-left transition-colors"
        >
          <div className="flex items-center">
            <Shield size={18} className="text-primary mr-2.5" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.privacyPolicy')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>

        <button
          type="button"
          onClick={() => onOpenLegal('terms')}
          className="active:bg-surface-secondary flex h-13.5 w-full cursor-pointer items-center justify-between px-4 text-left transition-colors"
        >
          <div className="flex items-center">
            <FileText size={18} className="text-primary mr-2.5" />
            <span className="text-text-primary font-sans text-[15px] font-medium">
              {t('profile.termsOfService')}
            </span>
          </div>
          <ChevronRight size={18} className="text-text-tertiary" />
        </button>
      </div>
    </div>
  );
}

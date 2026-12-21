import { X } from 'lucide-react';
import { getLegalDocument } from '../../../constants/legal';
import { useDialogA11y } from '../../../hooks';

type Translator = (key: string) => string;

interface Props {
  which: 'privacy' | 'terms' | null;
  onClose: () => void;
  t: Translator;
  language?: 'ru' | 'en';
}

/**
 * Bottom-sheet modal that renders the privacy policy or terms of service
 * verbatim from ``constants/legal``.
 */
export function LegalModal({ which, onClose, t, language = 'ru' }: Props) {
  const dialogRef = useDialogA11y<HTMLDivElement>(!!which, onClose);
  if (!which) return null;
  const title = which === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService');
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="bg-surface flex h-[90vh] w-full flex-col rounded-t-2xl outline-none sm:h-150 sm:w-100 sm:rounded-2xl"
      >
        <div className="border-border-main flex shrink-0 items-center justify-between border-b p-4">
          <h2 className="text-text-primary font-sans text-[16px] font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="flex h-9 w-9 items-center justify-center rounded-xl active:opacity-50"
          >
            <X size={20} className="text-text-tertiary" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="text-text-secondary font-sans text-[14px] leading-5.5 whitespace-pre-line">
            {getLegalDocument(which, language)}
          </div>
        </div>
      </div>
    </div>
  );
}

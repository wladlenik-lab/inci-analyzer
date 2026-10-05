import { X } from 'lucide-react';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../../../constants/legal';

type Translator = (key: string) => string;

interface Props {
  which: 'privacy' | 'terms' | null;
  onClose: () => void;
  t: Translator;
}

/**
 * Bottom-sheet modal that renders the privacy policy or terms of service
 * verbatim from ``constants/legal``.
 */
export function LegalModal({ which, onClose, t }: Props) {
  if (!which) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
      <div className="bg-surface flex h-[90vh] w-full flex-col rounded-t-2xl sm:h-150 sm:w-100 sm:rounded-2xl">
        <div className="border-border-main flex shrink-0 items-center justify-between border-b p-4">
          <h2 className="text-text-primary font-sans text-[16px] font-semibold">
            {which === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService')}
          </h2>
          <button onClick={onClose} className="p-2 active:opacity-50">
            <X size={20} className="text-text-tertiary" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="font-sans text-[14px] leading-5.5 whitespace-pre-line text-[#333333]">
            {which === 'privacy' ? PRIVACY_POLICY : TERMS_OF_SERVICE}
          </div>
        </div>
      </div>
    </div>
  );
}

import { X } from 'lucide-react';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../../../constants/legal';

type Translator = (key: string) => any;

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
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center sm:items-center">
      <div className="bg-surface w-full sm:w-[400px] h-[90vh] sm:h-[600px] rounded-t-2xl sm:rounded-2xl flex flex-col">
        <div className="flex justify-between items-center p-4 border-b border-border-main shrink-0">
          <h2 className="font-sans font-semibold text-[16px] text-text-primary">
            {which === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService')}
          </h2>
          <button onClick={onClose} className="p-2 active:opacity-50">
            <X size={20} className="text-text-tertiary" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="font-sans text-[14px] text-[#333333] leading-[22px] whitespace-pre-line">
            {which === 'privacy' ? PRIVACY_POLICY : TERMS_OF_SERVICE}
          </div>
          <div className="mt-8 pt-4 border-t border-border-light text-center">
            <span className="font-sans text-[12px] text-text-tertiary">{t('profile.kbFooter').split('\n')[1]}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

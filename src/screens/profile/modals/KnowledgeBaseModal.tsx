import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  t: Translator;
}

/**
 * Bottom-sheet "База знаний" modal: lists data sources (OBF, CosIng,
 * Groq, Gemini) with descriptions, plus a "suggest ingredient" mailto
 * call-to-action.
 */
export function KnowledgeBaseModal({ open, onClose, profile, t }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[24px] z-[80] h-[85vh] flex flex-col"
          >
            <div className="pt-2 pb-4 shrink-0 px-4 flex justify-between items-center border-b border-border-light">
              <div className="w-8" />
              <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.kbTitle')}</h3>
              <button onClick={onClose} className="p-2 active:opacity-50">
                <X size={20} className="text-text-tertiary" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
              <div className="bg-surface border border-border-main rounded-2xl p-4">
                <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">Open Beauty Facts</h4>
                <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbOBFDesc1')}</p>
                <p className="font-sans text-[14px] text-text-secondary mb-4">{t('profile.kbOBFDesc2')}</p>
                <button className="text-primary font-sans font-medium text-[14px]">{t('profile.openSite')}</button>
              </div>

              <div className="bg-surface border border-border-main rounded-2xl p-4">
                <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">CosIng (EU)</h4>
                <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbCosIngDesc1')}</p>
                <p className="font-sans text-[14px] text-text-secondary mb-4">{t('profile.kbCosIngDesc2')}</p>
                <button className="text-primary font-sans font-medium text-[14px]">{t('profile.openSite')}</button>
              </div>

              <div className="bg-surface border border-border-main rounded-2xl p-4">
                <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">Groq / Llama 3.1</h4>
                <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbGroqDesc1')}</p>
                <p className="font-sans text-[14px] text-text-secondary">{t('profile.kbGroqDesc2')}</p>
              </div>

              <div className="bg-surface border border-border-main rounded-2xl p-4">
                <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">Google Gemini</h4>
                <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbGeminiDesc1')}</p>
                <p className="font-sans text-[14px] text-text-secondary">{t('profile.kbGeminiDesc2')}</p>
              </div>

              <div className="text-center pt-4">
                <p className="font-sans text-[12px] text-text-tertiary leading-relaxed whitespace-pre-line">
                  {t('profile.kbFooter')}
                </p>
              </div>
            </div>

            <div className="p-4 bg-background/90 backdrop-blur-sm border-t border-border-light pb-safe">
              <button
                onClick={() => {
                  if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                  window.location.href = 'mailto:support@incianalyzer.app?subject=[INCI Analyzer] Suggest Ingredient';
                }}
                className="w-full h-[52px] border-[1.5px] border-primary text-primary rounded-2xl font-sans font-semibold text-[16px] active:bg-primary-light transition-colors"
              >
                {t('profile.kbSuggest')}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

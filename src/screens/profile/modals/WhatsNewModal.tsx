import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  onClose: () => void;
  t: Translator;
}

/**
 * Bottom-sheet "Что нового" modal: hard-coded changelog bullets for the
 * current app version (read from i18n).
 */
export function WhatsNewModal({ open, onClose, t }: Props) {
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
              <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.whatsNewTitle')}</h3>
              <button onClick={onClose} className="p-2 active:opacity-50">
                <X size={20} className="text-text-tertiary" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-6">
              <div className="mb-8">
                <h4 className="font-sans font-semibold text-[18px] text-primary mb-1">{t('profile.version')}</h4>
                <p className="font-sans text-[13px] text-text-tertiary mb-4">{t('profile.whatsNewDate')}</p>

                <ul className="space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <li key={i} className="flex items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 mr-3 shrink-0" />
                      <span className="font-sans text-[15px] text-text-primary leading-relaxed">
                        {t(`profile.whatsNewItem${i}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

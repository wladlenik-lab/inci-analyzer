import { useMemo, useState, useEffect } from 'react';
import { Search, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx } from 'clsx';
import type { HairConcern } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  onClose: () => void;
  initialConcerns: HairConcern[];
  onSave: (concerns: HairConcern[]) => void;
  t: Translator;
}

const HAIR_CONCERN_ORDER: HairConcern[] = [
  'growth',
  'breakage',
  'split_ends',
  'dryness',
  'oiliness',
  'dandruff',
  'frizz',
  'volume',
  'color_protection',
  'heat_protection',
];

const HAIR_CONCERN_ICONS: Record<HairConcern, string> = {
  growth: '🌱',
  breakage: '💔',
  split_ends: '✂️',
  dryness: '🏜️',
  oiliness: '💧',
  dandruff: '❄️',
  frizz: '🌀',
  volume: '🎈',
  color_protection: '🎨',
  heat_protection: '🔥',
};

/**
 * Bottom-sheet modal for picking hair concerns. Mirrors ProblemsModal:
 * keeps a local draft so the user can multi-select and only commits on "Готово".
 */
export function HairConcernsModal({ open, onClose, initialConcerns, onSave, t }: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tempConcerns, setTempConcerns] = useState<HairConcern[]>(initialConcerns);

  const labels = t('profile.hairConcernsList') as Record<string, string>;

  useEffect(() => {
    if (open) {
      setTempConcerns([...initialConcerns]);
      setSearchQuery('');
    }
  }, [open, initialConcerns]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return HAIR_CONCERN_ORDER;
    const q = searchQuery.toLowerCase();
    return HAIR_CONCERN_ORDER.filter((id) => (labels[id] ?? id).toLowerCase().includes(q));
  }, [searchQuery, labels]);

  const toggle = (id: HairConcern) => {
    setTempConcerns((prev) => (prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id]));
  };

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
            <div className="pt-2 pb-4 shrink-0 px-4">
              <div className="w-10 h-1 bg-border-main rounded-full mx-auto mb-4" />
              <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.selectHairConcerns')}</h3>
              <p className="font-sans text-[13px] text-text-tertiary text-center mt-1">{t('profile.selectProblemsSub')}</p>

              <div className="mt-4 relative">
                <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('profile.search')}
                  className="w-full h-10 bg-surface border border-border-main rounded-xl pl-10 pr-4 font-sans text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-24">
              <div className="bg-surface border border-border-main rounded-2xl overflow-hidden">
                {filtered.map((id, index, arr) => {
                  const isSelected = tempConcerns.includes(id);
                  return (
                    <div key={id}>
                      <button
                        onClick={() => {
                          if (navigator.vibrate) navigator.vibrate(10);
                          toggle(id);
                        }}
                        className="w-full h-12 px-4 flex items-center justify-between active:bg-surface-secondary transition-colors text-left"
                      >
                        <div className="flex items-center flex-1">
                          <span className="text-[20px] mr-3">{HAIR_CONCERN_ICONS[id]}</span>
                          <span className="font-sans font-medium text-[14px] text-text-primary">{labels[id] ?? id}</span>
                        </div>
                        <div
                          className={clsx(
                            'w-5 h-5 rounded-full border flex items-center justify-center transition-colors',
                            isSelected ? 'bg-primary border-primary' : 'border-border-main',
                          )}
                        >
                          {isSelected && <Check size={12} className="text-white" />}
                        </div>
                      </button>
                      {index < arr.length - 1 && <div className="h-[1px] bg-border-light ml-11" />}
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="p-6 text-center text-text-tertiary font-sans text-[14px]">{t('profile.nothingFound')}</div>
                )}
              </div>
            </div>

            <div className="absolute bottom-0 left-0 right-0 p-4 bg-background/90 backdrop-blur-sm border-t border-border-light pb-safe">
              <button
                onClick={() => onSave(tempConcerns)}
                className="w-full h-[52px] bg-primary text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform shadow-sm"
              >
                {t('profile.done')} ({tempConcerns.length})
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

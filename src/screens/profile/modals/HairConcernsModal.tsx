import { useMemo, useState, useEffect } from 'react';
import { Search, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx } from 'clsx';
import type { HairConcern } from '../../../types';
import { useDialogA11y } from '../../../hooks';

type Translator = (key: string) => string;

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
  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose);
  const [searchQuery, setSearchQuery] = useState('');
  const [tempConcerns, setTempConcerns] = useState<HairConcern[]>(initialConcerns);

  const labels = t('profile.hairConcernsList') as unknown as Record<string, string>;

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
            className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-[2px]"
          />
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t('profile.selectHairConcerns')}
            tabIndex={-1}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="bg-background fixed right-0 bottom-0 left-0 z-[80] flex h-[85vh] flex-col rounded-t-[24px] outline-none"
          >
            <div className="shrink-0 px-4 pt-2 pb-4">
              <div className="bg-border-main mx-auto mb-4 h-1 w-10 rounded-full" />
              <h3 className="text-text-primary text-center font-sans text-[17px] font-semibold">
                {t('profile.selectHairConcerns')}
              </h3>
              <p className="text-text-tertiary mt-1 text-center font-sans text-[13px]">
                {t('profile.selectProblemsSub')}
              </p>

              <div className="relative mt-4">
                <Search
                  size={18}
                  className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('profile.search')}
                  className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary h-10 w-full rounded-xl border pr-4 pl-10 font-sans text-[14px] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-24">
              <div className="bg-surface border-border-main overflow-hidden rounded-2xl border">
                {filtered.map((id, index, arr) => {
                  const isSelected = tempConcerns.includes(id);
                  return (
                    <div key={id}>
                      <button
                        onClick={() => {
                          toggle(id);
                        }}
                        className="active:bg-surface-secondary flex h-12 w-full items-center justify-between px-4 text-left transition-colors"
                      >
                        <div className="flex flex-1 items-center">
                          <span className="mr-3 text-[20px]">{HAIR_CONCERN_ICONS[id]}</span>
                          <span className="text-text-primary font-sans text-[14px] font-medium">
                            {labels[id] ?? id}
                          </span>
                        </div>
                        <div
                          className={clsx(
                            'flex h-5 w-5 items-center justify-center rounded-full border transition-colors',
                            isSelected ? 'bg-primary border-primary' : 'border-border-main',
                          )}
                        >
                          {isSelected && <Check size={12} className="text-text-on-primary" />}
                        </div>
                      </button>
                      {index < arr.length - 1 && <div className="bg-border-light ml-11 h-px" />}
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="text-text-tertiary p-6 text-center font-sans text-[14px]">
                    {t('profile.nothingFound')}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-background/90 border-border-light pb-safe absolute right-0 bottom-0 left-0 border-t p-4 backdrop-blur-sm">
              <button
                onClick={() => onSave(tempConcerns)}
                className="bg-primary text-text-on-primary h-13 w-full rounded-2xl font-sans text-[16px] font-semibold shadow-sm transition-transform active:scale-95"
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

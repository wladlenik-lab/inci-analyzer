/**
 * CategoryPicker — «Мэтч» stage 1: category tiles + budget chips + start.
 * Categories below the launch gate are shown disabled with "Скоро".
 */
import React from 'react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import {
  Brush,
  Droplet,
  Droplets,
  FlaskConical,
  Layers,
  Sparkles,
  Umbrella,
  Waves,
} from 'lucide-react';
import type { BudgetTier, MatchCategoryId } from '../../services/match/productsCompile';
import {
  ALL_CATEGORIES,
  LAUNCH_GATES,
  CATEGORY_LAUNCH_GATE,
  BETA_FLOOR,
} from '../../services/match/productDb';

const ICONS: Record<MatchCategoryId, React.ElementType> = {
  serum: Droplets,
  cream: Droplet,
  spf: Umbrella,
  mask: Sparkles,
  toner: Waves,
  cleanser: FlaskConical,
  pads: Layers,
  hair: Brush,
};

const TIERS: Array<{ value: BudgetTier | undefined; key: string }> = [
  { value: undefined, key: 'any' },
  { value: 0, key: 'budget' },
  { value: 1, key: 'mid' },
  { value: 2, key: 'premium' },
  { value: 3, key: 'luxury' },
];

interface CategoryPickerProps {
  counts: Record<MatchCategoryId, number>;
  category: MatchCategoryId | null;
  tier: BudgetTier | undefined;
  onCategory: (c: MatchCategoryId) => void;
  onTier: (t: BudgetTier | undefined) => void;
  onStart: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function CategoryPicker({
  counts,
  category,
  tier,
  onCategory,
  onTier,
  onStart,
  t,
}: CategoryPickerProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col px-5 py-6">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto">
        <div>
          <h2 className="text-text-primary mb-3 font-sans text-[15px] font-semibold">
            {t('match.picker.chooseCategory')}
          </h2>
          <div className="grid grid-cols-3 gap-3">
            {ALL_CATEGORIES.map((id) => {
              const Icon = ICONS[id];
              const n = counts[id] ?? 0;
              const gate = LAUNCH_GATES[id] ?? CATEGORY_LAUNCH_GATE;
              const beta = n >= BETA_FLOOR && n < gate;
              const locked = n < gate && !beta;
              const active = category === id;
              return (
                <button
                  key={id}
                  data-testid={`match-cat-${id}`}
                  disabled={locked}
                  onClick={() => onCategory(id)}
                  className={clsx(
                    'relative flex flex-col items-center gap-2 rounded-2xl border p-4 transition-all',
                    locked
                      ? 'border-border-light bg-surface-secondary text-text-tertiary opacity-60'
                      : active
                        ? 'border-primary bg-primary-soft text-primary shadow-sm'
                        : 'border-border-light bg-surface text-text-primary active:scale-95',
                  )}
                >
                  <Icon size={22} />
                  <span className="font-sans text-[13px] font-medium">
                    {t(`match.picker.categories.${id}`)}
                  </span>
                  <span className="text-text-tertiary font-sans text-[10px]">
                    {t('match.picker.count', { count: n })}
                  </span>
                  {locked && (
                    <span className="bg-surface-secondary text-text-tertiary absolute -top-1.5 -right-1.5 rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold">
                      {t('match.picker.soon')}
                    </span>
                  )}
                  {beta && !locked && (
                    <span className="bg-primary-soft text-primary absolute -top-1.5 -right-1.5 rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold">
                      {t('match.picker.beta')}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="text-text-primary mb-3 font-sans text-[15px] font-semibold">
            {t('match.picker.chooseBudget')}
          </h2>
          <div className="flex flex-wrap gap-2">
            {TIERS.map(({ value, key }) => {
              const active = tier === value;
              return (
                <button
                  key={key}
                  data-testid={`match-tier-${key}`}
                  onClick={() => onTier(value)}
                  className={clsx(
                    'rounded-full border px-4 py-2 font-sans text-[13px] font-medium transition-all active:scale-95',
                    active
                      ? 'border-primary bg-primary text-white shadow-sm'
                      : 'border-border-light bg-surface text-text-secondary',
                  )}
                >
                  {t(`match.picker.tiers.${key}`)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <motion.button
        data-testid="match-start"
        whileTap={{ scale: 0.97 }}
        disabled={!category}
        onClick={onStart}
        className={clsx(
          'mt-4 h-13 w-full shrink-0 rounded-2xl font-sans text-[16px] font-semibold text-white shadow-lg transition-colors',
          category ? 'bg-primary active:bg-primary-dark' : 'bg-border-light text-text-tertiary',
        )}
      >
        {t('match.picker.start')}
      </motion.button>
    </div>
  );
}

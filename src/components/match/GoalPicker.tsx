/**
 * GoalPicker — «Мэтч» stage 2 (plan Step 6): a grid of understandable goals.
 * Replaces the ingredient swipe deck's first decision with user language.
 */
import React from 'react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { MATCH_PALETTES } from '../../data/matchPalettes';
import { goalsFor, type GoalDef } from '../../data/match-goals';
import type { MatchCategoryId } from '../../services/match/productsCompile';

interface GoalPickerProps {
  category: MatchCategoryId;
  selected: string | null;
  onSelect: (id: string) => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function GoalPicker({ category, selected, onSelect, t }: GoalPickerProps) {
  const goals = goalsFor(category);
  return (
    <div className="flex flex-1 flex-col gap-4 px-5 py-5">
      <h2 className="text-text-primary font-sans text-[16px] font-semibold">
        {t('match.goalStage.chooseGoal')}
      </h2>
      <div className="grid grid-cols-2 gap-3">
        {goals.map((g: GoalDef) => {
          const palette = MATCH_PALETTES[g.palette];
          const Icon = palette.icon;
          const active = selected === g.id;
          return (
            <motion.button
              key={g.id}
              whileTap={{ scale: 0.96 }}
              data-testid={`match-goal-${g.id}`}
              onClick={() => onSelect(g.id)}
              className={clsx(
                'flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all',
                active
                  ? 'border-primary bg-primary-soft shadow-sm'
                  : 'border-border-light bg-surface active:scale-95',
              )}
            >
              <span
                className={clsx(
                  'flex h-10 w-10 items-center justify-center rounded-xl text-white',
                  palette.gradient,
                  palette.gradientDark,
                )}
              >
                <Icon size={20} />
              </span>
              <span className="text-text-primary font-sans text-[14px] leading-snug font-semibold">
                {t(`match.goals.${g.id}.title`)}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

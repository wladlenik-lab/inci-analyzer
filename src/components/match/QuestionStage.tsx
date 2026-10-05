/**
 * QuestionStage — «Мэтч» stage 3 (plan Step 6): one understandable yes/no
 * question at a time with big Да / Нет / Пропустить buttons (no swipe needed),
 * progress dots, undo, and a "why we ask" hint.
 */
import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { clsx } from 'clsx';
import { Info, RotateCcw } from 'lucide-react';
import type { QuestionDef } from '../../data/match-goals';

interface QuestionStageProps {
  questions: QuestionDef[];
  cursor: number;
  canUndo: boolean;
  onAnswer: (value: boolean) => void;
  onSkip: () => void;
  onUndo: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function QuestionStage({
  questions,
  cursor,
  canUndo,
  onAnswer,
  onSkip,
  onUndo,
  t,
}: QuestionStageProps) {
  const [showWhy, setShowWhy] = useState(false);
  const q = questions[cursor];
  if (!q) return null;

  return (
    <div className="flex flex-1 flex-col px-5 py-5">
      {/* progress dots */}
      <div className="mb-4 flex items-center justify-between">
        <div className="flex gap-1">
          {questions.map((qq, i) => (
            <span
              key={qq.id}
              className={clsx(
                'h-1.5 rounded-full transition-all',
                i < cursor
                  ? 'bg-primary w-4'
                  : i === cursor
                    ? 'bg-primary/60 w-4'
                    : 'bg-border-light w-1.5',
              )}
            />
          ))}
        </div>
        <span className="text-text-tertiary font-sans text-[12px]">
          {t('match.goalStage.questionOf', { current: cursor + 1, total: questions.length })}
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={q.id}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          className="bg-surface border-border-light flex flex-1 flex-col items-center justify-center gap-4 rounded-3xl border p-6 text-center shadow-sm"
          data-testid="match-question-card"
        >
          <h2 className="text-text-primary font-serif text-[24px] leading-tight font-bold">
            {t(`match.questions.${q.id}.title`)}
          </h2>
          <button
            onClick={() => setShowWhy((v) => !v)}
            className="text-text-tertiary flex items-center gap-1 font-sans text-[12px]"
          >
            <Info size={13} />
            {t('match.goalStage.why')}
          </button>
          {showWhy && (
            <p className="text-text-secondary max-w-64 font-sans text-[13px] leading-relaxed">
              {t(`match.questions.${q.id}.why`)}
            </p>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Yes / No / Skip */}
      <div className="mt-5 flex items-center justify-center gap-4">
        <button
          data-testid="match-answer-no"
          onClick={() => onAnswer(false)}
          className="bg-surface border-border-main text-text-primary h-13 flex-1 rounded-2xl border font-sans text-[16px] font-semibold transition-transform active:scale-95"
        >
          {t('match.goalStage.no')}
        </button>
        <button
          aria-label={t('match.deck.undo')}
          data-testid="match-undo"
          onClick={onUndo}
          disabled={!canUndo}
          className={clsx(
            'bg-surface border-border-light flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-sm transition-transform active:scale-90',
            canUndo ? 'text-text-secondary' : 'text-text-tertiary opacity-40',
          )}
        >
          <RotateCcw size={18} />
        </button>
        <button
          data-testid="match-answer-yes"
          onClick={() => onAnswer(true)}
          className="bg-primary text-text-on-primary h-13 flex-1 rounded-2xl font-sans text-[16px] font-semibold transition-transform active:scale-95"
        >
          {t('match.goalStage.yes')}
        </button>
      </div>
      <button
        onClick={onSkip}
        className="text-text-tertiary mx-auto mt-3 font-sans text-[13px] underline-offset-2 active:underline"
      >
        {t('match.goalStage.skip')}
      </button>
    </div>
  );
}

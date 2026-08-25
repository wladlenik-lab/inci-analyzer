import React from 'react';
import { ArrowRight } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface QuickPromptsProps {
  onSelect: (prompt: string) => void;
  skinType?: string;
  /** landing — компактный набор (4 карточки), chat — полный (6). */
  variant?: 'landing' | 'chat';
}

const SKIN_TYPE_GENITIVE: Record<string, string> = {
  oily: 'жирной',
  dry: 'сухой',
  sensitive: 'чувствительной',
  combination: 'комбинированной',
  normal: 'нормальной',
};

interface CapabilityCard {
  id: string;
  icon: string;
  tint: string;
  titleKey: string;
  example: string;
}

/**
 * Карточки «что умеет эксперт»: категория + полный пример вопроса.
 * Тап по карточке сразу отправляет пример в чат — без обрезаний и
 * без необходимости жать отдельную кнопку.
 */
export const QuickPrompts: React.FC<QuickPromptsProps> = ({
  onSelect,
  skinType,
  variant = 'chat',
}) => {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);

  const skinGenitive = skinType ? SKIN_TYPE_GENITIVE[skinType] : undefined;
  const routineExample = skinGenitive
    ? t('expert.capRoutineExample', { skin: skinGenitive })
    : t('expert.capRoutineGeneric');

  const cards: CapabilityCard[] = [
    {
      id: 'parse',
      icon: '💧',
      tint: 'bg-sky-50 dark:bg-sky-950/40',
      titleKey: 'expert.capParseTitle',
      example: t('expert.capParseExample'),
    },
    {
      id: 'combine',
      icon: '⚗️',
      tint: 'bg-violet-50 dark:bg-violet-950/40',
      titleKey: 'expert.capCombineTitle',
      example: t('expert.capCombineExample'),
    },
    {
      id: 'safety',
      icon: '🤰',
      tint: 'bg-rose-50 dark:bg-rose-950/40',
      titleKey: 'expert.capSafetyTitle',
      example: t('expert.capSafetyExample'),
    },
    {
      id: 'routine',
      icon: '✨',
      tint: 'bg-amber-50 dark:bg-amber-950/40',
      titleKey: 'expert.capRoutineTitle',
      example: routineExample,
    },
    {
      id: 'bag',
      icon: '🧴',
      tint: 'bg-emerald-50 dark:bg-emerald-950/40',
      titleKey: 'expert.capBagTitle',
      example: t('expert.capBagExample'),
    },
    {
      id: 'timing',
      icon: '🕐',
      tint: 'bg-indigo-50 dark:bg-indigo-950/40',
      titleKey: 'expert.capTimingTitle',
      example: t('expert.capTimingExample'),
    },
  ];

  const visible = variant === 'landing' ? cards.slice(0, 4) : cards;
  const compact = variant === 'landing';

  return (
    <div className="mt-3 w-full">
      <p className={`text-text-tertiary mb-2 text-left ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
        {t('expert.capHint')}
      </p>
      <div className={`flex flex-col ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {visible.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => onSelect(card.example)}
            className={`border-border-main bg-surface flex w-full items-center gap-3 rounded-2xl border text-left transition active:scale-[0.98] active:opacity-80 ${
              compact ? 'px-2.5 py-2' : 'px-3 py-2.5'
            }`}
          >
            <span
              className={`rounded-xl ${card.tint} flex shrink-0 items-center justify-center ${
                compact ? 'h-8 w-8 text-[14px]' : 'h-9 w-9 text-[16px]'
              }`}
              aria-hidden
            >
              {card.icon}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={`text-text-primary block leading-tight font-semibold ${
                  compact ? 'text-[12px]' : 'text-[13px]'
                }`}
              >
                {t(card.titleKey)}
              </span>
              <span
                className={`text-text-secondary mt-0.5 block leading-snug ${
                  compact ? 'text-[11px]' : 'text-[12px]'
                }`}
              >
                «{card.example}»
              </span>
            </span>
            <ArrowRight size={14} className="text-text-tertiary shrink-0" aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
};

export default QuickPrompts;

import React, { useState } from 'react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { useReadingDensity, useRegisterCollapsible } from './readingDensityState';

/**
 * Длинный текст, который можно свернуть — локально (кнопкой под абзацем) или
 * разом, боковой кнопкой плотности чтения.
 */

/**
 * Ниже этой длины сворачивать нечего: строка-две занимают меньше места, чем
 * сама кнопка «показать», и экран только покроется контролами.
 *
 * 160 — не догадка: на живом экране разбора (замер 08.10.2026) абзацы
 * оказались 183 и 246 знаков, и порог в 200 молча не ловил первый — боковая
 * кнопка не появлялась вовсе, то есть фича была невидимой.
 */
const MIN_CLAMPABLE_CHARS = 160;

/**
 * Классы записаны литералами: Tailwind сканирует исходник как текст, и
 * собранный шаблон `line-clamp-${lines}` не попал бы в CSS — свёрнутый текст
 * выглядел бы свёрнутым только в разметке, а на экране остался бы целым.
 */
const CLAMP_CLASS: Record<number, string> = {
  2: 'line-clamp-2',
  3: 'line-clamp-3',
  4: 'line-clamp-4',
  5: 'line-clamp-5',
};

export function CollapsibleProse({
  text,
  className,
  lines = 4,
  testid,
}: {
  text: string;
  className?: string;
  /** Сколько строк остаётся видимыми в свёрнутом виде. */
  lines?: 2 | 3 | 4 | 5;
  testid?: string;
}) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const density = useReadingDensity();
  /** null — блок слушает общую плотность; true/false — человек решил за него. */
  const [override, setOverride] = useState<boolean | null>(null);

  const long = text.length >= MIN_CLAMPABLE_CHARS;
  useRegisterCollapsible(long);

  const clamped = long && (override ?? density?.compact ?? false);
  if (!long) {
    return (
      <p className={className} data-testid={testid}>
        {text}
      </p>
    );
  }

  return (
    <div>
      <p className={clsx(className, clamped && CLAMP_CLASS[lines])} data-testid={testid}>
        {text}
      </p>
      <button
        type="button"
        onClick={() => setOverride(!clamped)}
        aria-expanded={!clamped}
        data-testid={testid ? `${testid}-toggle` : undefined}
        className="text-primary mt-1 min-h-[44px] font-sans text-[11px] font-semibold underline-offset-2 active:underline"
      >
        {t(clamped ? 'reading.showFull' : 'reading.collapseHere')}
      </button>
    </div>
  );
}

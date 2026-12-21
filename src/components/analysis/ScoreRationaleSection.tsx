import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { NarrativeModel, NarrativeRationaleRow } from '../../services/narrative';
import type { ScorePart } from '../../types';

/**
 * Разбор итогового числа: каждая строка — слагаемое из универсального скорера
 * (плюс потолки и скидки), и строки складываются в тот балл, что в круге.
 * Раньше вместо этого показывались измерения типоспецифичного анализатора,
 * которые к числу отношения не имеют.
 */
function ScorePartRow({ part, maxAbs }: { part: ScorePart; maxAbs: number }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const positive = part.points >= 0;

  return (
    <div className="px-5 py-2" data-testid="narrative-score-part-row">
      <div className="flex items-center justify-between gap-2">
        <span className="text-text-secondary text-[12px]">{t(part.labelKey)}</span>
        <span
          className={clsx(
            'text-[12px] font-semibold',
            positive ? 'text-[#2E7D32] dark:text-[#A5D6A7]' : 'text-[#C62828] dark:text-[#EF9A9A]',
          )}
          data-testid="narrative-score-part-value"
        >
          {positive ? '+' : '−'}
          {Math.abs(part.points).toFixed(1)}
        </span>
      </div>
      <div className="bg-border-main/40 mt-1 h-1.5 w-full overflow-hidden rounded-full">
        <div
          className={clsx('h-full rounded-full', positive ? 'bg-[#66BB6A]' : 'bg-[#EF5350]')}
          style={{ width: `${Math.max(3, (Math.abs(part.points) / maxAbs) * 100)}%` }}
        />
      </div>
    </div>
  );
}

/**
 * Секция 3: вещественная разбивка оценки. Каждая строка — бар 0–10,
 * строка «почему» и раскрывающийся список контрибьюторов.
 */
function RationaleRowItem({ row }: { row: NarrativeRationaleRow }) {
  const [open, setOpen] = useState(false);
  const barColor =
    row.score >= 8
      ? 'bg-[#2E7D32]'
      : row.score >= 6
        ? 'bg-[#66BB6A]'
        : row.score >= 4
          ? 'bg-[#E6A23C]'
          : 'bg-[#C62828]';

  return (
    <div className="px-5 py-3">
      <button
        onClick={() => row.contributors.length > 0 && setOpen(!open)}
        className="flex w-full items-center justify-between gap-2"
        aria-expanded={open}
      >
        <span className="text-text-secondary text-[12px]">{row.title}</span>
        <span className="text-text-primary flex items-center gap-1 text-[12px] font-semibold">
          {row.score}
          {row.contributors.length > 0 && (
            <ChevronDown
              size={12}
              className={clsx('text-text-tertiary transition-transform', open && 'rotate-180')}
            />
          )}
        </span>
      </button>
      <div className="bg-border-main/40 mt-1.5 h-1.5 w-full overflow-hidden rounded-full">
        <div
          className={clsx('h-full rounded-full', barColor)}
          style={{ width: `${Math.max(4, Math.min(10, row.score) * 10)}%` }}
        />
      </div>
      <p className="text-text-tertiary mt-1 text-[11px] leading-snug">{row.subline}</p>
      {open && row.contributors.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {row.contributors.map((c) => (
            <span
              key={c}
              className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 text-[10px]"
            >
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function ScoreRationaleSection({ narrative }: { narrative: NarrativeModel }) {
  const { profile, currentAnalysis } = useAppStore();
  const { t } = useTranslation(profile.language);
  // Низкое распознавание делает и итог, и его арифметическую разбивку
  // ненадёжными. Не показываем частичные баллы как будто они подтверждены.
  const parts = currentAnalysis?.scoreWithheld ? [] : (currentAnalysis?.scoreParts ?? []);
  const maxAbs = Math.max(1, ...parts.map((p) => Math.abs(p.points)));

  return (
    <div
      className="bg-surface border-border-main divide-border-main/40 divide-y border-t"
      data-testid="narrative-rationale"
    >
      {parts.length > 0 && (
        <div className="border-border-main/40 border-b pb-1">
          <p
            className="text-text-tertiary px-5 pt-3 pb-1 text-[10px] font-semibold tracking-[1.2px] uppercase"
            data-testid="narrative-score-math-title"
          >
            {t('narrative.scoreMathTitle')}
          </p>
          {parts.map((part) => (
            <ScorePartRow key={part.id} part={part} maxAbs={maxAbs} />
          ))}
          <div className="flex items-center justify-between px-5 py-2">
            <span className="text-text-secondary text-[12px] font-semibold">
              {t('scorePart.total')}
            </span>
            <span
              className="text-text-primary text-[12px] font-bold"
              data-testid="narrative-score-parts-total"
            >
              {currentAnalysis?.overallScore}/10
            </span>
          </div>
        </div>
      )}
      <p
        className="text-text-tertiary px-5 pt-3 pb-1 text-[11px] leading-snug"
        data-testid="narrative-rationale-weighted-note"
      >
        {t('narrative.rationaleWeightedNote')}
        {parts.length > 0 ? ` ${t('narrative.rationaleSeeScoreMath')}` : ''}
      </p>
      {narrative.rationale.map((row) => (
        <RationaleRowItem key={row.id} row={row} />
      ))}
    </div>
  );
}

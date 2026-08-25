import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { clsx } from 'clsx';
import type { NarrativeModel, NarrativeRationaleRow } from '../../services/narrative';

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
  return (
    <div
      className="bg-surface border-border-main divide-border-main/40 divide-y border-t"
      data-testid="narrative-rationale"
    >
      {narrative.rationale.map((row) => (
        <RationaleRowItem key={row.id} row={row} />
      ))}
    </div>
  );
}

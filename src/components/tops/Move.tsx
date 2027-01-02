import { clsx } from 'clsx';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { RankedEntry } from '../../services/match/rankedTops';

/** Сдвиг места за неделю. Стоит на месте — молчим. */
export function Move({
  value,
  label,
  className,
}: {
  value: RankedEntry['move'];
  /** Подпись для новичка топа. */
  label: string;
  className?: string;
}) {
  if (value === 0) return <span className={clsx('block h-5', className)} aria-hidden />;
  if (value === 'new')
    return (
      <span
        className={clsx(
          'bg-primary-soft text-primary inline-flex h-5 items-center rounded-full px-2 text-[12px] leading-none font-semibold',
          className,
        )}
      >
        {label}
      </span>
    );
  const up = value > 0;
  const Arrow = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={clsx(
        'metric-value inline-flex h-5 items-center gap-0.5 text-[13px] leading-none font-semibold',
        up ? 'text-status-good' : 'text-text-tertiary',
        className,
      )}
    >
      <Arrow size={14} strokeWidth={2.6} aria-hidden />
      {Math.abs(value)}
    </span>
  );
}

import { useState } from 'react';

/**
 * Столбики по дням: одна величина, одна ось. Подпись под графиком показывает
 * день под курсором, пальцем или фокусом, а без него — максимум за период.
 */
export function DailyBars({
  title,
  total,
  points,
  formatDay,
}: {
  title: string;
  total: string;
  points: Array<{ day: string; value: number }>;
  formatDay: (day: string) => string;
}) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, ...points.map((p) => p.value));
  const peak = points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);
  const shown = points[active ?? peak];

  return (
    <figure className="bg-surface border-border-light rounded-2xl border p-4">
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-text-secondary text-[13px] font-semibold">{title}</span>
        <span className="text-text-primary text-[15px] font-bold tabular-nums">{total}</span>
      </figcaption>
      <div
        className="border-border-main mt-3 flex h-24 items-stretch border-b"
        onMouseLeave={() => setActive(null)}
      >
        {points.map((p, i) => (
          <button
            key={p.day}
            type="button"
            aria-label={`${formatDay(p.day)}: ${p.value}`}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            onClick={() => setActive(i)}
            className="flex flex-1 cursor-default items-end justify-center px-px focus:outline-none"
          >
            <span
              className={`w-full max-w-4 rounded-t-[4px] transition-opacity ${
                p.value === 0 ? 'bg-border-main' : 'bg-primary'
              } ${active !== null && active !== i ? 'opacity-40' : ''}`}
              style={{ height: p.value === 0 ? 2 : `${Math.max(4, (p.value / max) * 100)}%` }}
            />
          </button>
        ))}
      </div>
      {points.length > 0 && (
        <div className="text-text-tertiary mt-1.5 flex justify-between text-[12px] tabular-nums">
          <span>{formatDay(points[0].day)}</span>
          <span className="text-text-primary font-semibold">
            {formatDay(shown.day)}: {shown.value}
          </span>
          <span>{formatDay(points[points.length - 1].day)}</span>
        </div>
      )}
    </figure>
  );
}

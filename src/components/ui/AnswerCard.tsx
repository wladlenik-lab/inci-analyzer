import { clsx } from 'clsx';
import { Check } from 'lucide-react';

/** Вариант ответа во всю ширину: название и пояснение, выбранный залит цветом. */
export function AnswerCard({
  title,
  hint,
  selected,
  onClick,
  testId,
  multiple = false,
}: {
  title: string;
  hint?: string;
  selected: boolean;
  onClick: () => void;
  testId?: string;
  multiple?: boolean;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={selected}
      onClick={onClick}
      className={clsx(
        'flex min-h-14 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left',
        selected
          ? 'bg-primary border-primary text-text-on-primary'
          : 'bg-surface border-border-main text-text-primary',
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-snug font-semibold">{title}</span>
        {hint && (
          <span
            className={clsx(
              'mt-0.5 block text-[14px] leading-snug',
              selected ? 'opacity-90' : 'text-text-secondary',
            )}
          >
            {hint}
          </span>
        )}
      </span>
      {(selected || multiple) && (
        <span
          aria-hidden
          className={clsx(
            'flex h-6 w-6 shrink-0 items-center justify-center border',
            multiple ? 'rounded-lg' : 'rounded-full',
            selected ? 'border-current' : 'border-border-main text-transparent',
          )}
        >
          <Check size={14} strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

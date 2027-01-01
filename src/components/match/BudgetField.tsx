import { useId, useState } from 'react';
import { clsx } from 'clsx';
import { useTranslation } from '../../i18n';
import { BUDGET_PRESETS, formatRub, parseRub } from '../../services/match/priceGuide';
import { useAppStore } from '../../store';

/**
 * «Сколько готовы потратить»: своя сумма или готовая. `null` — цена не важна.
 * Фильтруем по обычной цене марки, и подпись говорит об этом прямо.
 */
export function BudgetField({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (budget: number | null) => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const id = useId();
  // Пока человек набирает «15» из «1500», фильтровать по пятнадцати рублям рано.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? '' : formatRub(value));

  const commit = (text: string) => {
    setDraft(text);
    const sum = parseRub(text);
    if (sum !== undefined && sum !== value) onChange(sum);
  };

  const chip = (selected: boolean) =>
    clsx(
      'min-h-11 rounded-full border px-4 text-[15px] font-medium',
      selected
        ? 'bg-primary border-primary text-text-on-primary'
        : 'bg-surface border-border-main text-text-primary',
    );
  const pick = (sum: number | null) => {
    setDraft(null);
    onChange(sum);
  };

  return (
    <div>
      <label
        htmlFor={id}
        className="bg-surface border-border-main focus-within:border-primary flex h-14 items-center gap-2 rounded-2xl border px-4"
      >
        <span className="text-text-secondary text-[16px]">{t('match.budget.upToWord')}</span>
        <input
          id={id}
          data-testid="match-budget-input"
          inputMode="numeric"
          autoComplete="off"
          value={shown}
          placeholder={t('match.budget.placeholder')}
          aria-label={t('match.budget.title')}
          onChange={(event) => commit(event.target.value)}
          onBlur={() => setDraft(null)}
          className="text-text-primary placeholder:text-text-tertiary min-w-0 flex-1 bg-transparent text-[17px] font-semibold outline-none placeholder:font-normal"
        />
        <span className="text-text-secondary text-[16px]">₽</span>
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="match-price-any"
          aria-pressed={value === null}
          className={chip(value === null)}
          onClick={() => pick(null)}
        >
          {t('match.budget.any')}
        </button>
        {BUDGET_PRESETS.map((sum) => (
          <button
            key={sum}
            type="button"
            data-testid={`match-budget-${sum}`}
            aria-pressed={value === sum}
            className={chip(value === sum)}
            onClick={() => pick(sum)}
          >
            {t('match.budget.upTo', { sum: formatRub(sum) })}
          </button>
        ))}
      </div>
      <p className="text-text-tertiary mt-3 text-[13px] leading-snug">{t('match.budget.note')}</p>
    </div>
  );
}

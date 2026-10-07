/**
 * MatchFinder — шаг подбора: сначала тип средства, потом бюджет и цель.
 *
 * Порядок «тип → остальное» — прямая просьба пользователя (фидбек 05.10.2026):
 * человек обязан быстро сказать, ЧТО ему нужно, а не проходить анкету. Раньше
 * «Найти средство» для лица анкету не имел вовсе (кнопка перескакивала в другой
 * режим), а «Подобрать за меня» перебирал 12 курастных позиций и молча
 * отвечал пустотой, как только их цены выходили из семидневного коридора.
 *
 * Здесь нет ни ранжирования, ни выдачи: компонент собирает выбор и отдаёт его
 * экрану. Подбор делает тот же движок, что и строку «опишите словами»
 * (searchProducts по всему каталогу), поэтому два входа не могут разойтись.
 */
import { useState, type ElementType } from 'react';
import { clsx } from 'clsx';
import {
  Brush,
  Droplet,
  Droplets,
  FlaskConical,
  Layers,
  Sparkles,
  Umbrella,
  Waves,
} from 'lucide-react';
import type { MatchCategoryId } from '../../services/match/productsCompile';
import {
  ALL_CATEGORIES,
  BETA_FLOOR,
  CATEGORY_LAUNCH_GATE,
  LAUNCH_GATES,
} from '../../services/match/productDb';
import { FACE_GOALS, HAIR_GOALS, type MatchGoalId } from '../../services/match/faceTypes';
import { goalLabelKey } from '../../services/match/query/refineQuery';

const ICONS: Record<MatchCategoryId, ElementType> = {
  serum: Droplets,
  cream: Droplet,
  spf: Umbrella,
  mask: Sparkles,
  toner: Waves,
  cleanser: FlaskConical,
  pads: Layers,
  hair: Brush,
};

/** Суммы в рублях, а не «классы цены»: человек думает деньгами. */
const BUDGETS: Array<number | null> = [1500, 3000, 5000, null];

interface MatchFinderProps {
  /** Сколько средств категории подбор реально может показать. */
  counts: Record<MatchCategoryId, number>;
  /** У скольких позиций каталога мы видели цену (кура-офферы). */
  pricedCount: number;
  category: MatchCategoryId | null;
  onCategory: (c: MatchCategoryId) => void;
  /** `undefined` — бюджет ещё не трогали; `null` — «любая цена». */
  budget: number | null | undefined;
  onBudget: (b: number | null) => void;
  goals: MatchGoalId[];
  onToggleGoal: (g: MatchGoalId) => void;
  /** Необязательная фраза: тот же движок разбора, что и в уточнении выдачи. */
  phrase: string;
  onPhrase: (v: string) => void;
  onStart: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function MatchFinder({
  counts,
  pricedCount,
  category,
  onCategory,
  budget,
  onBudget,
  goals,
  onToggleGoal,
  phrase,
  onPhrase,
  onStart,
  t,
}: MatchFinderProps) {
  const [custom, setCustom] = useState(
    budget !== undefined && budget !== null && !BUDGETS.includes(budget),
  );
  const [draft, setDraft] = useState(budget ? String(budget) : '');
  const validBudget =
    !custom || (draft.trim() !== '' && Number.isFinite(Number(draft)) && Number(draft) > 0);
  // Волосные и лицевые цели — разные справочники: показывать «увлажнение» для
  // шампуня значит врать про то, что умеет каталог.
  const goalOptions: readonly MatchGoalId[] = category === 'hair' ? HAIR_GOALS : FACE_GOALS;

  const pill = (selected: boolean) =>
    clsx(
      'min-h-11 rounded-2xl border px-3 py-2 text-left font-sans text-[13px] transition-all active:scale-95',
      selected
        ? 'border-primary bg-primary-soft text-primary font-semibold'
        : 'border-border-light bg-surface text-text-primary',
    );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 pb-8" data-testid="match-finder">
      <section>
        <h2 className="text-text-primary mb-3 font-sans text-[15px] font-semibold">
          {t('match.picker.chooseCategory')}
        </h2>
        <div className="grid grid-cols-3 gap-3">
          {ALL_CATEGORIES.map((id) => {
            const Icon = ICONS[id];
            const n = counts[id] ?? 0;
            const gate = LAUNCH_GATES[id] ?? CATEGORY_LAUNCH_GATE;
            const beta = n >= BETA_FLOOR && n < gate;
            const locked = n < BETA_FLOOR;
            const active = category === id;
            return (
              <button
                key={id}
                type="button"
                data-testid={`match-cat-${id}`}
                disabled={locked}
                onClick={() => onCategory(id)}
                className={clsx(
                  'relative flex flex-col items-center gap-2 rounded-2xl border p-4 text-center transition-all',
                  locked
                    ? 'border-border-light bg-surface-secondary text-text-tertiary opacity-60'
                    : active
                      ? 'border-primary bg-primary-soft text-primary shadow-sm'
                      : 'border-border-light bg-surface text-text-primary active:scale-95',
                )}
              >
                <Icon size={22} />
                <span className="font-sans text-[13px] font-medium">
                  {t(`match.picker.categories.${id}`)}
                </span>
                <span className="text-text-tertiary font-sans text-[10px]">
                  {t('match.picker.count', { count: n })}
                </span>
                {locked && (
                  <span className="bg-surface-secondary text-text-tertiary absolute -top-1.5 -right-1.5 rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold">
                    {t('match.picker.soon')}
                  </span>
                )}
                {beta && !locked && (
                  <span className="bg-primary-soft text-primary absolute -top-1.5 -right-1.5 rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold">
                    {t('match.picker.beta')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="mt-6">
        <h2 className="text-text-primary mb-3 font-sans text-[15px] font-semibold">
          {t('match.quick.budget')}
        </h2>
        <div className="flex flex-wrap gap-2">
          {BUDGETS.map((value) => (
            <button
              key={value ?? 'unlimited'}
              type="button"
              data-testid={`match-budget-${value ?? 'unlimited'}`}
              aria-pressed={!custom && budget === value}
              className={pill(!custom && budget === value)}
              onClick={() => {
                setCustom(false);
                onBudget(value);
              }}
            >
              {value === null ? t('match.quick.unlimited') : `${value} ₽`}
            </button>
          ))}
          <button
            type="button"
            data-testid="match-budget-custom"
            aria-pressed={custom}
            className={pill(custom)}
            onClick={() => {
              setCustom(true);
              setDraft(budget ? String(budget) : '');
            }}
          >
            {t('match.quick.custom')}
          </button>
        </div>
        {custom && (
          <>
            <input
              type="number"
              min="1"
              inputMode="decimal"
              value={draft}
              aria-label={t('match.quick.custom')}
              aria-invalid={!validBudget}
              data-testid="match-budget-input"
              className="border-border-light bg-surface text-text-primary mt-2 w-full rounded-xl border p-3 font-sans text-[14px]"
              onChange={(e) => {
                const v = e.target.value;
                setDraft(v);
                if (v.trim() && Number.isFinite(Number(v)) && Number(v) > 0) onBudget(Number(v));
              }}
            />
            {!validBudget && (
              <p role="alert" className="text-status-error mt-1 text-[12px]">
                {t('match.quick.invalidBudget')}
              </p>
            )}
          </>
        )}
        <p className="text-text-tertiary mt-2 text-[11px] leading-snug">
          {t('match.finder.priceNote', { count: pricedCount })}
        </p>
      </section>

      {category && (
        <section className="mt-6">
          <h2 className="text-text-primary mb-1 font-sans text-[15px] font-semibold">
            {t('match.finder.goalsTitle')}
          </h2>
          <p className="text-text-tertiary mb-3 text-[11px] leading-snug">
            {t('match.finder.goalsOptional')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {goalOptions.map((goal) => (
              <button
                key={goal}
                type="button"
                data-testid={`match-finder-goal-${goal}`}
                aria-pressed={goals.includes(goal)}
                className={pill(goals.includes(goal))}
                onClick={() => onToggleGoal(goal)}
              >
                {t(goalLabelKey(goal))}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Фраза — необязательный второй вход в тот же движок, а не отдельный
          режим: «корейская умывалка до 2000 рублей» понимается теми же
          фасетами, что и выбор руками, и уточняет его, а не заменяет. */}
      <section className="mt-6">
        <label
          htmlFor="match-phrase-input"
          className="text-text-primary mb-1 block font-sans text-[15px] font-semibold"
        >
          {t('match.search.label')}
        </label>
        <p className="text-text-tertiary mb-2 font-sans text-[11px] leading-snug">
          {t('match.finder.phraseNote')}
        </p>
        <input
          id="match-phrase-input"
          type="text"
          data-testid="match-phrase-input"
          autoComplete="off"
          value={phrase}
          placeholder={t('match.search.placeholder')}
          onChange={(e) => onPhrase(e.target.value)}
          className="border-border-light bg-surface text-text-primary placeholder:text-text-tertiary min-h-11 w-full rounded-xl border px-3 font-sans text-[14px] outline-none"
        />
      </section>

      <button
        type="button"
        data-testid="match-start"
        disabled={(!category && !phrase.trim()) || !validBudget}
        onClick={onStart}
        className={clsx(
          'mt-7 h-13 w-full rounded-2xl font-sans text-[16px] font-semibold transition-all',
          (category || phrase.trim()) && validBudget
            ? 'bg-primary text-text-on-primary active:bg-primary-dark shadow-lg active:scale-95'
            : 'bg-border-light text-text-tertiary',
        )}
      >
        {t('match.quick.start')}
      </button>
    </div>
  );
}

/**
 * MatchFinder — шаг подбора: сначала тип средства, потом цель, бюджет и слова.
 *
 * Порядок «тип → остальное» — прямая просьба пользователя (фидбек 05.10.2026):
 * человек обязан быстро сказать, ЧТО ему нужно, а не проходить анкету. Раньше
 * «Найти средство» для лица анкету не имел вовсе (кнопка перескакивала в другой
 * режим), а «Подобрать за меня» перебирал 12 курастных позиций и молча
 * отвечал пустотой, как только их цены выходили из семидневного коридора.
 *
 * Редизайн бета-аудита 13.12.2026: цели/бюджет/фраза больше не спрятаны в
 * свёрнутом details — персонализация и есть сердце раздела, а пока она за
 * кликом, подбор выглядит серой анкетой. Все входы видны сразу, а CTA
 * повторяет выбор словами («Показать кремы · 211»).
 *
 * Здесь нет ни ранжирования, ни выдачи: компонент собирает выбор и отдаёт его
 * экрану. Подбор делает тот же движок, что и строку «опишите словами»
 * (searchProducts по всему каталогу), поэтому два входа не могут разойтись.
 */
import { type ElementType } from 'react';
import { clsx } from 'clsx';
import {
  Brush,
  Droplet,
  Droplets,
  FlaskConical,
  Layers,
  RefreshCw,
  Sparkles,
  Umbrella,
  Waves,
} from 'lucide-react';
import type { BudgetTier, MatchCategoryId } from '../../services/match/productsCompile';
import { PRICE_CLASSES, priceClassLabelKey } from '../../services/match/productsCompile';
import {
  ALL_CATEGORIES,
  BETA_FLOOR,
  CATEGORY_LAUNCH_GATE,
  LAUNCH_GATES,
} from '../../services/match/productDb';
import { FACE_GOALS, HAIR_GOALS, type MatchGoalId } from '../../services/match/faceTypes';
import { goalLabelKey } from '../../services/match/query/refineQuery';
import { ruCountForm } from '../../utils/ruCount';

const ICONS: Record<MatchCategoryId, ElementType> = {
  serum: Droplets,
  cream: Droplet,
  spf: Umbrella,
  mask: Sparkles,
  toner: Waves,
  cleanser: FlaskConical,
  pads: Layers,
  exfoliant: RefreshCw,
  hair: Brush,
};

/**
 * Классы цены вместо сумм в рублях.
 *
 * Человек думает деньгами, но рублём мы умеем фильтровать только 14 карточек из
 * 1427 — те, у которых видели цену. Остальные 1413 молча отсекались бы по чужой
 * цифре либо пропускались бы мимо неё, и фильтр «до 3000 ₽» врал бы в обе
 * стороны. Класс `t` знает каждая карточка: он из сверенной таблицы брендов.
 */
const PRICE_CLASS_LIST: BudgetTier[] = PRICE_CLASSES;

interface MatchFinderProps {
  /** Сколько средств категории подбор реально может показать. */
  counts: Record<MatchCategoryId, number>;
  /** `undefined` — класс ещё не трогали; `null` — «любой класс». */
  priceClass: BudgetTier | null | undefined;
  onPriceClass: (c: BudgetTier | null) => void;
  category: MatchCategoryId | null;
  onCategory: (c: MatchCategoryId) => void;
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
  category,
  onCategory,
  priceClass,
  onPriceClass,
  goals,
  onToggleGoal,
  phrase,
  onPhrase,
  onStart,
  t,
}: MatchFinderProps) {
  // Волосные и лицевые цели — разные справочники: показывать «увлажнение» для
  // шампуня значит врать про то, что умеет каталог.
  const goalOptions: readonly MatchGoalId[] = category === 'hair' ? HAIR_GOALS : FACE_GOALS;
  const selectedCategory = category ? t(`match.picker.categories.${category}`) : null;
  const readyCount = category ? (counts[category] ?? 0) : 0;

  const pill = (selected: boolean) =>
    clsx(
      'min-h-11 rounded-2xl border px-3 py-2 text-left font-sans text-[13px] transition-all active:scale-95',
      selected
        ? 'border-primary bg-primary-soft text-primary font-semibold'
        : 'border-border-light bg-surface text-text-primary',
    );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 pb-8" data-testid="match-finder">
      {/* Зачем раздел нужен — одна строка над первым вопросом. Раньше она стояла
          в шапке рядом с переключателем режимов, и на 448 px оболочки (ряд
          никогда не шире) на неё не оставалось ширины: текст ложился по слову
          в строку. Здесь у неё весь экран. */}
      <p className="text-text-secondary mb-4 font-sans text-[13px] leading-snug">
        {t('match.subtitle')}
      </p>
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
                  'relative flex flex-col items-center gap-2 rounded-2xl border px-2.5 py-3.5 text-center transition-all sm:p-4',
                  locked
                    ? 'border-border-light bg-surface-secondary text-text-tertiary opacity-60'
                    : active
                      ? 'border-primary bg-primary-soft text-primary shadow-sm'
                      : 'border-border-light bg-surface text-text-primary active:scale-95',
                )}
              >
                <Icon size={22} />
                <span className="font-sans text-[12px] leading-tight font-medium sm:text-[13px]">
                  {t(`match.picker.categories.${id}`)}
                </span>
                <span className="text-text-tertiary font-sans text-[10px]">
                  {(() => {
                    const forms = t('match.picker.countForms') as unknown as
                      | [string, string, string]
                      | string;
                    return Array.isArray(forms) && forms.length === 3
                      ? `${n} ${ruCountForm(n, forms)}`
                      : t('match.picker.count', { count: n });
                  })()}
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

      <div className="bg-primary/5 border-primary/10 text-text-secondary mt-4 rounded-2xl border p-3 text-[12px] leading-relaxed">
        {t(goals.length > 0 ? 'match.entry.profileAuto' : 'match.entry.profileEmpty')}
      </div>

      {category && (
        <section className="mt-6" data-testid="match-entry-settings">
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

      <section className="mt-6">
        <h2 className="text-text-primary mb-3 font-sans text-[15px] font-semibold">
          {t('match.finder.priceClassTitle')}
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="match-price-any"
            aria-pressed={priceClass === null}
            className={pill(priceClass === null)}
            onClick={() => onPriceClass(null)}
          >
            {t('match.picker.tiers.any')}
          </button>
          {PRICE_CLASS_LIST.map((value) => (
            <button
              key={value}
              type="button"
              data-testid={`match-price-class-${value}`}
              aria-pressed={priceClass === value}
              className={pill(priceClass === value)}
              onClick={() => onPriceClass(value)}
            >
              {t(priceClassLabelKey(value))}
            </button>
          ))}
        </div>
        <p className="text-text-tertiary mt-2 text-[11px] leading-snug">
          {t('match.finder.priceClassNote')}
        </p>
      </section>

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
        disabled={!category && !phrase.trim()}
        onClick={onStart}
        className={clsx(
          'mt-7 min-h-13 w-full rounded-2xl px-4 font-sans text-[15px] font-semibold transition-all',
          category || phrase.trim()
            ? 'bg-primary text-text-on-primary active:bg-primary-dark shadow-lg active:scale-95'
            : 'bg-border-light text-text-tertiary',
        )}
      >
        {/* CTA повторяет выбор словами: кнопка «Показать подборку» не говорила,
            ЧТО именно покажем (бета-аудит 13.12.2026). */}
        {selectedCategory && !phrase.trim()
          ? t('match.quick.startSummary', { category: selectedCategory, count: readyCount })
          : t('match.quick.start')}
      </button>
    </div>
  );
}

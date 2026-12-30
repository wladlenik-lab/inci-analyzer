/**
 * MatchFinder — первый экран подбора: поиск словами, средства под профиль и категории.
 *
 * Порядок «тип → остальное» — прямая просьба пользователя (фидбек 05.10.2026): сначала
 * человек говорит, ЧТО ему нужно, потом уточняет. Цель и цена спрашиваются на отдельном
 * экране, и кнопка повторяет выбор словами («Показать кремы · 211»).
 *
 * Здесь нет ни ранжирования, ни выдачи: компонент собирает выбор и отдаёт его экрану.
 */
import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { ArrowRight, Search } from 'lucide-react';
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
import { FullScreenDialog } from '../fit/FullScreenDialog';
import { PrimaryButton, SectionTitle } from '../ui';
import { CATEGORY_TILE, TILE } from '../ui/tiles';
import { CategoryArt } from './CategoryArt';

/**
 * Классы цены вместо сумм в рублях. Рублём мы умеем фильтровать только 14 карточек из
 * 1427 — те, у которых видели цену, и фильтр «до 3000 ₽» врал бы в обе стороны. Класс `t`
 * знает каждая карточка: он из сверенной таблицы брендов.
 */
const PRICE_CLASS_LIST: BudgetTier[] = PRICE_CLASSES;

interface MatchFinderProps {
  /** Сколько средств категории подбор реально может показать. */
  counts: Record<MatchCategoryId, number>;
  /** `undefined` — класс ещё не трогали; `null` — «любой класс». */
  priceClass: BudgetTier | null | undefined;
  onPriceClass: (c: BudgetTier | null) => void;
  category: MatchCategoryId | null;
  onCategory: (c: MatchCategoryId | null) => void;
  goals: MatchGoalId[];
  onToggleGoal: (g: MatchGoalId) => void;
  /** Необязательная фраза: тот же движок разбора, что и в уточнении выдачи. */
  phrase: string;
  onPhrase: (v: string) => void;
  onStart: () => void;
  /** Собрать уход целиком: второй путь раздела. */
  onRoutine: () => void;
  /** Лента средств под профиль. */
  children?: ReactNode;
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
  onRoutine,
  children,
  t,
}: MatchFinderProps) {
  // Волосные и лицевые цели — разные справочники: показывать «увлажнение» для
  // шампуня значит врать про то, что умеет каталог.
  const goalOptions: readonly MatchGoalId[] = category === 'hair' ? HAIR_GOALS : FACE_GOALS;
  const countText = (n: number) => {
    const forms = t('match.picker.countForms') as unknown as [string, string, string] | string;
    return Array.isArray(forms) && forms.length === 3
      ? `${n} ${ruCountForm(n, forms)}`
      : t('match.picker.count', { count: n });
  };
  const chip = (selected: boolean) =>
    clsx(
      'min-h-11 rounded-full border px-4 text-[15px] font-medium',
      selected
        ? 'bg-primary border-primary text-text-on-primary'
        : 'bg-surface border-border-main text-text-primary',
    );
  const typed = phrase.trim();

  return (
    <div className="space-y-8" data-testid="match-finder">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          onStart();
        }}
        className="bg-surface border-border-main focus-within:border-primary flex min-h-13 items-center gap-2.5 rounded-full border pr-1.5 pl-4"
      >
        <Search size={20} aria-hidden className="text-text-tertiary shrink-0" />
        <input
          id="match-phrase-input"
          type="search"
          data-testid="match-phrase-input"
          autoComplete="off"
          enterKeyHint="search"
          value={phrase}
          aria-label={t('match.search.label')}
          placeholder={t('match.search.placeholder')}
          onChange={(event) => onPhrase(event.target.value)}
          className="text-text-primary placeholder:text-text-tertiary min-w-0 flex-1 bg-transparent outline-none"
        />
        {typed && !category && (
          <button
            type="submit"
            data-testid="match-start"
            className="bg-primary text-text-on-primary min-h-10 shrink-0 rounded-full px-4 text-[14px] font-semibold"
          >
            {t('match.search.submit')}
          </button>
        )}
      </form>

      {children}

      <section className="space-y-3">
        <SectionTitle>{t('match.picker.chooseCategory')}</SectionTitle>
        <div className="grid grid-cols-2 gap-2.5 min-[360px]:grid-cols-3 lg:grid-cols-5">
          {ALL_CATEGORIES.map((id) => {
            const n = counts[id] ?? 0;
            const beta = n >= BETA_FLOOR && n < (LAUNCH_GATES[id] ?? CATEGORY_LAUNCH_GATE);
            const locked = n < BETA_FLOOR;
            return (
              <button
                key={id}
                type="button"
                data-testid={`match-cat-${id}`}
                disabled={locked}
                onClick={() => onCategory(id)}
                className={clsx(
                  'text-text-primary flex min-h-34 flex-col rounded-3xl p-3 text-left',
                  TILE[CATEGORY_TILE[id]],
                  locked && 'opacity-55',
                )}
              >
                <CategoryArt id={id} className="h-14 w-14 self-end" />
                <span className="mt-auto text-[14px] leading-tight font-semibold">
                  {t(`match.picker.categories.${id}`)}
                </span>
                <span className="text-text-secondary mt-0.5 text-[12px]">
                  {locked
                    ? t('match.picker.soon')
                    : beta
                      ? `${countText(n)}, ${t('match.picker.beta').toLowerCase()}`
                      : countText(n)}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <button
        type="button"
        data-testid="match-routine-banner"
        onClick={onRoutine}
        className={clsx('flex w-full items-center gap-4 rounded-3xl p-5 text-left', TILE.lilac)}
      >
        <span className="min-w-0 flex-1">
          <span className="text-text-primary block font-serif text-[21px] leading-tight font-bold">
            {t('match.routine.bannerTitle')}
          </span>
          <span className="text-text-secondary mt-1 block text-[14px] leading-snug">
            {t('match.routine.purpose')}
          </span>
        </span>
        <ArrowRight size={20} aria-hidden className="text-text-secondary shrink-0" />
      </button>

      {category && (
        <FullScreenDialog
          title={t(`match.picker.categories.${category}`)}
          backLabel={t('common.back')}
          onClose={() => onCategory(null)}
          testId="match-entry-settings"
          footer={
            <PrimaryButton data-testid="match-start" onClick={onStart}>
              {typed
                ? t('match.quick.start')
                : t('match.quick.startSummary', {
                    category: t(`match.picker.categories.${category}`),
                    count: counts[category] ?? 0,
                  })}
            </PrimaryButton>
          }
        >
          <h3 className="text-text-primary mt-3 font-serif text-[26px] leading-tight font-bold">
            {t('match.finder.goalsTitle')}
          </h3>
          <p className="text-text-secondary mt-1.5 mb-4 text-[15px] leading-snug">
            {t(goals.length > 0 ? 'match.entry.profileAuto' : 'match.finder.goalsOptional')}
          </p>
          <div className="flex flex-wrap gap-2">
            {goalOptions.map((goal) => (
              <button
                key={goal}
                type="button"
                data-testid={`match-finder-goal-${goal}`}
                aria-pressed={goals.includes(goal)}
                className={chip(goals.includes(goal))}
                onClick={() => onToggleGoal(goal)}
              >
                {t(goalLabelKey(goal))}
              </button>
            ))}
          </div>

          <h3 className="text-text-primary mt-8 font-serif text-[21px] font-bold">
            {t('match.finder.priceClassTitle')}
          </h3>
          <p className="text-text-secondary mt-1 mb-4 text-[14px] leading-snug">
            {t('match.finder.priceClassNote')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="match-price-any"
              aria-pressed={priceClass === null}
              className={chip(priceClass === null)}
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
                className={chip(priceClass === value)}
                onClick={() => onPriceClass(value)}
              >
                {t(priceClassLabelKey(value))}
              </button>
            ))}
          </div>
          {typed && (
            <p className="text-text-secondary mt-6 text-[14px] leading-snug">
              {t('match.finder.withPhrase', { phrase: typed })}
            </p>
          )}
        </FullScreenDialog>
      )}
    </div>
  );
}

/**
 * MatchFinder — первый экран подбора: поиск словами, средства под профиль и категории.
 *
 * Порядок «тип → остальное» — прямая просьба пользователя (фидбек 05.10.2026): сначала
 * человек говорит, ЧТО ему нужно, потом уточняет. Подраздел, цель и сумма спрашиваются
 * на отдельном экране, и кнопка под ними показывает, сколько средств осталось.
 *
 * Здесь нет ни ранжирования, ни выдачи: компонент собирает выбор и отдаёт его экрану.
 */
import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Search } from 'lucide-react';
import type { MatchCategoryId } from '../../services/match/productsCompile';
import { FACE_GOALS, HAIR_GOALS, type MatchGoalId } from '../../services/match/faceTypes';
import { goalLabelKey } from '../../services/match/query/refineQuery';
import { SHELF_KINDS, type ShelfKind } from '../../services/match/shelves';
import { countForm } from '../../utils/ruCount';
import { FullScreenDialog } from '../fit/FullScreenDialog';
import { PrimaryButton, SectionTitle } from '../ui';
import { CATEGORY_TILE, TILE } from '../ui/tiles';
import { BudgetField } from './BudgetField';
import { CategoryArt } from './CategoryArt';

/** Две главные категории крупно, остальные по три в ряд. */
const FACE_LARGE: MatchCategoryId[] = ['serum', 'cream'];
const FACE_SMALL: MatchCategoryId[] = ['spf', 'mask', 'toner', 'cleanser', 'pads', 'exfoliant'];

interface MatchFinderProps {
  /** Сколько средств категории подбор реально может показать. */
  counts: Record<MatchCategoryId, number>;
  category: MatchCategoryId | null;
  onCategory: (c: MatchCategoryId | null, kind?: ShelfKind) => void;
  /** Подраздел полки: шаг ухода за волосами или вид отшелушивания. */
  kind: ShelfKind | null;
  onKind: (kind: ShelfKind | null) => void;
  /** Сколько средств в каждом подразделе при уже выбранных цели и сумме. */
  kindCounts: Partial<Record<ShelfKind, number>>;
  /** Сколько рублей готовы потратить; `null` — не важно. */
  budget: number | null;
  onBudget: (budget: number | null) => void;
  goals: MatchGoalId[];
  onToggleGoal: (g: MatchGoalId) => void;
  /** Сколько средств покажет кнопка при всём, что выбрано сейчас. */
  found: number;
  /** Необязательная фраза: тот же движок разбора, что и в уточнении выдачи. */
  phrase: string;
  onPhrase: (v: string) => void;
  onStart: () => void;
  /** Лента средств под профиль. */
  children?: ReactNode;
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
}

const KIND_LABEL: Partial<Record<MatchCategoryId, string>> = {
  hair: 'match.hairKind',
  exfoliant: 'match.exfoliant',
};

export function MatchFinder({
  counts,
  category,
  onCategory,
  kind,
  onKind,
  kindCounts,
  budget,
  onBudget,
  goals,
  onToggleGoal,
  found,
  phrase,
  onPhrase,
  onStart,
  children,
  language,
  t,
}: MatchFinderProps) {
  // Волосные и лицевые цели — разные справочники: показывать «увлажнение» для
  // шампуня значит врать про то, что умеет каталог.
  const goalOptions: readonly MatchGoalId[] = category === 'hair' ? HAIR_GOALS : FACE_GOALS;
  const countText = (n: number) =>
    `${n} ${countForm(n, t('match.picker.countForms') as unknown as [string, string, string], language)}`;
  const chip = (selected: boolean) =>
    clsx(
      'min-h-11 rounded-full border px-4 text-[15px] font-medium disabled:opacity-40',
      selected
        ? 'bg-primary border-primary text-text-on-primary'
        : 'bg-surface border-border-main text-text-primary',
    );
  const typed = phrase.trim();
  const kinds = category ? SHELF_KINDS[category] : undefined;

  const tile = (id: MatchCategoryId, large = false) => (
    <button
      key={id}
      type="button"
      data-testid={`match-cat-${id}`}
      disabled={!counts[id]}
      onClick={() => onCategory(id)}
      className={clsx(
        'text-text-primary relative flex flex-col overflow-hidden rounded-3xl text-left disabled:opacity-55',
        large ? 'min-h-32 p-4' : 'min-h-36 p-3',
        TILE[CATEGORY_TILE[id]],
      )}
    >
      <span className={clsx('leading-tight font-semibold', large ? 'text-[17px]' : 'text-[14px]')}>
        {t(`match.picker.categories.${id}`)}
      </span>
      <span className="text-text-secondary mt-0.5 text-[12px]">{countText(counts[id] ?? 0)}</span>
      <CategoryArt
        id={id}
        className={clsx(
          'mt-auto self-end',
          large ? '-mr-1 -mb-2 h-20 w-20' : '-mr-1 -mb-1 h-17 w-17',
        )}
      />
    </button>
  );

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
        <div className="grid grid-cols-2 gap-2.5">{FACE_LARGE.map((id) => tile(id, true))}</div>
        <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-6">
          {FACE_SMALL.map((id) => tile(id))}
        </div>
        <div className={clsx('overflow-hidden rounded-3xl', TILE[CATEGORY_TILE.hair])}>
          <button
            type="button"
            data-testid="match-cat-hair"
            disabled={!counts.hair}
            onClick={() => onCategory('hair')}
            className="text-text-primary flex w-full items-center gap-3 p-4 pb-2 text-left"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] leading-tight font-semibold">
                {t('match.picker.categories.hair')}
              </span>
              <span className="text-text-secondary mt-0.5 block text-[12px]">
                {countText(counts.hair ?? 0)}
              </span>
            </span>
            <CategoryArt id="hair" className="h-16 w-16 shrink-0" />
          </button>
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-4">
            {SHELF_KINDS.hair?.map((id) => (
              <button
                key={id}
                type="button"
                data-testid={`match-hair-${id}`}
                onClick={() => onCategory('hair', id)}
                className="bg-surface/80 text-text-primary min-h-11 shrink-0 rounded-full px-4 text-[14px] font-medium"
              >
                {t(`match.hairKind.${id}`)}
              </button>
            ))}
          </div>
        </div>
      </section>

      {category && (
        <FullScreenDialog
          title={t(`match.picker.categories.${category}`)}
          backLabel={t('common.back')}
          onClose={() => onCategory(null)}
          testId="match-entry-settings"
          footer={
            <PrimaryButton
              data-testid="match-start"
              disabled={!typed && found === 0}
              onClick={onStart}
            >
              {typed
                ? t('match.quick.start')
                : found === 0
                  ? t('match.finder.nothing')
                  : t('match.finder.show', { count: countText(found) })}
            </PrimaryButton>
          }
        >
          {kinds && (
            <>
              <h3 className="text-text-primary mt-3 mb-4 font-serif text-[26px] leading-tight font-bold">
                {t('match.finder.kindTitle')}
              </h3>
              <div className="mb-8 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="match-kind-any"
                  aria-pressed={kind === null}
                  className={chip(kind === null)}
                  onClick={() => onKind(null)}
                >
                  {t('match.finder.kindAny')}
                </button>
                {kinds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    data-testid={`match-kind-${id}`}
                    aria-pressed={kind === id}
                    disabled={!kindCounts[id] && kind !== id}
                    className={chip(kind === id)}
                    onClick={() => onKind(kind === id ? null : id)}
                  >
                    {t(`${KIND_LABEL[category]}.${id}`)}
                    <span className="ml-1.5 text-[13px] font-normal opacity-70">
                      {kindCounts[id] ?? 0}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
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

          <h3 className="text-text-primary mt-8 mb-4 font-serif text-[21px] font-bold">
            {t('match.budget.title')}
          </h3>
          <BudgetField value={budget} onChange={onBudget} />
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

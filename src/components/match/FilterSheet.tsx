/**
 * FilterSheet — шторка фильтров «Мэтча» (вместо трёх раскрытых панелей на экране).
 *
 * Фидбек 13.10.2026 про раздел был не только про алгоритм, но и про вес: над
 * первой карточкой стояло пять служебных блоков («что поняли», «уточнить»,
 * «сортировка», «снятые фильтры», «не учли»), и человек листал отчёт движка, а
 * не средства. Здесь весь этот разбор уезжает в шторку, а на экране остаётся
 * одна строка-счётчик.
 *
 * Что принципиально:
 *  • числа на пилюлях считаются тем же `refineOptions`, что и выдача, — пилюля
 *    не может обещать N, а показать другое N;
 *  • пустой ответ открывает шторку сам: это единственная дорога наружу, и
 *    прятать её за тапом нельзя;
 *  • сортировка живёт ЗДЕСЬ (правка 16.10.2026). Раньше она была семью
 *    сегментами в ряду над списком, и это было намеренно «один вход в одно
 *    состояние». На телефоне оно обернулось рядом шириной 1523 px при вьюпорте
 *    320 px: `overflow-x-auto` прятал переполнение, а активный режим уезжал
 *    за правый край — человек не видел, чем именно отсортирован список, и не
 *    догадывался, что его можно поменять. Состояние по-прежнему одно (props
 *    `sort`/`onSort`), просто оно переехало туда, где помещается.
 */
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { Check, RotateCcw, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { RefineGroup } from '../../services/match/query/refineQuery';
import { FavoriteActivesFilter } from '../ingredients/FavoriteActivesFilter';
import { BudgetField } from './BudgetField';
import { SEARCH_SORT_MODES, type SearchSortMode } from '../../services/match/query/refineQuery';

interface Chip {
  key: string;
  label: string;
}

interface FilterSheetProps {
  open: boolean;
  chips: Chip[];
  groups: RefineGroup[];
  /** Сколько карточек в ответе сейчас — заголовок обязан это показывать. */
  total: number;
  /** Текущий режим сортировки и его смена: единственный вход в это состояние. */
  sort: SearchSortMode;
  onSort: (mode: SearchSortMode) => void;
  onToggle: (kind: RefineGroup['kind'], value: string) => void;
  onRemoveChip: (key: string) => void;
  onReset: () => void;
  /** Сумма, ₽; `null` — не важна. Свою можно вписать и отсюда. */
  budget: number | null;
  onBudget: (budget: number | null) => void;
  /** Какие из избранных активов включены и сколько средств с каждым. */
  actives: readonly string[];
  activeCounts: Readonly<Record<string, number>>;
  onActives: (ids: string[]) => void;
  onClose: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function FilterSheet({
  open,
  chips,
  groups,
  total,
  sort,
  onSort,
  onToggle,
  onRemoveChip,
  onReset,
  budget,
  onBudget,
  actives,
  activeCounts,
  onActives,
  onClose,
  t,
}: FilterSheetProps) {
  // Хук до раннего return: порядок вызовов hooks обязан быть постоянным.
  // Шторка держит половину экрана и весь клик на подложке — Escape из неё ведёт.
  const dialogRef = useDialogA11y<HTMLDivElement>(open, onClose);
  if (!open) return null;
  /**
   * Сколько фильтров настроено — ровно число снимаемых чипов. Раньше сюда
   * прибавлялись ещё и активные пилюли `groups`, и один и тот же фильтр
   * считался дважды: на запрос «крем» кнопка в ряду показывала «Фильтры · 1»,
   * а подзаголовок этой шторки — «настроено фильтров: 2» (замечено прокликом
   * 16.10.2026). Пилюля типа/цели и чип — две подписи одного факта facets, так
   * что считать надо по чипам: они и снимаются по клику.
   */
  const active = chips.length;

  return (
    <>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[130] bg-black/60"
        onClick={onClose}
        data-testid="filter-sheet-backdrop"
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[135] flex max-h-[88dvh] justify-center">
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={t('match.search.sheetTitle')}
          tabIndex={-1}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 380, damping: 34 }}
          className="bg-surface pointer-events-auto flex w-full max-w-107 flex-col overflow-x-hidden overflow-y-hidden rounded-t-3xl shadow-xl outline-none"
          data-testid="filter-sheet"
        >
          <div className="border-border-light flex items-start justify-between gap-3 border-b px-5 py-4">
            <div className="min-w-0">
              <h2 className="text-text-primary font-serif text-[18px] font-bold">
                {t('match.search.sheetTitle')}
              </h2>
              <p className="text-text-tertiary mt-0.5 font-sans text-[13px]">
                {t('match.search.filter.summary', { filters: active, total })}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('match.search.closeFilters')}
              data-testid="filter-sheet-close"
              className="text-text-tertiary hover:text-text-primary -mt-1 -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
            >
              <X size={20} />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {/* Сортировка — первая секция: это одиночный выбор, и новый порядок
                сразу виден на списке под шторкой. */}
            <section
              className="mb-4"
              data-testid="filter-sheet-sorting"
              role="group"
              aria-label={t('match.search.sortLabel')}
            >
              <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium">
                {t('match.search.sortSheetTitle')}
              </p>
              <div className="flex flex-col gap-1">
                {SEARCH_SORT_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`match-search-sort-${mode}`}
                    aria-pressed={sort === mode}
                    onClick={() => onSort(mode)}
                    className={clsx(
                      'flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left font-sans text-[14px] active:scale-[0.99]',
                      sort === mode
                        ? 'border-primary bg-primary-soft text-primary border font-semibold'
                        : 'bg-surface-secondary text-text-secondary',
                    )}
                  >
                    <span className="min-w-0 truncate">{t(`match.search.sort.${mode}`)}</span>
                    {sort === mode && <Check size={14} aria-hidden className="shrink-0" />}
                  </button>
                ))}
              </div>
              <p className="text-text-tertiary mt-2 font-sans text-[13px] leading-snug">
                {t('match.search.sortSheetNote')}
              </p>
            </section>

            {chips.length > 0 && (
              <section className="mb-4" data-testid="filter-sheet-chips">
                <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium">
                  {t('match.search.understood')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {chips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      data-testid={`filter-sheet-chip-${chip.key}`}
                      aria-label={t('match.search.chipRemove')}
                      onClick={() => onRemoveChip(chip.key)}
                      className="bg-surface-secondary text-text-secondary flex items-center gap-1 rounded-full px-3 py-1.5 font-sans text-[13px]"
                    >
                      {chip.label}
                      <X size={12} aria-hidden />
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="mb-5" data-testid="filter-sheet-budget">
              <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium">
                {t('match.budget.title')}
              </p>
              <BudgetField value={budget} onChange={onBudget} />
            </section>

            <div className="mb-5">
              <FavoriteActivesFilter chosen={actives} counts={activeCounts} onChange={onActives} />
            </div>

            {groups
              .filter((group) => group.kind !== 'priceClass')
              .map((group) => (
                <section
                  key={group.kind}
                  className="mb-4"
                  data-testid={`filter-sheet-group-${group.kind}`}
                >
                  <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium">
                    {t(group.labelKey)}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {group.options.map((option) => (
                      <button
                        key={option.key}
                        type="button"
                        aria-pressed={option.active}
                        aria-label={
                          option.mode === 'swap'
                            ? `${t('match.search.refineSwapAria')} ${t(option.labelKey)}`
                            : t(option.labelKey)
                        }
                        data-testid={`match-search-pill-${option.key}`}
                        data-mode={option.mode}
                        onClick={() => onToggle(group.kind, option.value)}
                        className={clsx(
                          'flex min-h-11 items-center gap-1 rounded-full px-3 py-1 font-sans text-[13px]',
                          option.active
                            ? 'border-primary bg-primary-soft text-primary border font-semibold'
                            : 'bg-surface-secondary text-text-secondary',
                        )}
                      >
                        {t(option.labelKey)}
                        {option.mode === 'swap' ? '→' : ''}
                        <span className="text-text-tertiary font-sans text-[12px]">
                          {option.count}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}

            <p className="text-text-tertiary font-sans text-[13px] leading-snug">
              {t('match.search.refineNote')}
            </p>
          </div>

          <div className="border-border-light pb-safe-3 flex shrink-0 gap-2 border-t px-5 pt-3">
            <button
              type="button"
              data-testid="filter-sheet-reset"
              onClick={onReset}
              disabled={chips.length === 0 && !hasActiveOptions(groups)}
              className="border-border-light text-text-secondary flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border font-sans text-[14px] font-medium disabled:opacity-50"
            >
              <RotateCcw size={14} aria-hidden />
              {t('match.search.filter.reset')}
            </button>
            <button
              type="button"
              data-testid="filter-sheet-done"
              onClick={onClose}
              className="bg-primary text-text-on-primary flex h-11 flex-1 items-center justify-center rounded-xl font-sans text-[14px] font-semibold"
            >
              {t('match.search.filter.done')}
            </button>
          </div>
        </motion.div>
      </div>
    </>
  );
}

/** Кнопка «сбросить» активна только когда сбрасывать действительно есть что. */
function hasActiveOptions(groups: RefineGroup[]): boolean {
  return groups.some((g) => g.options.some((o) => o.active));
}

/** Типы, которые шторка умеет менять: только закрытые справочники движка. */
export type FilterKind = RefineGroup['kind'];

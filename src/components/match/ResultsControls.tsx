/**
 * ResultsControls — «Мэтч» results filter + sort bar (plan Part B, Step B4).
 * Preference filters (clearly separate from automatic safety) + sort modes.
 * Thin & controlled: all state lives in MatchScreen.
 */
import React from 'react';
import { clsx } from 'clsx';
import { SlidersHorizontal } from 'lucide-react';
import type {
  MatchResultFilters,
  MatchSortMode,
  SpfFilter,
} from '../../services/match/resultFilters';
import type { HairSubCategory } from '../../services/match/productsCompile';

type T = (key: string, params?: Record<string, unknown>) => string;

/** Preference traits offered as "avoid / prefer" chips (label = free-from). */
const FREE_FROM_OPTIONS: Array<{ id: string; key: string }> = [
  { id: 'no-fragrance', key: 'fragrance' },
  { id: 'no-alcohol', key: 'alcohol' },
  { id: 'no-silicones', key: 'silicones' },
  { id: 'no-essential-oils', key: 'essentialOils' },
  { id: 'no-sls', key: 'sls' },
  { id: 'vegan-friendly', key: 'vegan' },
];

const SORT_OPTIONS: MatchSortMode[] = ['match', 'quality', 'popularity', 'budget-asc'];
const SPF_OPTIONS: SpfFilter[] = ['any', 'mineral', 'chemical'];
/** Единственный порядок шагов в списке — детерминированный, не по встрече. */
const HAIR_SUB_ORDER: HairSubCategory[] = [
  'shampoo',
  'conditioner',
  'hair_mask',
  'leave_in',
  'hair_oil',
  'hair_serum',
  'scalp',
  'styling',
];

interface Props {
  filters: MatchResultFilters;
  onChange: (next: MatchResultFilters) => void;
  sort: MatchSortMode;
  onSort: (mode: MatchSortMode) => void;
  availableRetailers: string[];
  /**
   * Шаги, которые есть в текущей выдаче. Предлагать шаг без единой карточки —
   * ловушка: выбор гарантированно обнуляет список. Тот же принцип, что в
   * уточнениях поиска: «пилюля, после которой экран пустеет, хуже молчания».
   */
  availableHairSubs: HairSubCategory[];
  isHair: boolean;
  hasSpf: boolean;
  resultCount: number;
  t: T;
}

function Chip({
  active,
  onClick,
  children,
  testid,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  testid?: string;
}) {
  return (
    <button
      data-testid={testid}
      onClick={onClick}
      className={clsx(
        'rounded-full border px-3 py-1.5 font-sans text-[12px] font-medium transition-all active:scale-95',
        active
          ? 'border-primary bg-primary text-white'
          : 'border-border-light bg-surface text-text-secondary',
      )}
    >
      {children}
    </button>
  );
}

export function ResultsControls({
  filters,
  onChange,
  sort,
  onSort,
  availableRetailers,
  availableHairSubs,
  isHair,
  hasSpf,
  resultCount,
  t,
}: Props) {
  const toggleFreeFrom = (id: string) => {
    const has = filters.freeFrom.includes(id);
    onChange({
      ...filters,
      freeFrom: has ? filters.freeFrom.filter((x) => x !== id) : [...filters.freeFrom, id],
    });
  };
  const toggleRetailer = (id: string) => {
    const has = filters.retailers.includes(id);
    onChange({
      ...filters,
      retailers: has ? filters.retailers.filter((x) => x !== id) : [...filters.retailers, id],
    });
  };

  const filtersActive =
    filters.freeFrom.length > 0 ||
    filters.retailers.length > 0 ||
    filters.spf !== 'any' ||
    filters.hairSub != null ||
    filters.minSpf != null;

  // Выбранный шаг остаётся в списке, даже если карточек под него не стало:
  // иначе человек видит пустую выдачу без единой кнопки, чтобы это снять.
  const hairSubOptions = HAIR_SUB_ORDER.filter(
    (h) => availableHairSubs.includes(h) || h === filters.hairSub,
  );

  return (
    <div className="border-border-light bg-surface sticky top-0 z-10 space-y-2.5 border-b px-5 py-3">
      <div className="flex items-center justify-between">
        <div className="text-text-secondary flex items-center gap-1.5 font-sans text-[12px] font-semibold">
          <SlidersHorizontal size={13} />
          {t('match.filters.title')}
          <span className="text-text-tertiary font-normal">
            · {t('match.results.count', { count: resultCount })}
          </span>
        </div>
        <select
          data-testid="match-sort"
          value={sort}
          onChange={(e) => onSort(e.target.value as MatchSortMode)}
          className="border-border-light bg-surface-secondary text-text-primary rounded-full border px-2.5 py-1 font-sans text-[12px]"
        >
          {SORT_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {t(`match.sort.${m}`)}
            </option>
          ))}
        </select>
      </div>

      {/* Preference chips */}
      <div className="flex flex-wrap gap-1.5">
        {FREE_FROM_OPTIONS.map((o) => (
          <Chip
            key={o.id}
            testid={`match-filter-${o.id}`}
            active={filters.freeFrom.includes(o.id)}
            onClick={() => toggleFreeFrom(o.id)}
          >
            {t(`match.filters.${o.key}`)}
          </Chip>
        ))}
      </div>

      {(isHair || hasSpf || availableRetailers.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {hasSpf &&
            SPF_OPTIONS.map((s) => (
              <Chip
                key={s}
                testid={`match-spf-${s}`}
                active={filters.spf === s}
                onClick={() => onChange({ ...filters, spf: s })}
              >
                {t(`match.filters.spf.${s}`)}
              </Chip>
            ))}
          {isHair && hairSubOptions.length > 0 && (
            <select
              data-testid="match-hairsub"
              value={filters.hairSub ?? ''}
              onChange={(e) =>
                onChange({
                  ...filters,
                  hairSub: (e.target.value || undefined) as HairSubCategory | undefined,
                })
              }
              className="border-border-light bg-surface-secondary text-text-primary rounded-full border px-2.5 py-1 font-sans text-[12px]"
            >
              <option value="">{t('match.filters.hairSub.any')}</option>
              {hairSubOptions.map((h) => (
                <option key={h} value={h}>
                  {t(`match.hairSub.${h}`)}
                </option>
              ))}
            </select>
          )}
          {availableRetailers.map((id) => (
            <Chip
              key={id}
              testid={`match-retailer-${id}`}
              active={filters.retailers.includes(id)}
              onClick={() => toggleRetailer(id)}
            >
              {t(`match.retailers.${id}`)}
            </Chip>
          ))}
        </div>
      )}

      {filtersActive && (
        <button
          data-testid="match-clear-filters"
          onClick={() => {
            onChange({ freeFrom: [], spf: 'any', retailers: [] });
            onSort('match');
          }}
          className="text-text-tertiary font-sans text-[12px] underline-offset-2 active:underline"
        >
          {t('match.filters.clear')}
        </button>
      )}
    </div>
  );
}

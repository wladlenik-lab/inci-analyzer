/**
 * ResultsControls: список шагов волос не должен предлагать то, что обнуляет выдачу.
 *
 * Карточки с `hc` в каталоге распределены крайне неровно (масок — две, и обе
 * ниже порога качества), поэтому статический список из восьми шагов был
 * ловушкой: выбор «Маска для волос» гарантировал «ничего не найдено».
 */
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { ResultsControls } from './ResultsControls';
import type { MatchResultFilters, MatchSortMode } from '../../services/match/resultFilters';
import type { HairSubCategory } from '../../services/match/productsCompile';

const t = (key: string) => key;

const renderBar = (filters: Partial<MatchResultFilters>, availableHairSubs: HairSubCategory[]) => {
  const full: MatchResultFilters = {
    freeFrom: [],
    spf: 'any',
    retailers: [],
    ...filters,
  };
  return render(
    <ResultsControls
      filters={full}
      onChange={vi.fn()}
      sort={'match' as MatchSortMode}
      onSort={vi.fn()}
      availableRetailers={[]}
      availableHairSubs={availableHairSubs}
      isHair
      hasSpf={false}
      resultCount={10}
      t={t}
    />,
  );
};

const optionValues = () =>
  Array.from(screen.getByTestId('match-hairsub').querySelectorAll('option')).map((o) => o.value);

describe('ResultsControls · шаги для волос', () => {
  it('предлагает только те шаги, которые есть в выдаче', () => {
    renderBar({}, ['shampoo', 'conditioner']);
    expect(optionValues()).toEqual(['', 'shampoo', 'conditioner']);
  });

  it('уже выбранный шаг остаётся в списке, даже если карточек не стало', () => {
    // Иначе человек видит пустую выдачу без кнопки, чтобы снять выбор.
    renderBar({ hairSub: 'hair_mask' }, ['shampoo', 'conditioner']);
    // Порядок задаёт HAIR_SUB_ORDER, а не порядок встречи в выдаче.
    expect(optionValues()).toEqual(['', 'shampoo', 'conditioner', 'hair_mask']);
    expect(screen.getByTestId('match-hairsub')).toHaveValue('hair_mask');
  });

  it('скрытого выбора не показывает: без шагов в выдаче нет и селекта', () => {
    renderBar({}, []);
    expect(screen.queryByTestId('match-hairsub')).toBeNull();
  });

  it('выбор без карточек не появляется сам собой, пока его не выбрали', () => {
    renderBar({}, ['shampoo']);
    expect(screen.getByTestId('match-hairsub')).not.toHaveTextContent('match.hairSub.hair_mask');
  });
});

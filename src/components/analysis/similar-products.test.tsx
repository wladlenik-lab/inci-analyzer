/**
 * Тест блока «Также вам может подойти».
 *
 * Проверяет ровно то, что не видно по юнит-тесту сервисов: что экран НЕ
 * показывает подборку из одного средства (обещание «также» при одном товаре
 * было бы враньём), что объяснение сходства названо по-человечески и что
 * заголовок не протекает в UI сырым ключом i18n.
 */
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SimilarProductsSection } from './SimilarProductsSection';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';

function card(i: string, b: string, n: string, over: Partial<MatchProduct> = {}): MatchProduct {
  return {
    i,
    b,
    n,
    c: ['serum'],
    ci: ['aqua', 'niacinamide'],
    tr: [],
    t: 1,
    img: 'https://hollyshop.ru/upload/iblock/aa/img.jpg',
    q: 80,
    src: 'obf',
    ...over,
  } as MatchProduct;
}

function result(
  i: string,
  b: string,
  n: string,
  matched: string[],
  ci: string[] = ['aqua', 'niacinamide'],
): GoalResult {
  return {
    product: card(i, b, n, { ci }),
    score: 42,
    percent: 50,
    matchedMarkers: matched.length,
    totalSignals: 2,
    matched,
    matchedTraits: [],
    matchedConcerns: [],
  } as GoalResult;
}

const TWO = [
  result('p1', 'Anua', 'Heartleaf Serum', ['niacinamide']),
  result('p2', 'Torriden', 'Cica Serum', ['panthenol']),
];

describe('SimilarProductsSection', () => {
  it('не показывает блок из одного средства', () => {
    render(
      <SimilarProductsSection
        items={TWO.slice(0, 1)}
        onOpenProduct={vi.fn()}
        onSeeMore={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('also-like')).toBeNull();
  });

  it('показывает заголовок переводом, а не сырым ключом', () => {
    render(<SimilarProductsSection items={TWO} onOpenProduct={vi.fn()} onSeeMore={vi.fn()} />);
    expect(screen.getByTestId('also-like')).toBeInTheDocument();
    expect(screen.getByText('Также вам может подойти')).toBeInTheDocument();
    expect(screen.queryByText(/result\.alsoLike/)).toBeNull();
  });

  it('называет общий актив по-русски и ведёт по тапу на карточку', () => {
    const onOpen = vi.fn();
    render(<SimilarProductsSection items={TWO} onOpenProduct={onOpen} onSeeMore={vi.fn()} />);
    // Кураторский словарь ruIngredientNames общий со списком состава:
    // «niacinamide» → «Ниацинамид». (Раньше чип показывал латиницу, и я
    // утверждала, что перевода INCI-имён в приложении нет, — это было
    // неверно: словарь существует, я его просто не нашла.)
    expect(screen.getAllByText('Ниацинамид').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('also-like-item-p2'));
    expect(onOpen).toHaveBeenCalledWith('p2');
  });

  it('слово вне кураторского словаря остаётся латиницей, а не выдуманным переводом', () => {
    // «panthenol» в словаре есть («Витамин в5»), а вот редкий синоним — нет:
    // тогда чип обязан показать написание этикетки, а не молча промолчать
    // и не сочинить перевод.
    const rare = [
      result(
        'p1',
        'Anua',
        'Heartleaf Serum',
        ['c12-15 alkyl benzoate'],
        ['aqua', 'c12-15 alkyl benzoate'],
      ),
      ...TWO.slice(1),
    ];
    render(<SimilarProductsSection items={rare} onOpenProduct={vi.fn()} onSeeMore={vi.fn()} />);
    expect(screen.getAllByText('C12-15 ALKYL BENZOATE').length).toBeGreaterThan(0);
  });

  it('«посмотреть ещё» — отдельное действие, а не тап по карточке', () => {
    const onSeeMore = vi.fn();
    const onOpen = vi.fn();
    render(<SimilarProductsSection items={TWO} onOpenProduct={onOpen} onSeeMore={onSeeMore} />);
    fireEvent.click(screen.getByTestId('also-like-see-more'));
    expect(onSeeMore).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('не рисует чип объяснения, если называть нечего', () => {
    // Маркера нет ни в словаре «Мэтча», ни в составе карточки — значит это
    // внутренний id, и в UI ему не место.
    const noWhy = [
      result('p1', 'Anua', 'Heartleaf Serum', ['totally_unknown_marker']),
      ...TWO.slice(1),
    ];
    render(<SimilarProductsSection items={noWhy} onOpenProduct={vi.fn()} onSeeMore={vi.fn()} />);
    expect(screen.queryByText('totally_unknown_marker')).toBeNull();
    expect(screen.queryByText('TOTALLY_UNKNOWN_MARKER')).toBeNull();
    expect(screen.getByTestId('also-like-item-p1')).toBeInTheDocument();
  });

  it('не показывает один и тот же ярлык дважды в строке объяснения', () => {
    const dup = [
      result('p1', 'Anua', 'Heartleaf Serum', ['niacinamide', 'NIACINAMIDE']),
      ...TWO.slice(1),
    ];
    render(<SimilarProductsSection items={dup} onOpenProduct={vi.fn()} onSeeMore={vi.fn()} />);
    expect(screen.getAllByText('Ниацинамид')).toHaveLength(1);
  });
});

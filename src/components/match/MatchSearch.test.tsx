/**
 * MatchSearch.test.tsx — строка поиска вверху «Мэтча».
 *
 * Проверяем связку «разобрал → показал → снял/добавил фильтр»: чипы обязаны быть
 * съёмными, пустая выдача обязана объясняться и иметь выход, «сравнить с
 * аналогом» обязано класть в сравнение ровно анкер и аналог, а состояние ответа
 * обязано жить в ссылке (перезагрузка/пересланная ссылка = тот же экран).
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { MatchSearch } from './MatchSearch';
import { translations } from '../../i18n';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct, MatchProfileContext } from '../../services/match/types';

/** Зонд: что текущий экран записал в ссылку — на этом держится обещание «переслать ссылкой». */
function ParamsProbe() {
  const [params] = useSearchParams();
  return <div data-testid="params-probe">{params.toString()}</div>;
}

const product = (
  i: string,
  b: string,
  n: string,
  c: MatchProduct['c'],
  extra: Partial<MatchProduct> = {},
): MatchProduct => ({
  i,
  b,
  n,
  c,
  ci: ['aqua', 'glycerin', 'niacinamide'],
  tr: ['no-fragrance'],
  t: 1,
  img: '',
  q: 80,
  pop: 50,
  src: 'obf',
  ...extra,
});

const products = [
  product('obf:1', 'Mamonde', 'Rose Water Toner', ['toner']),
  product('obf:2', 'COSRX', 'Low PH Gel Cleanser', ['cleanser']),
  product('obf:3', 'Round Lab', 'Dokdo Cleanser', ['cleanser'], { q: 97, pop: 12 }),
  product('obf:4', 'Bobbi Brown', 'Vitamin Enzyme Cleanser', ['cleanser'], { cf: ['dull'] }),
];

const matchProfile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

const noop = () => {};

/**
 * Живой переводчик из настоящих переводов: тест кликает по примеру из подписи и
 * проверяет подписи чипов, значит ключи обязаны резолвиться в реальные строки,
 * а не в «match.search.example1».
 */
function resolve(node: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((acc, part) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[part];
  }, node);
}

function t(key: string, params?: Record<string, unknown>): string {
  const value = resolve(translations.ru, key);
  if (typeof value !== 'string') return key;
  if (!params) return value;
  return value.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? ''));
}

function open(
  onComparePair = vi.fn(),
  initialEntries = ['/match'],
  onShare = vi.fn(),
  onRequestBrand = vi.fn(),
) {
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <MatchSearch
        products={products}
        matchProfile={matchProfile}
        onComparePair={onComparePair}
        onShare={onShare}
        onRequestBrand={onRequestBrand}
        listProps={{
          wishlistIds: new Set<string>(),
          comparedIds: new Set<string>(),
          bagIds: new Set<string>(),
          onToggleWishlist: noop,
          onToggleCompare: noop,
          onAddToBag: noop,
          onCopyProduct: noop,
          onViewProduct: noop,
          onOpenWishlist: noop,
          wishlistCount: 0,
          language: 'ru',
          t,
        }}
      />
      <ParamsProbe />
    </MemoryRouter>,
  );
  return onComparePair;
}

function openWithShare(): { onShare: ReturnType<typeof vi.fn> } {
  const onShare = vi.fn();
  open(vi.fn(), ['/match'], onShare);
  return { onShare };
}

describe('MatchSearch', () => {
  beforeEach(() => {
    localStorage.clear();
    // молчание пояснений живёт в sessionStorage этой вкладки — тесты не должны
    // наследовать его друг у друга
    sessionStorage.clear();
  });

  it('shows examples before the first query', () => {
    open();
    expect(screen.getByTestId('match-search-example-1')).toBeInTheDocument();
    expect(screen.queryByTestId('match-search-results')).toBeNull();
  });

  it('starts a search from an example without typing', () => {
    open();
    fireEvent.click(screen.getByTestId('match-search-example-1'));
    expect(screen.getByTestId('match-search-results')).toBeInTheDocument();
    expect(screen.getByTestId('match-search-chip-origin')).toBeInTheDocument();
    expect(screen.getByTestId('match-search-chip-category')).toBeInTheDocument();
  });

  it('reads a free-text line into removable chips and matching cards', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'корейская умывалка' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    expect(screen.getByTestId('match-search-chip-origin')).toHaveTextContent('корейский');
    expect(screen.getByTestId('match-result-obf:2')).toBeInTheDocument();
    expect(screen.queryByTestId('match-result-obf:4')).toBeNull();
  });

  it('removing the country chip widens the result set', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'корейская умывалка' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    expect(screen.queryByTestId('match-result-obf:4')).toBeNull();
    fireEvent.click(screen.getByTestId('match-search-chip-origin'));
    expect(screen.queryByTestId('match-search-chip-origin')).toBeNull();
    expect(screen.getByTestId('match-result-obf:4')).toBeInTheDocument();
  });

  it('explains a brand it cannot find instead of guessing', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'умывалка Глиняная Барыня' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    expect(screen.getByTestId('match-search-unmatched')).toBeInTheDocument();
  });

  it('offers analogs and puts anchor + analog into comparison', () => {
    const onComparePair = open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'умывалка' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    const buttons = screen.getAllByTestId(/^match-search-compare-/);
    expect(buttons.length).toBeGreaterThan(0);
    fireEvent.click(buttons[0]);
    expect(onComparePair).toHaveBeenCalledTimes(1);
    const [anchor, other] = onComparePair.mock.calls[0] as [GoalResult, GoalResult];
    // Анкером выступает первая карточка текущего вида — её и видим в DOM.
    const firstCard = screen.getAllByTestId(/^match-result-/)[0].getAttribute('data-testid');
    expect(firstCard).toBe(`match-result-${anchor.product.i}`);
    expect(anchor.product.i).not.toBe(other.product.i);
  });

  it('clearing the field returns to the examples', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'крем' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    fireEvent.click(screen.getByTestId('match-search-clear'));
    expect(screen.queryByTestId('match-search-results')).toBeNull();
    expect(screen.getByTestId('match-search-example-2')).toBeInTheDocument();
  });

  it('shows how the text will be read before it is submitted', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'корейская умывалка' },
    });
    const preview = screen.getByTestId('match-search-preview');
    expect(preview).toHaveTextContent('корейский');
    expect(preview).toHaveTextContent('Очищение');
    expect(screen.queryByTestId('match-search-results')).toBeNull();
  });

  it('a tapped refinement filters the answer without retyping', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'умывалка' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    expect(screen.queryByTestId('match-result-obf:4')).toBeInTheDocument();
    // Пилюли уточнения живут в шторке фильтров: тест открывает её так же,
    // как это делает человек, а не надеется, что панель развёрнута в DOM.
    fireEvent.click(screen.getByTestId('match-search-open-filters'));
    const pillButton = screen.getByTestId('match-search-pill-goal:marks');
    expect(pillButton).toHaveTextContent('1');
    fireEvent.click(pillButton);
    const cards = screen.getAllByTestId(/^match-result-/);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toHaveAttribute('data-testid', 'match-result-obf:4');
    expect(screen.getByTestId('match-reason-obf:4').textContent).not.toContain('marks');
    expect(screen.getByTestId('match-confidence-obf:4')).toBeInTheDocument();
    expect(screen.getByTestId('match-completeness-obf:4')).toBeInTheDocument();
    // Нажатая цель становится снимаемым чипом — цикл уточнения замкнут.
    expect(screen.getByTestId('match-search-chip-goal:marks')).toBeInTheDocument();
  });

  /**
   * Проклик 16.10.2026 поймал две разные цифры про одно и то же: кнопка в ряду
   * «Фильтры · 1», а подзаголовок шторки «настроено фильтров: 2» — тип средства
   * учитывался и чипом, и активной пилюлей. Проверяем равенство чисел до и после
   * тапа по пилюле: расхождение в любой момент — это обман про размер выдачи.
   */
  it('счётчик фильтров на кнопке и в шторке показывает одно число', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'умывалка' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));

    const badgeCount = () =>
      Number(/(\d+)$/.exec(screen.getByTestId('match-search-open-filters').textContent ?? '')?.[1]);
    const sheetCount = () =>
      Number(
        /настроено фильтров: (\d+)/.exec(screen.getByTestId('filter-sheet').textContent ?? '')?.[1],
      );

    fireEvent.click(screen.getByTestId('match-search-open-filters'));
    expect(sheetCount()).toBe(badgeCount());
    expect(sheetCount()).toBeGreaterThan(0);

    fireEvent.click(screen.getByTestId('match-search-pill-goal:marks'));
    expect(sheetCount()).toBe(badgeCount());
  });

  it('sorts the same answer without changing it', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'умывалка' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    // Сортировка живёт в шторке (правка 16.10.2026): семью сегментами в ряду она
    // уезжала за правый край 320 px. Тест открывает шторку так, как человек.
    fireEvent.click(screen.getByTestId('match-search-open-sort'));
    fireEvent.click(screen.getByTestId('match-search-sort-quality'));
    // По качеству первым идёт карточка с наибольшим внутренним качеством (q 97).
    const first = screen.getAllByTestId(/^match-result-/)[0];
    expect(first).toHaveAttribute('data-testid', 'match-result-obf:3');
    // Смена порядка закрывает шторку: новый список виден сразу.
    expect(screen.queryByTestId('filter-sheet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('match-search-open-sort'));
    fireEvent.click(screen.getByTestId('match-search-sort-relevance'));
    expect(screen.getAllByTestId(/^match-result-/)).toHaveLength(3);
  });

  it('keeps exactly one entry into the sort state', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'умывалка' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    // На поверхности ответа сегментов сортировки нет — иначе два входа в одно
    // состояние, и ровно так ряд и раздувался до ширины больше экрана.
    expect(screen.queryByTestId('match-search-sort-quality')).not.toBeInTheDocument();
    // Триггер обязан говорить, чем сейчас отсортировано: это видно без раскрытия.
    // Внутри — короткая подпись (место в ряду), снаружи — полный режим (a11y).
    expect(screen.getByTestId('match-search-open-sort')).toHaveAccessibleName(
      /Сортировка · По релевантности/,
    );
    fireEvent.click(screen.getByTestId('match-search-open-sort'));
    expect(screen.getAllByTestId(/^match-search-sort-/)).toHaveLength(7);
    expect(screen.getByTestId('match-search-sort-relevance')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('keeps a successful query available as a recent one', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'корейская умывалка' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    fireEvent.click(screen.getByTestId('match-search-clear'));
    const recent = screen.getByTestId('match-search-recent-1');
    expect(recent).toHaveTextContent('корейская умывалка');
    fireEvent.click(recent);
    expect(screen.getByTestId('match-search-results')).toBeInTheDocument();
    // История живёт до первого запроса: вернулись к строке — список снова тут.
    fireEvent.click(screen.getByTestId('match-search-clear'));
    expect(screen.getByTestId('match-search-recent-1')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('match-search-history-clear'));
    expect(screen.queryByTestId('match-search-history')).toBeNull();
  });

  it('copies a link that reproduces exactly this answer', () => {
    const { onShare } = openWithShare();
    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'умывалка' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    fireEvent.click(screen.getByTestId('match-search-open-filters'));
    fireEvent.click(screen.getByTestId('match-search-pill-goal:marks'));
    fireEvent.click(screen.getByTestId('match-search-share'));
    expect(onShare).toHaveBeenCalledTimes(1);
    const url = String(onShare.mock.calls[0][0]);
    // Не просто строка запроса: и разобранный фильтр, и нажатая пилюля в ссылке.
    expect(url).toContain('/match?');
    expect(url).toContain('cat=cleanser');
    expect(url).toContain('goal=marks');
    expect(url).toContain('expl=goals');
  });

  it('lets a repeated relaxation notice be muted — for that state only', () => {
    open();
    fireEvent.change(screen.getByTestId('match-search-input'), {
      target: { value: 'умывалка Mamonde' },
    });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    const notice = screen.getByTestId('match-search-relaxed');
    expect(notice).toHaveTextContent('тип средства');
    fireEvent.click(screen.getByTestId('match-search-dismiss-relaxed'));
    expect(screen.queryByTestId('match-search-relaxed')).toBeNull();
    // То же состояние остаётся скрытым и после повторного запроса — иначе кнопка
    // ничего не делает. Что молчание не глобальное, проверяет noticeDismissals.test.
    fireEvent.click(screen.getByTestId('match-search-submit'));
    expect(screen.queryByTestId('match-search-relaxed')).toBeNull();
  });

  it('opens a shared link straight into its answer', () => {
    // «умывалка» + сохранённый режим сортировки — ссылка без единого нажатия
    // возвращает и ответ, и порядок, и разобранные чипы.
    open(vi.fn(), ['/match?q=%D1%83%D0%BC%D1%8B%D0%B2%D0%B0%D0%BB%D0%BA%D0%B0&sort=quality']);
    expect(screen.getByTestId('match-search-results')).toBeInTheDocument();
    expect(screen.getByTestId('match-search-chip-category')).toBeInTheDocument();
    expect(screen.getByTestId('match-search-input')).toHaveValue('умывалка');
    // Восстановленный из ссылки порядок обязан быть виден на триггере.
    expect(screen.getByTestId('match-search-open-sort')).toHaveAccessibleName(/По качеству/);
    fireEvent.click(screen.getByTestId('match-search-open-sort'));
    expect(screen.getByTestId('match-search-sort-quality')).toHaveAttribute('aria-pressed', 'true');
    // По качеству первым идёт карточка с наибольшим q.
    expect(screen.getAllByTestId(/^match-result-/)[0]).toHaveAttribute(
      'data-testid',
      'match-result-obf:3',
    );
  });

  it('writes the answer state into the link, and erases it on undo', () => {
    open();
    const probe = screen.getByTestId('params-probe');
    expect(probe.textContent).toBe('');
    fireEvent.change(screen.getByTestId('match-search-input'), { target: { value: 'умывалка' } });
    fireEvent.click(screen.getByTestId('match-search-submit'));
    expect(probe.textContent).toContain('q=');
    expect(probe.textContent).toContain('cat=cleanser');

    fireEvent.click(screen.getByTestId('match-search-open-filters'));
    fireEvent.click(screen.getByTestId('match-search-pill-goal:marks'));
    expect(probe.textContent).toContain('goal=marks');
    expect(probe.textContent).toContain('expl=goals');

    fireEvent.click(screen.getByTestId('match-search-chip-goal:marks'));
    expect(probe.textContent).not.toContain('goal=');

    fireEvent.click(screen.getByTestId('match-search-clear'));
    expect(probe.textContent).toBe('');
  });
});

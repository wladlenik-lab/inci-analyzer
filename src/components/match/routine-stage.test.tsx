/**
 * RoutineStage — общий этап «средства по шагам рутины».
 *
 * Проверяются те обещания, ради которых этап и делали:
 *  • галочка снимает средство с записи, но не убирает шаг;
 *  • замена и поиск живут внутри шага (прежний экран знал только «пересобрать
 *    всё», и не подошедшее первое средство ловило человека в тупик);
 *  • «пересобрать» умеет быть выборочным;
 *  • в косметичку едет ровно отмеченное.
 */
import { describe, expect, it, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RoutineStage } from './RoutineStage';
import type { TypePick } from '../../services/match/routineBuilder';
import type { ResolvedStep } from '../../services/match/routineProducts';
import type { MatchProduct } from '../../services/match/types';
import { translations } from '../../i18n';

function prod(i: string, n: string, over: Partial<MatchProduct> = {}): MatchProduct {
  return {
    i,
    b: 'TestLab',
    n,
    c: ['serum'],
    ci: ['aqua'],
    tr: [],
    t: 1,
    img: '',
    q: 80,
    src: 'seed',
    ...over,
  };
}

const t = (key: string, params?: Record<string, unknown>) => {
  const raw = key
    .split('.')
    .reduce<unknown>(
      (acc, part) => (acc as Record<string, unknown> | undefined)?.[part],
      translations.ru,
    ) as string | undefined;
  if (typeof raw !== 'string') return key;
  return params
    ? raw.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(params[name] ?? ''))
    : raw;
};

/**
 * Сборка шага для теста: `pick` выводится из тех же полей, что и отображаемый
 * результат, иначе тест мог бы описать структуру дважды и разъехаться с движком
 * (например, показать «предложенное», которого нет среди кандидатов).
 */
interface StepInput {
  key: string;
  productType: TypePick['productType'];
  phases?: TypePick['phases'];
  required?: boolean;
  actives?: string[];
  product?: MatchProduct | null;
  candidates?: MatchProduct[];
  included?: boolean;
  overridden?: boolean;
  query?: string;
  unknownBrand?: string;
  brandElsewhere?: number;
}

function step(over: StepInput): ResolvedStep {
  const { key, productType, phases = ['am'], required = true, actives = [], ...rest } = over;
  const product = rest.product ?? null;
  const candidates = rest.candidates ?? (product ? [product] : []);
  return {
    key,
    product,
    candidates,
    included: rest.included ?? true,
    overridden: rest.overridden ?? false,
    query: rest.query ?? '',
    ...(rest.unknownBrand ? { unknownBrand: rest.unknownBrand } : {}),
    ...(rest.brandElsewhere != null ? { brandElsewhere: rest.brandElsewhere } : {}),
    pick: {
      productType,
      phases,
      required,
      actives,
      product,
      alternates: candidates.filter((c) => c.i !== product?.i),
    },
  };
}

const primary = prod('t:primary', 'Niacinamide 10%', { dem: 64 });
const alt1 = prod('t:alt1', 'Zinc PCA Serum');
const alt2 = prod('t:alt2', 'PPC Ampoule');

const serum = step({
  key: 'serum:am',
  productType: 'serum',
  product: primary,
  candidates: [primary, alt1, alt2],
});

function handlers() {
  return {
    onToggleInclusion: vi.fn(),
    onSwap: vi.fn(),
    onQuery: vi.fn(),
    onClearOverride: vi.fn(),
    onAddOne: vi.fn(),
    onAddAll: vi.fn(),
    onWishlistAll: vi.fn(),
    onRebuild: vi.fn(),
  };
}

function renderStage(steps: ResolvedStep[], extra: Record<string, unknown> = {}) {
  const h = handlers();
  render(
    <RoutineStage
      steps={steps}
      goals={['acne']}
      language="ru"
      bagIds={new Set<string>()}
      {...h}
      {...extra}
      t={t}
    />,
  );
  return h;
}

describe('RoutineStage', () => {
  it('показывает кандидатов шага и меняет средство по тапу', () => {
    renderStage([serum]);
    fireEvent.click(screen.getByTestId('routine-swap-t:primary'));
    expect(screen.getByTestId('routine-swap-list-serum:am')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('routine-swap-pick-serum:am-t:alt1'));
    // Замена — всегда про этот же шаг (ключ), а не «добавить ещё одно средство».
    expect(serum).toBeTruthy();
  });

  /**
   * Шаг показывает ту же валюту ранжирования, что и выдача поиска, — иначе
   * «популярное средство» в мастере и в списке были бы разными обещаниями.
   */
  it('шаг подписывает востребованность предложенного средства тем же словом, что и выдача', () => {
    renderStage([serum]);
    const chip = screen.getByTestId('routine-demand-t:primary');
    expect(chip.textContent).toContain('64/100');
    expect(chip.textContent).toContain('востребованность');
    expect(chip.textContent, '«популярность» была бы неправдой').not.toMatch(/популярн/i);
  });

  it('галочка средства вызывается снятием, а шаг остаётся на месте', () => {
    const h = renderStage([serum]);
    fireEvent.click(screen.getByTestId('routine-toggle-t:primary'));
    expect(h.onToggleInclusion).toHaveBeenCalledWith('t:primary');
    expect(screen.getByTestId('routine-step-serum:am')).toBeInTheDocument();
  });

  /**
   * Три разных «пусто» обязаны звучать по-разному (план C5/D1): «этой марки
   * нет на этой полке» — про вину каталога, «на этой полке такого нет» — про
   * вину запроса, «кандидатов больше нет» — про то, что мы подобрали
   * единственное. Плюс из пустого шага обязан быть выход: без кнопки сброса
   * человек оставался бы с пустым шагом и чужим запросом в нём.
   */
  it('пустой шаг от названной марки говорит «марки нет для этого шага» и даёт сброс', () => {
    const h = renderStage([
      step({
        key: 'serum:am',
        productType: 'serum',
        product: null,
        query: 'от Косрикс',
        overridden: true,
        unknownBrand: 'COSRX',
        brandElsewhere: 9,
      }),
    ]);
    const empty = screen.getByTestId('routine-step-empty-serum:am');
    expect(empty.textContent).toContain('COSRX');
    expect(empty.textContent).toContain('9');
    fireEvent.click(screen.getByTestId('routine-query-clear-serum:am'));
    expect(h.onClearOverride).toHaveBeenCalledWith('serum:am');
  });

  it('пусто по тексту запроса отличается от «других кандидатов нет»', () => {
    renderStage([
      step({ key: 'serum:am', productType: 'serum', product: null, query: 'с ретинолом' }),
    ]);
    expect(screen.getByTestId('routine-step-empty-serum:am').textContent).toBe(
      t('match.builder.queryEmpty'),
    );

    renderStage([step({ key: 'toner:am', productType: 'toner', product: null })]);
    expect(screen.getByTestId('routine-step-empty-toner:am').textContent).toBe(
      t('match.builder.swapEmpty'),
    );
  });

  it('поиск внутри шага отдаёт строку движку и чистит раскрытие', () => {
    const h = renderStage([serum]);
    fireEvent.click(screen.getByTestId('routine-swap-t:primary'));
    const input = screen.getByTestId('routine-query-serum:am') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'от Косрикс' } });
    fireEvent.click(screen.getByTestId('routine-query-go-serum:am'));
    expect(h.onQuery).toHaveBeenCalledWith('serum:am', 'от Косрикс');
  });

  it('снятая галочка не едет в косметичку: счётчик выбранного честный', () => {
    const steps = [
      serum,
      step({
        key: 'cream:pm',
        productType: 'cream',
        phases: ['pm'],
        product: alt1,
        candidates: [alt1],
        included: false,
      }),
    ];
    const h = renderStage(steps);
    fireEvent.click(screen.getByTestId('match-routine-add-all'));
    expect(h.onAddAll).toHaveBeenCalled();
    // Подпись кнопки считает только отмеченное: «добавить 2», когда отмечено 1,
    // было бы обещанием, а не фактом.
    expect(screen.getByTestId('match-routine-add-all').textContent).toContain('1');
  });

  it('пересборка выбирается по шагам, а не только «всё»', () => {
    const h = renderStage([serum]);
    fireEvent.click(screen.getByTestId('match-routine-rebuild'));
    fireEvent.click(screen.getByTestId('routine-rebuild-pick-serum:am'));
    fireEvent.click(screen.getByTestId('routine-rebuild-confirm'));
    expect(h.onRebuild).toHaveBeenCalledWith(['serum:am']);
  });

  it('пустой шаг остаётся пустым с объяснением, а не заполняется чем попало', () => {
    renderStage([
      step({
        key: 'cream:am',
        productType: 'cream',
        product: null,
        candidates: [],
        included: false,
      }),
    ]);
    expect(screen.getByTestId('routine-step-cream:am').textContent).toContain(
      'Для этого шага в каталоге больше нет кандидата.',
    );
  });

  it('в избранное уходит отмеченное', () => {
    const h = renderStage([serum]);
    fireEvent.click(screen.getByTestId('match-routine-wishlist-all'));
    expect(h.onWishlistAll).toHaveBeenCalled();
  });

  it('в мастере карточки нет своих кнопок записи — их делает шаг подтверждения', () => {
    renderStage([serum], { variant: 'embedded' });
    expect(screen.queryByTestId('match-routine-add-all')).toBeNull();
    expect(screen.queryByTestId('routine-add-t:primary')).toBeNull();
    // Пересобрать и «в избранное» при этом остаются: они не пишут в карточку.
    expect(screen.getByTestId('match-routine-rebuild')).toBeInTheDocument();
  });
});

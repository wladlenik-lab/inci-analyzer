/**
 * routineProducts.test.ts — движок подбора средств для рутины.
 *
 * Почему этот файл появился только сейчас: `routineProducts` — единственный
 * слой, где сходятся выдача «Мэтча» и мастер карточки, и до сих пор его
 * проверяли только через компоненты (`routine-stage`, `routine-wizard`).
 * Так выглядит план, и именно так он мог разойтись с реальностью: список
 * целей, порядок шагов и смысл «пересобрать» решаются здесь, а не в UI.
 *
 * Что здесь принципиально и поэтому закреплено тестом:
 *  • порядок ответа — лестница ухода, а не порядок закрытия шагов;
 *  • галочка, замена и запрос шага меняют ТОЛЬКО этот шаг;
 *  • шаг переопределяется полкой шага, а не словами человека («сыворотка»
 *    внутри шага «умывалка» не превращает умывалку в сыворотку);
 *  • названной, но отсутствующей марки нет — это отдельный честный ответ;
 *  • солнцезащитное средство не закрывает шаг «крем» (порядок рутины важнее
 *    совпадения по названию);
 *  • пересборка не имеет права молча выбросить то, что человек выбрал руками.
 */
import { describe, expect, it } from 'vitest';
import type { CosmeticGoal } from '../../types';
import { buildIndexes, type MatchDb } from './productDb';
import type { MatchProduct, MatchProfileContext } from './types';
import {
  applySwap,
  buildRoutineDraft,
  clearStepOverride,
  emptySelection,
  primeStepCache,
  rebuildStep,
  rebuildSteps,
  resolveSteps,
  setStepQuery,
  stepKeyOf,
  stepReasons,
  stepShelf,
  toggleExcluded,
} from './routineProducts';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

const OPTS = { includeOptional: true } as const;

function card(
  i: string,
  b: string,
  n: string,
  c: string[],
  ci: string[],
  over: Partial<MatchProduct> = {},
): MatchProduct {
  return {
    i,
    b,
    n,
    c: c as MatchProduct['c'],
    ci,
    cf: [],
    tr: [],
    t: 1,
    img: '',
    q: 82,
    dem: 60,
    pop: 60,
    src: 'obf',
    ...over,
  } as MatchProduct;
}

/**
 * Мини-каталог: на каждой полке есть чем закрыть шаг, плюс ровно те ловушки,
 * на которых движок падал: санскрин на полке кремов, вторая марка для запроса
 * «от …», и отсутствующая марка, о которой нельзя промолчать.
 */
function db(): MatchDb {
  const products: MatchProduct[] = [
    card('x:clean-a', 'LabA', 'Gentle Cleanser', ['cleanser'], ['aqua', 'glycerin', 'panthenol']),
    card('x:clean-b', 'LabB', 'Cica Wash', ['cleanser'], ['aqua', 'panthenol'], { q: 70 }),
    card('x:toner-a', 'LabA', 'Hydra Toner', ['toner'], ['aqua', 'panthenol', 'glycerin']),
    card(
      'x:serum-a',
      'LabA',
      'Hydra Serum',
      ['serum'],
      ['aqua', 'glycerin', 'hyaluronic acid', 'panthenol'],
    ),
    card('x:serum-b', 'LabB', 'Niacinamide Serum', ['serum'], ['aqua', 'niacinamide']),
    card('x:cream-a', 'LabA', 'Barrier Cream', ['cream'], ['aqua', 'ceramide np', 'glycerin']),
    card('x:cream-b', 'LabC', 'Daily Cream SPF 50', ['cream'], ['aqua', 'glycerin'], {
      spf: 50,
      c: ['cream', 'spf'] as MatchProduct['c'],
    }),
    card('x:spf-a', 'LabD', 'Sun Fluid', ['spf'], ['aqua', 'ethylhexyl triazone'], { spf: 50 }),
    card('x:mask-a', 'LabA', 'Weekly Mask', ['mask'], ['aqua', 'glycerin']),
  ];
  return buildIndexes(products);
}

const GOALS: CosmeticGoal[] = ['hydration'];

const keyOf = (build: ReturnType<typeof buildRoutineDraft>, type: string): string => {
  const pick = build.picks.find((p) => p.productType === type)!;
  return stepKeyOf(pick);
};

describe('routineProducts — черновик и порядок шагов', () => {
  it('собирает пик на шаг и держит пять альтернатив (замена рядом, а не «пересобрать всё»)', () => {
    const build = buildRoutineDraft(db(), GOALS, profile, OPTS);
    expect(build.picks.length).toBeGreaterThan(2);
    expect(build.picks.every((p) => p.alternates.length <= 5)).toBe(true);
    const cleanser = build.picks.find((p) => p.productType === 'cleanser')!;
    expect(cleanser.product?.i).toBe('x:clean-a');
  });

  it('шаги читаются как лестница ухода: умывалка → … → крем → SPF', () => {
    const build = buildRoutineDraft(db(), GOALS, profile, OPTS);
    const order = resolveSteps(build, emptySelection(), db(), GOALS, profile, OPTS).map(
      (s) => s.pick.productType,
    );
    expect(order.indexOf('cleanser')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('cleanser')).toBeLessThan(order.indexOf('cream'));
    expect(order.indexOf('cream')).toBeLessThan(order.indexOf('spf'));
  });

  it('санскрин не закрывает шаг «крем», даже сидя на полке кремов', () => {
    const build = buildRoutineDraft(db(), GOALS, profile, OPTS);
    const cream = resolveSteps(build, emptySelection(), db(), GOALS, profile, OPTS).find(
      (s) => s.pick.productType === 'cream',
    );
    expect(cream?.product?.i, '64 солнцезащитные карточки на полке cream — тот баг').not.toBe(
      'x:cream-b',
    );
    expect(cream?.product?.i).toBe('x:cream-a');
  });
});

describe('routineProducts — выбор человека', () => {
  it('галочка снимает средство с записи, не трогая подбор и не убирая шаг', () => {
    const d = db();
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const first = resolveSteps(build, emptySelection(), d, GOALS, profile, OPTS)[0];
    const productId = first.product!.i;

    const sel = toggleExcluded(emptySelection(), productId);
    const after = resolveSteps(build, sel, d, GOALS, profile, OPTS);
    const same = after.find((s) => s.key === first.key)!;
    expect(same.product!.i).toBe(productId);
    expect(same.included).toBe(false);
    expect(after).toHaveLength(
      resolveSteps(build, emptySelection(), d, GOALS, profile, OPTS).length,
    );
    // Повторное нажатие возвращает состояние: снятие галочки обратимо.
    expect(
      resolveSteps(build, toggleExcluded(sel, productId), d, GOALS, profile, OPTS).find(
        (s) => s.key === first.key,
      )!.included,
    ).toBe(true);
  });

  it('замена берётся из кандидатов этого шага и помечает шаг переопределённым', () => {
    const d = db();
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const stepWithAlt = build.picks.find((p) => p.alternates.length > 0)!;
    expect(stepWithAlt, 'альтернативы обязаны быть хотя бы на одном шаге').toBeTruthy();
    const key = stepKeyOf(stepWithAlt);
    const alt = stepWithAlt.alternates[0]!;

    const sel = applySwap(emptySelection(), key, alt.i);
    const step = resolveSteps(build, sel, d, GOALS, profile, OPTS).find((s) => s.key === key)!;
    expect(step.product!.i).toBe(alt.i);
    expect(step.overridden).toBe(true);
    expect(step.included).toBe(true);
    // Та же замена вторично = отмена (кнопка «выбрать другое» работает в обе стороны).
    const undone = resolveSteps(build, applySwap(sel, key, alt.i), d, GOALS, profile, OPTS).find(
      (s) => s.key === key,
    )!;
    expect(undone.overridden).toBe(false);
  });

  it('просьба внутри шага не перемещает человека на другую полку', () => {
    const d = db();
    const pick = buildRoutineDraft(d, GOALS, profile, OPTS).picks.find(
      (p) => p.productType === 'cleanser',
    )!;
    // «Сыворотка от LabB» в шаге умывания: полка шага сильнее слова о другой полке.
    const rebuilt = rebuildStep(d, pick, GOALS, profile, OPTS, 'сыворотка от LabB');
    expect(rebuilt.products.length).toBeGreaterThan(0);
    expect(rebuilt.products.every((p) => p.c.includes('cleanser'))).toBe(true);
    expect(rebuilt.products.every((p) => p.b === 'LabB')).toBe(true);
  });

  it('названная марка без средства этого шага получает отдельный честный ответ', () => {
    const d = db();
    const pick = buildRoutineDraft(d, GOALS, profile, OPTS).picks.find(
      (p) => p.productType === 'cleanser',
    )!;
    const rebuilt = rebuildStep(d, pick, GOALS, profile, OPTS, 'от LabD');
    // Марка НЕ снимается молча ради «хотя бы чего-нибудь»: иначе список
    // отвечал бы чужими марками на прямую просьбу о конкретной.
    expect(rebuilt.products).toHaveLength(0);
    expect(rebuilt.unknownBrand).toBe('LabD');
    // «у марки нет средств» и «у марки нет СРЕДСТВ ЭТОГО ШАГА» — разные фразы.
    expect(rebuilt.brandElsewhere).toBe(1);

    // И то же самое доходит до шага, который видит UI.
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const key = stepKeyOf(pick);
    const step = resolveSteps(
      build,
      setStepQuery(emptySelection(), key, 'от LabD'),
      d,
      GOALS,
      profile,
      OPTS,
    ).find((s) => s.key === key)!;
    expect(step.product).toBeNull();
    expect(step.unknownBrand).toBe('LabD');
    expect(step.brandElsewhere).toBe(1);
    expect(step.overridden).toBe(true);
  });

  it('шаг с запросом помечен переопределённым, а «вернуть предложенное» снимает всё', () => {
    const d = db();
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const serumKey = keyOf(build, 'serum');
    const sel = setStepQuery(emptySelection(), serumKey, 'от LabB');
    let step = resolveSteps(build, sel, d, GOALS, profile, OPTS).find((s) => s.key === serumKey)!;
    expect(step.overridden).toBe(true);
    expect(step.query).toBe('от LabB');

    step = resolveSteps(build, clearStepOverride(sel, serumKey), d, GOALS, profile, OPTS).find(
      (s) => s.key === serumKey,
    )!;
    expect(step.overridden).toBe(false);
    expect(step.query).toBe('');
  });
});

describe('routineProducts — пересборка', () => {
  it('«пересобрать всё» даёт новый черновик и чистый выбор', () => {
    const d = db();
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const keys = build.picks.map(stepKeyOf);
    const sel = toggleExcluded(emptySelection(), build.picks[0].product!.i);
    const next = rebuildSteps(d, GOALS, profile, OPTS, build, sel, keys);
    expect(next.selection).toEqual(emptySelection());
    expect(next.build.picks).not.toBe(build.picks);
    // Новый черновик обязан начать с чистого кэша, а не показать прошлый запрос.
    expect(
      resolveSteps(next.build, next.selection, d, GOALS, profile, OPTS).every((s) => !s.overridden),
    ).toBe(true);
  });

  it('выборочная пересборка не трогает остальные шаги и не теряет ручные правки', () => {
    const d = db();
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const serumKey = keyOf(build, 'serum');
    const creamKey = keyOf(build, 'cream');
    const sel = setStepQuery(emptySelection(), creamKey, 'от LabA');
    const next = rebuildSteps(d, GOALS, profile, OPTS, build, sel, [serumKey]);

    expect(next.selection.queries[creamKey]).toBe('от LabA');
    expect(next.selection.queries[serumKey]).toBeUndefined();
    const steps = resolveSteps(next.build, next.selection, d, GOALS, profile, OPTS);
    const rebuiltSerum = steps.find((s) => s.key === serumKey)!;
    expect(rebuiltSerum.overridden).toBe(false);
    // Полка шага осталась той же: пересборка не меняет состав рутины.
    expect(rebuiltSerum.pick.productType).toBe('serum');
    expect(steps.find((s) => s.key === creamKey)!.query).toBe('от LabA');
  });

  it('снятая галочка с исчезнувшей карточки не переезжает на другую', () => {
    const d = db();
    const build = buildRoutineDraft(d, GOALS, profile, OPTS);
    const serumKey = keyOf(build, 'serum');
    // Отмечаем на снятие то, чего в пересобранном шаге уже нет.
    const sel = toggleExcluded(emptySelection(), 'x:serum-b');
    const next = rebuildSteps(d, GOALS, profile, OPTS, build, sel, [serumKey]);
    const alive = new Set(
      next.build.picks.flatMap(
        (p) => [p.product?.i, ...p.alternates.map((a) => a.i)].filter(Boolean) as string[],
      ),
    );
    for (const id of next.selection.excluded) {
      expect(alive.has(id), `исключённый ${id} больше не существует — снятие повисло`).toBe(true);
    }
  });
});

describe('routineProducts — объяснение выбора', () => {
  it('«почему это» называет только реальные совпадения, а не выдуманную причину', () => {
    const d = db();
    const build = buildRoutineDraft(d, ['acne', 'pore_minimizing'], profile, OPTS);
    const steps = resolveSteps(
      build,
      emptySelection(),
      d,
      ['acne', 'pore_minimizing'],
      profile,
      OPTS,
    );
    const withProduct = steps.filter((s) => s.product);
    expect(withProduct.length).toBeGreaterThan(0);
    for (const s of withProduct) {
      const reasons = stepReasons(s);
      for (const active of reasons.actives) {
        expect(s.product!.ci.some((n) => n.includes(active))).toBe(true);
      }
    }
  });

  it('полка шага известна наружу — «похожие» и рутина маппятся одинаково', () => {
    expect(stepShelf('cleanser')).toBe('cleanser');
    expect(stepShelf('retinol')).toBe('serum');
    expect(stepShelf('other')).toBeNull();
  });

  it('кэш шага живёт на черновик, а не на модуль (два черновика не делят запросы)', () => {
    const d = db();
    const first = buildRoutineDraft(d, GOALS, profile, OPTS);
    const serumKey = keyOf(first, 'serum');
    primeStepCache(first);
    const sel = setStepQuery(emptySelection(), serumKey, 'от LabB');
    resolveSteps(first, sel, d, GOALS, profile, OPTS);

    const second = buildRoutineDraft(d, GOALS, profile, OPTS);
    expect(
      resolveSteps(second, emptySelection(), d, GOALS, profile, OPTS).find(
        (s) => s.key === serumKey,
      )!.product!.i,
    ).toBe(first.picks.find((p) => stepKeyOf(p) === serumKey)!.product!.i);
  });
});

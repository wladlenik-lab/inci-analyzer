/**
 * refineQuery.test.ts — уточнения нажатием после строки поиска.
 *
 * Главный инвариант здесь не «пилюли нарисовались», а обещание на пилюле:
 * число, которое мы показывают у варианта, обязано равняться тому, что реально
 * останется в выдаче после нажатия. Расхождение = «фильтр соврал».
 */
import { describe, expect, it } from 'vitest';
import { translations } from '../../../i18n';
import {
  applyRefinement,
  goalCandidates,
  goalLabelKey,
  mergeTypedQuery,
  refineOptions,
  refineGroupLabelKey,
  refineOptionLabelKey,
  sortSearchResults,
  REFINE_PRICE_CLASSES,
  REFINE_CATEGORIES,
  REFINE_TRAITS,
  type RefineGroup,
} from './refineQuery';
import { ORIGIN_EXACT, ORIGIN_STEMS } from './lexicon';
import { FACE_GOALS, HAIR_GOALS } from '../faceTypes';
import { parseMatchQuery } from './parseMatchQuery';
import { recommendable, searchProducts } from './searchProducts';
import { faceFixture } from '../../../test/matchFixtures';
import type { MatchProduct, MatchProfileContext } from '../types';
import type { GoalResult } from '../goalEngine';
import type { ExplicitFacet } from './parseMatchQuery';

const profile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
};

const make = (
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
  ci: ['aqua', 'glycerin'],
  tr: ['no-fragrance'],
  t: 1,
  img: '',
  q: 80,
  pop: 50,
  src: 'obf',
  ...extra,
});

const products: MatchProduct[] = [
  make('obf:1', 'COSRX', 'Low PH Gel Cleanser', ['cleanser']),
  make('obf:2', 'Bioderma', 'Soothing Cleanser', ['cleanser'], {
    tr: ['no-fragrance', 'no-alcohol'],
  }),
  make('obf:3', 'Beauty of Joseon', 'Glow Serum', ['serum'], { cf: ['pigmentation', 'dull'] }),
  make('obf:4', 'Mediheal', 'Retinol Barrier Serum', ['serum'], { cf: ['wrinkles', 'aging'] }),
  make('obf:5', 'CeraVe', 'Moisturising Cream', ['cream'], { cf: ['dry', 'barrier'] }),
  make('obf:6', 'Nivea', 'Sun Protect SPF50', ['spf'], { cf: ['sun'] }),
  faceFixture({ i: 'curated:toner', b: 'Anua', n: 'Heartleaf Toner', c: ['toner'] }),
];

const facetsFor = (query: string) => parseMatchQuery(query, products);
const groupsOf = (query: string): RefineGroup[] =>
  refineOptions(recommendable(products, profile, false).eligible, facetsFor(query));
const group = (groups: RefineGroup[], kind: string) => groups.find((g) => g.kind === kind);

const resultsFor = (facets: ReturnType<typeof facetsFor>) =>
  searchProducts(products, facets, profile).results;

describe('refineOptions', () => {
  it('promises exactly what the result list will contain', () => {
    const facets = facetsFor('сыворотка');
    const groups = groupsOf('сыворотка');
    const goals = group(groups, 'goal');
    expect(goals).toBeDefined();
    for (const option of goals!.options) {
      const applied = applyRefinement(facets, option);
      // Пилюля добавляет цель — число на ней = длина выдачи после применения.
      expect(resultsFor(applied).length).toBe(Math.min(option.count, 30));
    }
  });

  it('tapping a goal filters to products that confirm it', () => {
    const facets = facetsFor('сыворотка');
    const lines = group(groupsOf('сыворотка'), 'goal')!.options.find((o) => o.value === 'lines')!;
    expect(lines.count).toBe(1);
    const results = resultsFor(applyRefinement(facets, lines));
    expect(results.map((r) => r.product.i)).toEqual(['obf:4']);
  });

  it('hides variants that would empty the answer', () => {
    const groups = groupsOf('умывалка COSRX');
    // У названного бренда есть только умывалка — остальные типы пустые, их не показываем.
    const categories = group(groups, 'category')!;
    expect(categories.options.map((o) => o.value)).toEqual(['cleanser']);
    expect(group(groups, 'goal')).toBeUndefined();
  });

  it('offers only countries that actually narrow the answer, once per distinct set', () => {
    const groups = groupsOf('умывалка');
    const origins = group(groups, 'origin')!;
    const values = origins.options.map((o) => o.value);
    expect(values).toContain('korean');
    expect(values).toContain('french');
    // 'asian' оставляет ровно тот же набор, что 'korean' — лишняя пилюля не нужна.
    expect(values).not.toContain('asian');
  });

  it('offers a sibling of an active facet as a swap, not as silence', () => {
    // «корейская умывалка» → одна карточка; заменить страну на французскую —
    // не сужение (ответ не меньше), но другой ответ, и он должен быть доступен.
    const facets = { ...facetsFor('умывалка'), origin: 'korean', explicit: ['origin' as const] };
    const origins = group(
      refineOptions(recommendable(products, profile, false).eligible, facets),
      'origin',
    )!;
    const french = origins.options.find((o) => o.value === 'french')!;
    expect(french.mode).toBe('swap');
    expect(french.count).toBeGreaterThan(0);
    expect(origins.options.find((o) => o.value === 'korean')!.mode).toBe('on');
  });

  it('on an empty answer, offers the nearby shelves that do have stock', () => {
    // Крем + жёсткая цель «от солнца» в этой фикстуре пусты: выход обязан быть.
    const facets = { ...facetsFor('крем'), goals: ['sun' as const], explicit: ['goals' as const] };
    const groups = refineOptions(recommendable(products, profile, false).eligible, facets);
    const goals = group(groups, 'goal')!;
    const recovery = goals.options.filter((o) => o.mode === 'recover');
    expect(recovery.length).toBeGreaterThan(0);
    expect(recovery.every((o) => o.count > 0)).toBe(true);
    // …и предлагаемое действительно выводит из пустоты.
    const pick = recovery[0];
    expect(searchProducts(products, applyRefinement(facets, pick), profile).results.length).toBe(
      pick.count,
    );
  });

  it('marks already-chosen facets as active so a tap can undo them', () => {
    const groups = groupsOf('крем Anua');
    const categories = group(groups, 'category')!;
    const cream = categories.options.find((o) => o.value === 'cream')!;
    expect(cream.active).toBe(true);
    const undone = applyRefinement(facetsFor('крем Anua'), cream);
    expect(undone.category).toBeUndefined();
  });
});

describe('applyRefinement', () => {
  it('records explicit facets so the relaxation ladder leaves them alone', () => {
    const base = facetsFor('умывалка');
    const trait = group(groupsOf('умывалка'), 'trait')!.options.find(
      (o) => o.value === 'no-alcohol',
    )!;
    const next = applyRefinement(base, { ...trait, active: false });
    expect(next.traits).toContain('no-alcohol');
    expect(next.explicit).toContain('traits');
  });

  it('an explicit filter that matches nothing stays empty and says nothing was relaxed', () => {
    // Нажатые пилюли (тип + цель) — требование: « крем » и « от солнца » вместе
    // в фикстуре не даёт ничего, и молча снимать их нельзя.
    const facets = {
      ...facetsFor('крем'),
      goals: ['sun' as const],
      explicit: ['goals' as const, 'category' as const],
    };
    const outcome = searchProducts(products, facets, profile);
    expect(outcome.results).toHaveLength(0);
    expect(outcome.relaxed).toEqual([]);
  });

  it('a goal read from text ranks but never excludes, so nothing is relaxed', () => {
    const facets = { ...facetsFor('крем'), goals: ['sun' as const] };
    const outcome = searchProducts(products, facets, profile);
    // Цель из строки — пожелание: кремы остаются, пустоты нет, снимать нечего.
    expect(outcome.relaxed).toEqual([]);
    expect(outcome.results.map((r) => r.product.i)).toEqual(['obf:5']);
    // То же самое нажатой пилюлей становится фильтром — см. предыдущий тест.
  });
});

describe('sortSearchResults', () => {
  const goal = (product: MatchProduct, score: number): GoalResult => ({
    product,
    score,
    percent: 100,
    matchedMarkers: 1,
    totalSignals: 1,
    matched: [],
    matchedTraits: [],
    matchedConcerns: [],
  });

  it('keeps relevance untouched and reorders by quality/demand deterministically', () => {
    const cheap = make('obf:a', 'A', 'A', ['cream'], { q: 60, pop: 90 });
    const good = make('obf:b', 'B', 'B', ['cream'], { q: 95, pop: 10 });
    const list = [goal(cheap, 50), goal(good, 40)];
    expect(sortSearchResults(list, 'relevance')).toBe(list);
    expect(sortSearchResults(list, 'quality').map((r) => r.product.i)).toEqual(['obf:b', 'obf:a']);
    expect(sortSearchResults(list, 'demand').map((r) => r.product.i)).toEqual(['obf:a', 'obf:b']);
  });

  it('demand считает по новому `dem`, а не по прежней синтетике `pop`', () => {
    // Именно это и ломало «популярность»: при равном `pop` порядок решал id
    // карточки, и человек получал один и тот же список на любом запросе.
    const withDem = make('obf:a', 'A', 'A', ['cream'], { pop: 90, dem: 10 });
    const other = make('obf:b', 'B', 'B', ['cream'], { pop: 40, dem: 80 });
    expect(
      sortSearchResults([goal(withDem, 5), goal(other, 1)], 'demand').map((r) => r.product.i),
    ).toEqual(['obf:b', 'obf:a']);
  });

  it('порядок по классу цены читается в обе стороны и детерминирован', () => {
    const budget = make('obf:a', 'A', 'Budget', ['cream'], { t: 0 });
    const luxury = make('obf:b', 'B', 'Luxury', ['cream'], { t: 3 });
    const mid = make('obf:c', 'C', 'Mid', ['cream'], { t: 1 });
    const list = [goal(luxury, 30), goal(mid, 20), goal(budget, 10)];
    expect(sortSearchResults(list, 'price-asc').map((r) => r.product.i)).toEqual([
      'obf:a',
      'obf:c',
      'obf:b',
    ]);
    expect(sortSearchResults(list, 'price-desc').map((r) => r.product.i)).toEqual([
      'obf:b',
      'obf:c',
      'obf:a',
    ]);
  });

  it('новинки и марки: карточка без даты не бывает «новее»', () => {
    const dated = make('obf:a', 'A', 'Fresh', ['cream'], { firstSeen: '2026-10-01' });
    const undated = make('obf:b', 'B', 'Old stock', ['cream']);
    expect(
      sortSearchResults([goal(undated, 9), goal(dated, 1)], 'newest').map((r) => r.product.i),
    ).toEqual(['obf:a', 'obf:b']);
    // Марка А–Я: детерминированный порядок по имени бренда, затем по названию.
    const b = make('obf:c', 'Beta', 'x', ['cream']);
    const a = make('obf:d', 'Alpha', 'y', ['cream']);
    expect(sortSearchResults([goal(b, 9), goal(a, 1)], 'brand').map((r) => r.product.i)).toEqual([
      'obf:d',
      'obf:c',
    ]);
  });
});

describe('refinement labels', () => {
  const resolve = (locale: 'ru' | 'en', key: string): unknown =>
    key.split('.').reduce<unknown>((acc, part) => {
      if (acc == null || typeof acc !== 'object') return undefined;
      return (acc as Record<string, unknown>)[part];
    }, translations[locale]);

  it('every key the engine can emit exists in ru and en', () => {
    // t() возвращает сам ключ без перевода, а динамические ключи не видит
    // i18n-key-coverage — поэтому проверяем их здесь, по всем словарям движка.
    const keys = new Set<string>();
    for (const kind of ['goal', 'category', 'origin', 'trait', 'priceClass'] as const)
      keys.add(refineGroupLabelKey(kind));
    for (const goal of FACE_GOALS) keys.add(refineOptionLabelKey('goal', goal));
    // Волосные цели подписываются из другого словаря (match.goals.<id>.title) —
    // их тоже проверяем, иначе пилюля «Против перхоти» показала бы сырой ключ.
    for (const goal of HAIR_GOALS) keys.add(refineOptionLabelKey('goal', goal));
    for (const cat of REFINE_CATEGORIES) keys.add(refineOptionLabelKey('category', cat));
    for (const trait of REFINE_TRAITS) keys.add(refineOptionLabelKey('trait', trait));
    for (const [, region] of [...ORIGIN_STEMS, ...ORIGIN_EXACT])
      keys.add(refineOptionLabelKey('origin', region));
    for (const cls of REFINE_PRICE_CLASSES)
      keys.add(refineOptionLabelKey('priceClass', String(cls)));
    // Глазная зона — свой вариант, и он тоже обязан быть подписан на двух языках.
    keys.add(refineGroupLabelKey('eye'));
    keys.add(refineOptionLabelKey('eye', '1'));

    const missing = [...keys].filter(
      (key) => typeof resolve('ru', key) !== 'string' || typeof resolve('en', key) !== 'string',
    );
    expect(missing).toEqual([]);
  });

  it('the options actually rendered carry resolvable labels and a count', () => {
    const facets = facetsFor('сыворотка');
    const groups = refineOptions(recommendable(products, profile, false).eligible, facets);
    expect(groups.length).toBeGreaterThan(1);
    for (const group of groups) {
      for (const key of [group.labelKey, ...group.options.map((o) => o.labelKey)]) {
        expect(typeof resolve('ru', key), key).toBe('string');
        expect(typeof resolve('en', key), key).toBe('string');
      }
      for (const option of group.options) expect(option.count).toBeGreaterThan(0);
    }
  });
});

describe('цели в уточнениях — того же органа, что и запрос', () => {
  it('волосный запрос предлагает волосные цели, остальные — лицевые', () => {
    expect(goalCandidates(facetsFor('шампунь от перхоти'))).toEqual([...HAIR_GOALS]);
    expect(goalCandidates(facetsFor('крем для лица'))).toEqual([...FACE_GOALS]);
  });

  it('уже названная волосная цель удерживает контекст, даже если категорию сняли', () => {
    const facets = facetsFor('шампунь от перхоти');
    const relaxed = { ...facets, category: undefined, hairSub: undefined };
    expect(goalCandidates(relaxed)).toEqual([...HAIR_GOALS]);
  });

  it('подпись волосной цели берётся из словаря анкеты, а не из чипов лица', () => {
    expect(goalLabelKey('hair-dandruff')).toBe('match.goals.hair-dandruff.title');
    expect(goalLabelKey('lines')).toBe('match.quick.goals.lines');
  });
});

describe('пилюя «зона вокруг глаз»', () => {
  it('предлагается только когда реально меняет выдачу, и по ней видно число', () => {
    const pool: MatchProduct[] = [
      make('obf:face-cream', 'CeraVe', 'Moisturising Cream', ['cream']),
      make('obf:eye-cream', 'Facetheory', 'Peptide Firming Eye Cream', ['cream'], { eye: 1 }),
    ];
    const groups = refineOptions(pool, parseMatchQuery('крем', pool));
    const eye = groups.find((g) => g.kind === 'eye');
    expect(eye).toBeTruthy();
    expect(eye!.options[0].count).toBe(1);
    expect(eye!.options[0].labelKey).toBe('match.filters.eye');

    // Нажатие оставляет только глазные карточки.
    const pressed = applyRefinement(parseMatchQuery('крем', pool), eye!.options[0]);
    expect(pressed.eyeOnly).toBe(true);
    expect(pressed.explicit).toContain('eyeOnly');
    expect(searchProducts(pool, pressed, profile).results.map((r) => r.product.i)).toEqual([
      'obf:eye-cream',
    ]);
  });
});

/**
 * Шаг подбора (тип + бюджет) и строка уточнения ведут в один и тот же движок.
 * Текст обязан ДОПОВНЯТЬ выбор, а не стереть его: «с ниацинамидом» внутри
 * подборки кремов не должно показывать шампунь дороже лимита.
 */
describe('mergeTypedQuery — фраза уточняет выбор, а не отменяет его', () => {
  /** Состояние «как после шага подбора»: фасет прочитан из текста и помечен
   *  выбранным руками (тогда лестница ослабления его не трогает). */
  const chosen = (query: string, explicit: ExplicitFacet[]) => ({
    ...facetsFor(query),
    explicit,
  });

  it('наследует тип и класс цены, если текст о них молчит', () => {
    const merged = mergeTypedQuery(
      facetsFor('с ниацинамидом'),
      chosen('крем до 3000 рублей', ['category', 'priceClass']),
    );
    expect(merged.category).toBe('cream');
    expect(merged.priceClass).toBe(1);
    expect(merged.statedBudget).toBe(3000);
    expect(merged.explicit).toEqual(['category', 'priceClass']);
    // Текст при этом остаётся тем, что человек набрал.
    expect(merged.raw).toBe('с ниацинамидом');
  });

  it('названный в тексте тип важнее выбранного руками', () => {
    const merged = mergeTypedQuery(facetsFor('шампунь от перхоти'), chosen('крем', ['category']));
    expect(merged.category).toBe('hair');
    expect(merged.explicit).not.toContain('category');
  });

  it('названный в тексте класс цены вытесняет выбранный руками', () => {
    const merged = mergeTypedQuery(
      facetsFor('умывалка до 900 рублей'),
      chosen('крем до 3000 рублей', ['category', 'priceClass']),
    );
    // 900 ₽ — класс 0, и он строже выбранного ранее класса 1: текст сказал,
    // чего человек хочет сейчас, а прежний выбор должен уступить, а не сложиться.
    expect(merged.priceClass).toBe(0);
    expect(merged.explicit).not.toContain('priceClass');
  });

  it('без прежнего состояния текст и есть состояние', () => {
    const next = facetsFor('корейская умывалка');
    expect(mergeTypedQuery(next, null)).toBe(next);
  });

  it('выбранная цель не теряется, если текст о ней молчит', () => {
    const merged = mergeTypedQuery(facetsFor('с ниацинамидом'), {
      ...facetsFor('крем'),
      goals: ['lines'],
      explicit: ['category', 'goals'],
    });
    expect(merged.goals).toEqual(['lines']);
    expect(merged.explicit).toEqual(['category', 'goals']);
  });

  it('снятый чип остаётся снятым: наследуем только живые фасеты', () => {
    const cleared = {
      ...facetsFor('крем'),
      category: undefined,
      priceClass: undefined,
      statedBudget: undefined,
      explicit: [],
    };
    const merged = mergeTypedQuery(facetsFor('увлажняющее'), cleared);
    expect(merged.category).toBeUndefined();
    expect(merged.priceClass).toBeUndefined();
  });
});

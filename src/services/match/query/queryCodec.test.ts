/**
 * queryCodec.test.ts — ссылка как полное состояние поиска.
 *
 * Проверяем два обещания: (1) round-trip — перезагрузка возвращает ровно тот же
 * экран, включая снятые чипы; (2) ссылка, набранная рукой, не может протащить в
 * выдачу ничего, чего движок не знает (неизвестный класс/цель/бренд отбрасывается,
 * остальной запрос живёт).
 */
import { describe, expect, it } from 'vitest';
import { decodeSearchState, encodeSearchState, SEARCH_PARAM_KEYS, SORT_MODES } from './queryCodec';
import { parseMatchQuery, type MatchQueryFacets } from './parseMatchQuery';
import type { MatchProduct } from '../types';

const products: MatchProduct[] = [
  {
    i: 'obf:1',
    b: 'Beauty of Joseon',
    n: 'Glow Serum',
    c: ['serum'],
    ci: ['aqua', 'niacinamide'],
    tr: ['no-fragrance'],
    t: 1,
    img: '',
    q: 80,
    src: 'obf',
  },
];

const resolve = (compact: string) =>
  compact === 'beautyofjoseon' ? 'Beauty of Joseon' : undefined;

const facets = (raw: string) => parseMatchQuery(raw, products);

describe('queryCodec round-trip', () => {
  it('restores every facet a sentence produced, plus the tapped state', () => {
    const original = {
      ...facets('корейская антиэйдж-сыворотка с ниацинамидом до 2000 рублей без отдушки'),
      explicit: ['origin' as const, 'traits' as const],
    };
    const params = new URLSearchParams(encodeSearchState(original, 'price-desc'));
    const back = decodeSearchState(params, resolve);
    expect(back?.sort).toBe('price-desc');
    expect(back?.facets.category).toBe(original.category);
    expect(back?.facets.origin).toBe('korean');
    expect(back?.facets.goals).toEqual(original.goals);
    expect(back?.facets.traits).toEqual(original.traits);
    expect(back?.facets.ingredients).toEqual(original.ingredients);
    expect(back?.facets.priceClass).toBe(1);
    expect(back?.facets.statedBudget).toBe(2000);
    expect(back?.facets.explicit.sort()).toEqual(original.explicit.sort());
    expect(back?.facets.raw).toBe(original.raw);
  });

  it('волосная цель переживает ссылку так же, как лицевая', () => {
    // GOAL_SET раньше состоял только из FACE_GOALS: «шампунь от перхоти»
    // открывался по ссылке без цели, то есть обещание «по ссылке тот же
    // ответ» не выполнялось для любого волосного запроса.
    const original = facets('шампунь от перхоти');
    expect(original.goals).toEqual(['hair-dandruff']);

    const params = new URLSearchParams(encodeSearchState(original, 'relevance'));
    expect(params.get('goal')).toBe('hair-dandruff');

    const back = decodeSearchState(params, resolve)!;
    expect(back.facets.goals).toEqual(['hair-dandruff']);
    expect(back.facets.category).toBe('hair');
  });

  it('требование «для кожи вокруг глаз» переживает ссылку', () => {
    const original = facets('крем для кожи вокруг глаз');
    expect(original.eyeOnly).toBe(true);

    const params = new URLSearchParams(encodeSearchState(original, 'relevance'));
    expect(params.get('eye')).toBe('1');

    const back = decodeSearchState(params, resolve)!;
    expect(back.facets.eyeOnly).toBe(true);
    expect(back.facets.category).toBe('cream');
  });

  it('ссылка только с глазным требованием — это состояние, а не мусор', () => {
    // hasState обязан покрывать каждый параметр энкодера: параметр, известный
    // только энкодеру, даёт ссылку, которая расшифровывается в null, и
    // перезагрузка теряет выбор человека.
    const decoded = decodeSearchState(new URLSearchParams('eye=1&v=1'), resolve);
    expect(decoded?.facets.eyeOnly).toBe(true);
  });

  it('keeps a removed chip removed', () => {
    const withOrigin = facets('корейская умывалка');
    const stripped = { ...withOrigin, origin: undefined, textTerms: [] };
    const params = new URLSearchParams(encodeSearchState(stripped, 'relevance'));
    const back = decodeSearchState(params, resolve)!;
    expect(back.facets.origin).toBeUndefined();
    expect(params.has('sort')).toBe(false);
    expect(back.sort).toBe('relevance');
  });

  it('resolves a known brand and reports an invented one', () => {
    const decoded = decodeSearchState(new URLSearchParams('brand=beautyofjoseon'), resolve)!;
    expect(decoded.facets.brand).toBe('Beauty of Joseon');
    expect(decoded.unknownBrand).toBeUndefined();

    const invented = decodeSearchState(new URLSearchParams('brand=nettagbrand'), resolve)!;
    expect(invented.facets.brand).toBeUndefined();
    expect(invented.unknownBrand).toBe('nettagbrand');
  });

  it('drops junk values one by one and keeps the rest', () => {
    const decoded = decodeSearchState(
      new URLSearchParams(
        'q=сыворотка&cat=notacategory&goal=lines&goal=hack&cls=9&sb=42&sort=quality',
      ),
      resolve,
    )!;
    expect(decoded.facets.category).toBeUndefined();
    expect(decoded.facets.goals).toEqual(['lines']);
    // Класс цены — закрытый справочник 0..3, названный рубль — разумный предел.
    expect(decoded.facets.priceClass).toBeUndefined();
    expect(decoded.facets.statedBudget).toBeUndefined();
    expect(decoded.sort).toBe('quality');
    expect(decoded.facets.raw).toBe('сыворотка');
  });

  it('старая ссылка с рублёвым бюджетом сохраняет сумму', () => {
    // Ссылки, расшаренные до отказа от цен, живы у людей в переписке: потерять
    // их фильтр — значит молча изменить ответ, который человеку обещали.
    const decoded = decodeSearchState(new URLSearchParams('budget=2000'), resolve)!;
    expect(decoded.facets).toMatchObject({ priceClass: 1, statedBudget: 2000 });
    const classOnly = decodeSearchState(new URLSearchParams('cls=0'), resolve)!;
    expect(classOnly.facets).toMatchObject({ priceClass: 0, statedBudget: 1500 });
  });

  it('каждый параметр энкодера возвращает своё значение', () => {
    // hasState и энкодер обязаны знать один и тот же список параметров.
    const original = {
      ...facets('крем'),
      priceClass: 2 as const,
      statedBudget: 5000,
    };
    const params = new URLSearchParams(encodeSearchState(original, 'newest'));
    expect(params.get('cls')).toBe('2');
    expect(params.get('sb')).toBe('5000');
    const back = decodeSearchState(params, resolve)!;
    expect(back.facets.priceClass).toBe(2);
    expect(back.facets.statedBudget).toBe(5000);
    expect(back.sort).toBe('newest');
  });

  it('refuses to invent an empty state and caps an endless query', () => {
    expect(decodeSearchState(new URLSearchParams(''), resolve)).toBeNull();
    expect(decodeSearchState(new URLSearchParams('goal=mystery'), resolve)).toBeNull();
    const long = decodeSearchState(new URLSearchParams(`q=${'а'.repeat(400)}`), resolve)!;
    expect(long.facets.raw.length).toBeLessThanOrEqual(120);
    expect(long.serialized).toBe(false);
    expect(
      decodeSearchState(new URLSearchParams(encodeSearchState(long.facets, 'relevance')), resolve)!
        .serialized,
    ).toBe(true);
  });

  it('rejects values that would break the list encoding', () => {
    // Экранированная запятая после декодирования неотличима от разделителя,
    // так что значение не может «протащить» лишнее поле — оно честно разбивается
    // на два токена, и каждый проходит проверку формы.
    const comma = decodeSearchState(
      new URLSearchParams('q=сыворотка&act=niacinamide%2Caqua'),
      resolve,
    )!;
    expect(comma.facets.ingredients).toEqual(['niacinamide', 'aqua']);
    // А перевод строки внутри токена в ссылку не попадает: токен отбрасывается.
    const newline = decodeSearchState(new URLSearchParams('q=сыворотка&text=ok%0Aevil'), resolve)!;
    expect(newline.facets.textTerms).toEqual([]);
  });

  it('text leftovers belong to a sentence, not to a bare facet link', () => {
    const decoded = decodeSearchState(new URLSearchParams('cat=serum&text=йцукен'), resolve)!;
    expect(decoded.facets.textTerms).toEqual([]);
    const withQuery = decodeSearchState(new URLSearchParams('q=сыворотка&text=glow'), resolve)!;
    expect(withQuery.facets.textTerms).toEqual(['glow']);
  });

  it('every sort mode it can write, it can read back', () => {
    for (const mode of SORT_MODES) {
      const encoded = new URLSearchParams(encodeSearchState(facets('сыворотка'), mode));
      expect(decodeSearchState(encoded, resolve)?.sort).toBe(mode);
    }
  });

  /**
   * Ссылка обязана переносить СОСТОЯНИЕ, а не только «заметные» фасеты. Раньше
   * проверка «есть ли состояние» не знала про семь из них, и ссылка, где от
   * запроса остался только подтип волос / «снимает макияж» / «при беременности»
   * / класс цены / комфорт / реактивность / режим сортировки, расшифровывалась в
   * null — то есть перезагрузка молча снимала ограничение.
   */
  it('ссылка из одного «незаметного» фасета остаётся состоянием', () => {
    const singles: Array<
      [string, (d: NonNullable<ReturnType<typeof decodeSearchState>>) => unknown]
    > = [
      ['sub=hair_mask', (d) => d.facets.hairSub],
      ['mk=1', (d) => d.facets.makeupRemover],
      ['preg=1', (d) => d.facets.pregnancySafe],
      ['tier=low', (d) => d.facets.tierHint],
      ['comfort=dry', (d) => d.facets.comfort],
      ['reactive=yes', (d) => d.facets.reactive],
      ['sort=quality', (d) => d.sort],
    ];
    for (const [param, read] of singles) {
      const decoded = decodeSearchState(new URLSearchParams(`${param}&v=1`), resolve);
      expect(decoded, `ссылка «${param}» потеряла состояние`).not.toBeNull();
      expect(read(decoded!), `ссылка «${param}» потеряла фасет`).toBeTruthy();
    }
  });

  it('энкодер не выводит параметр, которого нет в зарегистрированном списке', () => {
    const full: MatchQueryFacets = {
      ...facets('корейская антиэйдж-сыворотка с ниацинамидом до 2000 рублей без отдушки'),
      hairSub: 'scalp',
      makeupRemover: true,
      pregnancySafe: true,
      comfort: 'dry',
      reactive: 'yes',
      tierHint: 'high',
      brandGuess: 'nettagbrand',
    };
    const written = Object.keys(encodeSearchState(full, 'quality')).filter((k) => k !== 'v');
    const registered = SEARCH_PARAM_KEYS as readonly string[];
    expect(written.filter((k) => !registered.includes(k))).toEqual([]);
    // Санити: тест действительно увидел полный набор, а не пустой список.
    expect(written.length).toBeGreaterThanOrEqual(10);
  });
});

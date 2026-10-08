/**
 * Тесты якоря и адаптера «похожих» к разбору.
 *
 * Проверки идут по живому каталогу и живому анализатору намеренно: вся фича —
 * это стык (регистр INCI, полка, порог движка), а на моках стык не виден.
 */
import { describe, expect, it } from 'vitest';
import { anchorFromAnalysis, shelfForAnalysis, similarForAnalysis } from './analysisAnchor';
import { analyzeProductLocally } from '../localAnalysisService';
import type { AnalysisResult, ProductType, UserProfile } from '../../types';
import type { MatchProduct, MatchProfileContext } from './types';
import products from '../../data/products-compiled.json';

const catalog = products as unknown as MatchProduct[];

const profile: UserProfile = {
  skinType: 'oily',
  sensitivity: 'low',
  concerns: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percentage',
  showConflicts: true,
  language: 'ru',
  theme: 'light',
};

const matchProfile: MatchProfileContext = {
  pregnancy: false,
  sensitivity: 'low',
  strictMode: false,
  allergies: [],
  concerns: [],
};

const NIACINAMIDE_SERUM =
  'Aqua, Niacinamide, Pentylene Glycol, Zinc PCA, Dimethyl Isosorbide, ' +
  'Tamarindus Indica Seed Gum, Xanthan Gum, Isoceteth-20, Ethoxydiglycol, Phenoxyethanol';

function analysisOf(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    id: 'test-1',
    date: new Date().toISOString(),
    productType: 'cream',
    productTypeRu: 'Крем',
    rawComposition: 'Aqua, Glycerin, Niacinamide',
    overallScore: 7,
    algorithmVerdict: '',
    ingredients: [
      {
        name: 'AQUA',
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
        position: 0,
      },
      {
        name: 'GLYCERIN',
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
        position: 1,
      },
      {
        name: 'NIACINAMIDE',
        rating: 'good',
        functions: [],
        concentration: '',
        isMarketing: false,
        position: 2,
      },
    ],
    scales: [],
    comedogenic: [],
    warnings: [],
    conflicts: [],
    synergies: [],
    hasMarketingDoses: false,
    marketingIngredients: [],
    marketingDoseCount: 0,
    ...overrides,
  } as unknown as AnalysisResult;
}

const card = (o: Partial<MatchProduct>): MatchProduct =>
  ({
    i: o.i ?? 'x',
    b: o.b ?? 'Brand',
    n: o.n ?? 'Product',
    c: o.c ?? ['serum'],
    ci: o.ci ?? ['niacinamide'],
    tr: [],
    t: 1,
    img: o.img ?? 'https://example.test/a.jpg',
    src: 'obf',
    q: 80,
    pop: 50,
    ...o,
  }) as MatchProduct;

describe('anchorFromAnalysis', () => {
  it('полка берётся из типа средства, а INCI нормализуется в нижний регистр', () => {
    const anchor = anchorFromAnalysis(analysisOf(), catalog)!;
    expect(anchor.c).toEqual(['cream']);
    // Разбор отдаёт «NIACINAMIDE», каталог хранит «niacinamide» — без
    // нормализации пересечение активов было бы нулевым на всех составах.
    expect(anchor.ci).toContain('niacinamide');
    expect(anchor.ci.some((n) => n === n.toUpperCase() && n.length > 2)).toBe(false);
  });

  it('«универсальный» разбор без формы всё равно получает полку', async () => {
    // Регресс 08.10.2026: самый частый путь даёт productType='other', и первый
    // вариант кода прятал блок именно там. Форма выводится тем же детектором,
    // что подсказывает тип на экране ввода, — это вывод, а не выдумка.
    const analysis = await analyzeProductLocally(
      'Aqua, Niacinamide, Zinc PCA, Panthenol, Glycerin, Xanthan Gum, Phenoxyethanol',
      'other',
      'Универсальный анализ',
      profile,
    );
    expect(analysis.productType).toBe('other');

    const anchor = anchorFromAnalysis(
      analysis,
      catalog.filter((p) => p.c.includes('serum')),
    )!;
    expect(anchor.c).toEqual(['serum']);

    const got = similarForAnalysis(catalog, { analysis, profile: matchProfile });
    expect(got.length).toBeGreaterThanOrEqual(2);
  });

  it('разбору из API-потока (productType «universal») полку тоже находит', () => {
    // Находит не по литералу, а по свойству: в браузере универсальный разбор
    // приходит со значением 'universal', и проверка ровно одного 'other'
    // прятала блок на всём API-пути (e2e 08.10.2026).
    const a = analysisOf({
      productType: 'universal' as ProductType,
      rawComposition:
        'Aqua, Niacinamide, Zinc PCA, Panthenol, Glycerin, Xanthan Gum, Phenoxyethanol',
    });
    expect(shelfForAnalysis(a)?.cat).toBe('serum');
    expect(
      anchorFromAnalysis(
        a,
        catalog.filter((p) => p.c.includes('serum')),
      )!.c,
    ).toEqual(['serum']);
  });

  it('бренд и теги «для чего» не выдумываются', () => {
    const anchor = anchorFromAnalysis(analysisOf(), catalog)!;
    expect(anchor.b).toBe('');
    expect(anchor.cf).toBeUndefined();
  });

  it('тир — медиана полки, а не произвольная цифра', () => {
    const cheap = [card({ t: 0 }), card({ t: 0 }), card({ t: 0 }), card({ t: 3 })];
    expect(anchorFromAnalysis(analysisOf(), cheap)!.t).toBe(0);
    const pricey = [card({ t: 1 }), card({ t: 1 }), card({ t: 2 }), card({ t: 2 })];
    expect(anchorFromAnalysis(analysisOf(), pricey)!.t).toBe(2);
  });

  it('составу, который и детектор не может отнести к полке, якорь не изобретают', () => {
    // «other» сам по себе больше не аргумент: форму доопределяет детектор
    // (см. shelfForAnalysis). Не показать блок мы обязаны тогда, когда и он
    // не знает ответа — иначе «похожее» строилось бы на угаданной полке.
    const unknown = analysisOf({
      productType: 'other' as ProductType,
      rawComposition: 'Aqua, Glycerin, Sodium Chloride',
    });
    expect(anchorFromAnalysis(unknown, catalog)).toBeNull();
  });

  it('из двух позиций состав не строит якорь: слишком мало сигнала', () => {
    const tiny = analysisOf({
      ingredients: [
        {
          name: 'AQUA',
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
          position: 0,
        },
        {
          name: 'GLYCERIN',
          rating: 'good',
          functions: [],
          concentration: '',
          isMarketing: false,
          position: 1,
        },
      ],
    });
    expect(anchorFromAnalysis(tiny, catalog)).toBeNull();
  });

  it('волосы уходят на волосяную полку со своим подтипом', () => {
    const anchor = anchorFromAnalysis(
      analysisOf({ productType: 'shampoo' as ProductType }),
      catalog,
    )!;
    expect(anchor.c).toEqual(['hair']);
    expect(anchor.hc).toBe('shampoo');
  });
});

describe('similarForAnalysis — на живом каталоге', () => {
  it('сыворотке с ниацинамидом советует сыворотки других марок с картинкой', async () => {
    const analysis = await analyzeProductLocally(NIACINAMIDE_SERUM, 'serum', 'Сыворотка', profile);
    const got = similarForAnalysis(catalog, { analysis, profile: matchProfile, limit: 3 });

    expect(got.length, 'на полке сывороток достаточно похожих').toBeGreaterThanOrEqual(2);
    for (const r of got) {
      expect(r.product.c).toContain('serum');
      expect(r.product.img).toBeTruthy();
      // «Похожее» обязано быть похожим чем-то конкретным, а не «просто сыворотка».
      expect(r.matched.length, `нет общего актива у ${r.product.b} ${r.product.n}`).toBeGreaterThan(
        0,
      );
    }
    // Разные бренды — то, ради чего блок существует.
    const brands = new Set(got.map((r) => r.product.b));
    expect(brands.size).toBe(got.length);
  });

  it('разбору карточки каталога не предлагает саму эту карточку', async () => {
    const anchor = catalog.find((p) => p.c.includes('serum') && p.img && (p.hero ?? []).length)!;
    const analysis = await analyzeProductLocally(
      anchor.ci.map((n) => n[0].toUpperCase() + n.slice(1)).join(', '),
      'serum',
      'Сыворотка',
      profile,
    );
    const got = similarForAnalysis(catalog, {
      analysis,
      catalogAnchor: anchor,
      profile: matchProfile,
      limit: 3,
    });
    expect(got.some((r) => r.product.i === anchor.i)).toBe(false);
  });

  it('полке, которой нет, — пустой список, а не выдуманная подборка', () => {
    const got = similarForAnalysis(catalog, {
      analysis: analysisOf({
        productType: 'other' as ProductType,
        rawComposition: 'Aqua, Glycerin, Sodium Chloride',
      }),
      profile: matchProfile,
    });
    expect(got).toEqual([]);
  });

  it('карточка той же полки без единого общего актива в блок не попадает', () => {
    // Движок пропускает такое (18 за полку + 10 за другой бренд > порога 20);
    // экран «может подойти» не должен показывать случайность.
    const unrelated = [
      card({ i: 'unrelated-1', b: 'Random', ci: ['aqua', 'glycerin', 'xanthan gum'] }),
    ];
    const got = similarForAnalysis(unrelated, {
      analysis: analysisOf({ productType: 'serum' as ProductType }),
      profile: matchProfile,
    });
    expect(got).toEqual([]);
  });
});

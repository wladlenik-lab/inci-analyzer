import type { MatchProduct } from '../services/match/types';
import type { CuratedFaceProduct, FaceGoal, EvidenceSource } from '../services/match/faceTypes';
export const MATCH_NOW = Date.parse('2026-09-21T12:00:00Z');
export const MATCH_SOURCE: EvidenceSource = {
  url: 'https://hollyshop.ru/catalog/product/test-fixture/',
  checkedAt: '2026-09-21T00:00:00Z',
  kind: 'retailer',
};
/** Synthetic evidence for behavioral tests only. Never compiled into the real catalog. */
export function faceFixture(
  over: Partial<MatchProduct> = {},
  faceOver: Partial<CuratedFaceProduct> = {},
  goals: FaceGoal[] = ['basic'],
): MatchProduct {
  const product: MatchProduct = {
    i: 'test:face',
    b: 'Test fixture',
    n: 'Test moisturizer',
    c: ['cream'],
    ci: ['aqua', 'glycerin'],
    tr: [],
    t: 1,
    img: '',
    src: 'seed',
    ...over,
  };
  product.face = {
    id: product.i,
    brand: product.b,
    name: product.n,
    formulaVersion: 'test-v1',
    market: 'test',
    category: product.c[0] === 'hair' ? 'cream' : product.c[0],
    role: product.c.includes('spf')
      ? 'sunscreen'
      : product.c.includes('cleanser')
        ? 'cleanser'
        : product.c.includes('cream')
          ? 'moisturizer'
          : 'treatment',
    rinseOff: product.c.includes('cleanser'),
    rawInci: [...product.ci],
    formulaSource: { ...MATCH_SOURCE },
    complete: true,
    support: goals.map((goal) => ({
      goal,
      level: 'direct',
      basis: 'formula',
      sources: [MATCH_SOURCE],
      reason: { en: 'Synthetic test support', ru: 'Тестовое обоснование' },
    })),
    comfort: ['dry', 'oily', 'combination', 'comfortable'],
    activeLevel: 'basic',
    pregnancy: 'not-assessed',
    caveat: { en: 'Test only', ru: 'Только для теста' },
    offers: [
      {
        retailer: 'holyshop',
        sku: product.i,
        url: MATCH_SOURCE.url,
        package: { quantity: 50, unit: 'ml' },
        price: { value: 1500, source: { ...MATCH_SOURCE } },
        stock: { value: 'in_stock', source: { ...MATCH_SOURCE } },
      },
    ],
    ...(product.spf
      ? { spf: { value: product.spf, uva: 'PA++++', source: { ...MATCH_SOURCE } } }
      : {}),
    ...faceOver,
  };
  return product;
}

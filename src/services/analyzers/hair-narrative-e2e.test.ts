import { describe, it, expect } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { buildNarrative } from '../narrative';
import type { UserProfile, Subcategory } from '../../types';

/**
 * E2E-парити «волосы ≠ лицо» на РЕАЛЬНОМ пайплайне (analyzeProductWithRouter +
 * buildNarrative), а не на моках. Фиксирует итоги раундов 1–8: ни один волосный
 * продукт не должен получать кожные тексты (комедогенность/грибковые акне/тип
 * кожи/осветление пигмента/«утром обязателен SPF»), заголовок и rationale должны
 * быть про волосы. Дополняет mock-тест hair-narrative.test.ts.
 */

function makeProfile(lang: 'ru' | 'en'): UserProfile {
  return {
    skinType: 'normal',
    sensitivity: 'low',
    concerns: [],
    allergies: [],
    pregnancy: false,
    strictMode: false,
    hairType: 'wavy',
    hairThickness: 'medium',
    hairDensity: 'medium',
    hairPorosity: 'medium',
    scalpType: 'normal',
    colorTreated: false,
    hairConcerns: ['dryness'],
    language: lang,
    theme: 'light',
  } as unknown as UserProfile;
}

const mk = (id: string, title: string): Subcategory =>
  ({ id, title, description: '', icon: '', type: 'hair' }) as Subcategory;

const CASES: { type: Subcategory; inci: string }[] = [
  {
    type: mk('shampoo', 'Шампунь'),
    inci: 'Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Dimethicone, Guar Hydroxypropyltrimonium Chloride, Panthenol, Parfum, Citric Acid, Phenoxyethanol',
  },
  {
    type: mk('conditioner', 'Кондиционер'),
    inci: 'Water, Cetearyl Alcohol, Behentrimonium Chloride, Dimethicone, Amodimethicone, Glycerin, Argania Spinosa Kernel Oil, Panthenol, Hydrolyzed Keratin, Parfum, Phenoxyethanol',
  },
  {
    type: mk('hair_mask', 'Маска для волос'),
    inci: 'Water, Cetearyl Alcohol, Behentrimonium Methosulfate, Butyrospermum Parkii Butter, Hydrolyzed Wheat Protein, Hydrolyzed Silk, Argania Spinosa Kernel Oil, Glycerin, Panthenol, Parfum',
  },
  {
    type: mk('hair_oil', 'Масло для волос'),
    inci: 'Cyclopentasiloxane, Dimethicone, Argania Spinosa Kernel Oil, Cocos Nucifera Oil, Simmondsia Chinensis Seed Oil, Tocopherol, Parfum',
  },
  {
    type: mk('hair_serum', 'Сыворотка для волос'),
    inci: 'Water, Niacinamide, Caffeine, Panthenol, Biotin, Arginine, Salicylic Acid, Menthol, Phenoxyethanol',
  },
  {
    type: mk('leave_in', 'Несмываемый уход'),
    inci: 'Water, Glycerin, Panthenol, Dimethicone, Hydrolyzed Silk, Argania Spinosa Kernel Oil, Cetrimonium Chloride, Parfum, Phenoxyethanol',
  },
  {
    type: mk('scalp_care', 'Уход за кожей головы'),
    inci: 'Water, Niacinamide, Piroctone Olamine, Salicylic Acid, Panthenol, Menthol, Tea Tree Leaf Oil, Allantoin, Phenoxyethanol',
  },
  {
    type: mk('hair_spf', 'SPF для волос'),
    inci: 'Water, Benzophenone-4, Quaternium-22, Glycerin, Panthenol, Tocopherol, Parfum, Phenoxyethanol',
  },
  {
    type: mk('styling', 'Стайлинг'),
    inci: 'Water, PVP, VP/VA Copolymer, Glycerin, Panthenol, Denatured Alcohol, Parfum, Phenoxyethanol',
  },
  {
    type: mk('scalp_scrub', 'Скраб для кожи головы'),
    inci: 'Water, Sodium Chloride, Sodium Laureth Sulfate, Salicylic Acid, Glycerin, Menthol, Tea Tree Leaf Oil, Phenoxyethanol',
  },
];

const RU_FORBIDDEN = [
  'для жирной кожи',
  'грибковых акне',
  'типу кожи',
  'утром обязателен spf',
  'осветление пигмента',
  'реактивную кожу',
  'забивать поры',
  'закрытым комедонам',
];
const EN_FORBIDDEN = [
  'oily skin',
  'fungal acne',
  'skin type',
  'spf is mandatory',
  'pigment',
  'reactive skin',
  'clog pores',
  'closed comedones',
];

async function runCase(type: Subcategory, inci: string, lang: 'ru' | 'en') {
  const profile = makeProfile(lang);
  const res = await analyzeProductWithRouter({
    rawComposition: inci,
    productType: type,
    profile,
    profileContext: { pregnancy: false, strictMode: false, allergies: [], sensitivity: 'low' },
  });
  return buildNarrative(res, profile, []);
}

function allText(m: Awaited<ReturnType<typeof runCase>>): string {
  return [
    m.title,
    m.subtitle,
    m.headline,
    m.paragraph,
    m.effectSummary,
    m.activesSummary,
    ...(m.routine ? [m.routine.stepLine, m.routine.bagNote] : []),
    ...m.promises.flatMap((p) => [p.title, p.body]),
    ...m.actives.flatMap((a) => [a.name, a.meta, a.comment]),
    ...m.attention.flatMap((a) => [a.title, a.body, a.action ?? '']),
    ...m.rationale.flatMap((r) => [r.title, r.subline]),
  ]
    .join('\n')
    .toLowerCase();
}

describe('hair E2E (real pipeline) — no skin text leaks', () => {
  for (const c of CASES) {
    it(`RU ${c.type.id}: нет кожных формулировок`, async () => {
      const m = await runCase(c.type, c.inci, 'ru');
      const text = allText(m);
      for (const bad of RU_FORBIDDEN) {
        expect(text, `${c.type.id}: найдено «${bad}»`).not.toContain(bad);
      }
      expect(m.title.length).toBeGreaterThan(0);
    }, 20000);

    it(`EN ${c.type.id}: no skin wordings`, async () => {
      const m = await runCase(c.type, c.inci, 'en');
      const text = allText(m);
      for (const bad of EN_FORBIDDEN) {
        expect(text, `${c.type.id}: found "${bad}"`).not.toContain(bad);
      }
      expect(m.title.length).toBeGreaterThan(0);
    }, 20000);
  }
});

describe('hair E2E — purpose-specific guarantees', () => {
  it('hair_mask (PM): рутина без «утром обязателен SPF»', async () => {
    const mask = CASES.find((c) => c.type.id === 'hair_mask')!;
    const m = await runCase(mask.type, mask.inci, 'ru');
    expect(m.routine?.stepLine ?? '').not.toContain('утром обязателен SPF');
  }, 20000);

  it('hair_serum (рост): заголовок про рост, rationale про тип волос', async () => {
    const serum = CASES.find((c) => c.type.id === 'hair_serum')!;
    const m = await runCase(serum.type, serum.inci, 'ru');
    expect(m.title.toLowerCase()).toContain('рост');
    const titles = m.rationale.map((r) => r.title).join('|');
    expect(titles).not.toContain('типу кожи');
  }, 20000);

  it('styling: заголовок про фиксацию', async () => {
    const styling = CASES.find((c) => c.type.id === 'styling')!;
    const m = await runCase(styling.type, styling.inci, 'ru');
    expect(m.title.toLowerCase()).toContain('фиксиру');
  }, 20000);

  it('shampoo (анти-перхоть агенты): есть ось dandruff_control', async () => {
    const profile = makeProfile('ru');
    const res = await analyzeProductWithRouter({
      rawComposition:
        'Water, Sodium Laureth Sulfate, Zinc Pyrithione, Piroctone Olamine, Cocamidopropyl Betaine, Glycerin, Dimethicone, Parfum, Phenoxyethanol',
      productType: mk('shampoo', 'Шампунь'),
      profile,
      profileContext: { pregnancy: false, strictMode: false, allergies: [], sensitivity: 'low' },
    });
    const axes = (res.productProfile?.actions ?? []).map((a) => a.axis);
    expect(axes).toContain('dandruff_control');
  }, 20000);
});

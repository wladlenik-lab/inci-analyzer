/**
 * Stage 3 (план «Независимый аудит», Этап 3) — регрессии честности ядра.
 * Каждый P0 из Блока 3 аудита закреплён тестом на РЕАЛЬНОЙ базе COSING:
 *  ENG-01  запрещённый Annex II крем не получает похвалу и жёлтый бенд;
 *  ENG-02  нераспознанные токены не объявляются «безопасными стабилизаторами»;
 *  ENG-03  русский INCI распознаётся; при <50% балл скрывается;
 *  ENG-04  не-нано Zinc Oxide не подменяется на (nano);
 *  ENG-05  «Без красных флагов» не печатается на SLS/MCI/MI шампуне;
 *  ENG-07  числовой pH без заявления бренда не фабрикуется;
 *  ENG-09  силиконы/BHT не считаются «рабочими активами» на коже;
 *  ENG-10  ретинол не получает бонус «мягкой формулы»;
 *  ENG-11  позиционные оценки концентраций монотонны;
 *  DAT-06  химические локанты (1,2-Hexanediol…) не срезаются парсером.
 */
import { describe, expect, it, beforeAll, vi } from 'vitest';
import { loadCosingData } from './cosingLoader';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import { buildNarrative } from './narrative';
import { resolveIngredients } from './cosingResolver';
import { extractInciList } from '../utils/inciParser';
import { analyzeExfoliant } from './analyzers/ExfoliantAnalyzer';
import { estimateConcentrationByPosition } from './concentrationService';
import { computeUniversalOverallScoreBreakdown } from './scoring/universalScore';
import { getProAnalysis } from './proAnalysisService';
import { normalizeIngredientName as cleanName } from '../data/ingestRegistry';
import type { Ingredient, UserProfile, Subcategory } from '../types';

// Погода не нужна для проверки честности: детерминированный null быстрее и
// не зависит от сети/геолокации в jsdom.
vi.mock('./hair/weatherService', () => ({
  getCurrentWeatherData: vi.fn().mockResolvedValue(null),
}));

const profile = {
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
} as unknown as UserProfile;

const ctx = { pregnancy: false, strictMode: false };

function cat(id: string, type: 'face' | 'hair' = 'face'): Subcategory {
  return { id, title: id, type, icon: '', description: '' } as unknown as Subcategory;
}

async function run(inci: string, id: string, type: 'face' | 'hair' = 'face', productName?: string) {
  const result = await analyzeProductWithRouter({
    rawComposition: inci,
    productType: cat(id, type),
    profile,
    profileContext: ctx,
    productName,
  });
  const narrative = buildNarrative(result, profile);
  return { result, narrative };
}

function makeIngredients(names: string[]): Ingredient[] {
  return names.map((name, idx) => ({
    name,
    rating: 'good',
    functions: [],
    concentration: '',
    isMarketing: false,
    position: idx,
  }));
}

beforeAll(async () => {
  await loadCosingData();
}, 120000);

describe('ENG-01: запрещённый Annex II крем', () => {
  it('балл ≤ 2, hero без похвалы, карточка запрета называет вещества', async () => {
    const { result, narrative } = await run(
      'Aqua, Glycerin, Atranol, Butylphenyl Methylpropional, Zinc Pyrithione, Cetearyl Alcohol, Phenoxyethanol',
      'cream',
    );
    expect(result.prohibited?.length ?? 0).toBeGreaterThan(0);
    expect(result.prohibited!.join(' ').toLowerCase()).toContain('atranol');
    expect(result.overallScore).toBeLessThanOrEqual(2);
    expect(narrative.headline.toLowerCase()).toContain('запрещённое');
    expect(narrative.paragraph.toLowerCase()).not.toContain('хорошая формула');
    expect(narrative.headline.toLowerCase()).not.toContain('хорошая формула');
    expect(result.scoreExplanation.toLowerCase()).toContain('запрещ');
    expect(result.scoreExplanation.toLowerCase()).not.toContain('найдено 0 проблем');
    const attentionText = narrative.attention
      .map((a) => `${a.title} ${a.body}`)
      .join(' ')
      .toLowerCase();
    expect(attentionText).toContain('запрещ');
    expect(attentionText).not.toMatch(/без красных флагов|формула чистая/);
    // Бейдж запрета доезжает до списка ингредиентов.
    expect(result.ingredients.some((i) => i.prohibited === true)).toBe(true);
  });
});

describe('ENG-02/ENG-03: распознавание и отказ от балла', () => {
  it('русский INCI распознаётся (вода/глицерин/ниацинамид/…)', async () => {
    const { result } = await run(
      'Вода, глицерин, ниацинамид, гиалуроновая кислота, пантенол, феноксиэтанол, отдушка',
      'serum',
    );
    const resolved = result.ingredients.filter((i) => i.rating !== 'unknown').length;
    expect(resolved).toBeGreaterThanOrEqual(5);
    expect(result.recognitionRate ?? 0).toBeGreaterThanOrEqual(0.7);
    expect(result.scoreWithheld).not.toBe(true);
  });

  it('мусор/опечатки: балл скрыт, hero объясняет причину, без «без риска»', async () => {
    const { result, narrative } = await run(
      'Aqua, Glycerinn, Niacinamid, XYZ-123, Unknownium Extract, SuperMagicPeptide-999',
      'serum',
    );
    expect(result.scoreWithheld).toBe(true);
    expect(narrative.headline.toLowerCase()).toContain('мало распознанных');
    const attentionText = narrative.attention.map((a) => `${a.title} ${a.body}`).join(' ');
    expect(attentionText.toLowerCase()).not.toContain('риска в них нет');
    expect(attentionText.toLowerCase()).not.toContain('текстурные и стабилизирующие');
    expect(attentionText.toLowerCase()).not.toContain('без красных флагов');
  });

  it('glycerine (британское написание) резолвится в Glycerin', () => {
    const map = resolveIngredients(['glycerine']);
    const entry = map.get('glycerine');
    expect(entry).toBeDefined();
    expect(entry!.name.toLowerCase()).toContain('glycerin');
  });

  it('не назначает выдуманный skin-fit обычной записи COSING', () => {
    const map = resolveIngredients(['phenoxyethanol']);
    const entry = map.get('phenoxyethanol');
    expect(entry).toBeDefined();
    expect(entry!.skinTypeFit).toBeUndefined();
  });
});

describe('ENG-04: не-нано Zinc Oxide', () => {
  it('обычный Zinc Oxide не подменяется на (nano)', () => {
    const map = resolveIngredients(['zinc oxide']);
    const entry = map.get('zinc oxide');
    expect(entry).toBeDefined();
    expect(entry!.name.toLowerCase()).not.toContain('nano');
  });

  it('минеральный SPF с моно-ZnO получает UV-бонус (не ноль)', async () => {
    const { result } = await run(
      'Aqua, Zinc Oxide, Caprylic/Capric Triglyceride, Coco-Caprylate, Glycerin, Triethoxycaprylylsilane, Phenoxyethanol',
      'spf',
    );
    const zinc = result.ingredients.find((i) => i.name.toLowerCase().includes('zinc oxide'));
    expect(zinc).toBeDefined();
    expect(zinc!.name.toLowerCase()).not.toContain('nano');
    expect(result.uvProtection?.filters?.length ?? 0).toBeGreaterThanOrEqual(1);
    const uvPart = result.scoreParts?.find((p) => p.id === 'uv');
    if (uvPart) expect(uvPart.points).toBeGreaterThan(0);
  });
});

describe('ENG-05: SLS/MCI/MI шампунь', () => {
  it('не печатает «Без красных флагов» и «формула чистая»', async () => {
    const { narrative } = await run(
      'Aqua, Sodium Laureth Sulfate, Sodium Lauryl Sulfate, Cocamidopropyl Betaine, Sodium Chloride, Parfum, Citric Acid, Methylchloroisothiazolinone, Methylisothiazolinone',
      'shampoo',
      'hair',
    );
    const attentionText = narrative.attention
      .map((a) => `${a.title} ${a.body}`)
      .join(' ')
      .toLowerCase();
    expect(attentionText).not.toContain('без красных флагов');
    expect(attentionText).not.toContain('формула чистая');
    expect(narrative.attention.some((a) => a.kind === 'warning')).toBe(true);
  });

  it('не обещает подтверждённую фотостабильность по одному INCI', async () => {
    const { narrative } = await run(
      'Aqua, Homosalate, Octisalate, Avobenzone, Octocrylene, Alcohol Denat., Glycerin, Dimethicone, Phenoxyethanol',
      'spf',
      'face',
      'Chemical SPF50',
    );
    const copy = [
      narrative.headline,
      narrative.paragraph,
      ...narrative.promises.flatMap((p) => [p.title, p.body]),
    ]
      .join(' ')
      .toLowerCase();
    expect(copy).not.toMatch(/stable in the sun|стабильн.{0,30}солнц/i);
    expect(copy).toContain('испытания готового средства');
  });
});

describe('ENG-07: честный pH', () => {
  it('кислотный эксфолиант без заявленного pH не выдумывает число', async () => {
    const names = [
      'Aqua',
      'Glycolic Acid',
      'Sodium Hydroxide',
      'Triethanolamine',
      'Propanediol',
      'Glycerin',
      'Polysorbate 20',
      'Phenoxyethanol',
    ];
    const dbMap = resolveIngredients(names.map(cleanName));
    const ingredients = makeIngredients(names);
    const detailed = analyzeExfoliant({
      ingredients,
      dbMap,
      profile,
      productName: 'Glycolic 7% Toner',
    });
    const acidProfile = (
      detailed.typeSpecificProfile as unknown as {
        acidProfile?: { estimatedPh: number | null; isOptimalPh: boolean };
      }
    )?.acidProfile;
    expect(acidProfile).toBeDefined();
    expect(acidProfile!.estimatedPh).toBeNull();
    expect(acidProfile!.isOptimalPh).toBe(false);
  });

  it('PRO-разбор не объявляет ниацинамид несовместимым с кислотами в одном флаконе', async () => {
    const { result } = await run(
      'Aqua, Glycerin, Paraffinum Liquidum, Cetearyl Alcohol, Dimethicone, Phenoxyethanol, Parfum, Niacinamide, Retinol, Hyaluronic Acid, Palmitoyl Tripeptide-1, Ascorbic Acid',
      'cream',
    );
    const falsePHConflicts = getProAnalysis(result).synergiesConflicts.filter((item) => {
      if (item.type !== 'conflict') return false;
      const pair = item.ingredients.join(' ').toLowerCase();
      return (
        (pair.includes('niacinamide') && /acid|ascorbic|glycolic|lactic|salicylic/.test(pair)) ||
        (pair.includes('hyaluronic acid') && /ascorbic|glycolic|lactic|salicylic/.test(pair)) ||
        (pair.includes('ceramide') && /ascorbic|glycolic|lactic|salicylic/.test(pair))
      );
    });
    expect(falsePHConflicts).toEqual([]);
  });
});

describe('ENG-09/ENG-10: активы и мягкость', () => {
  it('силиконовый праймер: силиконы не «рабочие активы», gentle-бонус не начисляется', async () => {
    const inci =
      'Cyclopentasiloxane, Dimethicone, Dimethicone Crosspolymer, Silica, Tocopheryl Acetate';
    const { narrative } = await run(inci, 'cream');
    const siliconeRows = narrative.actives.filter((a) =>
      /methicone|siloxane|crosspolymer/i.test(a.name),
    );
    expect(siliconeRows.every((a) => a.badge !== 'working')).toBe(true);
    const names = inci.split(', ').map(cleanName);
    const dbMap = resolveIngredients(names);
    const breakdown = computeUniversalOverallScoreBreakdown(
      makeIngredients(inci.split(', ')),
      dbMap,
      {
        productFamily: 'face',
      },
    );
    expect(breakdown.parts.gentle ?? 0).toBe(0);
  });

  it('чистый ретинол в масле: без gentle-бонуса, со штрафом раннего ретинола', () => {
    const names = [
      'Squalane',
      'Caprylic/Capric Triglyceride',
      'Retinol',
      'Simmondsia Chinensis Seed Oil',
      'Tocopherol',
    ];
    const dbMap = resolveIngredients(names.map(cleanName));
    const breakdown = computeUniversalOverallScoreBreakdown(makeIngredients(names), dbMap, {
      productFamily: 'face',
    });
    expect(breakdown.parts.gentle ?? 0).toBe(0);
    expect(breakdown.notes.some((n) => n.includes('early retinol'))).toBe(true);
  });

  it('масляная база не считается рабочими активами рядом с ретинолом', async () => {
    const { narrative } = await run(
      'Squalane, Caprylic/Capric Triglyceride, Retinol, Simmondsia Chinensis Seed Oil, Tocopherol, BHT',
      'retinol',
      'face',
      'Retinol 0.5% in Squalane',
    );
    const workingNames = narrative.actives
      .filter((a) => a.badge === 'working')
      .map((a) => a.name.toLowerCase());
    expect(workingNames).toContain('retinol');
    expect(workingNames).not.toContain('squalane');
    expect(workingNames).not.toContain('caprylic/capric triglyceride');
  });
});

describe('ENG-11: монотонность концентраций', () => {
  it('позиционные оценки невозрастают (UV-фильтры не в низкодозной кривой)', () => {
    const names = [
      'Aqua',
      'Homosalate',
      'Octisalate',
      'Avobenzone',
      'Octocrylene',
      'Alcohol Denat.',
      'Glycerin',
      'Dimethicone',
    ];
    const dbMap = resolveIngredients(names.map(cleanName));
    const estimates = estimateConcentrationByPosition(
      makeIngredients(names),
      names.length,
      dbMap,
      cleanName,
      'spf',
    );
    for (let i = 1; i < estimates.length; i++) {
      expect(estimates[i].estimatedPct).toBeLessThanOrEqual(estimates[i - 1].estimatedPct + 1e-9);
    }
  });
});

describe('DAT-06: химические локанты', () => {
  it('extractInciList сохраняет 1,2-Hexanediol / 3-O-Ethyl / 4-Butylresorcinol', () => {
    const list = extractInciList(
      'Aqua, 1,2-Hexanediol, 3-O-Ethyl Ascorbic Acid, 4-Butylresorcinol, Glycerin',
    );
    expect(list).toContain('1,2-hexanediol');
    expect(list).toContain('3-o-ethyl ascorbic acid');
    expect(list).toContain('4-butylresorcinol');
  });
});

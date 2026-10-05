/**
 * Hair Oil Analyzer — полная реализация.
 *
 * Масла для волос выполняют три ключевые задачи:
 * 1. Проникают в кортекс и питают волос изнутри (penetrating oils)
 * 2. Запечатывают влагу и защищают кутикулу (sealing oils)
 * 3. Придают блеск, снижают пушистость и защищают от повреждений
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { calculateHeadroomScaledBonus } from '../scoring/calibration';
import { buildHairVerdict, createHairVerdictList } from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

const genId = () => Math.random().toString(36).substring(2, 15);

export interface HairOilAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ==========================================
// КАТЕГОРИИ ОЛИЙ
// ==========================================

/** Проникающие масла — легко впитываются и питают волос изнутри */
const PENETRATING_OILS = [
  'coconut oil',
  'cocos nucifera oil',
  'babassu oil',
  'orbignya oleifera seed oil',
  'sunflower seed oil',
  'helianthus annuus seed oil',
  'palm kernel oil',
  'murumuru butter',
  'tucuma butter',
  'cupuacu butter',
];

/** Запечатывающие масла — создают защитную плёнку */
const SEALING_OILS = [
  'jojoba oil',
  'simmondsia chinensis seed oil',
  'argan oil',
  'argania spinosa kernel oil',
  'sweet almond oil',
  'prunus amygdalus dulcis oil',
  'grapeseed oil',
  'vitis vinifera seed oil',
  'apricot kernel oil',
  'rosehip oil',
  'camellia japonica seed oil',
  'squalane',
  'squalene',
];

/** Тяжёлые масла — могут утяжелять тонкие волосы */
const HEAVY_OILS = [
  'castor oil',
  'ricinus communis oil',
  'olive oil',
  'olea europaea fruit oil',
  'avocado oil',
  'persea gratissima oil',
  'wheat germ oil',
  'triticum vulgare germ oil',
  'neem oil',
  'turmeric root oil',
];

/** Средние масла — универсальные */
const MEDIUM_OILS = ['macadamia seed oil', 'hazelnut oil', 'pistachio oil', 'peanut oil'];

/** Shine boosters — придают блеск */
const SHINE_BOOSTERS = ['argan oil', 'camellia oil', 'jojoba oil', 'sweet almond oil', 'silk oil'];

/** Growth stimulating oils */
const GROWTH_OILS = [
  'castor oil',
  'rosemary oil',
  'rosmarinus officinalis leaf oil',
  'tea tree oil',
  'peppermint oil',
  'lavender oil',
];

/** Heat protectant oils */
const HEAT_PROTECTANT_OILS = ['grapeseed oil', 'argan oil', 'sunflower seed oil'];

/** Антиоксиданты */
const ANTIOXIDANT_OILS = [
  'vitamin e',
  'tocopherol',
  'argan oil',
  'rosehip oil',
  'pomegranate seed oil',
];

const MINERAL_OIL_ALIASES = ['mineral oil', 'paraffinum liquidum', 'petrolatum'];

// ==========================================
// ХЕЛПЕРЫ
// ==========================================

function findByCategory(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  catalog: string[],
): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const n = normalizeIngredientName(ing.name);
    const db = dbMap.get(n);
    const searchString = (ing.name + ' ' + (db?.aliases?.join(' ') || '')).toLowerCase();
    if (catalog.some((cat) => searchString.includes(cat))) {
      found.push(ing.name);
      continue;
    }
    if (catalog.some((cat) => hasNormalizedFunction(db?.hairFunctions, cat))) {
      found.push(ing.name);
    }
  }
  return Array.from(new Set(found));
}

function analyzePenetration(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const penetrating = findByCategory(ingredients, dbMap, PENETRATING_OILS);
  const sealing = findByCategory(ingredients, dbMap, SEALING_OILS);
  const score = Math.min(100, 30 + penetrating.length * 15 + sealing.length * 10);
  return { penetrating, sealing, score };
}

export function analyzeOilWeight(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const heavy = findByCategory(ingredients, dbMap, HEAVY_OILS);
  const medium = findByCategory(ingredients, dbMap, MEDIUM_OILS);
  const all = [
    ...findByCategory(ingredients, dbMap, PENETRATING_OILS),
    ...findByCategory(ingredients, dbMap, SEALING_OILS),
  ];
  const light = all.filter((o) => !heavy.includes(o) && !medium.includes(o));

  const weightIndex = heavy.length * 3 + medium.length * 1.5 + light.length * 0.5;
  let overall: 'light' | 'medium' | 'heavy' | 'very_heavy';
  if (weightIndex <= 2) overall = 'light';
  else if (weightIndex <= 5) overall = 'medium';
  else if (weightIndex <= 8) overall = 'heavy';
  else overall = 'very_heavy';

  return { light, medium, heavy, overall };
}

function analyzeShine(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const boosters = findByCategory(ingredients, dbMap, SHINE_BOOSTERS);
  const total = ingredients.length;
  const shineScore = Math.min(100, 35 + boosters.length * 18 + total * 2);
  const frizzScore = Math.min(100, 40 + boosters.length * 10 + total * 3);
  return { shineScore, frizzScore, boosters };
}

function analyzeHeatProtection(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const protectants = findByCategory(ingredients, dbMap, HEAT_PROTECTANT_OILS);
  return {
    hasHeatProtection: protectants.length > 0,
    protectants,
    score: Math.min(100, protectants.length * 20 + 30),
  };
}

function analyzeAntioxidants(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const antioxidants = findByCategory(ingredients, dbMap, ANTIOXIDANT_OILS);
  return {
    antioxidants,
    uvProtectionScore: Math.min(100, antioxidants.length * 18 + 20),
  };
}

function analyzeScalpBenefits(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const stimulators = findByCategory(ingredients, dbMap, GROWTH_OILS);
  const dhtBlockers = ingredients.filter(
    (i) =>
      normalizeIngredientName(i.name).includes('pumpkin seed') ||
      normalizeIngredientName(i.name).includes('saw palmetto'),
  );
  return {
    stimulatesGrowth: stimulators.length > 0,
    growthIngredients: stimulators,
    dhtBlockers: dhtBlockers.map((d) => d.name),
    hasDhtBlockers: dhtBlockers.length > 0,
    scalpHealthScore: stimulators.length > 0 ? 70 : 40,
  };
}

function analyzePorosityFit(
  weight: ReturnType<typeof analyzeOilWeight>,
  penetration: ReturnType<typeof analyzePenetration>,
) {
  let low = 0;
  let med = 0;
  let high = 0;

  if (weight.overall === 'light') low += 2;
  if (penetration.penetrating.length > 0 && weight.heavy.length === 0) low += 1;

  med = 1; // универсальная совместимость

  if (weight.heavy.length > 0) high += 2;
  if (penetration.sealing.length > weight.light.length) high += 1;

  const bestFor = high > low ? 'high' : low > high ? 'low' : 'all';
  return { low, medium: med, high, bestFor };
}

function detectRedFlags(
  ingredients: Ingredient[],
  profile: UserProfile,
  weight: ReturnType<typeof analyzeOilWeight>,
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (profile.hairThickness === 'fine' && weight.heavy.length > 0) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Тяжёлые масла могут утяжелять тонкие волосы',
      description: `В составе: ${weight.heavy.join(', ')}. Они подходят густым или кудрявым волосам, но могут сделать тонкие безжизненными.`,
      ingredient: weight.heavy[0],
      recommendation:
        'Используйте минимальное количество или выбирайте лёгкие масла (аргановое, жожоба, виноградная косточка).',
    });
  }

  if (profile.hairPorosity === 'low' && weight.overall === 'very_heavy') {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Вероятен билд-ап на волосах с низкой пористостью',
      description: 'Очень тяжёлые масла могут накапливаться на гладкой кутикуле, утяжеляя волосы.',
      recommendation:
        'Используйте на влажных волосах в микродозе и периодически очищайте шампунем глубокой очистки.',
    });
  }

  const mineralOil = ingredients.find((i) =>
    MINERAL_OIL_ALIASES.some((alias) => normalizeIngredientName(i.name).includes(alias)),
  );
  if (mineralOil) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Минеральное масло в составе',
      description:
        'Минеральное масло безопасно, но не приносит питательных веществ. Оно лишь создаёт плёнку.',
      ingredient: mineralOil.name,
      recommendation: 'Если хотите только натуральные масла, выбирайте формулы без mineral oil.',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

function generateVerdict(
  overallScore: number,
  penetration: ReturnType<typeof analyzePenetration>,
  shine: ReturnType<typeof analyzeShine>,
  weight: ReturnType<typeof analyzeOilWeight>,
) {
  let category: string;
  if (overallScore >= 85) category = 'Премиум масло для волос';
  else if (overallScore >= 70) category = 'Питательное масло';
  else if (overallScore >= 55) category = 'Базовое масло';
  else category = 'Лёгкое масло для ежедневного ухода';

  let oneLiner: string;
  if (penetration.penetrating.length > 0 && shine.shineScore > 70) {
    oneLiner = 'Проникающее масло с эффектом салонного блеска';
  } else if (penetration.penetrating.length > 0) {
    oneLiner = 'Глубоко питает и восстанавливает волос';
  } else {
    oneLiner = 'Запечатывает влагу и разглаживает поверхность';
  }

  const explanationParts: string[] = [];
  if (penetration.penetrating.length > 0) {
    explanationParts.push(
      `${penetration.penetrating.length} проникающих масел питают волос изнутри.`,
    );
  }
  if (penetration.sealing.length > 0) {
    explanationParts.push(`${penetration.sealing.length} масел защищают и удерживают влагу.`);
  }
  if (shine.boosters.length > 0) {
    explanationParts.push(`Шайн-бустеры: ${shine.boosters.join(', ')}.`);
  }

  const bestFor = createHairVerdictList('Запечатывание влаги', 'Сухие кончики')
    .addWhen(penetration.penetrating.length > 0, 'Глубокое питание')
    .addWhen(shine.shineScore > 70, 'Блеск и антифриз');
  const avoidIf = createHairVerdictList().addWhen(
    weight.overall === 'very_heavy',
    'Тонкие/низкопористые волосы',
  );

  return buildHairVerdict({
    scenario: { category, oneLiner },
    parts: explanationParts,
    fallbackDetailedExplanation: 'Универсальное масло для поддержания мягкости и блеска.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Запечатывание влаги', 'Сухие кончики'],
  });
}

function generateNextSteps(profile: UserProfile, weight: ReturnType<typeof analyzeOilWeight>) {
  const steps: string[] = [
    'Наносите 2-4 капли на влажные или слегка сухие волосы',
    'Распределяйте от середины длины к кончикам, избегая корней',
    'Можно наносить на сухие волосы в качестве финиша',
  ];

  if (profile.hairType === 'curly' || profile.hairType === 'coily') {
    steps.push(
      "Используйте метод 'praying hands' или скручивание прядей для равномерного распределения",
    );
  }

  if (weight.overall === 'heavy' || weight.overall === 'very_heavy') {
    steps.push('Тяжёлое масло: используйте микродозу и только на кончиках 1-2 раза в неделю');
  }

  steps.push('Не смывайте — это leave-in продукт');
  return steps;
}

// ==========================================
// АНАЛИЗ МАСЛА
// ==========================================

export function analyzeHairOil(input: HairOilAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  const penetration = analyzePenetration(ingredients, dbMap);
  const weight = analyzeOilWeight(ingredients, dbMap);
  const shine = analyzeShine(ingredients, dbMap);
  const heatProtection = analyzeHeatProtection(ingredients, dbMap);
  const antioxidantProtection = analyzeAntioxidants(ingredients, dbMap);
  const scalpBenefits = analyzeScalpBenefits(ingredients, dbMap);
  const porosityFit = analyzePorosityFit(weight, penetration);

  const { overallScore: baseScore, weightsUsed } = calculateScoreFromManifest(
    'hair_oil',
    'default',
    [
      { id: 'penetration', score: penetration.score },
      { id: 'shine', score: shine.shineScore },
      { id: 'frizzControl', score: shine.frizzScore },
      { id: 'heatProtection', score: heatProtection.score },
      { id: 'uvAntioxidant', score: antioxidantProtection.uvProtectionScore },
    ],
  );
  const versatilityBonus =
    porosityFit.bestFor === 'all'
      ? calculateHeadroomScaledBonus(baseScore, 4, {
          maxBonus: 3,
          headroomFraction: 0.15,
        })
      : 0;
  const overallScore = Math.min(100, baseScore + versatilityBonus);

  const redFlags = detectRedFlags(ingredients, profile, weight, dbMap);
  const verdict = generateVerdict(overallScore, penetration, shine, weight);
  const nextSteps = generateNextSteps(profile, weight);

  return {
    productType: 'hair_oil',
    overallScore,
    dimensions: [
      {
        id: 'penetration',
        name: 'Проникновение',
        score: penetration.score,
        maxScore: 100,
        description:
          penetration.penetrating.length > 0
            ? `${penetration.penetrating.length} проникающих масел`
            : 'В основном запечатывающие масла',
        impact: penetration.penetrating.length > 0 ? 'positive' : 'neutral',
        weight: weightsUsed.penetration,
      },
      {
        id: 'sealing',
        name: 'Запечатывание',
        score: Math.min(100, 40 + penetration.sealing.length * 12),
        maxScore: 100,
        description:
          penetration.sealing.length > 0
            ? `${penetration.sealing.length} масел удерживают влагу`
            : 'Ограниченное запечатывание',
        impact: penetration.sealing.length > 0 ? 'positive' : 'neutral',
        // Поведение масла, а не отдельное измерение скоринга: на балл не влияет.
        weight: 0,
      },
      {
        id: 'shine',
        name: 'Блеск',
        score: shine.shineScore,
        maxScore: 100,
        description:
          shine.boosters.length > 0
            ? `Шайн-бустеры: ${shine.boosters.join(', ')}`
            : 'Блеск средней интенсивности',
        impact: shine.shineScore > 70 ? 'positive' : 'neutral',
        weight: weightsUsed.shine,
      },
      {
        id: 'frizz_control',
        name: 'Контроль пушистости',
        score: shine.frizzScore,
        maxScore: 100,
        description: 'Сглаживает кутикулу и снижает пушистость',
        impact: shine.frizzScore > 70 ? 'positive' : 'neutral',
        weight: weightsUsed.frizzControl,
      },
      {
        id: 'heat_protection',
        name: 'Термозащита',
        score: heatProtection.score,
        maxScore: 100,
        description: heatProtection.hasHeatProtection
          ? `Термозащита за счёт: ${heatProtection.protectants.join(', ')}`
          : 'Ограниченная термозащита',
        impact: heatProtection.hasHeatProtection ? 'positive' : 'neutral',
        weight: weightsUsed.heatProtection,
      },
      {
        id: 'uv_antioxidant',
        name: 'UV/антиоксидантная защита',
        score: antioxidantProtection.uvProtectionScore,
        maxScore: 100,
        description:
          antioxidantProtection.antioxidants.length > 0
            ? `${antioxidantProtection.antioxidants.length} антиоксидантных масел`
            : 'Без антиоксидантной поддержки',
        impact: antioxidantProtection.uvProtectionScore > 50 ? 'positive' : 'neutral',
        // 0.10 базового балла hair_oil приходились на это измерение, но строки
        // на экране не было — полоски показывали только 90 % посчитанного.
        weight: weightsUsed.uvAntioxidant,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      penetrationLevel: {
        penetratesHair: penetration.penetrating.length > 0,
        sealsOnly: penetration.penetrating.length === 0 && penetration.sealing.length > 0,
        penetratingOils: penetration.penetrating,
        sealingOils: penetration.sealing,
        oilsFound: [...penetration.penetrating, ...penetration.sealing],
        siliconesFound: [],
      },
      porosityFit,
      hairTypeFit: porosityFit,
      oilWeight: weight,
      shineAndFrizz: {
        antiFrizzIngredients: [...new Set([...penetration.penetrating, ...penetration.sealing])],
        shineBoosters: shine.boosters,
        score: shine.shineScore,
        shineScore: shine.shineScore,
        frizzControlScore: shine.frizzScore,
      },
      heatProtection: {
        hasHeatProtection: heatProtection.hasHeatProtection,
        protectants: heatProtection.protectants,
        score: heatProtection.score,
      },
      antioxidantProtection,
      scalpBenefits: {
        stimulatesGrowth: scalpBenefits.stimulatesGrowth,
        growthIngredients: scalpBenefits.growthIngredients,
        dhtBlockers: scalpBenefits.dhtBlockers || [],
        hasDhtBlockers: (scalpBenefits.dhtBlockers || []).length > 0,
        scalpHealthScore: scalpBenefits.scalpHealthScore,
      },
      proteinMoisture: {
        ratio:
          penetration.penetrating.length /
          Math.max(1, penetration.penetrating.length + penetration.sealing.length),
        category:
          penetration.penetrating.length > penetration.sealing.length
            ? 'balanced'
            : 'moisture_heavy',
        risk: 'low',
        proteinIngredients: [],
        moistureIngredients: penetration.sealing,
      },
    },
    verdict,
    nextSteps,
  };
}

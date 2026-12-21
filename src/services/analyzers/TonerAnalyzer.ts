/**
 * Toner Analyzer — специфичный анализатор для тонеров
 *
 * Проверяет:
 * 1. Основная функция (увлажнение vs astringent vs exfoliating)
 * 2. pH баланс (для кислотных тонеров)
 * 3. Наличие увлажняющих компонентов (глицерин, гиалурон)
 * 4. Отсутствие спиртов (astringent toners — outdated)
 * 5. Совместимость с рутиной
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  TonerProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { normalizeIngredientFunctions, hasNormalizedFunction } from '../../data/ingestRegistry';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

const TONER_HYDRATORS = [
  'hyaluronic acid',
  'sodium hyaluronate',
  'glycerin',
  'sorbitol',
  'butylene glycol',
  'propanediol',
  'beta-glucan',
  'panthenol',
  'sodium pca',
  'urea',
  'polyglutamic acid',
  'ceramide',
  'aloe',
  'betaine',
];

const TONER_SOOTHERS = [
  'centella',
  'aloe',
  'allantoin',
  'bisabolol',
  'chamomile',
  'calendula',
  'panthenol',
  'beta-glucan',
];

const TONER_EXFOLIANTS = [
  'glycolic acid',
  'salicylic acid',
  'lactic acid',
  'mandelic acid',
  'gluconolactone',
  'pha',
  'aha',
  'bha',
];

const TONER_PH_BALANCERS = [
  'niacinamide',
  'zinc',
  'citric acid',
  'phytic acid',
  'sodium citrate',
  'tromethamine',
];

const TONER_ASTRINGENTS = [
  'witch hazel',
  'alcohol denat',
  'sd alcohol',
  'ethanol',
  'astringent',
  'tightening',
];

const TONER_IRRITANTS = [
  'alcohol denat',
  'sd alcohol',
  'menthol',
  'eucalyptus',
  'peppermint',
  'camphor',
  'fragrance',
  'parfum',
];

const TONER_ACTIVES = {
  exfoliation: [
    'glycolic acid',
    'salicylic acid',
    'lactic acid',
    'mandelic acid',
    'gluconolactone',
    'pha',
  ],
  brightening: ['vitamin c', 'niacinamide', 'arbutin', 'licorice', 'kojic acid', 'tranexamic acid'],
  antiAging: ['peptide', 'adenosine', 'retinol', 'bakuchiol'],
  poreCare: ['bha', 'salicylic acid', 'niacinamide', 'zinc'],
  acne: ['tea tree', 'salicylic acid', 'centella asiatica', 'zinc pca'],
};

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface TonerAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  claimedPh?: number;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeToner(input: TonerAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, claimedPh } = input;
  const facts = buildTonerFacts(ingredients, dbMap);

  // 1. Определяем тип тонера
  const tonerType = analyzeTonerType(facts);

  // 2. Анализ увлажнения
  const hydrationAnalysis = analyzeTonerHydration(facts);

  // 3. Анализ pH
  const phAnalysis = analyzeTonerPH(facts, claimedPh, tonerType);

  // 4. Анализ раздражителей
  const irritantAnalysis = analyzeTonerIrritants(facts);

  // 5. Анализ активов
  const activesAnalysis = analyzeTonerActives(facts);

  // 6. Red flags
  const redFlags = collectTonerRedFlags(
    tonerType,
    phAnalysis,
    irritantAnalysis,
    facts,
    profile,
    ingredients,
    dbMap,
  );

  // 7. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'hydration_level',
      name: 'Уровень увлажнения',
      score: hydrationAnalysis.score,
      maxScore: 100,
      description: hydrationAnalysis.summary,
      impact: hydrationAnalysis.score > 50 ? 'positive' : 'neutral',
    },
    {
      id: 'ph_appropriateness',
      name: 'pH соответствие типу',
      score: phAnalysis.score,
      maxScore: 100,
      description: phAnalysis.summary,
      impact: phAnalysis.isOptimal
        ? 'positive'
        : phAnalysis.isWrongForType
          ? 'negative'
          : 'neutral',
    },
    {
      id: 'gentleness',
      name: 'Мягкость',
      score: Math.max(0, 100 - irritantAnalysis.score),
      maxScore: 100,
      description:
        irritantAnalysis.found.length === 0
          ? 'Нет раздражителей'
          : `${irritantAnalysis.found.length} раздражителя с суммарным риском ${irritantAnalysis.score}/100`,
      impact: irritantAnalysis.found.length > 0 ? 'negative' : 'positive',
    },
    {
      id: 'functional_benefits',
      name: 'Функциональные преимущества',
      score: activesAnalysis.score,
      maxScore: 100,
      description: activesAnalysis.summary,
      impact: activesAnalysis.found.length > 0 ? 'positive' : 'neutral',
    },
  ];

  // 8. Общий score через единый manifest/scoring engine
  const { overallScore } = calculateScoreFromManifest('toner', tonerType.primary, [
    { id: 'hydration', score: dimensions[0].score },
    { id: 'ph', score: dimensions[1].score },
    { id: 'gentleness', score: dimensions[2].score },
    { id: 'functional', score: dimensions[3].score },
  ]);

  // 9. Формируем профиль
  const typeSpecificProfile: TonerProfile = {
    tonerType: {
      primaryFunction: tonerType.primary,
      isHydrating: tonerType.isHydrating,
      isExfoliating: tonerType.isExfoliating,
      isAstringent: tonerType.isAstringent,
      isSoothing: tonerType.isSoothing,
    },
    formulationQuality: {
      hydrationScore: hydrationAnalysis.score,
      hasHumectants: hydrationAnalysis.hasHumectants,
      hasFilmFormers: hydrationAnalysis.hasFilmFormers,
      potentialStickiness: hydrationAnalysis.stickinessRisk,
    },
  };

  // 10. Вердикт
  const verdict = generateTonerVerdict(tonerType, hydrationAnalysis, phAnalysis, activesAnalysis);

  // 11. Рекомендации
  const nextSteps = generateTonerRecommendations(tonerType, phAnalysis);

  return {
    productType: 'toner',
    overallScore,
    dimensions,
    redFlags,
    typeSpecificProfile,
    verdict,
    nextSteps,
  };
}

// ═══════════════════════════════════════════════════════════════
//  АНАЛИЗАТОРЫ
// ═══════════════════════════════════════════════════════════════

type TonerPrimaryType =
  | 'hydrating'
  | 'exfoliating'
  | 'astringent'
  | 'soothing'
  | 'ph_balancing'
  | 'unknown';

type TonerFact = {
  ingredient: Ingredient;
  dbEntry?: IngredientDBEntry;
  normalizedName: string;
  positionWeight: number;
  functions: string[];
  declaredPct: number | null;
  isHydrator: boolean;
  isSoother: boolean;
  isExfoliant: boolean;
  isPhBalancer: boolean;
  isAstringent: boolean;
  isIrritant: boolean;
  isFilmFormer: boolean;
  functionalCategory: string | null;
};

function parseDeclaredPercent(concentration: string): number | null {
  if (!concentration) return null;
  const match = concentration.match(/(\d+[.,]?\d*)\s*%/);
  if (!match) return null;
  return Number.parseFloat(match[1].replace(',', '.'));
}

function getPositionWeight(position: number): number {
  if (position < 3) return 1.6;
  if (position < 6) return 1.2;
  if (position < 10) return 0.8;
  return 0.45;
}

function getProminenceWeight(ingredient: Ingredient): number {
  const declaredPct = parseDeclaredPercent(ingredient.concentration);
  if (declaredPct != null) {
    if (declaredPct >= 5) return 1.7;
    if (declaredPct >= 2) return 1.35;
    if (declaredPct >= 0.5) return 1.0;
    return 0.6;
  }

  return getPositionWeight(ingredient.position);
}

function hasNameMarker(name: string, markers: string[]): boolean {
  return markers.some((marker) => name.includes(marker));
}

function resolveFunctionalCategory(functions: string[], normalizedName: string): string | null {
  if (functions.includes('exfoliation')) return 'exfoliation';
  if (functions.includes('brightening')) return 'brightening';
  if (functions.includes('anti_aging')) return 'anti_aging';
  if (
    functions.includes('anti_acne') ||
    functions.includes('sebum_control') ||
    functions.includes('pore_care')
  )
    return 'poreCare';
  if (functions.includes('soothing') || functions.includes('anti_inflammatory')) return 'soothing';
  if (functions.includes('hydration') || functions.includes('barrier_repair')) return 'hydration';

  for (const [category, markers] of Object.entries(TONER_ACTIVES)) {
    if (hasNameMarker(normalizedName, markers)) {
      return category;
    }
  }

  return null;
}

function buildTonerFacts(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): TonerFact[] {
  return ingredients.map((ingredient) => {
    const normalizedName = normalizeIngredientName(ingredient.name);
    const dbEntry = dbMap.get(normalizedName);
    const functions = normalizeIngredientFunctions([
      ...(ingredient.functions || []),
      ...(dbEntry?.functions || []),
    ]);
    const name = normalizedName;
    const isHydrator =
      hasNormalizedFunction(functions, 'hydration') ||
      hasNormalizedFunction(functions, 'barrier_repair') ||
      dbEntry?.category === 'humectant' ||
      dbEntry?.category === 'moisturizer' ||
      hasNameMarker(name, TONER_HYDRATORS);
    const isSoother =
      hasNormalizedFunction(functions, 'soothing') ||
      hasNormalizedFunction(functions, 'anti_inflammatory') ||
      dbEntry?.category === 'soothing' ||
      hasNameMarker(name, TONER_SOOTHERS);
    const isExfoliant =
      hasNormalizedFunction(functions, 'exfoliation') ||
      hasNormalizedFunction(functions, 'anti_acne') ||
      hasNameMarker(name, TONER_EXFOLIANTS);
    const isPhBalancer =
      functions.includes('ph_adjuster') || hasNameMarker(name, TONER_PH_BALANCERS);
    const isAstringent = hasNameMarker(name, TONER_ASTRINGENTS);
    const isIrritant =
      dbEntry?.category === 'fragrance' ||
      dbEntry?.allergenFlag === true ||
      dbEntry?.rating === 'bad' ||
      hasNameMarker(name, TONER_IRRITANTS);
    const isFilmFormer = ['polyquaternium', 'pvp', 'carbomer', 'xanthan gum'].some((marker) =>
      name.includes(marker),
    );

    return {
      ingredient,
      dbEntry,
      normalizedName,
      positionWeight: getProminenceWeight(ingredient),
      functions,
      declaredPct: parseDeclaredPercent(ingredient.concentration),
      isHydrator,
      isSoother,
      isExfoliant,
      isPhBalancer,
      isAstringent,
      isIrritant,
      isFilmFormer,
      functionalCategory: resolveFunctionalCategory(functions, name),
    };
  });
}

function analyzeTonerType(facts: TonerFact[]): {
  primary: TonerPrimaryType;
  isHydrating: boolean;
  isExfoliating: boolean;
  isAstringent: boolean;
  isSoothing: boolean;
  isPhBalancing: boolean;
  scores: Record<TonerPrimaryType, number>;
} {
  const scores: Record<TonerPrimaryType, number> = {
    hydrating: 0,
    exfoliating: 0,
    astringent: 0,
    soothing: 0,
    ph_balancing: 0,
    unknown: 0,
  };

  for (const fact of facts) {
    if (fact.isHydrator) scores.hydrating += fact.positionWeight * 1.2;
    if (fact.isSoother) scores.soothing += fact.positionWeight * 1.25;
    if (fact.isExfoliant) scores.exfoliating += fact.positionWeight * 1.35;
    if (fact.isPhBalancer) scores.ph_balancing += fact.positionWeight;
    if (fact.isAstringent) scores.astringent += fact.positionWeight * 1.1;
  }

  // WHY: чисто astringent-тонеры не должны выигрывать только за счет
  // спирта/гамамелиса, если формула одновременно имеет сильный soothing/hydrating костяк.
  scores.astringent -= scores.hydrating * 0.25;
  scores.astringent -= scores.soothing * 0.2;

  const entries = (Object.entries(scores) as Array<[TonerPrimaryType, number]>)
    .filter(([type]) => type !== 'unknown')
    .sort((left, right) => right[1] - left[1]);
  const [primary, primaryScore] = entries[0] ?? ['unknown', 0];

  return {
    primary: primaryScore >= 1.3 ? primary : 'unknown',
    isHydrating: scores.hydrating >= 1.6,
    isExfoliating: scores.exfoliating >= 1.2,
    isAstringent: scores.astringent >= 1.2,
    isSoothing: scores.soothing >= 1.2,
    isPhBalancing: scores.ph_balancing >= 1.1,
    scores,
  };
}

function analyzeTonerHydration(facts: TonerFact[]): {
  score: number;
  hydrators: number;
  hasHumectants: boolean;
  hasFilmFormers: boolean;
  stickinessRisk: boolean;
  summary: string;
} {
  const hydratorFacts = facts.filter((fact) => fact.isHydrator);
  const hasFilmFormers = facts.some((fact) => fact.isFilmFormer);
  const hydrationWeight = hydratorFacts.reduce((sum, fact) => sum + fact.positionWeight, 0);
  const humectantHighlights = hydratorFacts.slice(0, 3).map((fact) => fact.ingredient.name);
  const stickinessRisk = hydrationWeight > 4.8 && !hasFilmFormers;

  let score = 20 + hydrationWeight * 18;
  if (facts.some((fact) => fact.isSoother && fact.positionWeight >= 0.8)) {
    score += 8;
  }
  if (stickinessRisk) {
    score -= 8;
  }

  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    hydrators: hydratorFacts.length,
    hasHumectants: hydratorFacts.length > 0,
    hasFilmFormers,
    stickinessRisk,
    summary:
      humectantHighlights.length > 0
        ? `Опорное увлажнение: ${humectantHighlights.join(', ')}`
        : 'Выраженного увлажняющего каркаса не видно',
  };
}

function analyzeTonerPH(
  facts: TonerFact[],
  claimedPh: number | undefined,
  tonerType: ReturnType<typeof analyzeTonerType>,
): {
  score: number;
  isOptimal: boolean;
  isWrongForType: boolean;
  summary: string;
  inferredFromFormula: boolean;
} {
  // Если заявлен pH
  if (claimedPh !== undefined) {
    let isOptimal = false;
    let isWrong = false;

    if (tonerType.isExfoliating) {
      isOptimal = claimedPh >= 3.0 && claimedPh <= 4.0;
      isWrong = claimedPh > 5.0;
    } else {
      isOptimal = claimedPh >= 5.0 && claimedPh <= 6.5;
      isWrong = claimedPh < 4.5 || claimedPh > 7.0;
    }

    return {
      score: isOptimal ? 100 : isWrong ? 40 : 70,
      isOptimal,
      isWrongForType: isWrong,
      summary: isOptimal
        ? `pH ${claimedPh} — идеально для ${tonerType.isExfoliating ? 'кислотного' : 'обычного'} тонера`
        : `pH ${claimedPh} — ${isWrong ? 'неподходящий' : 'приемлемый'}`,
      inferredFromFormula: false,
    };
  }

  const acidWeight = facts
    .filter((fact) => fact.isExfoliant && fact.positionWeight >= 0.8)
    .reduce((sum, fact) => sum + fact.positionWeight, 0);
  const alkalineSupport = facts
    .filter((fact) =>
      ['sodium hydroxide', 'triethanolamine', 'tromethamine'].some((marker) =>
        fact.normalizedName.includes(marker),
      ),
    )
    .reduce((sum, fact) => sum + fact.positionWeight, 0);
  const acidBufferSupport = facts
    .filter((fact) =>
      ['citric acid', 'phytic acid', 'gluconolactone', 'lactic acid'].some((marker) =>
        fact.normalizedName.includes(marker),
      ),
    )
    .reduce((sum, fact) => sum + fact.positionWeight, 0);

  if (tonerType.isExfoliating) {
    const likelyWorkingAcid = acidWeight >= 1.2;
    const likelyTooBuffered = alkalineSupport > acidBufferSupport + 0.5;
    return {
      score: likelyWorkingAcid ? (likelyTooBuffered ? 55 : 72) : 50,
      // ENG-07: без заявленного pH нельзя утверждать «оптимальный» или
      // «неправильный» pH — позиционная эвристика даёт только осторожный
      // качественный сигнал. Critical-флаг «кислоты не работают» допустим
      // только по заявленному брендом pH.
      isOptimal: false,
      isWrongForType: false,
      summary: likelyWorkingAcid
        ? likelyTooBuffered
          ? 'По составу тонер выглядит пере-buffered: кислоты есть, но pH может быть слишком мягким для выраженной эксфолиации. Точный pH без заявления бренда неизвестен.'
          : 'По составу виден кислотный профиль, который может поддерживать рабочий pH-диапазон. Точный pH без заявления бренда неизвестен.'
        : 'Без заявленного pH вывод по кислотности остается ограниченным.',
      inferredFromFormula: true,
    };
  }

  const harshAlkaline = alkalineSupport >= 1.2;
  return {
    score: harshAlkaline ? 55 : 68,
    // ENG-07: то же правило — без заявленного pH не утверждаем оптимальность.
    isOptimal: false,
    isWrongForType: false,
    summary: harshAlkaline
      ? 'pH не указан, а по составу есть ощутимый щелочной буфер — мягкость тонера может быть ниже ожидаемой.'
      : 'pH не указан, но формула не выглядит явно конфликтной для обычного тонера.',
    inferredFromFormula: true,
  };
}

function analyzeTonerIrritants(facts: TonerFact[]): {
  found: string[];
  score: number;
  weightedCount: number;
} {
  const found = new Set<string>();
  let weightedScore = 0;

  for (const fact of facts) {
    if (!fact.isIrritant) continue;
    found.add(fact.ingredient.name);

    const earlyBoost = fact.ingredient.position < 5 ? 1.25 : 0.85;
    weightedScore += fact.positionWeight * 18 * earlyBoost;
    if (
      fact.normalizedName.includes('alcohol denat') ||
      fact.normalizedName.includes('sd alcohol')
    ) {
      weightedScore += fact.ingredient.position < 4 ? 10 : 4;
    }
  }

  return {
    found: Array.from(found),
    score: Math.max(0, Math.min(100, Math.round(weightedScore))),
    weightedCount: Math.round(weightedScore / 20),
  };
}

function analyzeTonerActives(facts: TonerFact[]): {
  found: string[];
  score: number;
  summary: string;
  categories: string[];
} {
  const found = new Set<string>();
  const categories = new Set<string>();
  let weightedActives = 0;

  for (const fact of facts) {
    if (!fact.functionalCategory) continue;
    found.add(fact.ingredient.name);
    categories.add(fact.functionalCategory);
    weightedActives += fact.positionWeight;
    if (fact.declaredPct != null && fact.declaredPct >= 2) {
      weightedActives += 0.4;
    }
  }

  let score = 22 + weightedActives * 18 + categories.size * 6;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const categoryList = Array.from(categories);
  const foundList = Array.from(found);
  const summary =
    foundList.length === 0
      ? 'Нет заметных функциональных активов'
      : `${foundList.length} функциональных сигнала: ${categoryList.join(', ')}`;

  return { found: foundList, score, summary, categories: categoryList };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectTonerRedFlags(
  tonerType: ReturnType<typeof analyzeTonerType>,
  phAnalysis: ReturnType<typeof analyzeTonerPH>,
  irritantAnalysis: ReturnType<typeof analyzeTonerIrritants>,
  facts: TonerFact[],
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Astringent с алкоголем — устаревший подход
  if (tonerType.isAstringent) {
    const hasAlcohol = facts.some(
      (fact) =>
        fact.normalizedName.includes('alcohol denat') || fact.normalizedName.includes('sd alcohol'),
    );
    if (hasAlcohol) {
      flags.push({
        id: 'alcohol_astringent',
        severity: 'warning',
        message: 'Астрингентный тонер с алкоголем — устаревшая формула',
        recommendation: 'Алкоголь сушит кожу и разрушает барьер. Используйте увлажняющий тонер.',
      });
    }
  }

  // Кислотный тонер с неправильным pH
  if (tonerType.isExfoliating && phAnalysis.isWrongForType) {
    flags.push({
      id: 'wrong_ph_acid',
      severity: 'critical',
      message: 'pH кислотного тонера слишком высокий — кислоты не работают',
      recommendation:
        'Для AHA/BHA pH должен быть 3.0-4.0. При pH > 5.0 эффективность резко падает.',
    });
  }

  // Слишком много раздражителей
  if (irritantAnalysis.score >= 35 || irritantAnalysis.found.length >= 2) {
    flags.push({
      id: 'many_irritants',
      severity: 'warning',
      message: `${irritantAnalysis.found.length} раздражителей — риск сенсибилизации`,
      recommendation: 'Уберите ментол, спирт или сильные эфирные масла',
    });
  }

  // WHY: ранний сушащий спирт — факт формулы, важный для сухой и реактивной
  // кожи. Раньше флаг поднимался только если в профиле стоял dry/high
  // sensitivity — теперь он виден всем, кто читает разбор.
  if (
    facts.some(
      (fact) =>
        fact.ingredient.position < 5 &&
        (fact.normalizedName.includes('alcohol denat') ||
          fact.normalizedName.includes('sd alcohol')),
    )
  ) {
    flags.push({
      id: 'early_drying_alcohol',
      severity: 'warning',
      message: 'Сушащий спирт стоит слишком высоко в составе для сухой/чувствительной кожи',
      recommendation:
        'Для ежедневного тонера лучше выбирать более мягкую водную основу с увлажняющими и успокаивающими компонентами.',
    });
  }

  // Нет функции
  if (!tonerType.isHydrating && !tonerType.isExfoliating && !tonerType.isSoothing) {
    flags.push({
      id: 'no_clear_function',
      severity: 'info',
      message: 'Тонер без явной функции (только вода + консерванты?)',
      recommendation: 'Добавьте глицерин или гиалуроновую кислоту для увлажнения',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateTonerVerdict(
  tonerType: ReturnType<typeof analyzeTonerType>,
  hydrationAnalysis: ReturnType<typeof analyzeTonerHydration>,
  phAnalysis: ReturnType<typeof analyzeTonerPH>,
  activesAnalysis: ReturnType<typeof analyzeTonerActives>,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;

  switch (tonerType.primary) {
    case 'exfoliating':
      category = 'Кислотный тонер (Acid Toner)';
      oneLiner = 'Ежедневная эксфолиация — использовать с осторожностью';
      break;
    case 'astringent':
      category = 'Астрингентный тонер';
      oneLiner = 'Сужает поры (временно) — может сушить';
      break;
    case 'soothing':
      category = 'Успокаивающий тонер';
      oneLiner = 'Снимает покраснения и воспаления';
      break;
    case 'hydrating':
      category = 'Увлажняющий тонер';
      oneLiner = 'Essence-like toner — первый шаг увлажнения';
      break;
    default:
      category = 'Базовый тонер';
      oneLiner = 'Подготовка кожи к последующему уходу';
  }

  const parts: string[] = [];
  // Роль тонера в рутине — баланс после очищения; фиксируем это в вердикте
  // всегда, а не только в fallback-ветке.
  parts.push('Тонер для баланса кожи после очищения.');
  if (hydrationAnalysis.score > 70) parts.push('Отличное увлажнение.');
  if (phAnalysis.isOptimal)
    parts.push(
      phAnalysis.inferredFromFormula
        ? 'По составу pH-профиль выглядит логичным для своей задачи.'
        : 'Оптимальный pH.',
    );
  if (activesAnalysis.found.length > 0)
    parts.push(`Содержит ${activesAnalysis.found.length} заметных функциональных сигнала.`);

  const bestFor = createFaceVerdictList()
    .addWhen(tonerType.isHydrating, 'Сухая и обезвоженная кожа')
    .addWhen(tonerType.isExfoliating, 'Тусклая кожа, неровная текстура')
    .addWhen(tonerType.isSoothing, 'Чувствительная, раздраженная кожа')
    .addWhen(tonerType.isAstringent, 'Жирная кожа (с осторожностью)');
  const avoidIf = createFaceVerdictList()
    .addWhen(tonerType.isAstringent, 'Сухая/чувствительная кожа')
    .addWhen(tonerType.isExfoliating, 'Использование с другими кислотами (переэксфолиация)');

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    parts,
    fallbackDetailedExplanation: 'Тонер для баланса кожи после очищения.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateTonerRecommendations(
  tonerType: ReturnType<typeof analyzeTonerType>,
  phAnalysis: ReturnType<typeof analyzeTonerPH>,
): string[] {
  const recs: string[] = [];

  // Базовые
  recs.push('Наносите на чистую, слегка влажную кожу');
  recs.push('Дайте впитаться 1-2 минуты перед следующим продуктом');

  // Способ нанесения
  if (tonerType.isHydrating) {
    recs.push('Можно наносить в 3-7 слоев (7-skin method) для интенсивного увлажнения');
  }

  if (tonerType.isExfoliating) {
    recs.push('Начните с 2-3 раз в неделю');
    recs.push('Не используйте с ретинолом или витамином C в одной рутине');
  }

  // pH
  if (phAnalysis.isOptimal && tonerType.isExfoliating) {
    recs.push('Ждите 20-30 минут перед нанесением ретинола (передержка pH)');
  }

  // Общие советы по переносимости — без данных профиля
  if (tonerType.isExfoliating) {
    recs.push('При чувствительной коже сначала тестируйте на шее перед использованием на лице');
  }

  return recs;
}

// Экспорты
export { TONER_HYDRATORS, TONER_ACTIVES, TONER_SOOTHERS, TONER_EXFOLIANTS };

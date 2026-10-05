/**
 * Face Oil Analyzer — специфичный анализатор для масел для лица
 *
 * Проверяет:
 * 1. Профиль жирных кислот (олеиновая vs линолевая)
 * 2. Скорость окисления (линолевая — быстро, олеиновая — медленно)
 * 3. Наличие антиоксидантов (защита от прогоркания)
 * 4. Комедогенность (марихуана vs миндаль)
 * 5. Подходит ли типу кожи (жирной vs сухой)
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  FaceOilProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  МАСЛА И ИХ ХАРАКТЕРИСТИКИ
// ═══════════════════════════════════════════════════════════════

// Масла богатые линолевой кислотой (omega-6, быстрое впитывание)
const LINOLEIC_RICH_OILS = [
  { name: 'safflower oil', linoleic: 70, oleic: 15, stability: 'medium', comedogenic: 0 },
  { name: 'sunflower oil', linoleic: 65, oleic: 20, stability: 'medium', comedogenic: 0 },
  { name: 'grapeseed oil', linoleic: 70, oleic: 16, stability: 'low', comedogenic: 2 },
  { name: 'evening primrose oil', linoleic: 70, oleic: 10, stability: 'low', comedogenic: 2 },
  { name: 'black currant seed oil', linoleic: 45, oleic: 15, stability: 'low', comedogenic: 1 },
  { name: 'borage oil', linoleic: 40, oleic: 20, stability: 'low', comedogenic: 2 },
  { name: 'rosehip oil', linoleic: 40, oleic: 15, stability: 'low', comedogenic: 1 },
  { name: 'hemp seed oil', linoleic: 55, oleic: 12, stability: 'low', comedogenic: 0 },
  { name: 'pumpkin seed oil', linoleic: 50, oleic: 30, stability: 'medium', comedogenic: 2 },
  { name: 'watermelon seed oil', linoleic: 60, oleic: 15, stability: 'medium', comedogenic: 0 },
];

// Масла богатые олеиновой кислотой (omega-9, медленное впитывание)
const OLEIC_RICH_OILS = [
  { name: 'olive oil', linoleic: 10, oleic: 75, stability: 'high', comedogenic: 2 },
  { name: 'avocado oil', linoleic: 12, oleic: 70, stability: 'high', comedogenic: 2 },
  { name: 'sweet almond oil', linoleic: 25, oleic: 65, stability: 'medium', comedogenic: 2 },
  { name: 'apricot kernel oil', linoleic: 30, oleic: 60, stability: 'medium', comedogenic: 2 },
  { name: 'peach kernel oil', linoleic: 30, oleic: 60, stability: 'medium', comedogenic: 2 },
  { name: 'macadamia oil', linoleic: 2, oleic: 80, stability: 'high', comedogenic: 2 },
  { name: 'camellia oil', linoleic: 10, oleic: 80, stability: 'high', comedogenic: 1 },
  { name: 'marula oil', linoleic: 5, oleic: 75, stability: 'high', comedogenic: 0 },
  { name: 'baobab oil', linoleic: 5, oleic: 35, stability: 'high', comedogenic: 2 },
];

// Сбалансированные масла
const BALANCED_OILS = [
  {
    name: 'jojoba oil',
    linoleic: 5,
    oleic: 10,
    stability: 'very_high',
    comedogenic: 2,
    note: 'actually a wax ester',
  },
  {
    name: 'squalane',
    linoleic: 0,
    oleic: 0,
    stability: 'very_high',
    comedogenic: 0,
    note: 'saturated hydrocarbon',
  },
  { name: 'argan oil', linoleic: 35, oleic: 45, stability: 'medium', comedogenic: 0 },
  { name: 'sea buckthorn oil', linoleic: 10, oleic: 30, stability: 'medium', comedogenic: 1 },
  { name: 'tamanu oil', linoleic: 30, oleic: 40, stability: 'high', comedogenic: 2 },
  { name: 'pomegranate seed oil', linoleic: 10, oleic: 10, stability: 'medium', comedogenic: 1 },
];

// Антиоксиданты для стабилизации масел
const OIL_STABILIZERS = [
  'vitamin e',
  'tocopherol',
  'rosemary extract',
  'rosmarinus officinalis',
  'beta-carotene',
  'ascorbyl palmitate',
  'bht',
  'bha',
];

// Проблемные для жирной кожи масла (высоко-комедогенные)
const ACNE_RISKY_OILS = [
  'coconut oil',
  'cocoa butter',
  'palm oil',
  'wheat germ oil',
  'isopropyl myristate',
  'cocoa seed butter',
  'cocos nucifera',
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface FaceOilAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeFaceOil(input: FaceOilAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // 1. Анализ масел
  const oilAnalysis = analyzeOils(ingredients, dbMap);

  // 2. Анализ антиоксидантов/стабилизаторов
  const stabilityAnalysis = analyzeOilStability(ingredients);

  // 3. Проверка комедогенности
  const comedogenicAnalysis = analyzeComedogenicity(ingredients, oilAnalysis, dbMap);

  // 4. Совместимость с типом кожи
  const skinTypeMatch = analyzeSkinTypeCompatibility(oilAnalysis, profile);

  // 5. Red flags
  const redFlags = collectFaceOilRedFlags(
    oilAnalysis,
    stabilityAnalysis,
    comedogenicAnalysis,
    profile,
    ingredients,
    dbMap,
  );

  // 6. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'fatty_acid_balance',
      name: 'Баланс жирных кислот',
      score: oilAnalysis.balanceScore,
      maxScore: 100,
      description: `${oilAnalysis.linoleicDominant ? 'Линолевая (omega-6) доминирует' : oilAnalysis.oleicDominant ? 'Олеиновая (omega-9) доминирует' : 'Сбалансированный профиль'}`,
      impact: oilAnalysis.linoleicDominant
        ? 'positive'
        : oilAnalysis.oleicDominant
          ? 'neutral'
          : 'positive',
    },
    {
      id: 'oxidation_stability',
      name: 'Стабильность к окислению',
      score: stabilityAnalysis.score,
      maxScore: 100,
      description: stabilityAnalysis.hasAntioxidants
        ? `${stabilityAnalysis.antioxidants.length} антиоксидантов — защита от прогоркания`
        : 'Нет антиоксидантов — риск быстрого окисления',
      impact: stabilityAnalysis.hasAntioxidants
        ? 'positive'
        : stabilityAnalysis.isUnstable
          ? 'negative'
          : 'neutral',
    },
    {
      id: 'comedogenicity',
      name: 'Комедогенность',
      score: 100 - comedogenicAnalysis.score,
      maxScore: 100,
      description: comedogenicAnalysis.isSafeForAcne
        ? 'Безопасно для акне-кожи'
        : `${comedogenicAnalysis.comedogenicOils} потенциально комедогенных масел`,
      impact: comedogenicAnalysis.isSafeForAcne ? 'positive' : 'negative',
    },
    {
      id: 'absorption_speed',
      name: 'Скорость впитывания',
      score: oilAnalysis.absorptionScore,
      maxScore: 100,
      description: oilAnalysis.fastAbsorbing
        ? 'Быстрое впитывание (линолевая доминация)'
        : oilAnalysis.slowAbsorbing
          ? 'Медленное впитывание (олеиновая доминация)'
          : 'Умеренное впитывание',
      impact: 'neutral',
    },
  ];

  // 7. Общий score через единый manifest/scoring engine
  let overallScore = calculateScoreFromManifest('face_oil', 'default', [
    { id: 'fattyAcidBalance', score: oilAnalysis.balanceScore },
    { id: 'oxidationStability', score: stabilityAnalysis.score },
    { id: 'comedogenicity', score: 100 - comedogenicAnalysis.score },
    { id: 'absorption', score: oilAnalysis.absorptionScore },
  ]).overallScore;

  // Капы
  let safetyCap = 100;
  if (comedogenicAnalysis.comedogenicOils >= 2) {
    overallScore = Math.min(overallScore, 50); // Heavily comedogenic
    safetyCap = 50;
  }

  // 8. Формируем профиль
  const typeSpecificProfile: FaceOilProfile = {
    fattyAcidProfile: {
      oleicAcidDominant: oilAnalysis.oleicDominant,
      linoleicAcidRich: oilAnalysis.linoleicDominant,
      balanced: oilAnalysis.isBalanced,
      score: oilAnalysis.balanceScore,
    },
    comedogenicity: {
      overallScore: comedogenicAnalysis.score,
      highComedogenicOils: oilAnalysis.foundOils
        .filter((o) => o.linoleic < 30 && o.oleic > 60)
        .map((o) => o.name),
      nonComedogenicOils: oilAnalysis.foundOils.filter((o) => o.linoleic > 50).map((o) => o.name),
    },
    absorptionRate: {
      dryOils: oilAnalysis.fastAbsorbing ? oilAnalysis.foundOils.map((o) => o.name) : [],
      heavyOils: oilAnalysis.slowAbsorbing ? oilAnalysis.foundOils.map((o) => o.name) : [],
      score: oilAnalysis.absorptionScore,
    },
    oxidationStability: {
      stableOils: oilAnalysis.stableOils,
      unstableOils: oilAnalysis.unstableOils,
      antioxidantsPresent: stabilityAnalysis.antioxidants,
      score: stabilityAnalysis.score,
    },
  };

  // 9. Вердикт
  const verdict = generateFaceOilVerdict(
    oilAnalysis,
    stabilityAnalysis,
    comedogenicAnalysis,
    skinTypeMatch,
  );

  // 10. Рекомендации
  const nextSteps = generateFaceOilRecommendations(oilAnalysis, stabilityAnalysis, profile);

  return {
    productType: 'face_oil',
    overallScore,
    safetyCap,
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

function analyzeOils(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  foundOils: { name: string; linoleic: number; oleic: number; stability: string }[];
  linoleicDominant: boolean;
  oleicDominant: boolean;
  isBalanced: boolean;
  balanceScore: number;
  fastAbsorbing: boolean;
  slowAbsorbing: boolean;
  absorptionScore: number;
  stableOils: string[];
  unstableOils: string[];
} {
  const foundOils: { name: string; linoleic: number; oleic: number; stability: string }[] = [];
  const stableOils: string[] = [];
  const unstableOils: string[] = [];

  for (const ing of ingredients) {
    // Учитываем алиасы записи (общие имена масел), а не только ing.name — иначе
    // INCI-имена («Helianthus Annuus Seed Oil») не матчили бы общие ключи списка.
    const dbEntry = dbMap.get(ing.name.toLowerCase());
    const name = (ing.name + ' ' + (dbEntry?.aliases?.join(' ') ?? '')).toLowerCase();

    // Проверяем все категории масел
    const allOils = [...LINOLEIC_RICH_OILS, ...OLEIC_RICH_OILS, ...BALANCED_OILS];
    for (const oil of allOils) {
      if (name.includes(oil.name)) {
        foundOils.push({
          name: oil.name,
          linoleic: oil.linoleic,
          oleic: oil.oleic,
          stability: oil.stability,
        });

        if (oil.stability === 'high' || oil.stability === 'very_high') {
          stableOils.push(oil.name);
        } else if (oil.stability === 'low') {
          unstableOils.push(oil.name);
        }
      }
    }
  }

  // Рассчитываем средние значения
  const avgLinoleic =
    foundOils.length > 0 ? foundOils.reduce((sum, o) => sum + o.linoleic, 0) / foundOils.length : 0;
  const avgOleic =
    foundOils.length > 0 ? foundOils.reduce((sum, o) => sum + o.oleic, 0) / foundOils.length : 0;

  const linoleicDominant = avgLinoleic > avgOleic && avgLinoleic > 40;
  const oleicDominant = avgOleic > avgLinoleic && avgOleic > 50;
  const isBalanced = !linoleicDominant && !oleicDominant && foundOils.length > 0;

  // Скорость впитывания
  const fastAbsorbing = linoleicDominant;
  const slowAbsorbing = oleicDominant;
  let absorptionScore = 50;
  if (fastAbsorbing) absorptionScore = 85;
  else if (slowAbsorbing) absorptionScore = 30;
  else absorptionScore = 60;

  // Оценка баланса
  let balanceScore = 50;
  if (isBalanced) balanceScore = 90;
  else if (linoleicDominant)
    balanceScore = 80; // Хорошо для большинства
  else if (oleicDominant) balanceScore = 60; // Может быть проблемой для некоторых

  return {
    foundOils,
    linoleicDominant,
    oleicDominant,
    isBalanced,
    balanceScore,
    fastAbsorbing,
    slowAbsorbing,
    absorptionScore,
    stableOils,
    unstableOils,
  };
}

function analyzeOilStability(ingredients: Ingredient[]): {
  score: number;
  hasAntioxidants: boolean;
  antioxidants: string[];
  isUnstable: boolean;
} {
  const antioxidants: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (OIL_STABILIZERS.some((s) => name.includes(s))) {
      antioxidants.push(ing.name);
    }
  }

  const hasAntioxidants = antioxidants.length > 0;
  const isUnstable = antioxidants.length === 0;

  let score = 50;
  score += antioxidants.length * 15;
  score = Math.min(100, score);

  return { score, hasAntioxidants, antioxidants, isUnstable };
}

function analyzeComedogenicity(
  ingredients: Ingredient[],
  oilAnalysis: ReturnType<typeof analyzeOils>,
  dbMap: Map<string, IngredientDBEntry>,
): {
  score: number;
  isSafeForAcne: boolean;
  comedogenicOils: number;
} {
  let comedogenicCount = 0;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);
    if (
      ACNE_RISKY_OILS.some((o) => name.includes(o)) ||
      (dbEntry && dbEntry.comedogenic !== null && dbEntry.comedogenic >= 4)
    ) {
      comedogenicCount++;
    }
  }

  // Проверяем по данным из oilAnalysis
  const highComedogenicOils = oilAnalysis.foundOils.filter((o) => {
    const oilData = [...LINOLEIC_RICH_OILS, ...OLEIC_RICH_OILS, ...BALANCED_OILS].find(
      (od) => od.name === o.name,
    );
    return oilData && oilData.comedogenic >= 2;
  }).length;

  const totalComedogenic = comedogenicCount + highComedogenicOils;

  return {
    score: totalComedogenic * 25,
    isSafeForAcne: totalComedogenic === 0,
    comedogenicOils: totalComedogenic,
  };
}

function analyzeSkinTypeCompatibility(
  oilAnalysis: ReturnType<typeof analyzeOils>,
  profile: UserProfile,
): { score: number; warnings: string[] } {
  const warnings: string[] = [];
  let score = 80;

  if (profile.skinType === 'oily' || profile.concerns?.includes('acne')) {
    if (oilAnalysis.oleicDominant) {
      score -= 20;
      warnings.push('Олеиновая кислота может усугубить акне у некоторых людей');
    }
    if (!oilAnalysis.linoleicDominant) {
      score -= 10;
      warnings.push('Для жирной кожи лучше масла с высоким содержанием линолевой кислоты');
    }
  }

  if (profile.skinType === 'dry') {
    if (oilAnalysis.fastAbsorbing) {
      warnings.push(
        'Быстро впитывающиеся масла могут быть недостаточно увлажняющими для сухой кожи',
      );
    }
  }

  return { score: Math.max(0, score), warnings };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectFaceOilRedFlags(
  oilAnalysis: ReturnType<typeof analyzeOils>,
  stabilityAnalysis: ReturnType<typeof analyzeOilStability>,
  comedogenicAnalysis: ReturnType<typeof analyzeComedogenicity>,
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Нет антиоксидантов при нестабильных маслах
  if (stabilityAnalysis.isUnstable && oilAnalysis.unstableOils.length > 0) {
    flags.push({
      id: 'unstable_no_antioxidants',
      severity: 'warning',
      message: `Нестабильные масла (${oilAnalysis.unstableOils.join(', ')}) без антиоксидантов`,
      recommendation: 'Добавьте витамин E или экстракт розмарина для защиты от окисления',
    });
  }

  // Комедогенные масла для акне-кожи
  if (
    (profile.skinType === 'oily' || profile.concerns?.includes('acne')) &&
    !comedogenicAnalysis.isSafeForAcne
  ) {
    flags.push({
      id: 'comedogenic_for_acne',
      severity: 'warning',
      message: 'Комедогенные масла для проблемной кожи',
      recommendation:
        'Замените на squalane, hemp seed oil или grapeseed oil (низкая комедогенность)',
    });
  }

  // Только олеиновые масла
  if (oilAnalysis.oleicDominant && oilAnalysis.foundOils.length > 0) {
    flags.push({
      id: 'oleic_dominant',
      severity: 'info',
      message: 'Высокое содержание олеиновой кислоты',
      recommendation:
        'Олеиновая кислота может разрушать кожный барьер у некоторых. Добавьте масла с линолевой кислотой.',
    });
  }

  // Нет масел вообще
  if (oilAnalysis.foundOils.length === 0) {
    flags.push({
      id: 'no_oils',
      severity: 'critical',
      message: 'Не обнаружены масла',
      recommendation: 'Это не масляный продукт. Проверьте состав.',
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

function generateFaceOilVerdict(
  oilAnalysis: ReturnType<typeof analyzeOils>,
  stabilityAnalysis: ReturnType<typeof analyzeOilStability>,
  comedogenicAnalysis: ReturnType<typeof analyzeComedogenicity>,
  _skinTypeMatch: ReturnType<typeof analyzeSkinTypeCompatibility>,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;

  if (oilAnalysis.linoleicDominant) {
    category = 'Dry oil (быстрое впитывание)';
    oneLiner = 'Богат линолевой кислотой — отлично для жирной и акне-кожи';
  } else if (oilAnalysis.oleicDominant) {
    category = 'Rich oil (медленное впитывание)';
    oneLiner = 'Богат олеиновой кислотой — питательный, для сухой кожи';
  } else if (oilAnalysis.isBalanced) {
    category = 'Balanced oil blend';
    oneLiner = 'Сбалансированный профиль жирных кислот';
  } else {
    category = 'Face oil';
    oneLiner = 'Смесь масел для ухода за кожей';
  }

  const parts: string[] = [];
  if (stabilityAnalysis.hasAntioxidants) parts.push('Защищен от окисления.');
  if (comedogenicAnalysis.isSafeForAcne) parts.push('Безопасен для акне-кожи.');
  if (oilAnalysis.linoleicDominant) parts.push('Восполняет дефицит линолевой кислоты в коже.');

  return {
    category,
    oneLiner,
    detailedExplanation: parts.join(' ') || 'Масляная сыворотка для ухода за кожей.',
    bestFor: [
      oilAnalysis.linoleicDominant ? 'Жирная, акне-предрасположенная кожа' : '',
      oilAnalysis.oleicDominant ? 'Сухая, зрелая кожа' : '',
      oilAnalysis.isBalanced ? 'Все типы кожи' : '',
    ].filter(Boolean),
    avoidIf: [
      oilAnalysis.oleicDominant && !comedogenicAnalysis.isSafeForAcne
        ? 'Акне-предрасположенная кожа (может усугубить)'
        : '',
      !stabilityAnalysis.hasAntioxidants && oilAnalysis.unstableOils.length > 0
        ? 'Долгое хранение (риск прогоркания)'
        : '',
    ].filter(Boolean),
  };
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateFaceOilRecommendations(
  oilAnalysis: ReturnType<typeof analyzeOils>,
  stabilityAnalysis: ReturnType<typeof analyzeOilStability>,
  profile: UserProfile,
): string[] {
  const recs: string[] = [];

  // Базовые
  recs.push('Наносите на влажную кожу (после тонера/эссенции) для лучшего впитывания');
  recs.push('2-5 капель достаточно для всего лица');
  recs.push('Можно смешать с кремом для легкой текстуры');

  // Хранение
  if (!stabilityAnalysis.hasAntioxidants || oilAnalysis.unstableOils.length > 0) {
    recs.push('⚠️ Храните в темном прохладном месте (холодильник при высокой температуре)');
    recs.push('Используйте в течение 6 месяцев после открытия');
  }

  // Способ применения
  if (oilAnalysis.slowAbsorbing) {
    recs.push('Используйте на ночь (медленное впитывание)');
    recs.push('Наносите за 30 минут до сна (даст время впитаться)');
  } else if (oilAnalysis.fastAbsorbing) {
    recs.push('Можно использовать утром под макияж');
    recs.push('Быстро впитывается — не оставляет жирного блеска');
  }

  // Для жирной кожи
  if (profile.skinType === 'oily') {
    recs.push("Используйте метод 'масло под масло' — наносите на влажную кожу с тонером");
    recs.push('Можно использовать только вечером');
  }

  // Локальный уход
  recs.push('Для локального ухода: наносите на сухие зоны (скулы, лоб)');

  return recs;
}

// Экспорты
export { LINOLEIC_RICH_OILS, OLEIC_RICH_OILS, BALANCED_OILS, OIL_STABILIZERS };

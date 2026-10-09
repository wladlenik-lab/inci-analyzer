/**
 * Spot Treatment Analyzer — специфичный анализатор для точечных средств
 *
 * Проверяет:
 * 1. Силу активных компонентов (benzoyl peroxide, sulfur, acids)
 * 2. Риск сушки (алкоголь, высокие концентрации)
 * 3. Противовоспалительную поддержку
 * 4. Профилактику пост-акне пятен
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  SpotTreatmentProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  АКТИВЫ ДЛЯ ТОЧЕЧНОГО ЛЕЧЕНИЯ
// ═══════════════════════════════════════════════════════════════

// Основные активы против акне
const ACNE_ACTIVES = [
  { name: 'benzoyl peroxide', strength: 'strong', type: 'antibacterial', drying: 'high' },
  { name: 'salicylic acid', strength: 'medium', type: 'keratolytic', drying: 'medium' },
  { name: 'sulfur', strength: 'medium', type: 'antibacterial_keratolytic', drying: 'medium' },
  { name: 'tea tree oil', strength: 'mild', type: 'antibacterial', drying: 'low' },
  { name: 'melaleuca alternifolia', strength: 'mild', type: 'antibacterial', drying: 'low' },
  { name: 'azelaic acid', strength: 'medium', type: 'multi_function', drying: 'low' },
  { name: 'zinc pca', strength: 'mild', type: 'sebum_control', drying: 'low' },
  { name: 'zinc oxide', strength: 'mild', type: 'soothing', drying: 'none' },
  { name: 'clindamycin', strength: 'prescription', type: 'antibiotic', drying: 'low' },
  { name: 'adapalene', strength: 'prescription', type: 'retinoid', drying: 'high' },
  { name: 'tretinoin', strength: 'prescription', type: 'retinoid', drying: 'very_high' },
  { name: 'tazarotene', strength: 'prescription', type: 'retinoid', drying: 'very_high' },
];

// Сушащие ингредиенты
const DRYING_AGENTS = [
  { name: 'alcohol denat', severity: 'high' },
  { name: 'sd alcohol', severity: 'high' },
  { name: 'witch hazel', severity: 'medium' },
  { name: 'high concentration salicylic', severity: 'medium' },
  { name: 'high concentration benzoyl', severity: 'high' },
];

// Противовоспалительные компоненты
const ANTI_INFLAMMATORY = [
  'centella asiatica',
  'madecassoside',
  'asiaticoside',
  'allantoin',
  'bisabolol',
  'panthenol',
  'beta-glucan',
  'oat extract',
  'green tea',
];

// Профилактика пост-акне (PIH)
const PIH_PREVENTION = [
  'niacinamide',
  'vitamin c',
  'azelaic acid',
  'licorice',
  'arbutin',
  'kojic acid',
  'tranexamic acid',
];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface SpotTreatmentAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeSpotTreatment(input: SpotTreatmentAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // 1. Анализ активных компонентов
  const activeAnalysis = analyzeSpotActives(ingredients, dbMap);

  // 2. Анализ сушки
  const dryingAnalysis = analyzeDryingRisk(ingredients);

  // 3. Противовоспалительная поддержка
  const antiInflammatoryAnalysis = analyzeAntiInflammatory(ingredients);

  // 4. Профилактика PIH
  const pihAnalysis = analyzePIHPrevention(ingredients);

  // 5. Red flags
  const redFlags = collectSpotRedFlags(activeAnalysis, dryingAnalysis, ingredients, profile, dbMap);

  // 6. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'active_strength',
      name: 'Сила активного компонента',
      score: activeAnalysis.strengthScore,
      maxScore: 100,
      description: activeAnalysis.primaryActive
        ? `Основной: ${activeAnalysis.primaryActive} (${activeAnalysis.primaryStrength})`
        : 'Нет сильных активов против акне',
      impact: activeAnalysis.hasStrongActive ? 'positive' : 'negative',
    },
    {
      id: 'drying_risk',
      name: 'Риск пересушивания',
      score: 100 - dryingAnalysis.dryingScore,
      maxScore: 100,
      description: dryingAnalysis.summary,
      impact: dryingAnalysis.isHighDrying ? 'negative' : 'positive',
    },
    {
      id: 'anti_inflammatory',
      name: 'Противовоспалительная поддержка',
      score: antiInflammatoryAnalysis.score,
      maxScore: 100,
      description:
        antiInflammatoryAnalysis.found.length > 0
          ? `${antiInflammatoryAnalysis.found.length} успокаивающих компонентов`
          : 'Нет успокаивающих добавок',
      impact: antiInflammatoryAnalysis.score > 50 ? 'positive' : 'neutral',
    },
    {
      id: 'pih_prevention',
      name: 'Профилактика пост-акне пятен',
      score: pihAnalysis.score,
      maxScore: 100,
      description:
        pihAnalysis.found.length > 0
          ? `${pihAnalysis.found.length} отбеливающих компонентов`
          : 'Нет профилактики PIH',
      impact: pihAnalysis.found.length > 0 ? 'positive' : 'neutral',
    },
  ];

  // 7. Общий score через единый manifest/scoring engine
  const overallScore = calculateScoreFromManifest('spot_treatment', 'default', [
    { id: 'activeStrength', score: activeAnalysis.strengthScore },
    { id: 'dryingRisk', score: 100 - dryingAnalysis.dryingScore },
    { id: 'antiInflammatory', score: antiInflammatoryAnalysis.score },
    { id: 'scarPrevention', score: pihAnalysis.score },
  ]).overallScore;

  // 8. Формируем профиль
  const typeSpecificProfile: SpotTreatmentProfile = {
    activeStrength: {
      primaryActive: activeAnalysis.primaryActive || 'none',
      concentrationEstimate: activeAnalysis.primaryStrength as 'low' | 'medium' | 'high',
      score: activeAnalysis.strengthScore,
    },
    dryingRisk: {
      dryingIngredients: dryingAnalysis.found,
      alcoholContent: ingredients.some(
        (i) =>
          i.name.toLowerCase().includes('alcohol denat') ||
          i.name.toLowerCase().includes('sd alcohol'),
      ),
      score: dryingAnalysis.dryingScore,
    },
    antiInflammatorySupport: {
      ingredientsFound: antiInflammatoryAnalysis.found,
      score: antiInflammatoryAnalysis.score,
    },
    scarPrevention: {
      ingredientsFound: pihAnalysis.found,
      hasPIHPrevention: pihAnalysis.found.length > 0,
      score: pihAnalysis.score,
    },
  };

  // 9. Вердикт
  const verdict = generateSpotVerdict(
    activeAnalysis,
    dryingAnalysis,
    antiInflammatoryAnalysis,
    pihAnalysis,
  );

  // 10. Рекомендации
  const nextSteps = generateSpotRecommendations(activeAnalysis, dryingAnalysis);

  return {
    productType: 'spot_treatment',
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

function analyzeSpotActives(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  found: string[];
  primaryActive: string | null;
  primaryStrength: string;
  hasStrongActive: boolean;
  strengthScore: number;
} {
  const found: string[] = [];
  let strongestActive: { name: string; strength: string; score: number } | null = null;

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const russianName = ing.russianName?.toLowerCase() || '';
    const dbEntry = dbMap.get(name);

    for (const active of ACNE_ACTIVES) {
      if (
        name.includes(active.name) ||
        russianName.includes(active.name) ||
        dbEntry?.aliases?.some((a) => a.toLowerCase().includes(active.name))
      ) {
        found.push(active.name);
        const strengthScore =
          { mild: 40, medium: 70, strong: 100, prescription: 100 }[active.strength] || 50;
        if (!strongestActive || strengthScore > strongestActive.score) {
          strongestActive = { name: active.name, strength: active.strength, score: strengthScore };
        }
      }
    }
  }

  const hasStrongActive =
    strongestActive !== null && ['strong', 'prescription'].includes(strongestActive.strength);

  return {
    found,
    primaryActive: strongestActive?.name || null,
    primaryStrength: strongestActive?.strength || 'none',
    hasStrongActive,
    strengthScore: strongestActive?.score || 30,
  };
}

function analyzeDryingRisk(ingredients: Ingredient[]): {
  found: string[];
  dryingScore: number;
  isHighDrying: boolean;
  summary: string;
} {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const drying of DRYING_AGENTS) {
      if (name.includes(drying.name)) {
        found.push(`${ing.name} (${drying.severity})`);
      }
    }
  }

  const hasHighDrying = found.some((f) => f.includes('high'));
  const hasMediumDrying = found.some((f) => f.includes('medium'));

  let dryingScore = 0;
  if (hasHighDrying) dryingScore = 70;
  else if (hasMediumDrying) dryingScore = 40;
  else dryingScore = 20;

  const summary = found.length === 0 ? 'Низкий риск сушки' : `${found.length} сушащих агента`;

  return { found, dryingScore, isHighDrying: hasHighDrying, summary };
}

function analyzeAntiInflammatory(ingredients: Ingredient[]): {
  found: string[];
  score: number;
} {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (ANTI_INFLAMMATORY.some((ai) => name.includes(ai))) {
      found.push(ing.name);
    }
  }

  return {
    found,
    score: Math.min(100, 30 + found.length * 15),
  };
}

function analyzePIHPrevention(ingredients: Ingredient[]): {
  found: string[];
  score: number;
} {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (PIH_PREVENTION.some((p) => name.includes(p))) {
      found.push(ing.name);
    }
  }

  return {
    found,
    score: Math.min(100, found.length * 20),
  };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectSpotRedFlags(
  activeAnalysis: ReturnType<typeof analyzeSpotActives>,
  dryingAnalysis: ReturnType<typeof analyzeDryingRisk>,
  ingredients: Ingredient[],
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Нет активов
  if (!activeAnalysis.primaryActive) {
    flags.push({
      id: 'no_active',
      severity: 'critical',
      message: 'Нет активных компонентов против акне',
      recommendation: 'Добавьте benzoyl peroxide (2.5-5%), salicylic acid (2%), или sulfur (3-10%)',
    });
  }

  // Слишком сушит без защиты
  if (dryingAnalysis.isHighDrying && activeAnalysis.hasStrongActive) {
    flags.push({
      id: 'very_drying',
      severity: 'warning',
      message: 'Сильное сушащее действие — риск повреждения барьера',
      recommendation: 'Добавьте panthenol, allantoin или centella для баланса',
    });
  }

  // Ретиноиды без предупреждения
  if (
    activeAnalysis.primaryActive?.includes('tretinoin') ||
    activeAnalysis.primaryActive?.includes('adapalene')
  ) {
    flags.push({
      id: 'prescription_retinoid',
      severity: 'info',
      message: 'Препарат требует консультации врача',
      recommendation: 'Только для точечного применения, избегайте беременности, используйте SPF',
    });
  }

  // Бензоил пероксид без сопровождения
  if (activeAnalysis.primaryActive === 'benzoyl peroxide') {
    flags.push({
      id: 'bp_bleaching',
      severity: 'info',
      message: 'Benzoyl peroxide может отбеливать ткани',
      recommendation: 'Используйте белые полотенца, дайте полностью высохнуть перед сном',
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

function generateSpotVerdict(
  activeAnalysis: ReturnType<typeof analyzeSpotActives>,
  dryingAnalysis: ReturnType<typeof analyzeDryingRisk>,
  antiInflammatoryAnalysis: ReturnType<typeof analyzeAntiInflammatory>,
  pihAnalysis: ReturnType<typeof analyzePIHPrevention>,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;

  if (!activeAnalysis.primaryActive) {
    category = 'Неактивный продукт';
    oneLiner = 'Нет доказанных активов против акне';
  } else if (activeAnalysis.primaryStrength === 'prescription') {
    category = 'Prescription spot treatment';
    oneLiner = 'Лекарственный препарат — требует назначения врача';
  } else if (activeAnalysis.primaryStrength === 'strong') {
    category = 'Intensive spot treatment';
    oneLiner = 'Сильное действие для быстрого результата';
  } else {
    category = 'Mild spot treatment';
    oneLiner = 'Мягкое действие для чувствительной кожи';
  }

  const parts = createFaceVerdictList()
    .addWhen(activeAnalysis.hasStrongActive, 'Эффективный актив против воспалений.')
    .addWhen(antiInflammatoryAnalysis.score > 50, 'Успокаивает воспаление.')
    .addWhen(pihAnalysis.found.length > 0, 'Профилактика темных пятен.')
    .addWhen(dryingAnalysis.isHighDrying, 'Высокий риск сушки — используйте точечно.');
  const bestFor = createFaceVerdictList()
    .addWhen(activeAnalysis.hasStrongActive, 'Активные воспаления, прыщи')
    .addWhen(
      activeAnalysis.primaryActive === 'tea tree oil',
      'Чувствительная кожа, легкие высыпания',
    )
    .add(dryingAnalysis.isHighDrying ? 'Жирная кожа (с осторожностью)' : 'Все типы кожи');
  const avoidIf = createFaceVerdictList()
    .addWhen(dryingAnalysis.isHighDrying, 'Сухая/поврежденная кожа')
    .addWhen(
      activeAnalysis.primaryActive === 'benzoyl peroxide',
      'Беременность (консультация врача)',
    )
    .addWhen(activeAnalysis.primaryStrength === 'prescription', 'Без назначения врача');

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Точечное средство для борьбы с воспалениями.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateSpotRecommendations(
  activeAnalysis: ReturnType<typeof analyzeSpotActives>,
  dryingAnalysis: ReturnType<typeof analyzeDryingRisk>,
): string[] {
  const recs: string[] = [];

  // Базовые
  recs.push('Наносите ТОЛЬКО на воспаление, избегайте здоровой кожи');
  recs.push('Используйте 1-2 раза в день (утро/вечер)');
  recs.push('Не трогайте и не мажьте — дайте образоваться пленке');

  // По типу актива
  if (activeAnalysis.primaryActive === 'benzoyl peroxide') {
    recs.push(
      'Начните с 2.5% — концентрация не коррелирует с эффективностью, но увеличивает раздражение',
    );
    recs.push('Может отбеливать ткани — используйте белые полотенца');
  }

  if (activeAnalysis.primaryActive === 'salicylic acid') {
    recs.push('Отличен для закрытых комедонов (черных точек)');
    recs.push('Можно оставить на ночь для лучшего проникновения');
  }

  if (activeAnalysis.primaryActive === 'sulfur') {
    recs.push('Оставьте на 10-15 минут, затем смойте (если в инструкции не указано иное)');
  }

  // Сушащий потенциал — свойство формулы: предупреждаем для сухой и
  // чувствительной кожи вообще, а не по отметке в профиле.
  if (dryingAnalysis.isHighDrying) {
    recs.push(
      '⚠️ Формула сушит: на сухой и чувствительной коже вводите через день и увлажняйте после',
    );
    recs.push('На таком активе лучше начинать с вечернего нанесения');
  } else {
    recs.push('При более сухом типе кожи уменьшите частоту и закрывайте уход кремом');
  }

  // Сочетание с уходом
  recs.push('После нанесения дайте впитаться/высохнуть 5-10 минут перед кремом');
  recs.push('Днем обязательно SPF — активные компоненты повышают фоточувствительность');

  return recs;
}

// Экспорты
export { ACNE_ACTIVES, ANTI_INFLAMMATORY, PIH_PREVENTION };

/**
 * SPF Analyzer — специфичный анализатор для солнцезащитных средств
 *
 * Проверяет:
 * 1. Наличие UVB-фильтров (SPF)
 * 2. Наличие UVA-фильтров (PPD/PA)
 * 3. Широкий спектр (broad spectrum)
 * 4. Фотостабильность
 * 5. Безопасность фильтров (coral safe, reef safe)
 * 6. Соотношение UVA/UVB
 * 7. Водостойкость
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  SPFProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { detectUvFilterProfile } from '../uvAnalysis';
import { findUvFilter } from '../../data/uvRegistry';
import { normalizeIngredientName as cleanName } from '../../data/ingestRegistry';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { detectUvSystem } from '../scoring/functionalGroups';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';

// ═══════════════════════════════════════════════════════════════
//  UV ФИЛЬТРЫ (Fallback)
// ═══════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface SPFAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  claimedSpf?: number;
  claimedUva?: string; // PA+, PA++, PPD, etc.
  isWaterResistant?: boolean;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeSPF(input: SPFAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, isWaterResistant } = input;

  // 1. Находим UV фильтры
  const uvbFilters = findUVBFilters(ingredients, dbMap);
  const uva1Filters = findUVA1Filters(ingredients, dbMap);
  const uva2Filters = findUVA2Filters(ingredients, dbMap);
  const uvSystem = detectUvSystem(ingredients, dbMap);
  const hasTraceFilterOnly = uvSystem.allFilters.length > 0 && !uvSystem.hasPrimaryPositionFilter;

  // 2. Анализ покрытия
  const allUvaFilters = [...uva1Filters, ...uva2Filters];
  const allFilters = [...uvbFilters, ...allUvaFilters].filter(
    (filter, index, array) =>
      array.findIndex((item) => item.name.toLowerCase() === filter.name.toLowerCase()) === index,
  );
  const coverage = analyzeCoverage(uvbFilters, uva1Filters, uva2Filters);

  // 3. Фотостабильность
  const stability = analyzeStability(ingredients, uva1Filters);

  // 4. Безопасность
  // ENG-10: проверяем ВСЕ фильтры, а не только UVA — раньше UVB-фильтры
  // (Homosalate, Octisalate, Octinoxate, Octocrylene) выпадали из проверки
  // эндокринного риска, региональных ограничений и риф-безопасности.
  const safety = analyzeSafety(ingredients, allFilters, dbMap);

  // 6. Red flags
  const redFlags = collectSPFRedFlags(
    uvbFilters,
    uva1Filters,
    uva2Filters,
    stability,
    safety,
    ingredients,
    hasTraceFilterOnly,
  );

  // 7. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: 'uvb_protection',
      name: 'UVB защита (SPF)',
      score: calculateUVBScore(uvbFilters),
      maxScore: 100,
      description: `${uvbFilters.length} UVB фильтров: ${uvbFilters
        .slice(0, 3)
        .map((f) => f.name)
        .join(', ')}`,
      impact: uvbFilters.length > 0 ? 'positive' : 'negative',
    },
    {
      id: 'uva_protection',
      name: 'UVA защита',
      score: calculateUVAScore(uva1Filters, uva2Filters),
      maxScore: 100,
      description: coverage.hasBroadSpectrum
        ? 'Широкий спектр UVA'
        : `UVA: ${uva1Filters.length} long, ${uva2Filters.length} short`,
      impact: coverage.hasBroadSpectrum
        ? 'positive'
        : uva1Filters.length > 0
          ? 'neutral'
          : 'negative',
    },
    {
      id: 'photostability',
      name: 'Фотостабильность',
      score: stability.score,
      maxScore: 100,
      description: stability.summary,
      impact: stability.score > 70 ? 'positive' : stability.score < 40 ? 'negative' : 'neutral',
    },
    {
      id: 'safety_profile',
      name: 'Профиль безопасности',
      score: safety.score,
      maxScore: 100,
      description: safety.summary,
      impact: safety.hasReefSafeFilters
        ? 'positive'
        : safety.hasRestrictedFilters
          ? 'negative'
          : 'neutral',
    },
  ];

  // 8. Общий score
  const { overallScore: baseScore } = calculateScoreFromManifest('spf', 'default', [
    { id: 'uvb', score: dimensions[0].score },
    { id: 'uva', score: dimensions[1].score },
    { id: 'photostability', score: dimensions[2].score },
    { id: 'safety', score: dimensions[3].score },
  ]);

  let overallScore = baseScore;
  let safetyCap = 100;

  // Жесткий штраф за плохой профиль безопасности (плохой состав базы)
  if (dimensions[3].score < 50) {
    overallScore = Math.min(overallScore, 65);
    safetyCap = Math.min(safetyCap, 65);
  }
  if (dimensions[3].score < 20) {
    overallScore = Math.min(overallScore, 45);
    safetyCap = Math.min(safetyCap, 45);
  }

  // Калибровка: жесткие капы за критические проблемы
  if (!coverage.hasUVB && !coverage.hasUVA) {
    overallScore = Math.min(overallScore, 15);
    safetyCap = Math.min(safetyCap, 15);
  }
  if (!coverage.hasUVB) {
    overallScore = Math.min(overallScore, 30);
    safetyCap = Math.min(safetyCap, 30);
  }
  if (!coverage.hasUVA) {
    overallScore = Math.min(overallScore, 35); // Не выше 3.5/10 если вообще нет UVA
    safetyCap = Math.min(safetyCap, 35);
  }
  if (hasTraceFilterOnly) {
    overallScore = Math.min(overallScore, 35);
    safetyCap = Math.min(safetyCap, 35);
  }
  if (stability.hasUnstableAvobenzone) {
    overallScore = Math.min(overallScore, 55); // Не выше 5/10 если нестабилен
    safetyCap = Math.min(safetyCap, 55);
  }
  if (!coverage.hasBroadSpectrum) {
    overallScore = Math.min(overallScore, 65); // Не выше 6/10 если нет широкого спектра
    safetyCap = Math.min(safetyCap, 65);
  }

  // 9. Формируем профиль
  const typeSpecificProfile: SPFProfile = {
    uvCoverage: {
      hasUVB: coverage.hasUVB,
      hasUVA: coverage.hasUVA,
      broadSpectrum: coverage.hasBroadSpectrum,
      uvaScore: dimensions[1].score,
    },
    filterTypes: {
      chemical: allFilters.filter((f) => f.type === 'chemical').length,
      physical: allFilters.filter((f) => f.type === 'physical').length,
      hybrid:
        allFilters.some((f) => f.type === 'chemical') &&
        allFilters.some((f) => f.type === 'physical'),
    },
    photostability: {
      score: stability.score,
      hasUnstableAvobenzone: stability.hasUnstableAvobenzone,
      stabilizersFound: stability.stabilizersFound,
    },
    safetyRating: {
      reefSafe: safety.hasReefSafeFilters && !safety.hasReefHarmfulFilters,
      pregnancySafe: !safety.hasPregnancyRiskFilters,
      sensitiveSkinSafe: !safety.hasIrritatingFilters,
    },
  };

  // 10. Вердикт
  const verdict = generateSPFVerdict(coverage, stability, safety, dimensions, hasTraceFilterOnly);

  // 11. Рекомендации
  const nextSteps = generateSPFRecommendations(
    coverage,
    stability,
    safety,
    {
      chemical: allFilters.filter((f) => f.type === 'chemical').length,
      physical: allFilters.filter((f) => f.type === 'physical').length,
    },
    isWaterResistant,
  );

  return {
    productType: 'spf',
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
//  ПОИСК ФИЛЬТРОВ
// ═══════════════════════════════════════════════════════════════

type UvFilterDetection = NonNullable<ReturnType<typeof detectUvFilterProfile>>;
interface FoundFilter {
  name: string;
  type: string;
  details: UvFilterDetection;
}

function findUVBFilters(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): FoundFilter[] {
  const found: FoundFilter[] = [];

  for (const ing of ingredients) {
    const dbEntry = dbMap.get(cleanName(ing.name)) ?? dbMap.get(ing.name.toLowerCase());
    const detected = detectUvFilterProfile(ing.name, dbEntry);

    if (detected?.uvb) {
      found.push({
        name: detected.name,
        type: detected.type === 'mineral' ? 'physical' : 'chemical',
        details: detected,
      });
    }
  }

  return found.filter((v, i, a) => a.findIndex((t) => t.name === v.name) === i);
}

function findUVA1Filters(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): FoundFilter[] {
  const found: FoundFilter[] = [];

  for (const ing of ingredients) {
    const dbEntry = dbMap.get(cleanName(ing.name)) ?? dbMap.get(ing.name.toLowerCase());
    const detected = detectUvFilterProfile(ing.name, dbEntry);

    if (detected?.uva1) {
      found.push({
        name: detected.name,
        type: detected.type === 'mineral' ? 'physical' : 'chemical',
        details: detected,
      });
    }
  }

  return found.filter((v, i, a) => a.findIndex((t) => t.name === v.name) === i);
}

function findUVA2Filters(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): FoundFilter[] {
  const found: FoundFilter[] = [];

  for (const ing of ingredients) {
    const dbEntry = dbMap.get(cleanName(ing.name)) ?? dbMap.get(ing.name.toLowerCase());
    const detected = detectUvFilterProfile(ing.name, dbEntry);

    if (detected?.uva2) {
      found.push({
        name: detected.name,
        type: detected.type === 'mineral' ? 'physical' : 'chemical',
        details: detected,
      });
    }
  }

  return found.filter((v, i, a) => a.findIndex((t) => t.name === v.name) === i);
}

function analyzeCoverage(
  uvb: ReturnType<typeof findUVBFilters>,
  uva1: ReturnType<typeof findUVA1Filters>,
  uva2: ReturnType<typeof findUVA2Filters>,
): { hasUVB: boolean; hasUVA: boolean; hasBroadSpectrum: boolean } {
  const hasUVB = uvb.length > 0;
  const hasUVA1 = uva1.length > 0;
  const hasUVA2 = uva2.length > 0;
  const hasUVA = hasUVA1 || hasUVA2;

  // Широкий спектр = UVB + UVA1 (long UVA)
  const hasBroadSpectrum = hasUVB && hasUVA1;

  return { hasUVB, hasUVA, hasBroadSpectrum };
}

function analyzeStability(
  ingredients: Ingredient[],
  uva1Filters: ReturnType<typeof findUVA1Filters>,
): { score: number; hasUnstableAvobenzone: boolean; stabilizersFound: string[]; summary: string } {
  // Проверяем наличие авобензона без стабилизаторов
  const hasAvobenzone = uva1Filters.some((f) => {
    const reg = findUvFilter(f.name);
    return reg?.id === 'avobenzone' || reg?.stability?.needsStabilizer;
  });

  const stabilizersFound: string[] = [];
  for (const ing of ingredients) {
    const reg = findUvFilter(ing.name);
    if (reg?.stability?.stabilizesAvobenzone) {
      stabilizersFound.push(reg.canonicalName);
    }
  }

  const hasUnstableAvobenzone = hasAvobenzone && stabilizersFound.length === 0;

  let score = 100;
  if (hasUnstableAvobenzone) score -= 40;
  if (stabilizersFound.length > 0) score += 10;

  let summary: string;
  if (!hasAvobenzone) {
    summary = 'Нет нестабильных фильтров';
  } else if (hasUnstableAvobenzone) {
    summary = 'Авобензон без стабилизаторов — деградация на солнце!';
  } else {
    summary = `Авобензон стабилизирован: ${[...new Set(stabilizersFound)].join(', ')}`;
  }

  return { score: Math.min(100, score), hasUnstableAvobenzone, stabilizersFound, summary };
}

function analyzeSafety(
  ingredients: Ingredient[],
  allFilters: FoundFilter[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  score: number;
  hasReefSafeFilters: boolean;
  hasReefHarmfulFilters: boolean;
  hasRestrictedFilters: boolean;
  hasPregnancyRiskFilters: boolean;
  hasIrritatingFilters: boolean;
  summary: string;
} {
  let score = 100;

  // Проверяем риф-безопасность
  const hasReefSafeFilters = allFilters.some((f) => f.details?.reefSafe);
  const hasReefHarmfulFilters = allFilters.some((f) => f.details && !f.details.reefSafe);

  if (hasReefHarmfulFilters) score -= 20;

  // Ограниченные фильтры
  const restrictedFound = allFilters.filter((f) => {
    const reg = findUvFilter(f.name);
    return reg?.regionRestrictions && reg.regionRestrictions.length > 0;
  });
  const hasRestrictedFilters = restrictedFound.length > 0;
  if (hasRestrictedFilters) score -= 15;

  // Риск для беременности (эндокринные нарушители)
  const hasPregnancyRiskFilters = allFilters.some((f) => f.details?.endocrineRisk);
  if (hasPregnancyRiskFilters) score -= 10;

  // Раздражение
  const hasIrritatingFilters = allFilters.some((f) => {
    const reg = findUvFilter(f.name);
    return reg?.safety?.irritantRisk;
  });
  if (hasIrritatingFilters) score -= 10;

  // Общие плохие ингредиенты из базы (спирт, BHT, и т.д.)
  let badIngredientsCount = 0;
  let warningIngredientsCount = 0;
  for (const ing of ingredients) {
    const db = dbMap.get(ing.name.toLowerCase().trim());
    if (db?.rating === 'bad') badIngredientsCount++;
    else if (db?.rating === 'warning') warningIngredientsCount++;
  }

  if (badIngredientsCount > 0) score -= badIngredientsCount * 15;
  if (warningIngredientsCount > 0) score -= warningIngredientsCount * 5;

  const summaryParts: string[] = [];
  if (hasReefSafeFilters && !hasReefHarmfulFilters) summaryParts.push('Reef-safe ✓');
  if (hasReefHarmfulFilters) summaryParts.push('⚠️ Не reef-safe');
  if (restrictedFound.length > 0) summaryParts.push(`Ограничен: ${restrictedFound[0].name}`);
  if (badIngredientsCount > 0) summaryParts.push(`Критичных компонентов: ${badIngredientsCount}`);

  return {
    score: Math.max(0, score),
    hasReefSafeFilters,
    hasReefHarmfulFilters,
    hasRestrictedFilters,
    hasPregnancyRiskFilters,
    hasIrritatingFilters,
    summary: summaryParts.join(' | ') || 'Стандартная безопасность',
  };
}

// ═══════════════════════════════════════════════════════════════
//  SCORING
// ═══════════════════════════════════════════════════════════════

function calculateUVBScore(uvbFilters: ReturnType<typeof findUVBFilters>): number {
  if (uvbFilters.length === 0) return 0;

  // ENG-10: «физические фильтры лучше химических» — миф (прежние +20 против
  // +10 за класс фильтра). Защита определяется спектром, дозой и
  // фотостабильностью, а не классом: считаем факт UVB-покрытия и разнообразие.
  let score = 60; // База
  score += uvbFilters.length * 12;
  score += Math.min(20, uvbFilters.length * 5); // бонус за разнообразие

  return Math.min(100, score);
}

function calculateUVAScore(
  uva1: ReturnType<typeof findUVA1Filters>,
  uva2: ReturnType<typeof findUVA2Filters>,
): number {
  if (uva1.length === 0 && uva2.length === 0) return 0;

  let score = 50; // База
  score += uva1.length * 15; // Long UVA важнее
  score += uva2.length * 10;

  // Бонус за современные фотостабильные UVA фильтры (Tinosorb, Mexoryl, TriAsorB, HAA299, Uvinul A Plus)
  const premiumUVA = [...uva1, ...uva2].filter((f) =>
    ['tinosorb', 'mexoryl', 'triasorb', 'haa299', 'uvinul a plus'].some((p) =>
      f.name.toLowerCase().includes(p),
    ),
  ).length;
  score += premiumUVA * 15;

  return Math.min(100, score);
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectSPFRedFlags(
  uvb: ReturnType<typeof findUVBFilters>,
  uva1: ReturnType<typeof findUVA1Filters>,
  uva2: ReturnType<typeof findUVA2Filters>,
  stability: ReturnType<typeof analyzeStability>,
  _safety: ReturnType<typeof analyzeSafety>,
  ingredients: Ingredient[],
  hasTraceFilterOnly: boolean,
): RedFlag[] {
  const flags: RedFlag[] = [];
  const hasAnyFilter = uvb.length > 0 || uva1.length > 0 || uva2.length > 0;

  if (!hasAnyFilter) {
    flags.push({
      id: 'no_uv_filters',
      severity: 'critical',
      message: 'В составе нет УФ-фильтров — это не солнцезащитное средство',
      recommendation:
        'Проверьте выбранную категорию или выберите средство с подтверждёнными УФ-фильтрами (Zinc Oxide, Tinosorb S/M, Uvinul A Plus, Uvinul T 150)',
    });
  } else if (hasTraceFilterOnly) {
    flags.push({
      id: 'trace_uv_filter_only',
      severity: 'critical',
      message:
        'УФ-фильтр стоит только в самом конце состава — вероятно, это краситель или стабилизатор, а не полноценная SPF-защита',
      recommendation:
        'Для надёжной защиты от солнца выбирайте средства с фильтрами в основной части состава',
    });
  }

  // Нет UVB защиты
  if (uvb.length === 0) {
    flags.push({
      id: 'no_uvb',
      severity: 'critical',
      message: 'Нет UVB фильтров — продукт не защищает от солнечных ожогов!',
      recommendation:
        'Добавьте минимум один UVB фильтр (Zinc Oxide, Titanium Dioxide, или химический)',
    });
  }

  // Нет UVA защиты
  if (uva1.length === 0) {
    flags.push({
      id: 'no_uva1',
      severity: 'critical',
      message: 'Нет защиты от UVA (фотостарение, пигментация)',
      recommendation: 'Добавьте авобензон, цинк оксид, или Tinosorb для UVA защиты',
    });
  }

  // Нестабильный авобензон
  if (stability.hasUnstableAvobenzone) {
    flags.push({
      id: 'unstable_avobenzone',
      severity: 'warning',
      message: 'Авобензон без стабилизаторов теряет эффективность на солнце',
      recommendation: 'Добавьте октокрилен, Tinosorb S/M, или Mexoryl XL для стабилизации',
    });
  }

  // Оксибензон (запрещен в некоторых регионах)
  const hasOxybenzone = ingredients.some(
    (ing) =>
      ing.name.toLowerCase().includes('oxybenzone') ||
      ing.name.toLowerCase().includes('benzophenone-3'),
  );
  if (hasOxybenzone) {
    flags.push({
      id: 'oxybenzone',
      severity: 'warning',
      message: 'Оксибензон — ограничен в Hawaii, Palau, Key West',
      recommendation: 'Замените на цинк оксид или Tinosorb для reef-safe формулы',
    });
  }

  // Только химические фильтры: не «хуже», но отдельный класс с другими
  // нюансами переносимости — информационная заметка, не штраф.
  const physicalCount = uvb.filter((f) => f.type === 'physical').length;
  const chemicalCount = uvb.filter((f) => f.type === 'chemical').length;
  if (physicalCount === 0 && chemicalCount > 0) {
    flags.push({
      id: 'only_chemical',
      severity: 'info',
      message: 'Только химические фильтры',
      recommendation:
        'Некоторые химические фильтры могут раздражать чувствительную кожу; минеральный Zinc Oxide — равноправная альтернатива, а не «лучшая защита».',
    });
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateSPFVerdict(
  coverage: ReturnType<typeof analyzeCoverage>,
  stability: ReturnType<typeof analyzeStability>,
  safety: ReturnType<typeof analyzeSafety>,
  _dimensions: ProductDimension[],
  hasTraceFilterOnly = false,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;
  const hasAnyUv = coverage.hasUVB || coverage.hasUVA;

  if (!hasAnyUv) {
    category = 'НЕТ УФ-ФИЛЬТРОВ';
    oneLiner = 'В составе нет УФ-фильтров — это не солнцезащитное средство';
  } else if (hasTraceFilterOnly) {
    category = 'СЛЕДОВОЙ УФ-ФИЛЬТР';
    oneLiner = 'УФ-фильтр только в конце состава — не обеспечивает полноценную SPF-защиту';
  } else if (!coverage.hasUVB) {
    category = 'НЕТ UVB ЗАЩИТЫ';
    oneLiner = 'Продукт не содержит UVB фильтров — нет защиты от солнечных ожогов';
  } else if (coverage.hasBroadSpectrum) {
    category = 'Broad Spectrum SPF';
    oneLiner = 'Широкий спектр защиты (UVB + UVA)';
  } else {
    category = 'UVB-only SPF';
    oneLiner = 'Только UVB защита (нет UVA)';
  }

  const parts: string[] = [];
  if (!hasAnyUv) {
    parts.push('В списке INCI не обнаружено ни одного УФ-фильтра.');
  } else if (hasTraceFilterOnly) {
    parts.push('Единственный УФ-фильтр стоит в хвосте состава (краситель или стабилизатор).');
  } else {
    if (coverage.hasBroadSpectrum) {
      parts.push('Отличная защита от UVA и UVB.');
    }
    if (stability.score > 80) {
      parts.push('Фотостабильная формула.');
    }
    if (safety.hasReefSafeFilters) {
      parts.push('Reef-safe фильтры.');
    }
  }

  const bestFor =
    hasAnyUv && !hasTraceFilterOnly
      ? createFaceVerdictList(
          coverage.hasBroadSpectrum ? 'Ежедневная защита' : 'Защита от ожогов',
          'Антивозрастной уход (при UVA)',
        ).addWhen(safety.hasReefSafeFilters, 'Экологичный выбор')
      : createFaceVerdictList();
  const avoidIf = createFaceVerdictList()
    .addWhen(!hasAnyUv, 'В качестве солнцезащитного средства (нет УФ-фильтров)')
    .addWhen(hasTraceFilterOnly, 'В качестве основного SPF (фильтр в следовой позиции)')
    .addWhen(hasAnyUv && !coverage.hasUVA, 'Для антивозрастной защиты (нет UVA)')
    .addWhen(safety.hasPregnancyRiskFilters, 'Беременность (много химических)')
    .addWhen(safety.hasIrritatingFilters, 'Очень чувствительная кожа');

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    parts,
    fallbackDetailedExplanation: hasAnyUv
      ? 'Солнцезащитный продукт.'
      : 'В составе нет УФ-фильтров — это не солнцезащитное средство.',
    bestFor: bestFor.toArray(),
    defaultBestFor: hasAnyUv && !hasTraceFilterOnly ? undefined : [],
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateSPFRecommendations(
  coverage: ReturnType<typeof analyzeCoverage>,
  stability: ReturnType<typeof analyzeStability>,
  safety: ReturnType<typeof analyzeSafety>,
  filterKinds: { chemical: number; physical: number },
  isWaterResistant?: boolean,
): string[] {
  const recs: string[] = [];

  // Базовые рекомендации
  recs.push('Наносите за 15-20 минут до выхода на солнце');
  recs.push('Обновляйте каждые 2 часа на солнце');
  recs.push('Используйте 1/4 чайной ложки на лицо (2 мг/см²)');

  // Кому этот санскрин удобнее — по типу фильтров в формуле, а не по профилю
  if (filterKinds.physical > 0) {
    recs.push('Физические фильтры (цинк/титан) мягче для чувствительной кожи');
  }
  if (filterKinds.physical === 0 && filterKinds.chemical > 0) {
    recs.push(
      'Только химические фильтры: текстура легче для жирной кожи, при реактивной коже возможно пощипывание',
    );
  }

  // Водостойкость
  if (isWaterResistant) {
    recs.push('Водостойкий — обновляйте после плавания или потения');
  } else {
    recs.push('Не водостойкий — обновляйте после контакта с водой');
  }

  // Проблемы
  if (!coverage.hasUVA) {
    recs.push('⚠️ Нет UVA защиты — используйте отдельно UVA-фильтр или антиоксиданты');
  }

  if (stability.hasUnstableAvobenzone) {
    recs.push('⚠️ Нестабильная формула — обновляйте чаще (каждый час)');
  }

  return recs;
}

// Конец файла

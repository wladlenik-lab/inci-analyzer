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

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { 
  SPFProfile, 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// ═══════════════════════════════════════════════════════════════
//  UV ФИЛЬТРЫ (Fallback)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'uv_filter' */
// UVB фильтры (290-320 nm) — отвечают за SPF
const UVB_FILTERS = [
  { name: 'octinoxate', type: 'chemical', safety: 'controversial', region: 'restricted_in_some' },
  { name: 'octyl methoxycinnamate', type: 'chemical', alias: 'octinoxate' },
  { name: 'ethylhexyl methoxycinnamate', type: 'chemical', alias: 'octinoxate' },
  { name: 'homosalate', type: 'chemical', safety: 'safe', note: 'USA: limited to 15%' },
  { name: 'octisalate', type: 'chemical', safety: 'safe', note: 'often combined with avobenzone' },
  { name: 'octyl salicylate', type: 'chemical', alias: 'octisalate' },
  { name: 'ethylhexyl salicylate', type: 'chemical', alias: 'octisalate' },
  { name: 'octocrylene', type: 'chemical', safety: 'safe', stabilizes_avobenzone: true },
  { name: 'ensulizole', type: 'chemical', safety: 'safe', note: 'water-soluble, non-greasy' },
  { name: 'phenylbenzimidazole sulfonic acid', type: 'chemical', alias: 'ensulizole' },
  { name: 'padimate o', type: 'chemical', safety: 'controversial', region: 'EU_restricted' },
  { name: 'isoamyl p-methoxycinnamate', type: 'chemical', safety: 'safe', region: 'EU_only' },
  { name: 'zinc oxide', type: 'physical', safety: 'reef_safe', uva_coverage: true },
  { name: 'titanium dioxide', type: 'physical', safety: 'reef_safe', uva_coverage: 'partial' },
];

/** @deprecated Используйте dbEntry.category === 'uv_filter' */
// UVA I фильтры (340-400 nm) — long UVA
const UVA1_FILTERS = [
  { name: 'avobenzone', type: 'chemical', safety: 'safe', note: 'requires stabilizers', stability: 'unstable_alone' },
  { name: 'butyl methoxydibenzoylmethane', type: 'chemical', alias: 'avobenzone' },
  { name: 'parsol 1789', type: 'chemical', alias: 'avobenzone' },
  { name: 'tinosorb s', type: 'chemical', safety: 'safe', region: 'EU_asia', stability: 'very_stable', broad_spectrum: true },
  { name: 'bisoctrizole', type: 'chemical', alias: 'tinosorb s' },
  { name: 'methylene bis-benzotriazolyl tetramethylbutylphenol', type: 'chemical', alias: 'tinosorb s' },
  { name: 'tinosorb m', type: 'chemical', safety: 'safe', region: 'EU_asia', note: 'microfine, can leave white cast' },
  { name: 'bisoctrizole', type: 'chemical', alias: 'tinosorb m' },
  { name: 'mexoryl xl', type: 'chemical', safety: 'safe', region: 'EU', stability: 'stable', note: 'Loreal patent' },
  { name: 'drometrizole trisiloxane', type: 'chemical', alias: 'mexoryl xl' },
  { name: 'mexoryl sx', type: 'chemical', safety: 'safe', region: 'EU', note: 'water-soluble' },
  { name: 'ecamsule', type: 'chemical', alias: 'mexoryl sx' },
  { name: 'terephthalylidene dicamphor sulfonic acid', type: 'chemical', alias: 'mexoryl sx' },
  { name: 'uva plus', type: 'chemical', safety: 'safe', region: 'asia' },
  { name: 'diethylamino hydroxybenzoyl hexyl benzoate', type: 'chemical', alias: 'uva plus' },
  { name: 'uva screen', type: 'chemical', safety: 'safe', region: 'asia' },
  { name: 'ethylhexyl triazone', type: 'chemical', safety: 'safe', uvb_strong: true },
  { name: 'tinosorb a2b', type: 'chemical', safety: 'safe', region: 'EU' },
];

/** @deprecated Используйте dbEntry.category === 'uv_filter' */
// UVA II фильтры (320-340 nm) — short UVA
const UVA2_FILTERS = [
  { name: 'zinc oxide', type: 'physical', coverage: 'broad' },
  { name: 'titanium dioxide', type: 'physical', coverage: 'partial' },
  { name: 'avobenzone', type: 'chemical', coverage: 'full' },
  { name: 'tinosorb s', type: 'chemical', coverage: 'broad' },
  { name: 'tinosorb m', type: 'chemical', coverage: 'broad' },
];

/** @deprecated Используйте dbEntry.synergies */
// Стабилизаторы для авобензона
const AVOBENZONE_STABILIZERS = [
  'octocrylene', 'tinosorb s', 'tinosorb m', 'mexoryl xl'
];

/** @deprecated Используйте dbEntry.notes или rating */
// Фильтры с ограничениями
const RESTRICTED_FILTERS = [
  { name: 'octinoxate', region: 'Hawaii, Palau, US Virgin Islands', reason: 'coral_bleaching' },
  { name: 'oxybenzone', region: 'Hawaii, Palau, Key West', reason: 'coral_bleaching, hormone_disruption' },
  { name: 'benzophenone-3', alias: 'oxybenzone' },
  { name: '4-methylbenzylidene camphor', region: 'Thailand, Palau', reason: 'environmental_concerns' },
];

/** @deprecated Используйте dbEntry.verified && dbEntry.uvFilterGeneration === 3 */
// Reef-safe фильтры (физические + новые химические)
const REEF_SAFE_FILTERS = [
  'non-nano zinc oxide', 'non-nano titanium dioxide', 'tinosorb s', 'tinosorb m'
];

/** @deprecated Используйте dbEntry.category === 'antioxidant' */
// Антиоксиданты для усиления защиты
const UV_BOOSTING_ANTIOXIDANTS = [
  'vitamin c', 'l-ascorbic acid', 'tocopherol', 'vitamin e',
  'green tea extract', 'camellia sinensis', 'resveratrol',
  'ferulic acid', 'niacinamide'
];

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
  const { ingredients, dbMap, profile, productName, claimedSpf, claimedUva, isWaterResistant } = input;

  // 1. Находим UV фильтры
  const uvbFilters = findUVBFilters(ingredients, dbMap);
  const uva1Filters = findUVA1Filters(ingredients, dbMap);
  const uva2Filters = findUVA2Filters(ingredients, dbMap);
  
  // 2. Анализ покрытия
  const allUvaFilters = [...uva1Filters, ...uva2Filters];
  const coverage = analyzeCoverage(uvbFilters, uva1Filters, uva2Filters);
  
  // 3. Фотостабильность
  const stability = analyzeStability(ingredients, uva1Filters);
  
  // 4. Безопасность
  const safety = analyzeSafety(ingredients, uvaFilters);
  
  // 5. Антиоксиданты
  const antioxidants = findUVBoostingAntioxidants(ingredients);
  
  // 6. Red flags
  const redFlags = collectSPFRedFlags(uvbFilters, uva1Filters, stability, safety, ingredients);

  // 7. Измерения
  const dimensions: ProductDimension[] = [
    {
      id: "uvb_protection",
      name: "UVB защита (SPF)",
      score: calculateUVBScore(uvbFilters),
      maxScore: 100,
      description: `${uvbFilters.length} UVB фильтров: ${uvbFilters.slice(0, 3).map(f => f.name).join(', ')}`,
      impact: uvbFilters.length > 0 ? "positive" : "negative",
    },
    {
      id: "uva_protection",
      name: "UVA защита",
      score: calculateUVAScore(uva1Filters, uva2Filters),
      maxScore: 100,
      description: coverage.hasBroadSpectrum ? "Широкий спектр UVA" : `UVA: ${uva1Filters.length} long, ${uva2Filters.length} short`,
      impact: coverage.hasBroadSpectrum ? "positive" : uva1Filters.length > 0 ? "neutral" : "negative",
    },
    {
      id: "photostability",
      name: "Фотостабильность",
      score: stability.score,
      maxScore: 100,
      description: stability.summary,
      impact: stability.score > 70 ? "positive" : stability.score < 40 ? "negative" : "neutral",
    },
    {
      id: "safety_profile",
      name: "Профиль безопасности",
      score: safety.score,
      maxScore: 100,
      description: safety.summary,
      impact: safety.hasReefSafeFilters ? "positive" : safety.hasRestrictedFilters ? "negative" : "neutral",
    },
  ];

  // 8. Общий score
  const overallScore = Math.round(
    dimensions[0].score * 0.30 + // UVB критично
    dimensions[1].score * 0.25 +   // UVA важно
    dimensions[2].score * 0.25 + // Стабильность важна
    dimensions[3].score * 0.20    // Безопасность
  );

  // 9. Формируем профиль
  const typeSpecificProfile: SPFProfile = {
    uvCoverage: {
      hasUVB: coverage.hasUVB,
      hasUVA: coverage.hasUVA,
      broadSpectrum: coverage.hasBroadSpectrum,
      uvaScore: dimensions[1].score,
    },
    filterTypes: {
      chemical: uvaFilters.filter(f => f.type === 'chemical').length,
      physical: uvaFilters.filter(f => f.type === 'physical').length,
      hybrid: uvaFilters.some(f => f.type === 'chemical') && uvaFilters.some(f => f.type === 'physical'),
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
  const verdict = generateSPFVerdict(coverage, stability, safety, dimensions);
  
  // 11. Рекомендации
  const nextSteps = generateSPFRecommendations(coverage, stability, safety, profile, isWaterResistant);

  return {
    productType: "spf",
    overallScore,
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

function findUVBFilters(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): { name: string; type: string; details: any }[] {
  const found: { name: string; type: string; details: any }[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);

    if (dbEntry?.category === 'uv_filter' || UVB_FILTERS.some(f => name.includes(f.name))) {
      const filterFromList = UVB_FILTERS.find(f => name.includes(f.name));
      found.push({
        name: dbEntry?.name || filterFromList?.name || name,
        type: filterFromList?.type || (name.includes('zinc') || name.includes('titanium') ? 'physical' : 'chemical'),
        details: filterFromList || { name: dbEntry?.name, type: 'chemical' },
      });
    }
  }
  
  return found.filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
}

function findUVA1Filters(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): { name: string; type: string; details: any }[] {
  const found: { name: string; type: string; details: any }[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);

    if ((dbEntry?.category === 'uv_filter' && (dbEntry.uvFilterGeneration || 0) >= 2) || UVA1_FILTERS.some(f => name.includes(f.name))) {
      const filterFromList = UVA1_FILTERS.find(f => name.includes(f.name));
      found.push({
        name: dbEntry?.name || filterFromList?.name || name,
        type: filterFromList?.type || (name.includes('zinc') || name.includes('titanium') ? 'physical' : 'chemical'),
        details: filterFromList || { name: dbEntry?.name, type: 'chemical' },
      });
    }
  }
  
  return found.filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
}

function findUVA2Filters(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): { name: string; type: string; details: any }[] {
  const found: { name: string; type: string; details: any }[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(name);

    if (dbEntry?.category === 'uv_filter' || UVA2_FILTERS.some(f => name.includes(f.name))) {
      const filterFromList = UVA2_FILTERS.find(f => name.includes(f.name));
      found.push({
        name: dbEntry?.name || filterFromList?.name || name,
        type: filterFromList?.type || (name.includes('zinc') || name.includes('titanium') ? 'physical' : 'chemical'),
        details: filterFromList || { name: dbEntry?.name, type: 'chemical' },
      });
    }
  }
  
  return found.filter((v, i, a) => a.findIndex(t => t.name === v.name) === i);
}

const uvaFilters: { name: string; type: string; details: any }[] = [];

function analyzeCoverage(
  uvb: ReturnType<typeof findUVBFilters>,
  uva1: ReturnType<typeof findUVA1Filters>,
  uva2: ReturnType<typeof findUVA2Filters>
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
  uva1Filters: ReturnType<typeof findUVA1Filters>
): { score: number; hasUnstableAvobenzone: boolean; stabilizersFound: string[]; summary: string } {
  // Проверяем наличие авобензона без стабилизаторов
  const hasAvobenzone = uva1Filters.some(f => f.name === 'avobenzone');
  
  const stabilizersFound: string[] = [];
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (AVOBENZONE_STABILIZERS.some(s => name.includes(s))) {
      stabilizersFound.push(ing.name);
    }
  }
  
  const hasUnstableAvobenzone = hasAvobenzone && stabilizersFound.length === 0;
  
  let score = 100;
  if (hasUnstableAvobenzone) score -= 40;
  if (stabilizersFound.length > 0) score += 10;
  
  let summary: string;
  if (!hasAvobenzone) {
    summary = "Нет нестабильных фильтров";
  } else if (hasUnstableAvobenzone) {
    summary = "Авобензон без стабилизаторов — деградация на солнце!";
  } else {
    summary = `Авобензон стабилизирован: ${stabilizersFound.join(', ')}`;
  }
  
  return { score: Math.min(100, score), hasUnstableAvobenzone, stabilizersFound, summary };
}

function analyzeSafety(
  ingredients: Ingredient[],
  allFilters: { name: string; type: string; details: any }[]
): { score: number; hasReefSafeFilters: boolean; hasReefHarmfulFilters: boolean; hasRestrictedFilters: boolean; hasPregnancyRiskFilters: boolean; hasIrritatingFilters: boolean; summary: string } {
  let score = 100;
  
  // Проверяем риф-безопасность
  const hasReefSafeFilters = allFilters.some(f => 
    REEF_SAFE_FILTERS.some(rf => f.name.includes(rf))
  );
  
  const reefHarmful = ['oxybenzone', 'octinoxate', 'octocrylene'];
  const hasReefHarmfulFilters = allFilters.some(f => 
    reefHarmful.some(rh => f.name.includes(rh))
  );
  
  if (hasReefHarmfulFilters) score -= 20;
  
  // Ограниченные фильтры
  const restrictedFound = RESTRICTED_FILTERS.filter(rf => 
    ingredients.some(ing => ing.name.toLowerCase().includes(rf.name))
  );
  const hasRestrictedFilters = restrictedFound.length > 0;
  if (hasRestrictedFilters) score -= 15;
  
  // Риск для беременности (высокие концентрации химических)
  const chemicalCount = allFilters.filter(f => f.type === 'chemical').length;
  const hasPregnancyRiskFilters = chemicalCount > 3; // Много химических фильтров
  if (hasPregnancyRiskFilters) score -= 10;
  
  // Раздражение
  const irritants = ['avobenzone', 'oxybenzone'];
  const hasIrritatingFilters = allFilters.some(f => 
    irritants.some(i => f.name.includes(i))
  );
  if (hasIrritatingFilters) score -= 10;
  
  const summaryParts: string[] = [];
  if (hasReefSafeFilters && !hasReefHarmfulFilters) summaryParts.push("Reef-safe ✓");
  if (hasReefHarmfulFilters) summaryParts.push("⚠️ Не reef-safe");
  if (restrictedFound.length > 0) summaryParts.push(`Ограничен: ${restrictedFound[0].name}`);
  
  return {
    score: Math.max(0, score),
    hasReefSafeFilters,
    hasReefHarmfulFilters,
    hasRestrictedFilters,
    hasPregnancyRiskFilters,
    hasIrritatingFilters,
    summary: summaryParts.join(" | ") || "Стандартная безопасность",
  };
}

function findUVBoostingAntioxidants(ingredients: Ingredient[]): string[] {
  const found: string[] = [];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const ant of UV_BOOSTING_ANTIOXIDANTS) {
      if (name.includes(ant) && !found.includes(ant)) {
        found.push(ant);
      }
    }
  }
  
  return found;
}

// ═══════════════════════════════════════════════════════════════
//  SCORING
// ═══════════════════════════════════════════════════════════════

function calculateUVBScore(uvbFilters: ReturnType<typeof findUVBFilters>): number {
  if (uvbFilters.length === 0) return 0;
  
  // Физические фильтры дают больше баллов (лучше защита)
  const physicalCount = uvbFilters.filter(f => f.type === 'physical').length;
  const chemicalCount = uvbFilters.filter(f => f.type === 'chemical').length;
  
  let score = 60; // База
  score += physicalCount * 20;
  score += chemicalCount * 10;
  score += Math.min(20, uvbFilters.length * 5); // бонус за разнообразие
  
  return Math.min(100, score);
}

function calculateUVAScore(uva1: ReturnType<typeof findUVA1Filters>, uva2: ReturnType<typeof findUVA2Filters>): number {
  if (uva1.length === 0 && uva2.length === 0) return 0;
  
  let score = 50; // База
  score += uva1.length * 15; // Long UVA важнее
  score += uva2.length * 10;
  
  // Бонус за Tinosorb или Mexoryl (лучшие UVA фильтры)
  const premiumUVA = [...uva1, ...uva2].filter(f => 
    ['tinosorb', 'mexoryl'].some(p => f.name.includes(p))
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
  stability: ReturnType<typeof analyzeStability>,
  safety: ReturnType<typeof analyzeSafety>,
  ingredients: Ingredient[]
): RedFlag[] {
  const flags: RedFlag[] = [];
  
  // Нет UVB защиты
  if (uvb.length === 0) {
    flags.push({
      id: "no_uvb",
      severity: "critical",
      message: "Нет UVB фильтров — продукт не защищает от солнечных ожогов!",
      recommendation: "Добавьте минимум один UVB фильтр (Zinc Oxide, Titanium Dioxide, или химический)",
    });
  }
  
  // Нет UVA защиты
  if (uva1.length === 0) {
    flags.push({
      id: "no_uva1",
      severity: "critical",
      message: "Нет защиты от UVA (фотостарение, пигментация)",
      recommendation: "Добавьте авобензон, цинк оксид, или Tinosorb для UVA защиты",
    });
  }
  
  // Нестабильный авобензон
  if (stability.hasUnstableAvobenzone) {
    flags.push({
      id: "unstable_avobenzone",
      severity: "warning",
      message: "Авобензон без стабилизаторов теряет эффективность на солнце",
      recommendation: "Добавьте октокрилен, Tinosorb S/M, или Mexoryl XL для стабилизации",
    });
  }
  
  // Оксибензон (запрещен в некоторых регионах)
  const hasOxybenzone = ingredients.some(ing => 
    ing.name.toLowerCase().includes('oxybenzone') || ing.name.toLowerCase().includes('benzophenone-3')
  );
  if (hasOxybenzone) {
    flags.push({
      id: "oxybenzone",
      severity: "warning",
      message: "Оксибензон — ограничен в Hawaii, Palau, Key West",
      recommendation: "Замените на цинк оксид или Tinosorb для reef-safe формулы",
    });
  }
  
  // Только химические фильтры для детской/чувствительной кожи
  const physicalCount = uvb.filter(f => f.type === 'physical').length;
  const chemicalCount = uvb.filter(f => f.type === 'chemical').length;
  if (physicalCount === 0 && chemicalCount > 0) {
    flags.push({
      id: "only_chemical",
      severity: "info",
      message: "Только химические фильтры",
      recommendation: "Для чувствительной кожи добавьте цинк оксид (физический фильтр)",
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
  _dimensions: ProductDimension[]
): DetailedProductAnalysis["verdict"] {
  
  let category: string;
  let oneLiner: string;
  
  if (!coverage.hasUVB) {
    category = "НЕТ SPF ЗАЩИТЫ";
    oneLiner = "Продукт не содержит UVB фильтров";
  } else if (coverage.hasBroadSpectrum) {
    category = "Broad Spectrum SPF";
    oneLiner = `Широкий спектр защиты (UVB + UVA)`;
  } else {
    category = "UVB-only SPF";
    oneLiner = "Только UVB защита (нет UVA)";
  }
  
  const parts: string[] = [];
  if (coverage.hasBroadSpectrum) {
    parts.push("Отличная защита от UVA и UVB.");
  }
  if (stability.score > 80) {
    parts.push("Фотостабильная формула.");
  }
  if (safety.hasReefSafeFilters) {
    parts.push("Reef-safe фильтры.");
  }
  
  return {
    category,
    oneLiner,
    detailedExplanation: parts.join(" ") || "Солнцезащитный продукт.",
    bestFor: [
      coverage.hasBroadSpectrum ? "Ежедневная защита" : "Защита от ожогов",
      safety.hasReefSafeFilters ? "Экологичный выбор" : "",
      "Антивозрастной уход (при UVA)",
    ].filter(Boolean),
    avoidIf: [
      !coverage.hasUVA ? "Для антивозрастной защиты (нет UVA)" : "",
      safety.hasPregnancyRiskFilters ? "Беременность (много химических)" : "",
      safety.hasIrritatingFilters ? "Очень чувствительная кожа" : "",
    ].filter(Boolean),
  };
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateSPFRecommendations(
  coverage: ReturnType<typeof analyzeCoverage>,
  stability: ReturnType<typeof analyzeStability>,
  safety: ReturnType<typeof analyzeSafety>,
  profile: UserProfile,
  isWaterResistant?: boolean
): string[] {
  const recs: string[] = [];
  
  // Базовые рекомендации
  recs.push("Наносите за 15-20 минут до выхода на солнце");
  recs.push("Обновляйте каждые 2 часа на солнце");
  recs.push("Используйте 1/4 чайной ложки на лицо (2 мг/см²)");
  
  // По типу кожи
  if (profile.skinType === 'oily') {
    recs.push("Для жирной кожи: гелевые или флюидные текстуры с цинком");
  }
  if (profile.skinType === 'sensitive') {
    recs.push("Для чувствительной кожи: физические фильтры (цинк/титан)");
  }
  
  // Водостойкость
  if (isWaterResistant) {
    recs.push("Водостойкий — обновляйте после плавания или потения");
  } else {
    recs.push("Не водостойкий — обновляйте после контакта с водой");
  }
  
  // Проблемы
  if (!coverage.hasUVA) {
    recs.push("⚠️ Нет UVA защиты — используйте отдельно UVA-фильтр или антиоксиданты");
  }
  
  if (stability.hasUnstableAvobenzone) {
    recs.push("⚠️ Нестабильная формула — обновляйте чаще (каждый час)");
  }
  
  return recs;
}

// Экспорты
export {
  UVB_FILTERS,
  UVA1_FILTERS,
  REEF_SAFE_FILTERS,
  AVOBENZONE_STABILIZERS,
};

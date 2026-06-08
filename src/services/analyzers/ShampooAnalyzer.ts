/**
 * Shampoo Analyzer — ПОЛНАЯ РЕАЛИЗАЦИЯ Phase 4
 * 
 * Реальная логика анализа шампуня:
 * 1. Детектирование sulfates (SLS, SLES) vs sulfate-free
 * 2. Анализ мягких ПАВ (coco-glucoside, SCI, etc.)
 * 3. Совместимость с типом кожи головы из профиля
 * 4. Color-safe для окрашенных волос
 * 5. Clarifying power (хелаторы, очищающие агенты)
 * 6. CG-friendly (Curly Girl метод)
 */

import { Ingredient, UserProfile, HairType, ScalpType } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { 
  RedFlag, 
  DetailedProductAnalysis,
  ProductDimension 
} from "../../types/productAnalysis";

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА (Fallback для Phase 4)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.sulfateFree === false */
const SULFATES = [
  'sodium lauryl sulfate', 'sodium laureth sulfate', 'sls', 'sles',
  'ammonium lauryl sulfate', 'ammonium laureth sulfate',
  'sodium coco sulfate', 'tea lauryl sulfate', 'tea-dodecylbenzenesulfonate'
];

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.sulfateFree === true */
const MILD_SURFACTANTS = [
  'coco-glucoside', 'decyl glucoside', 'lauryl glucoside',
  'sodium cocoyl isethionate', 'sci',
  'sodium lauroyl sarcosinate', 'sodium lauroyl methyl isethionate',
  'cocamidopropyl betaine', 'caprylyl/capryl glucoside',
  'disodium cocoamphodiacetate', 'sodium methyl cocoyl taurate'
];

/** @deprecated Используйте dbEntry.hairFunctions.includes('clarifying') */
const CLARIFYING_AGENTS = [
  'sodium polystyrene sulfonate', 'tetrasodium edta', 'trisodium edta',
  'citric acid', 'sodium citrate', 'apple cider vinegar', 'acetic acid'
];

/** @deprecated Используйте dbEntry.scalpIrritant === true */
const SCALP_IRRITANTS = [
  'menthol', 'peppermint oil', 'eucalyptus oil', 'camphor',
  'high concentration fragrance', 'limonene', 'linalool'
];

/** @deprecated Используйте dbEntry.category === 'silicone' && dbEntry.waterSoluble === false */
const WATER_INSOLUBLE_SILICONES = [
  'dimethicone', 'amodimethicone', 'cyclopentasiloxane', 'dimethiconol'
];

/** @deprecated Используйте dbEntry.category === 'silicone' && dbEntry.waterSoluble === true */
const WATER_SOLUBLE_SILICONES = [
  'peg-12 dimethicone', 'peg-modified dimethicone', 'dimethicone copolyol'
];

/** @deprecated Используйте dbEntry.hairFunctions.includes('antifungal') */
const ANTIFUNGAL_AGENTS = [
  'ketoconazole', 'zinc pyrithione', 'selenium sulfide',
  'climbazole', 'piroctone olamine'
];

// ═══════════════════════════════════════════════════════════════
//  ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ═══════════════════════════════════════════════════════════════

function cleanName(name: string): string {
  return name.toLowerCase().trim();
}

function containsAny(name: string, list: string[]): boolean {
  const clean = cleanName(name);
  return list.some(item => clean.includes(item));
}

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface ShampooAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ═══════════════════════════════════════════════════════════════
//  АНАЛИЗ ПАВ
// ═══════════════════════════════════════════════════════════════

interface SurfactantAnalysis {
  sulfatesFound: string[];
  mildSurfactantsFound: string[];
  isSulfateFree: boolean;
  isMildFormula: boolean;
  hasClarifyingAgents: boolean;
  clarifyingAgentsFound: string[];
  score: number;
  summary: string;
}

function analyzeSurfactants(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): SurfactantAnalysis {
  const sulfatesFound: string[] = [];
  const mildSurfactantsFound: string[] = [];
  const clarifyingAgentsFound: string[] = [];

  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);
    
    // 1. Сульфаты (SLS, SLES и др.)
    const isSulfate = containsAny(name, SULFATES) || 
                     (dbEntry?.category === 'surfactant' && dbEntry?.sulfateFree === false) ||
                     (dbEntry?.category === 'surfactant' && dbEntry?.rating === 'warning');

    // 2. Мягкие ПАВ
    const isMild = containsAny(name, MILD_SURFACTANTS) || 
                  (dbEntry?.category === 'surfactant' && dbEntry?.sulfateFree === true);

    if (isSulfate) {
      sulfatesFound.push(ing.name);
    } else if (isMild) {
      mildSurfactantsFound.push(ing.name);
    }

    // 3. Хелаторы и очищающие агенты
    if (containsAny(name, CLARIFYING_AGENTS) || dbEntry?.hairFunctions?.includes('clarifying')) {
      clarifyingAgentsFound.push(ing.name);
    }
  }

  let score = 70;
  const isSulfateFree = sulfatesFound.length === 0;
  const isMildFormula = mildSurfactantsFound.length >= 1;
  const hasClarifyingAgents = clarifyingAgentsFound.length >= 1;

  if (isSulfateFree) score += 25;
  else score -= (sulfatesFound.length * 10);

  if (isMildFormula) score += 15;
  if (hasClarifyingAgents) score += 5;

  score = Math.max(20, Math.min(100, score));

  const summary = isSulfateFree
    ? `Sulfate-free с ${mildSurfactantsFound.length} мягкими ПАВ`
    : `Содержит ${sulfatesFound.length} сульфат(ов), ${mildSurfactantsFound.length} мягких ПАВ`;

  return { sulfatesFound, mildSurfactantsFound, isSulfateFree, isMildFormula, hasClarifyingAgents, clarifyingAgentsFound, score, summary };
}

// ═══════════════════════════════════════════════════════════════
//  АНАЛИЗ СОВМЕСТИМОСТИ С КОЖЕЙ ГОЛОВЫ
// ═══════════════════════════════════════════════════════════════

interface ScalpAnalysis {
  type: ScalpType | 'unknown';
  phBalance: boolean;
  fungalSafe: boolean;
  irritantsFound: string[];
  soothingFound: string[];
  antifungalFound: string[];
  score: number;
  compatibility: 'excellent' | 'good' | 'neutral' | 'poor' | 'avoid';
  details: string;
}

function analyzeScalpCompatibility(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>, profile: UserProfile): ScalpAnalysis {
  const irritantsFound: string[] = [];
  const soothingFound: string[] = [];
  const antifungalFound: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(cleanName(name));

    if (containsAny(name, SCALP_IRRITANTS) || dbEntry?.scalpIrritant) {
      irritantsFound.push(ing.name);
    }
    if (ANTIFUNGAL_AGENTS.some(a => name.includes(a)) || dbEntry?.hairFunctions?.includes('antifungal')) {
      antifungalFound.push(ing.name);
    }
    if (dbEntry?.hairFunctions?.includes('scalp_soothing') || dbEntry?.category === 'soothing') {
      soothingFound.push(ing.name);
    }
  }

  let compatibility: ScalpAnalysis['compatibility'] = 'neutral';
  let details = 'Стандартный шампунь';

  if (profile.scalpType === 'sensitive' && irritantsFound.length > 0) {
    compatibility = 'poor';
    details = `${irritantsFound.length} раздражителя для чувствительной кожи`;
  } else if (profile.scalpType === 'sensitive' && soothingFound.length > 0) {
    compatibility = 'excellent';
    details = `${soothingFound.length} успокаивающих компонента`;
  } else if (profile.scalpType === 'dandruff' && antifungalFound.length > 0) {
    compatibility = 'excellent';
    details = `${antifungalFound.length} antifungal компонента`;
  }

  let score = 70;
  if (irritantsFound.length === 0) score += 15;
  if (soothingFound.length > 0) score += 10;
  if (profile.scalpType === 'dandruff' && antifungalFound.length > 0) score += 15;
  if (profile.scalpType === 'sensitive' && irritantsFound.length > 0) score -= 20;
  score = Math.max(20, Math.min(100, score));

  return { type: profile.scalpType || 'unknown', phBalance: true, fungalSafe: antifungalFound.length > 0 || irritantsFound.length === 0, irritantsFound, soothingFound, antifungalFound, score, compatibility, details };
}

// ═══════════════════════════════════════════════════════════════
//  АНАЛИЗ ДЛЯ ОКРАШЕННЫХ ВОЛОС
// ═══════════════════════════════════════════════════════════════

interface ColorSafeAnalysis {
  hasSulfates: boolean;
  safeForColor: boolean;
  colorProtectionIngredients: string[];
  score: number;
  warning?: string;
}

function analyzeColorSafety(ingredients: Ingredient[], surfactantAnalysis: SurfactantAnalysis): ColorSafeAnalysis {
  const colorProtectionIngredients: string[] = [];
  const colorProtectors = ['quaternium', 'polyquaternium', 'cetrimonium chloride'];
  
  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (colorProtectors.some(cp => name.includes(cp))) colorProtectionIngredients.push(ing.name);
  }

  const hasSulfates = !surfactantAnalysis.isSulfateFree;
  const safeForColor = !hasSulfates;
  let score = hasSulfates ? 40 : 85;
  if (colorProtectionIngredients.length > 0) score += 10;

  return { hasSulfates, safeForColor, colorProtectionIngredients, score, warning: hasSulfates ? 'Сульфаты могут вымывать цвет окрашенных волос' : undefined };
}

// ═══════════════════════════════════════════════════════════════
//  CG-FRIENDLY АНАЛИЗ
// ═══════════════════════════════════════════════════════════════

interface CurlFriendlyAnalysis {
  sulfateFree: boolean;
  siliconeFree: boolean;
  waterSolubleSiliconesFound: string[];
  waterInsolubleSiliconesFound: string[];
  approvedFor: HairType[];
  score: number;
  isCGApproved: boolean;
}

function analyzeCurlFriendliness(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): CurlFriendlyAnalysis {
  const waterSolubleFound: string[] = [];
  const waterInsolubleFound: string[] = [];

  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);

    if (containsAny(name, WATER_SOLUBLE_SILICONES) || dbEntry?.waterSoluble === true) {
      waterSolubleFound.push(ing.name);
    } else if (containsAny(name, WATER_INSOLUBLE_SILICONES) || (dbEntry?.category === 'silicone' && dbEntry?.waterSoluble === false)) {
      waterInsolubleFound.push(ing.name);
    }
  }

  const sulfateFree = !ingredients.some(ing => containsAny(ing.name.toLowerCase(), SULFATES));
  const siliconeFree = waterInsolubleFound.length === 0 && waterSolubleFound.length === 0;
  const isCGApproved = sulfateFree && waterInsolubleFound.length === 0;

  const approvedFor: HairType[] = [];
  if (sulfateFree) approvedFor.push('curly', 'coily', 'wavy');
  if (siliconeFree || waterSolubleFound.length > 0) approvedFor.push('straight');

  let score = 70;
  if (sulfateFree) score += 15;
  if (siliconeFree) score += 10;
  if (waterSolubleFound.length > 0) score += 5;
  score = Math.max(30, Math.min(100, score));

  return { sulfateFree, siliconeFree, waterSolubleSiliconesFound: waterSolubleFound, waterInsolubleSiliconesFound: waterInsolubleFound, approvedFor: [...new Set(approvedFor)], score, isCGApproved };
}

// ═══════════════════════════════════════════════════════════════
//  ГЕНЕРАЦИЯ ВЕРДИКТА
// ═══════════════════════════════════════════════════════════════

function generateShampooVerdict(surfactantAnalysis: SurfactantAnalysis, colorSafeAnalysis: ColorSafeAnalysis, curlFriendlyAnalysis: CurlFriendlyAnalysis, scalpAnalysis: ScalpAnalysis, profile: UserProfile) {
  let category = 'Шампунь';
  if (surfactantAnalysis.isSulfateFree && surfactantAnalysis.isMildFormula) category = 'Мягкий sulfate-free шампунь';
  else if (!surfactantAnalysis.isSulfateFree) category = 'Очищающий шампунь с сульфатами';
  else if (surfactantAnalysis.hasClarifyingAgents) category = 'Clarifying шампунь';

  const parts: string[] = [];
  if (surfactantAnalysis.isSulfateFree) parts.push('Sulfate-free');
  if (surfactantAnalysis.isMildFormula) parts.push('с мягкими ПАВ');
  if (colorSafeAnalysis.safeForColor) parts.push('безопасен для окрашенных волос');
  if (curlFriendlyAnalysis.isCGApproved) parts.push('CG-friendly');

  const oneLiner = parts.length > 0 ? parts.join(', ') : 'Стандартный шампунь';

  let detailedExplanation = `Шампунь содержит ${surfactantAnalysis.sulfatesFound.length} сульфат(ов) и ${surfactantAnalysis.mildSurfactantsFound.length} мягких ПАВ. `;
  detailedExplanation += colorSafeAnalysis.safeForColor ? 'Подходит для окрашенных волос. ' : 'Может вымывать цвет окрашенных волос. ';
  if (curlFriendlyAnalysis.isCGApproved) detailedExplanation += 'Соответствует Curly Girl методу. ';
  detailedExplanation += scalpAnalysis.details;

  const bestFor: string[] = [];
  if (surfactantAnalysis.isSulfateFree) { bestFor.push('Окрашенные волосы'); bestFor.push('Чувствительная кожа головы'); }
  if (profile.hairType === 'curly' || profile.hairType === 'coily') { if (curlFriendlyAnalysis.isCGApproved) bestFor.push('Кудрявые волосы (CG-friendly)'); }
  if (profile.scalpType === 'oily' && !surfactantAnalysis.isSulfateFree) bestFor.push('Жирная кожа головы');
  if (profile.scalpType === 'sensitive' && scalpAnalysis.irritantsFound.length === 0) bestFor.push('Чувствительная кожа головы');

  const avoidIf: string[] = [];
  if (!colorSafeAnalysis.safeForColor && profile.colorTreated) avoidIf.push('Окрашенные волосы (содержит сульфаты)');
  if (curlFriendlyAnalysis.waterInsolubleSiliconesFound.length > 0 && profile.hairType === 'curly') avoidIf.push('Строгий CG-метод (нерстворимые силиконы)');
  if (scalpAnalysis.irritantsFound.length > 0 && profile.scalpType === 'sensitive') avoidIf.push('Чувствительная кожа (содержит раздражители)');

  return { category, oneLiner, detailedExplanation, bestFor: bestFor.length > 0 ? bestFor : ['Все типы волос'], avoidIf };
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function generateRedFlags(surfactantAnalysis: SurfactantAnalysis, colorSafeAnalysis: ColorSafeAnalysis, curlFriendlyAnalysis: CurlFriendlyAnalysis, scalpAnalysis: ScalpAnalysis, profile: UserProfile): RedFlag[] {
  const flags: RedFlag[] = [];

  if (profile.colorTreated && !colorSafeAnalysis.safeForColor) {
    flags.push({ id: 'color_treated_sulfate_warning', type: 'warning', severity: 'medium' as any, message: 'Сульфаты могут вымывать цвет окрашенных волос' });
  }
  if (profile.scalpType === 'sensitive' && scalpAnalysis.irritantsFound.length > 0) {
    flags.push({ id: 'sensitive_scalp_irritant_warning', type: 'warning', severity: 'medium' as any, message: `${scalpAnalysis.irritantsFound.length} потенциальных раздражителя` });
  }
  if ((profile.hairType === 'curly' || profile.hairType === 'coily') && curlFriendlyAnalysis.waterInsolubleSiliconesFound.length > 0) {
    flags.push({ id: 'curly_insoluble_silicone_warning', type: 'warning', severity: 'low' as any, message: 'Нерстворимые силиконы могут накапливаться' });
  }
  if (surfactantAnalysis.sulfatesFound.length > 1) {
    flags.push({ id: 'multiple_sulfates_info', type: 'info', severity: 'low' as any, message: `${surfactantAnalysis.sulfatesFound.length} разных сульфатов — может быть слишком агрессивным` });
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ
// ═══════════════════════════════════════════════════════════════

export function analyzeShampoo(input: ShampooAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // РЕАЛЬНЫЙ АНАЛИЗ
  const surfactantAnalysis = analyzeSurfactants(ingredients, dbMap);
  const scalpAnalysis = analyzeScalpCompatibility(ingredients, dbMap, profile);
  const colorSafeAnalysis = analyzeColorSafety(ingredients, surfactantAnalysis);
  const curlFriendlyAnalysis = analyzeCurlFriendliness(ingredients, dbMap);

  // Расчёт score
  const weights = { surfactants: 0.35, scalp: 0.25, colorSafe: 0.20, curlFriendly: 0.20 };
  let overallScore = Math.round(
    surfactantAnalysis.score * weights.surfactants +
    scalpAnalysis.score * weights.scalp +
    colorSafeAnalysis.score * weights.colorSafe +
    curlFriendlyAnalysis.score * weights.curlFriendly
  );
  if (profile.hairType && curlFriendlyAnalysis.approvedFor.includes(profile.hairType)) overallScore += 5;
  if (profile.scalpType && scalpAnalysis.compatibility === 'excellent') overallScore += 5;
  if (profile.colorTreated && colorSafeAnalysis.safeForColor) overallScore += 5;
  overallScore = Math.min(100, overallScore);

  const verdict = generateShampooVerdict(surfactantAnalysis, colorSafeAnalysis, curlFriendlyAnalysis, scalpAnalysis, profile);
  const redFlags = generateRedFlags(surfactantAnalysis, colorSafeAnalysis, curlFriendlyAnalysis, scalpAnalysis, profile);

  const dimensions: ProductDimension[] = [
    { id: "cleansing_strength", name: "Сила очищения", score: surfactantAnalysis.score, maxScore: 100, description: surfactantAnalysis.summary, impact: surfactantAnalysis.isSulfateFree ? 'positive' : 'neutral' },
    { id: "scalp_friendly", name: "Дружелюбность к коже головы", score: scalpAnalysis.score, maxScore: 100, description: scalpAnalysis.details, impact: scalpAnalysis.compatibility === 'excellent' ? 'positive' : 'neutral' },
    { id: "color_safe", name: "Безопасность для окрашенных", score: colorSafeAnalysis.score, maxScore: 100, description: colorSafeAnalysis.safeForColor ? 'Color-safe' : 'Содержит сульфаты', impact: colorSafeAnalysis.safeForColor ? 'positive' : 'warning' },
    { id: "curl_friendly", name: "Curly Girl совместимость", score: curlFriendlyAnalysis.score, maxScore: 100, description: curlFriendlyAnalysis.isCGApproved ? 'CG-approved' : `Нерстворимые силиконы: ${curlFriendlyAnalysis.waterInsolubleSiliconesFound.length}`, impact: curlFriendlyAnalysis.isCGApproved ? 'positive' : 'neutral' },
  ];

  const nextSteps = [
    'Наносите на влажные волосы и кожу головы',
    'Массируйте кожу головы 1-2 минуты',
    'Тщательно смойте тёплой водой',
    ...(curlFriendlyAnalysis.waterInsolubleSiliconesFound?.length ? ['Используйте clarifying шампунь раз в 2 недели'] : []),
    ...(profile.hairType === 'curly' ? ['Наносите только на кожу головы, на длину — кондиционер'] : []),
    ...(profile.colorTreated ? ['Используйте прохладную воду для сохранения цвета'] : []),
    ...(scalpAnalysis.antifungalFound.length > 0 ? ['Оставьте на 3-5 минут против перхоти'] : []),
  ];

  return {
    productType: "shampoo",
    overallScore,
    dimensions,
    redFlags,
    typeSpecificProfile: {
      surfactantMildness: { sulfates: surfactantAnalysis.sulfatesFound, mildSurfactants: surfactantAnalysis.mildSurfactantsFound, score: surfactantAnalysis.score },
      scalpCompatibility: { type: scalpAnalysis.type === 'unknown' ? 'normal' : scalpAnalysis.type, phBalance: scalpAnalysis.phBalance, fungalSafe: scalpAnalysis.fungalSafe, irritantsFound: scalpAnalysis.irritantsFound, soothingIngredients: scalpAnalysis.soothingFound, score: scalpAnalysis.score },
      clarifyingPower: { isClarifying: surfactantAnalysis.hasClarifyingAgents, removesBuildup: surfactantAnalysis.hasClarifyingAgents, tooStripping: !surfactantAnalysis.isSulfateFree, score: surfactantAnalysis.hasClarifyingAgents ? 85 : 60 },
      curlFriendly: { sulfateFree: curlFriendlyAnalysis.sulfateFree, siliconeFree: curlFriendlyAnalysis.siliconeFree, approvedFor: curlFriendlyAnalysis.approvedFor, score: curlFriendlyAnalysis.score },
    },
    verdict,
    nextSteps,
  };
}

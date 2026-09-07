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

import { Ingredient, UserProfile, HairType, ScalpType } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { RedFlag, DetailedProductAnalysis, ProductDimension } from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { calculateHeadroomScaledBonus } from '../scoring/calibration';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import {
  buildHairVerdict,
  createHairScenario,
  createHairVerdictList,
  pickHairVerdictCopy,
  selectHairVerdictScenario,
} from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА (Fallback для Phase 4)
// ═══════════════════════════════════════════════════════════════

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.sulfateFree === false */
const SULFATES = [
  'sodium lauryl sulfate',
  'sodium laureth sulfate',
  'sls',
  'sles',
  'ammonium lauryl sulfate',
  'ammonium laureth sulfate',
  'sodium coco sulfate',
  'tea lauryl sulfate',
  'tea-dodecylbenzenesulfonate',
];

/** @deprecated Используйте dbEntry.category === 'surfactant' && dbEntry.sulfateFree === true */
const MILD_SURFACTANTS = [
  'coco-glucoside',
  'decyl glucoside',
  'lauryl glucoside',
  'sodium cocoyl isethionate',
  'sci',
  'sodium lauroyl sarcosinate',
  'sodium lauroyl methyl isethionate',
  'cocamidopropyl betaine',
  'caprylyl/capryl glucoside',
  'disodium cocoamphodiacetate',
  'sodium methyl cocoyl taurate',
];

/** @deprecated Используйте dbEntry.hairFunctions.includes('clarifying') */
const CLARIFYING_AGENTS = [
  'sodium polystyrene sulfonate',
  'tetrasodium edta',
  'trisodium edta',
  'citric acid',
  'sodium citrate',
  'apple cider vinegar',
  'acetic acid',
];

/** @deprecated Используйте dbEntry.scalpIrritant === true */
const SCALP_IRRITANTS = [
  'menthol',
  'peppermint oil',
  'eucalyptus oil',
  'camphor',
  'high concentration fragrance',
  'limonene',
  'linalool',
];

/** @deprecated Используйте dbEntry.category === 'silicone' && dbEntry.waterSoluble === false */
const WATER_INSOLUBLE_SILICONES = [
  'dimethicone',
  'amodimethicone',
  'cyclopentasiloxane',
  'dimethiconol',
];

/** @deprecated Используйте dbEntry.category === 'silicone' && dbEntry.waterSoluble === true */
const WATER_SOLUBLE_SILICONES = [
  'peg-12 dimethicone',
  'peg-modified dimethicone',
  'dimethicone copolyol',
];

/** @deprecated Используйте dbEntry.hairFunctions.includes('antifungal') */
const ANTIFUNGAL_AGENTS = [
  'ketoconazole',
  'zinc pyrithione',
  'selenium sulfide',
  'climbazole',
  'piroctone olamine',
];

// ═══════════════════════════════════════════════════════════════
//  ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ═══════════════════════════════════════════════════════════════

const cleanName = normalizeIngredientName;

function containsAny(name: string, list: string[]): boolean {
  const clean = cleanName(name);
  return list.some((item) => clean.includes(item));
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

function analyzeSurfactants(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): SurfactantAnalysis {
  const sulfatesFound: string[] = [];
  const mildSurfactantsFound: string[] = [];
  const clarifyingAgentsFound: string[] = [];

  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);

    // 1. Сульфаты (SLS, SLES и др.)
    const isSulfate =
      containsAny(name, SULFATES) ||
      (dbEntry?.category === 'surfactant' && dbEntry?.sulfateFree === false) ||
      (dbEntry?.category === 'surfactant' && dbEntry?.rating === 'warning');

    // 2. Мягкие ПАВ
    const isMild =
      containsAny(name, MILD_SURFACTANTS) ||
      (dbEntry?.category === 'surfactant' && dbEntry?.sulfateFree === true);

    if (isSulfate) {
      sulfatesFound.push(ing.name);
    } else if (isMild) {
      mildSurfactantsFound.push(ing.name);
    }

    // 3. Хелаторы и очищающие агенты
    if (
      containsAny(name, CLARIFYING_AGENTS) ||
      hasNormalizedFunction(dbEntry?.hairFunctions, 'clarifying')
    ) {
      clarifyingAgentsFound.push(ing.name);
    }
  }

  let score = 70;
  const isSulfateFree = sulfatesFound.length === 0;
  const isMildFormula = mildSurfactantsFound.length >= 1;
  const hasClarifyingAgents = clarifyingAgentsFound.length >= 1;

  if (isSulfateFree) score += 25;
  else score -= sulfatesFound.length * 10;

  if (isMildFormula) score += 15;
  if (hasClarifyingAgents) score += 5;

  score = Math.max(20, Math.min(100, score));

  const summary = isSulfateFree
    ? `Sulfate-free с ${mildSurfactantsFound.length} мягкими ПАВ`
    : `Содержит ${sulfatesFound.length} сульфат(ов), ${mildSurfactantsFound.length} мягких ПАВ`;

  return {
    sulfatesFound,
    mildSurfactantsFound,
    isSulfateFree,
    isMildFormula,
    hasClarifyingAgents,
    clarifyingAgentsFound,
    score,
    summary,
  };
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

function analyzeScalpCompatibility(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
): ScalpAnalysis {
  const irritantsFound: string[] = [];
  const soothingFound: string[] = [];
  const antifungalFound: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    const dbEntry = dbMap.get(cleanName(name));

    if (containsAny(name, SCALP_IRRITANTS) || dbEntry?.scalpIrritant) {
      irritantsFound.push(ing.name);
    }
    if (
      ANTIFUNGAL_AGENTS.some((a) => name.includes(a)) ||
      hasNormalizedFunction(dbEntry?.hairFunctions, 'antifungal')
    ) {
      antifungalFound.push(ing.name);
    }
    if (
      hasNormalizedFunction(dbEntry?.hairFunctions, 'scalp_soothing') ||
      dbEntry?.category === 'soothing'
    ) {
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

  return {
    type: profile.scalpType || 'unknown',
    phBalance: true,
    fungalSafe: antifungalFound.length > 0 || irritantsFound.length === 0,
    irritantsFound,
    soothingFound,
    antifungalFound,
    score,
    compatibility,
    details,
  };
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

function analyzeColorSafety(
  ingredients: Ingredient[],
  surfactantAnalysis: SurfactantAnalysis,
): ColorSafeAnalysis {
  const colorProtectionIngredients: string[] = [];
  const colorProtectors = ['quaternium', 'polyquaternium', 'cetrimonium chloride'];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    if (colorProtectors.some((cp) => name.includes(cp))) colorProtectionIngredients.push(ing.name);
  }

  const hasSulfates = !surfactantAnalysis.isSulfateFree;
  const safeForColor = !hasSulfates;
  let score = hasSulfates ? 40 : 85;
  if (colorProtectionIngredients.length > 0) score += 10;

  return {
    hasSulfates,
    safeForColor,
    colorProtectionIngredients,
    score,
    warning: hasSulfates ? 'Сульфаты могут вымывать цвет окрашенных волос' : undefined,
  };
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

function analyzeCurlFriendliness(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): CurlFriendlyAnalysis {
  const waterSolubleFound: string[] = [];
  const waterInsolubleFound: string[] = [];

  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);

    if (containsAny(name, WATER_SOLUBLE_SILICONES) || dbEntry?.waterSoluble === true) {
      waterSolubleFound.push(ing.name);
    } else if (
      containsAny(name, WATER_INSOLUBLE_SILICONES) ||
      (dbEntry?.category === 'silicone' && dbEntry?.waterSoluble === false)
    ) {
      waterInsolubleFound.push(ing.name);
    }
  }

  const sulfateFree = !ingredients.some((ing) => {
    const entry = dbMap.get(cleanName(ing.name));
    return (
      containsAny(ing.name.toLowerCase(), SULFATES) ||
      (entry?.category === 'surfactant' && entry?.sulfateFree === false)
    );
  });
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

  return {
    sulfateFree,
    siliconeFree,
    waterSolubleSiliconesFound: waterSolubleFound,
    waterInsolubleSiliconesFound: waterInsolubleFound,
    approvedFor: [...new Set(approvedFor)],
    score,
    isCGApproved,
  };
}

// ═══════════════════════════════════════════════════════════════
//  ГЕНЕРАЦИЯ ВЕРДИКТА
// ═══════════════════════════════════════════════════════════════

function generateShampooVerdict(
  surfactantAnalysis: SurfactantAnalysis,
  colorSafeAnalysis: ColorSafeAnalysis,
  curlFriendlyAnalysis: CurlFriendlyAnalysis,
  scalpAnalysis: ScalpAnalysis,
  profile: UserProfile,
) {
  const isCurlyProfile =
    profile.hairType === 'curly' || profile.hairType === 'coily' || profile.hairType === 'wavy';
  const isGentleDaily =
    surfactantAnalysis.isSulfateFree &&
    surfactantAnalysis.isMildFormula &&
    !surfactantAnalysis.hasClarifyingAgents;
  const isClarifying =
    surfactantAnalysis.hasClarifyingAgents &&
    (!surfactantAnalysis.isSulfateFree || surfactantAnalysis.sulfatesFound.length > 0);
  const hasAntiDandruffSupport = scalpAnalysis.antifungalFound.length > 0;
  const sensitiveFriendly =
    profile.scalpType === 'sensitive' &&
    scalpAnalysis.irritantsFound.length === 0 &&
    surfactantAnalysis.isSulfateFree;

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(profile.scalpType === 'dandruff' && hasAntiDandruffSupport, {
        category: 'Шампунь с anti-dandruff опорой',
        oneLiner:
          'Главная сила формулы — противогрибковая и очищающая поддержка кожи головы, а не просто мягкое мытье.',
      }),
      createHairScenario(isClarifying, {
        category: 'Clarifying-шампунь для более глубокого очищения',
        oneLiner:
          'Это шампунь под периодический deep-cleanse сценарий, а не под максимально мягкое ежедневное мытье.',
      }),
      createHairScenario(
        Boolean(profile.colorTreated) && colorSafeAnalysis.safeForColor && isGentleDaily,
        {
          category: 'Мягкий color-safe шампунь',
          oneLiner:
            'Формула лучше всего раскрывается как мягкое очищение без лишнего давления на окрашенную длину.',
        },
      ),
      createHairScenario(isCurlyProfile && curlFriendlyAnalysis.isCGApproved && isGentleDaily, {
        category: 'Мягкий CG-friendly шампунь',
        oneLiner:
          'Основная роль формулы — бережно очищать кожу головы без лишней агрессии к кудрявой длине.',
      }),
      createHairScenario(sensitiveFriendly, {
        category: 'Мягкий шампунь для чувствительной кожи головы',
        oneLiner:
          'Формула делает ставку на мягкое регулярное очищение и выглядит спокойнее для чувствительной кожи головы.',
      }),
      createHairScenario(!surfactantAnalysis.isSulfateFree && profile.scalpType === 'oily', {
        category: 'Очищающий шампунь для жирной кожи головы',
        oneLiner:
          'Формула ближе к более сильному очищению и лучше совпадает со сценарием избытка себума, чем с бережным уходом за длиной.',
      }),
      createHairScenario(isGentleDaily, {
        category: 'Мягкий шампунь для частого мытья',
        oneLiner:
          'Формула делает ставку на мягкое регулярное очищение, а не на агрессивный reset кожи головы и длины.',
      }),
      createHairScenario(!surfactantAnalysis.isSulfateFree, {
        category: 'Очищающий шампунь с сульфатами',
        oneLiner:
          'Шампунь дает более жесткое очищение и требует аккуратности, если важны цвет, мягкость или строгая CG-совместимость.',
      }),
      createHairScenario(surfactantAnalysis.hasClarifyingAgents, {
        category: 'Шампунь для более интенсивного очищения',
        oneLiner:
          'Формула заметно тяготеет к очищению buildup, чем к максимально мягкому ежедневному уходу.',
      }),
    ],
    {
      category: 'Шампунь для базового очищения',
      oneLiner: 'Формула закрывает базовое очищение, но без особенно сильной специализации.',
    },
  );

  const parts = createHairVerdictList(
    `В формуле ${surfactantAnalysis.sulfatesFound.length} сульфата(ов), ${surfactantAnalysis.mildSurfactantsFound.length} мягких ПАВ и ${surfactantAnalysis.clarifyingAgentsFound.length} clarifying-компонента(ов).`,
  );

  if (profile.scalpType === 'dandruff') {
    if (hasAntiDandruffSupport) {
      parts.add(
        `Для сценария перхоти это плюс: найдено ${scalpAnalysis.antifungalFound.length} anti-dandruff компонента(ов).`,
      );
    } else {
      parts.add(
        'При сценарии перхоти это ключевое ограничение: формула очищает кожу головы, но без противогрибковой опоры ее нельзя честно считать сильным anti-dandruff шампунем.',
      );
    }
  } else if (profile.scalpType === 'sensitive') {
    parts.add(
      scalpAnalysis.irritantsFound.length > 0
        ? `Для чувствительной кожи головы есть ограничение: найдено ${scalpAnalysis.irritantsFound.length} потенциальных раздражителя(ей).`
        : 'Для чувствительной кожи головы формула выглядит спокойнее за счет отсутствия явных раздражителей.',
    );
  } else {
    parts.add(scalpAnalysis.details);
  }

  parts.add(
    colorSafeAnalysis.safeForColor
      ? 'По очищающей базе шампунь лучше совпадает с окрашенными волосами.'
      : 'По очищающей базе шампунь может ускорять вымывание цвета и не выглядит мягким color-safe вариантом.',
  );

  if (isCurlyProfile) {
    parts.add(
      curlFriendlyAnalysis.isCGApproved
        ? 'Для кудрявых волос формула выглядит совместимой со строгим CG-подходом.'
        : 'Для кудрявых волос есть ограничение: формула не выглядит полностью совместимой со строгим CG-подходом.',
    );
  } else if (curlFriendlyAnalysis.waterInsolubleSiliconesFound.length > 0) {
    parts.add('Нерастворимые силиконы снижают пригодность для тех, кто избегает buildup.');
  }

  if (isClarifying && surfactantAnalysis.isSulfateFree === false) {
    parts.add(
      'Такой профиль лучше держать как периодическое более сильное очищение, а не как максимально мягкий ежедневный шампунь.',
    );
  }

  const bestFor = createHairVerdictList()
    .addWhen(isGentleDaily, 'Частое мягкое мытье')
    .addWhen(profile.colorTreated && colorSafeAnalysis.safeForColor, 'Окрашенные волосы')
    .addWhen(isCurlyProfile && curlFriendlyAnalysis.isCGApproved, 'Кудрявые волосы и CG-рутина')
    .addWhen(
      profile.scalpType === 'oily' &&
        (!surfactantAnalysis.isSulfateFree || surfactantAnalysis.hasClarifyingAgents),
      'Жирная кожа головы',
    )
    .addWhen(
      profile.scalpType === 'sensitive' && scalpAnalysis.irritantsFound.length === 0,
      'Чувствительная кожа головы',
    )
    .addWhen(profile.scalpType === 'dandruff' && hasAntiDandruffSupport, 'Перхоть и зуд')
    .addWhen(surfactantAnalysis.hasClarifyingAgents, 'Периодическое глубокое очищение');

  const avoidIf = createHairVerdictList()
    .addWhen(
      profile.scalpType === 'dandruff' && !hasAntiDandruffSupport,
      'Ожидание выраженного anti-dandruff эффекта без противогрибковой опоры',
    )
    .addWhen(
      !colorSafeAnalysis.safeForColor,
      'Окрашенные волосы без риска ускоренного вымывания цвета',
    )
    .addWhen(isCurlyProfile && !curlFriendlyAnalysis.isCGApproved, 'Строгий CG-метод')
    .addWhen(
      profile.scalpType === 'sensitive' && scalpAnalysis.irritantsFound.length > 0,
      'Чувствительная кожа головы с низкой переносимостью раздражителей',
    )
    .addWhen(
      !surfactantAnalysis.isSulfateFree,
      'Ожидание максимально мягкого ежедневного очищения',
    );

  return buildHairVerdict({
    scenario,
    parts: parts.toArray(),
    fallbackDetailedExplanation:
      'Формула закрывает базовое очищение волос и кожи головы без узкой специализации.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Базовое очищение волос и кожи головы'],
  });
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function generateRedFlags(
  surfactantAnalysis: SurfactantAnalysis,
  colorSafeAnalysis: ColorSafeAnalysis,
  curlFriendlyAnalysis: CurlFriendlyAnalysis,
  scalpAnalysis: ScalpAnalysis,
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (profile.colorTreated && !colorSafeAnalysis.safeForColor) {
    flags.push({
      id: 'color_treated_sulfate_warning',
      type: 'warning',
      severity: 'medium' as any,
      message: 'Сульфаты могут вымывать цвет окрашенных волос',
    });
  }
  if (profile.scalpType === 'sensitive' && scalpAnalysis.irritantsFound.length > 0) {
    flags.push({
      id: 'sensitive_scalp_irritant_warning',
      type: 'warning',
      severity: 'medium' as any,
      message: `${scalpAnalysis.irritantsFound.length} потенциальных раздражителя`,
    });
  }
  if (
    (profile.hairType === 'curly' || profile.hairType === 'coily') &&
    curlFriendlyAnalysis.waterInsolubleSiliconesFound.length > 0
  ) {
    flags.push({
      id: 'curly_insoluble_silicone_warning',
      type: 'warning',
      severity: 'low' as any,
      message: 'Нерстворимые силиконы могут накапливаться',
    });
  }
  if (surfactantAnalysis.sulfatesFound.length > 1) {
    flags.push({
      id: 'multiple_sulfates_info',
      type: 'info',
      severity: 'low' as any,
      message: `${surfactantAnalysis.sulfatesFound.length} разных сульфатов — может быть слишком агрессивным`,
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
//  ГЛАВНАЯ ФУНКЦИЯ
// ═══════════════════════════════════════════════════════════════

export function analyzeShampoo(input: ShampooAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // РЕАЛЬНЫЙ АНАЛИЗ
  const surfactantAnalysis = analyzeSurfactants(ingredients, dbMap);
  const scalpAnalysis = analyzeScalpCompatibility(ingredients, dbMap, profile);
  const colorSafeAnalysis = analyzeColorSafety(ingredients, surfactantAnalysis);
  const curlFriendlyAnalysis = analyzeCurlFriendliness(ingredients, dbMap);

  const dimensions: ProductDimension[] = [
    {
      id: 'surfactants',
      name: 'Сила очищения',
      score: surfactantAnalysis.score,
      maxScore: 100,
      description: surfactantAnalysis.summary,
      impact: surfactantAnalysis.isSulfateFree ? 'positive' : 'neutral',
    },
    {
      id: 'scalp',
      name: 'Дружелюбность к коже головы',
      score: scalpAnalysis.score,
      maxScore: 100,
      description: scalpAnalysis.details,
      impact: scalpAnalysis.compatibility === 'excellent' ? 'positive' : 'neutral',
    },
    {
      id: 'colorSafe',
      name: 'Безопасность для окрашенных',
      score: colorSafeAnalysis.score,
      maxScore: 100,
      description: colorSafeAnalysis.safeForColor ? 'Color-safe' : 'Содержит сульфаты',
      impact: colorSafeAnalysis.safeForColor ? 'positive' : 'warning',
    },
    {
      id: 'curlFriendly',
      name: 'Curly Girl совместимость',
      score: curlFriendlyAnalysis.score,
      maxScore: 100,
      description: curlFriendlyAnalysis.isCGApproved
        ? 'CG-approved'
        : `Нерстворимые силиконы: ${curlFriendlyAnalysis.waterInsolubleSiliconesFound.length}`,
      impact: curlFriendlyAnalysis.isCGApproved ? 'positive' : 'neutral',
    },
  ];

  // Расчёт score
  const { overallScore: baseScore, baselineBonus } = calculateScoreFromManifest(
    'shampoo',
    'default',
    [
      { id: 'surfactants', score: surfactantAnalysis.score },
      { id: 'scalp', score: scalpAnalysis.score },
      { id: 'colorSafe', score: colorSafeAnalysis.score },
      { id: 'curlFriendly', score: curlFriendlyAnalysis.score },
    ],
  );

  const profileFitBonus =
    (profile.hairType && curlFriendlyAnalysis.approvedFor.includes(profile.hairType) ? 3 : 0) +
    (profile.scalpType && scalpAnalysis.compatibility === 'excellent' ? 3 : 0) +
    (profile.colorTreated && colorSafeAnalysis.safeForColor ? 2 : 0);
  let overallScore =
    baseScore +
    calculateHeadroomScaledBonus(baseScore, profileFitBonus, {
      maxBonus: 6,
      headroomFraction: 0.22,
    });

  // Caps for harsh shampoos
  let safetyCap = 100;
  if (!surfactantAnalysis.isSulfateFree) {
    const sulfateCap =
      scalpAnalysis.score >= 75 && surfactantAnalysis.mildSurfactantsFound.length >= 2
        ? 68
        : surfactantAnalysis.mildSurfactantsFound.length > 0
          ? 64
          : 60;
    overallScore = Math.min(overallScore, sulfateCap);
    safetyCap = sulfateCap;
  }

  overallScore = Math.min(100, overallScore);

  const verdict = generateShampooVerdict(
    surfactantAnalysis,
    colorSafeAnalysis,
    curlFriendlyAnalysis,
    scalpAnalysis,
    profile,
  );
  const redFlags = generateRedFlags(
    surfactantAnalysis,
    colorSafeAnalysis,
    curlFriendlyAnalysis,
    scalpAnalysis,
    profile,
    ingredients,
    dbMap,
  );

  const nextSteps = [
    'Наносите на влажные волосы и кожу головы',
    'Массируйте кожу головы 1-2 минуты',
    'Тщательно смойте тёплой водой',
    ...(curlFriendlyAnalysis.waterInsolubleSiliconesFound?.length
      ? ['Используйте clarifying шампунь раз в 2 недели']
      : []),
    ...(profile.hairType === 'curly'
      ? ['Наносите только на кожу головы, на длину — кондиционер']
      : []),
    ...(profile.colorTreated ? ['Используйте прохладную воду для сохранения цвета'] : []),
    ...(scalpAnalysis.antifungalFound.length > 0 ? ['Оставьте на 3-5 минут против перхоти'] : []),
  ];

  return {
    productType: 'shampoo',
    overallScore,
    safetyCap,
    dimensions,
    redFlags,
    typeSpecificProfile: {
      surfactantMildness: {
        sulfates: surfactantAnalysis.sulfatesFound,
        mildSurfactants: surfactantAnalysis.mildSurfactantsFound,
        score: surfactantAnalysis.score,
      },
      scalpCompatibility: {
        type: scalpAnalysis.type === 'unknown' ? 'normal' : scalpAnalysis.type,
        phBalance: scalpAnalysis.phBalance,
        fungalSafe: scalpAnalysis.fungalSafe,
        irritantsFound: scalpAnalysis.irritantsFound,
        soothingIngredients: scalpAnalysis.soothingFound,
        score: scalpAnalysis.score,
      },
      clarifyingPower: {
        isClarifying: surfactantAnalysis.hasClarifyingAgents,
        removesBuildup: surfactantAnalysis.hasClarifyingAgents,
        tooStripping: !surfactantAnalysis.isSulfateFree,
        score: surfactantAnalysis.hasClarifyingAgents ? 85 : 60,
      },
      curlFriendly: {
        sulfateFree: curlFriendlyAnalysis.sulfateFree,
        siliconeFree: curlFriendlyAnalysis.siliconeFree,
        approvedFor: curlFriendlyAnalysis.approvedFor,
        score: curlFriendlyAnalysis.score,
      },
    },
    verdict,
    nextSteps,
  };
}

/**
 * Shampoo Analyzer — ПОЛНАЯ РЕАЛИЗАЦИЯ Phase 4
 *
 * Реальная логика анализа шампуня:
 * 1. Детектирование sulfates (SLS, SLES) vs sulfate-free
 * 2. Анализ мягких ПАВ (coco-glucoside, SCI, etc.)
 * 3. Ориентация формулы на сценарии кожи головы (выводится из состава, не из профиля)
 * 4. Color-safe совместимость (свойство формулы для окрашенных волос)
 * 5. Clarifying power (хелаторы, очищающие агенты)
 * 6. CG-friendly (Curly Girl метод)
 *
 * WHY: разбор обязан быть независимым от профиля. Ни один балл, dimension или
 * вердикт шампуня не читает profile.{scalpType,hairType,colorTreated,...} —
 * тот же INCI даёт тот же вывод для пользователя с анкетой и без неё.
 */

import { Ingredient, UserProfile, HairType, ScalpType } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { RedFlag, DetailedProductAnalysis, ProductDimension } from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import {
  buildHairVerdict,
  createHairScenario,
  createHairVerdictList,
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
  // ENG-07: citric acid / sodium citrate — pH-буферы, а не «глубокое очищение».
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

  // Ориентация формулы выводится из состава, а не из профиля: «для кого» этот
  // шампунь, а не «подходит ли именно вам».
  let compatibility: ScalpAnalysis['compatibility'] = 'neutral';
  let details = 'Стандартный шампунь';
  let target: ScalpAnalysis['type'] = 'unknown';

  if (antifungalFound.length > 0) {
    target = 'dandruff';
    compatibility = irritantsFound.length > 0 ? 'good' : 'excellent';
    details = `${antifungalFound.length} anti-dandruff компонента — формула нацелена на перхоть и зуд`;
  } else if (irritantsFound.length === 0 && soothingFound.length > 0) {
    target = 'sensitive';
    compatibility = 'excellent';
    details = `${soothingFound.length} успокаивающих компонента без явных раздражителей — подходит чувствительной коже головы`;
  } else if (irritantsFound.length > 0) {
    compatibility = 'poor';
    details = `${irritantsFound.length} раздражителя — аккуратнее при реактивной коже головы`;
  }

  let score = 70;
  if (irritantsFound.length === 0) score += 15;
  if (soothingFound.length > 0) score += 10;
  if (antifungalFound.length > 0) score += 15;
  if (irritantsFound.length > 1) score -= 10;
  score = Math.max(20, Math.min(100, score));

  return {
    type: target,
    // ENG-07: pH без заявления бренда неизвестен — не выдаём «сбалансирован».
    phBalance: false,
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
) {
  // Формульные сигналы — не профильные. «Кому подойдёт» выводится из состава,
  // чтобы разбор не зависел от заполненности анкеты.
  const isCurlFriendly =
    curlFriendlyAnalysis.approvedFor.includes('curly') ||
    curlFriendlyAnalysis.approvedFor.includes('coily') ||
    curlFriendlyAnalysis.approvedFor.includes('wavy');
  const isGentleDaily =
    surfactantAnalysis.isSulfateFree &&
    surfactantAnalysis.isMildFormula &&
    !surfactantAnalysis.hasClarifyingAgents;
  const isClarifying =
    surfactantAnalysis.hasClarifyingAgents &&
    (!surfactantAnalysis.isSulfateFree || surfactantAnalysis.sulfatesFound.length > 0);
  const hasAntiDandruffSupport = scalpAnalysis.antifungalFound.length > 0;
  const sensitiveFriendly =
    scalpAnalysis.irritantsFound.length === 0 && surfactantAnalysis.isSulfateFree;
  const isDeepCleansing =
    !surfactantAnalysis.isSulfateFree || surfactantAnalysis.hasClarifyingAgents;

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(hasAntiDandruffSupport, {
        category: 'Шампунь с anti-dandruff опорой',
        oneLiner:
          'Главная сила формулы — противогрибковая и очищающая поддержка кожи головы, а не просто мягкое мытье.',
      }),
      createHairScenario(isClarifying, {
        category: 'Clarifying-шампунь для более глубокого очищения',
        oneLiner:
          'Это шампунь под периодический deep-cleanse сценарий, а не под максимально мягкое ежедневное мытье.',
      }),
      createHairScenario(colorSafeAnalysis.safeForColor && isGentleDaily, {
        category: 'Мягкий color-safe шампунь',
        oneLiner:
          'Формула лучше всего раскрывается как мягкое очищение без лишнего давления на окрашенную длину.',
      }),
      createHairScenario(isCurlFriendly && curlFriendlyAnalysis.isCGApproved && isGentleDaily, {
        category: 'Мягкий CG-friendly шампунь',
        oneLiner:
          'Основная роль формулы — бережно очищать кожу головы без лишней агрессии к кудрявой длине.',
      }),
      createHairScenario(sensitiveFriendly, {
        category: 'Мягкий шампунь для чувствительной кожи головы',
        oneLiner:
          'Формула делает ставку на мягкое регулярное очищение и выглядит спокойнее для чувствительной кожи головы.',
      }),
      createHairScenario(isDeepCleansing, {
        category: 'Очищающий шампунь для склонной к жирности кожи головы',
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

  if (hasAntiDandruffSupport) {
    parts.add(
      `Для сценария перхоти это плюс: найдено ${scalpAnalysis.antifungalFound.length} anti-dandruff компонента(ов).`,
    );
  } else {
    parts.add(
      'Если нужна именно anti-dandruff поддержка — это ограничение: формула очищает кожу головы, но без противогрибковой опоры ее нельзя честно считать сильным anti-dandruff шампунем.',
    );
  }

  parts.add(
    scalpAnalysis.irritantsFound.length > 0
      ? `Для чувствительной кожи головы есть ограничение: найдено ${scalpAnalysis.irritantsFound.length} потенциальных раздражителя(ей).`
      : 'Для чувствительной кожи головы формула выглядит спокойнее за счет отсутствия явных раздражителей.',
  );

  parts.add(
    colorSafeAnalysis.safeForColor
      ? 'По очищающей базе шампунь лучше совпадает с окрашенными волосами.'
      : 'По очищающей базе шампунь может ускорять вымывание цвета и не выглядит мягким color-safe вариантом.',
  );

  if (isCurlFriendly || curlFriendlyAnalysis.approvedFor.length > 0) {
    parts.add(
      curlFriendlyAnalysis.isCGApproved
        ? 'Для кудрявых и вьющихся волос формула выглядит совместимой со строгим CG-подходом.'
        : 'Для кудрявых и вьющихся волос есть ограничение: формула не выглядит полностью совместимой со строгим CG-подходом.',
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
    .addWhen(colorSafeAnalysis.safeForColor, 'Окрашенные волосы')
    .addWhen(curlFriendlyAnalysis.isCGApproved, 'Кудрявые волосы и CG-рутина')
    .addWhen(isDeepCleansing, 'Склонная к жирности кожа головы')
    .addWhen(sensitiveFriendly, 'Чувствительная кожа головы')
    .addWhen(hasAntiDandruffSupport, 'Перхоть и зуд')
    .addWhen(surfactantAnalysis.hasClarifyingAgents, 'Периодическое глубокое очищение');

  const avoidIf = createHairVerdictList()
    .addWhen(
      !hasAntiDandruffSupport,
      'Ожидание выраженного anti-dandruff эффекта без противогрибковой опоры',
    )
    .addWhen(
      !colorSafeAnalysis.safeForColor,
      'Окрашенные волосы без риска ускоренного вымывания цвета',
    )
    .addWhen(!curlFriendlyAnalysis.isCGApproved, 'Строгий CG-метод')
    .addWhen(
      scalpAnalysis.irritantsFound.length > 0,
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

  // Формульные факты — без оглядки на профиль: «для кого это риск», а не «вам риск».
  if (!colorSafeAnalysis.safeForColor) {
    flags.push({
      id: 'color_treated_sulfate_warning',
      type: 'warning',
      severity: 'medium',
      message: 'Сульфаты могут вымывать цвет окрашенных волос',
    });
  }
  if (scalpAnalysis.irritantsFound.length > 0) {
    flags.push({
      id: 'sensitive_scalp_irritant_warning',
      type: 'warning',
      severity: 'medium',
      message: `${scalpAnalysis.irritantsFound.length} потенциальных раздражителя — аккуратно при чувствительной коже головы`,
    });
  }
  if (curlFriendlyAnalysis.waterInsolubleSiliconesFound.length > 0) {
    flags.push({
      id: 'curly_insoluble_silicone_warning',
      type: 'warning',
      severity: 'low',
      message: 'Нерстворимые силиконы могут накапливаться на кудрявой длине',
    });
  }
  if (surfactantAnalysis.sulfatesFound.length > 1) {
    flags.push({
      id: 'multiple_sulfates_info',
      type: 'info',
      severity: 'low',
      message: `${surfactantAnalysis.sulfatesFound.length} разных сульфатов — может быть слишком агрессивным`,
    });
  }

  // Pregnancy safety — safety-состояние, а не тип: остаётся в разборе.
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
  const scalpAnalysis = analyzeScalpCompatibility(ingredients, dbMap);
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

  // Расчёт score — только по формуле. Раньше сюда входил profileFitBonus
  // (+3/+3/+2 за совпадение с типом волос/скальпа/окраской из профиля), из-за
  // чего один и тот же INCI получал разный балл для разных анкет.
  const { overallScore: baseScore } = calculateScoreFromManifest('shampoo', 'default', [
    { id: 'surfactants', score: surfactantAnalysis.score },
    { id: 'scalp', score: scalpAnalysis.score },
    { id: 'colorSafe', score: colorSafeAnalysis.score },
    { id: 'curlFriendly', score: curlFriendlyAnalysis.score },
  ]);

  let overallScore = Math.min(100, baseScore);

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
    ...(curlFriendlyAnalysis.isCGApproved
      ? ['Для кудрявой длины: на кожу головы — шампунь, на длину — кондиционер']
      : []),
    ...(colorSafeAnalysis.safeForColor ? ['Для окрашенных волос — прохладная вода'] : []),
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
        type: scalpAnalysis.type,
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

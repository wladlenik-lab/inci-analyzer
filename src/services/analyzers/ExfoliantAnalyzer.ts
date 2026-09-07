/**
 * Exfoliant Analyzer — специфичный анализатор для кислотных и энзимных эксфолиантов
 *
 * Проверяет:
 * 1. Тип эксфолианта (AHA/BHA/PHA/энзимы/механика)
 * 2. Концентрацию и pH-совместимость
 * 3. Комбинации кислот (синергия/конфликты)
 * 4. Охлаждающие/успокаивающие агенты
 * 5. Фотосенсибилизацию
 * 6. Совместимость с ретинолом и другими активами
 */

import { ConcentrationAnalysis, Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import {
  ExfoliantProfile,
  RedFlag,
  DetailedProductAnalysis,
  ProductDimension,
} from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { isRetinoid } from '../retinoids';
import { normalizeIngredientName as cleanName } from '../../data/ingestRegistry';
import { buildFaceVerdict, createFaceVerdictList } from './faceVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

// ═══════════════════════════════════════════════════════════════
//  КОНСТАНТЫ ДЛЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

// AHA кислоты
const AHA_ACIDS = [
  {
    name: 'glycolic acid',
    type: 'AHA',
    strength: 'strong',
    minPh: 3.5,
    maxPh: 4.0,
    idealConc: '5-10%',
  },
  {
    name: 'lactic acid',
    type: 'AHA',
    strength: 'medium',
    minPh: 3.5,
    maxPh: 4.0,
    idealConc: '5-10%',
  },
  {
    name: 'mandelic acid',
    type: 'AHA',
    strength: 'gentle',
    minPh: 3.5,
    maxPh: 4.5,
    idealConc: '10-15%',
  },
  {
    name: 'tartaric acid',
    type: 'AHA',
    strength: 'gentle',
    minPh: 3.5,
    maxPh: 4.5,
    idealConc: '3-5%',
  },
  {
    name: 'malic acid',
    type: 'AHA',
    strength: 'gentle',
    minPh: 3.5,
    maxPh: 4.5,
    idealConc: '2-5%',
  },
  {
    name: 'citric acid',
    type: 'AHA',
    strength: 'gentle',
    minPh: 3.0,
    maxPh: 4.0,
    idealConc: '2-8%',
  },
];

// BHA кислоты
const BHA_ACIDS = [
  {
    name: 'salicylic acid',
    type: 'BHA',
    strength: 'medium',
    minPh: 3.0,
    maxPh: 4.0,
    idealConc: '0.5-2%',
    bannedIn: ['EU for leave-on >0.5%'],
  },
  {
    name: 'betaine salicylate',
    type: 'BHA',
    strength: 'gentle',
    minPh: 3.5,
    maxPh: 4.5,
    idealConc: '1-5%',
  },
];

// PHA кислоты
const PHA_ACIDS = [
  {
    name: 'gluconolactone',
    type: 'PHA',
    strength: 'very_gentle',
    minPh: 3.5,
    maxPh: 4.5,
    idealConc: '5-15%',
  },
  {
    name: 'lactobionic acid',
    type: 'PHA',
    strength: 'very_gentle',
    minPh: 3.5,
    maxPh: 4.5,
    idealConc: '5-15%',
  },
];

// Энзимы
const ENZYMES = [
  { name: 'bromelain', source: 'pineapple', strength: 'gentle' },
  { name: 'papain', source: 'papaya', strength: 'gentle' },
  { name: 'subtilisin', source: 'bacterial', strength: 'medium' },
  { name: 'actinidin', source: 'kiwi', strength: 'gentle' },
];

// Механические эксфолианты
const PHYSICAL_SCRUBS = [
  'microbeads',
  'sugar',
  'salt',
  'jojoba beads',
  'apricot kernel',
  'walnut shell',
  'pumice',
  'bamboo powder',
  'rice powder',
  'oatmeal',
];

// pH буферы и индикаторы
const PH_ADJUSTERS = [
  { name: 'sodium hydroxide', raises: true },
  { name: 'triethanolamine', raises: true },
  { name: 'tromethamine', raises: true },
  { name: 'arginine', raises: true },
  { name: 'citric acid', raises: false },
  { name: 'lactic acid', raises: false },
];

// Успокаивающие агенты (must-have для кислот)
const SOOTHING_AGENTS = [
  'allantoin',
  'bisabolol',
  'panthenol',
  'centella asiatica',
  'madecassoside',
  'asiaticoside',
  'aloe vera',
  'aloe barbadensis',
  'beta-glucan',
  'oat extract',
  'avena sativa',
  'green tea',
  'camellia sinensis',
];

// Увлажняющие добавки
const HYDRATION_BOOSTERS = ['hyaluronic acid', 'glycerin', 'sorbitol', 'sodium pca', 'urea'];

// Конфликтующие ингредиенты
const CONFLICTING_ACTIVES = [
  { name: 'retinol', reason: 'Photosensitization stack - alternate nights' },
  { name: 'retinal', reason: 'Photosensitization stack - alternate nights' },
  { name: 'tretinoin', reason: 'Over-exfoliation risk - alternate nights' },
  { name: 'adapalene', reason: 'Over-exfoliation risk - alternate nights' },
  { name: 'benzoyl peroxide', reason: 'Severe dryness - separate routines' },
  { name: 'vitamin c', reason: 'pH conflict - use AM/PM split' },
  { name: 'l-ascorbic acid', reason: 'pH conflict - use AM/PM split' },
];

// Фотосенсибилизаторы
const PHOTOSENSITIZERS = ['citrus', 'lemon', 'lime', 'grapefruit', 'bergamot', 'angelica'];

// ═══════════════════════════════════════════════════════════════
//  ИНТЕРФЕЙС ВХОДНЫХ ДАННЫХ
// ═══════════════════════════════════════════════════════════════

export interface ExfoliantAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  claimedPh?: number; // Если производитель указал pH
  concentrationAnalysis?: ConcentrationAnalysis;
}

type ExfoliantSignal = NonNullable<ConcentrationAnalysis['activeSignals']>[number];
type ExfoliantPrimaryType = 'AHA' | 'BHA' | 'PHA' | 'enzyme' | 'physical' | 'mixed' | 'unknown';

function getExfoliantSignals(concentrationAnalysis?: ConcentrationAnalysis): ExfoliantSignal[] {
  return concentrationAnalysis?.activeSignals || [];
}

function buildExfoliantSignalMap(
  concentrationAnalysis?: ConcentrationAnalysis,
): Map<string, ExfoliantSignal> {
  return new Map(
    getExfoliantSignals(concentrationAnalysis).map((item) => [cleanName(item.name), item]),
  );
}

function getPositionSupportWeight(position: number): number {
  if (position < 3) return 1.8;
  if (position < 6) return 1.35;
  if (position < 10) return 1;
  if (position < 14) return 0.65;
  return 0.35;
}

function getSignalSupportWeight(signal?: ExfoliantSignal): number {
  if (!signal) return 1;
  if (signal.role === 'core') return 1.7;
  if (signal.role === 'supportive') return 1.3;
  if (signal.role === 'weak') return 1.08;
  return 0.75;
}

function clampScore(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

function bumpAcidLevel(
  level: 'low' | 'medium' | 'high' | 'very_high',
): 'low' | 'medium' | 'high' | 'very_high' {
  if (level === 'low') return 'medium';
  if (level === 'medium') return 'high';
  return 'very_high';
}

function dedupeStrings(items: string[]): string[] {
  return [...new Set(items)];
}

function findAcidDescriptor(name: string) {
  const normalized = cleanName(name);
  return [...AHA_ACIDS, ...BHA_ACIDS, ...PHA_ACIDS].find((acid) =>
    normalized.includes(cleanName(acid.name)),
  );
}

function findEnzymeDescriptor(name: string) {
  const normalized = cleanName(name);
  return ENZYMES.find((enzyme) => normalized.includes(cleanName(enzyme.name)));
}

function findPhysicalScrub(name: string) {
  const normalized = cleanName(name);
  return PHYSICAL_SCRUBS.find((marker) => normalized.includes(cleanName(marker)));
}

function hasFunction(dbEntry: IngredientDBEntry | undefined, markers: string[]): boolean {
  return (dbEntry?.functions || []).some((fn) => {
    const normalized = fn.toLowerCase();
    return markers.some((marker) => normalized.includes(marker));
  });
}

function getAcidPressureWeight(level: 'low' | 'medium' | 'high' | 'very_high'): number {
  switch (level) {
    case 'very_high':
      return 2.3;
    case 'high':
      return 1.7;
    case 'medium':
      return 1.05;
    default:
      return 0.45;
  }
}

function getAcidPressureLabel(
  level: 'low' | 'medium' | 'high' | 'very_high',
): 'none' | 'low' | 'moderate' | 'strong' {
  switch (level) {
    case 'very_high':
    case 'high':
      return 'strong';
    case 'medium':
      return 'moderate';
    case 'low':
      return 'low';
    default:
      return 'none';
  }
}

function formatIngredientList(items: string[]): string {
  return dedupeStrings(items).slice(0, 2).join(', ');
}

// ═══════════════════════════════════════════════════════════════
//  ГЛАВНАЯ ФУНКЦИЯ АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export function analyzeExfoliant(input: ExfoliantAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, productName, claimedPh, concentrationAnalysis } = input;

  // 1. Классификация типа эксфолианта
  const exfoliantType = classifyExfoliantType(ingredients, concentrationAnalysis);

  // 2. Анализ кислот
  const acidAnalysis = analyzeAcids(ingredients, concentrationAnalysis);

  // 3. Оценка pH
  const phAnalysis = analyzePH(ingredients, claimedPh, acidAnalysis, concentrationAnalysis);

  // 4. Проверка успокаивающих компонентов
  const soothingAnalysis = analyzeSoothingAgents(ingredients, dbMap);

  // 5. Проверка увлажнения
  const hydrationAnalysis = analyzeHydration(ingredients, dbMap);

  // 6. Конфликты с другими активами
  const conflicts = analyzeConflicts(ingredients, dbMap, concentrationAnalysis);

  // 7. Проверка фотосенсибилизаторов
  const photosensCheck = checkPhotosensitizers(ingredients);

  // 8. Оценка концентрации
  const concentrationScore = estimateConcentration(ingredients, acidAnalysis);

  // 9. Red flags
  const redFlags = collectExfoliantRedFlags(
    exfoliantType,
    acidAnalysis,
    phAnalysis,
    soothingAnalysis,
    conflicts,
    photosensCheck,
    ingredients,
    profile,
    dbMap,
  );

  // 10. Измерения (dimensions)
  const dimensions: ProductDimension[] = [
    {
      id: 'exfoliant_strength',
      name: 'Сила эксфолиации',
      score: calculateStrengthScore(acidAnalysis, exfoliantType),
      maxScore: 100,
      description: getStrengthDescription(acidAnalysis, exfoliantType),
      impact: acidAnalysis.totalAcidConc === 'high' ? 'negative' : 'positive',
    },
    {
      id: 'ph_optimization',
      name: 'pH оптимизация',
      score: phAnalysis.score,
      maxScore: 100,
      description: phAnalysis.summary,
      impact: phAnalysis.isOptimal ? 'positive' : 'negative',
    },
    {
      id: 'safety_profile',
      name: 'Профиль безопасности',
      score: calculateSafetyScore(soothingAnalysis, hydrationAnalysis, conflicts, ingredients),
      maxScore: 100,
      description: getSafetySummary(soothingAnalysis, hydrationAnalysis, conflicts),
      impact: conflicts.found.length > 0 ? 'negative' : 'positive',
    },
    {
      id: 'gentleness',
      name: 'Мягкость формулы',
      score: soothingAnalysis.score,
      maxScore: 100,
      description: `${soothingAgentsText(soothingAnalysis.found.length)} успокаивающих агентов`,
      impact: soothingAnalysis.score > 60 ? 'positive' : 'neutral',
    },
  ];

  // 11. Общий score
  const { overallScore: baseScore } = calculateScoreFromManifest('exfoliant', 'default', [
    { id: 'strength', score: dimensions[0].score },
    { id: 'ph', score: dimensions[1].score },
    { id: 'safety', score: dimensions[2].score },
    { id: 'gentleness', score: dimensions[3].score },
  ]);

  let overallScore = baseScore;

  // Капы
  const hasAlcohol = ingredients.some(
    (i) =>
      i.name.toLowerCase().includes('alcohol denat') || i.name.toLowerCase().includes('sd alcohol'),
  );
  let safetyCap = 100;
  if (hasAlcohol && acidAnalysis.totalAcidConc === 'very_high') {
    overallScore = Math.min(overallScore, 45);
    safetyCap = Math.min(safetyCap, 45);
  }
  if (hasAlcohol && acidAnalysis.totalAcidConc === 'high') {
    overallScore = Math.min(overallScore, 55);
    safetyCap = Math.min(safetyCap, 55);
  }

  // 12. Формируем профиль
  const typeSpecificProfile: ExfoliantProfile = {
    exfoliationType: {
      type: exfoliantType.primary.toLowerCase() as
        | 'aha'
        | 'bha'
        | 'pha'
        | 'enzyme'
        | 'physical'
        | 'mixed',
      acidsFound: acidAnalysis.found.map((a) => a.name),
      enzymesFound: exfoliantType.enzymesFound ?? [],
      physicalParticles: exfoliantType.isPhysical,
    },
    acidProfile: {
      acidsFound: acidAnalysis.found,
      totalConcentration: acidAnalysis.totalAcidConc,
      estimatedPh: phAnalysis.estimatedPh,
      phScore: phAnalysis.score,
      isOptimalPh: phAnalysis.isOptimal,
      ahaPercentage: acidAnalysis.ahaPercentage,
      bhaPercentage: acidAnalysis.bhaPercentage,
      phaPercentage: acidAnalysis.phaPercentage,
    },
    soothingBalance: {
      score: soothingAnalysis.score,
      soothingAgentsFound: soothingAnalysis.found,
      hasAntiInflammatory: soothingAnalysis.hasAntiInflammatory,
    },
    usageRecommendations: {
      maxFrequency: calculateMaxFrequency(acidAnalysis, profile, phAnalysis),
      bestTime:
        photosensCheck.hasPhotosensitizers || exfoliantType.isChemical ? 'PM only' : 'AM or PM',
      requiresSunscreen: true, // Всегда для кислот
      waitTime:
        phAnalysis.useMode === 'short_contact'
          ? '3-10 min'
          : phAnalysis.useMode === 'gentle_leave_on'
            ? 'leave-on / без ожидания сильного пилинга'
            : acidAnalysis.strongestAcid?.strength === 'strong'
              ? '10-20 min'
              : '15-20 min',
    },
  };

  // 13. Вердикт
  const verdict = generateExfoliantVerdict(
    exfoliantType,
    acidAnalysis,
    phAnalysis,
    soothingAnalysis,
    hydrationAnalysis,
    conflicts,
  );

  // 14. Рекомендации
  const nextSteps = generateExfoliantRecommendations(
    exfoliantType,
    acidAnalysis,
    phAnalysis,
    soothingAnalysis,
    hydrationAnalysis,
    conflicts,
    profile,
  );

  return {
    productType: 'exfoliant',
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

function classifyExfoliantType(
  ingredients: Ingredient[],
  concentrationAnalysis?: ConcentrationAnalysis,
): {
  primary: ExfoliantPrimaryType;
  secondary: string[];
  isPhysical: boolean;
  isChemical: boolean;
  isEnzyme: boolean;
  enzymesFound: string[];
} {
  const foundAha: string[] = [];
  const foundBha: string[] = [];
  const foundPha: string[] = [];
  const foundEnzymes: string[] = [];
  const foundPhysical: string[] = [];
  const typeWeights: Record<'AHA' | 'BHA' | 'PHA' | 'enzyme' | 'physical', number> = {
    AHA: 0,
    BHA: 0,
    PHA: 0,
    enzyme: 0,
    physical: 0,
  };
  const signalMap = buildExfoliantSignalMap(concentrationAnalysis);

  for (const ing of ingredients) {
    const acid = findAcidDescriptor(ing.name);
    const enzyme = findEnzymeDescriptor(ing.name);
    const physical = findPhysicalScrub(ing.name);
    const signalWeight = getSignalSupportWeight(signalMap.get(cleanName(ing.name)));
    const prominence = getPositionSupportWeight(ing.position) * signalWeight;

    if (acid?.type === 'AHA') {
      foundAha.push(acid.name);
      typeWeights.AHA += prominence;
    }
    if (acid?.type === 'BHA') {
      foundBha.push(acid.name);
      typeWeights.BHA += prominence;
    }
    if (acid?.type === 'PHA') {
      foundPha.push(acid.name);
      typeWeights.PHA += prominence;
    }
    if (enzyme) {
      foundEnzymes.push(enzyme.name);
      typeWeights.enzyme += prominence;
    }
    if (physical) {
      foundPhysical.push(physical);
      typeWeights.physical += getPositionSupportWeight(ing.position);
    }
  }

  for (const signal of getExfoliantSignals(concentrationAnalysis)) {
    if (signal.role === 'trace') continue;
    const acid = findAcidDescriptor(signal.name);
    const enzyme = findEnzymeDescriptor(signal.name);
    const physical = findPhysicalScrub(signal.name);
    const bonus = getSignalSupportWeight(signal) - 0.6;

    if (acid?.type === 'AHA') typeWeights.AHA += bonus;
    if (acid?.type === 'BHA') typeWeights.BHA += bonus;
    if (acid?.type === 'PHA') typeWeights.PHA += bonus;
    if (enzyme) typeWeights.enzyme += bonus;
    if (physical) typeWeights.physical += bonus * 0.7;
  }

  const uniqueAha = dedupeStrings(foundAha);
  const uniqueBha = dedupeStrings(foundBha);
  const uniquePha = dedupeStrings(foundPha);
  const uniqueEnzymes = dedupeStrings(foundEnzymes);
  const uniquePhysical = dedupeStrings(foundPhysical);
  const isChemical = uniqueAha.length > 0 || uniqueBha.length > 0 || uniquePha.length > 0;
  const isEnzyme = uniqueEnzymes.length > 0;
  const isPhysical = uniquePhysical.length > 0;

  const rankedChemicalTypes = (['AHA', 'BHA', 'PHA'] as const)
    .map((type) => ({ type, weight: typeWeights[type] }))
    .sort((left, right) => right.weight - left.weight);
  const topChemical = rankedChemicalTypes[0];
  const secondChemical = rankedChemicalTypes[1];

  let primary: ExfoliantPrimaryType = 'unknown';

  if (
    topChemical.weight > 0 &&
    secondChemical.weight > 0 &&
    Math.abs(topChemical.weight - secondChemical.weight) <= 0.6
  ) {
    primary = 'mixed';
  } else if (topChemical.type === 'BHA' && topChemical.weight > 0) {
    primary = 'BHA';
  } else if (topChemical.type === 'AHA' && topChemical.weight > 0) {
    primary = 'AHA';
  } else if (topChemical.type === 'PHA' && topChemical.weight > 0) {
    primary = 'PHA';
  } else if (typeWeights.enzyme > 0) {
    primary = 'enzyme';
  } else if (typeWeights.physical > 0) {
    primary = 'physical';
  }

  const secondary = dedupeStrings([...uniqueAha, ...uniqueBha, ...uniquePha, ...uniqueEnzymes]);

  return {
    primary,
    secondary,
    isPhysical,
    isChemical,
    isEnzyme,
    enzymesFound: uniqueEnzymes,
  };
}

function analyzeAcids(
  ingredients: Ingredient[],
  concentrationAnalysis?: ConcentrationAnalysis,
): {
  found: { name: string; type: string; strength: string; position: number }[];
  totalAcidConc: 'low' | 'medium' | 'high' | 'very_high';
  ahaPercentage: number;
  bhaPercentage: number;
  phaPercentage: number;
  strongestAcid: { name: string; strength: string } | null;
} {
  const found: { name: string; type: string; strength: string; position: number }[] = [];
  let ahaCount = 0,
    bhaCount = 0,
    phaCount = 0;
  let strongestAcid: { name: string; strength: string } | null = null;
  const signalMap = buildExfoliantSignalMap(concentrationAnalysis);

  for (const ing of ingredients) {
    const acid = findAcidDescriptor(ing.name);
    if (acid) {
      found.push({
        name: acid.name,
        type: acid.type,
        strength: acid.strength,
        position: ing.position,
      });

      if (acid.type === 'AHA') ahaCount++;
      if (acid.type === 'BHA') bhaCount++;
      if (acid.type === 'PHA') phaCount++;

      const currentSignal = signalMap.get(cleanName(ing.name));
      const strengthRank = { very_gentle: 1, gentle: 2, medium: 3, strong: 4 };
      const currentStrength = strengthRank[acid.strength as keyof typeof strengthRank];
      const strongestStrength = strongestAcid
        ? strengthRank[strongestAcid.strength as keyof typeof strengthRank]
        : -1;
      const currentWeight =
        currentStrength +
        (currentSignal?.role === 'core' ? 0.8 : currentSignal?.role === 'supportive' ? 0.35 : 0);
      const strongestWeight =
        strongestStrength +
        (() => {
          const signal = strongestAcid ? signalMap.get(cleanName(strongestAcid.name)) : undefined;
          return signal?.role === 'core' ? 0.8 : signal?.role === 'supportive' ? 0.35 : 0;
        })();

      if (!strongestAcid || currentWeight > strongestWeight) {
        strongestAcid = { name: acid.name, strength: acid.strength };
      }
    }
  }

  // Estimate concentration by position of strongest acid
  let totalAcidConc: 'low' | 'medium' | 'high' | 'very_high';
  if (found.length === 0) {
    totalAcidConc = 'low';
  } else {
    const strongestPos = Math.min(...found.map((a) => a.position));
    if (strongestPos <= 3) totalAcidConc = 'very_high';
    else if (strongestPos <= 6) totalAcidConc = 'high';
    else if (strongestPos <= 10) totalAcidConc = 'medium';
    else totalAcidConc = 'low';
  }

  const acidSignals = getExfoliantSignals(concentrationAnalysis).filter((signal) =>
    found.some((acid) => cleanName(acid.name) === cleanName(signal.name)),
  );
  const workingRangeSignals = acidSignals.filter(
    (signal) =>
      signal.verdict === 'above_effective_threshold' || signal.verdict === 'possible_working_range',
  );
  const supportiveSignals = acidSignals.filter(
    (signal) => signal.role === 'core' || signal.role === 'supportive',
  );

  if (workingRangeSignals.length > 0) {
    totalAcidConc = bumpAcidLevel(totalAcidConc);
  } else if (supportiveSignals.length > 0 && totalAcidConc === 'low') {
    totalAcidConc = 'medium';
  }

  if (supportiveSignals.length >= 2 && totalAcidConc !== 'very_high') {
    totalAcidConc = bumpAcidLevel(totalAcidConc);
  }

  const total = ahaCount + bhaCount + phaCount;

  return {
    found,
    totalAcidConc,
    ahaPercentage: total > 0 ? (ahaCount / total) * 100 : 0,
    bhaPercentage: total > 0 ? (bhaCount / total) * 100 : 0,
    phaPercentage: total > 0 ? (phaCount / total) * 100 : 0,
    strongestAcid,
  };
}

function analyzePH(
  ingredients: Ingredient[],
  claimedPh: number | undefined,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  concentrationAnalysis?: ConcentrationAnalysis,
): {
  score: number;
  estimatedPh: number | null;
  isOptimal: boolean;
  summary: string;
  inferredFromFormula: boolean;
  confidence: 'high' | 'medium' | 'low';
  bufferingDirection: 'acidic' | 'balanced' | 'alkaline' | 'unknown';
  acidPressure: 'none' | 'low' | 'moderate' | 'strong';
  useMode: 'short_contact' | 'standard_leave_on' | 'gentle_leave_on' | 'flexible' | 'unknown';
  effectivenessRisk: boolean;
  irritationRisk: boolean;
  alkalineAdjusters: string[];
  acidBuffers: string[];
} {
  const signalMap = buildExfoliantSignalMap(concentrationAnalysis);
  const alkalineAdjusters: string[] = [];
  const acidBuffers: string[] = [];
  let alkalineSupport = 0;
  let acidBufferSupport = 0;
  const acidPressure = getAcidPressureLabel(acidAnalysis.totalAcidConc);
  let acidEvidenceSupport = 0;

  for (const ing of ingredients) {
    const normalized = cleanName(ing.name);
    const adjuster = PH_ADJUSTERS.find((item) => normalized.includes(cleanName(item.name)));
    if (!adjuster) continue;

    const weight = getPositionSupportWeight(ing.position);
    if (adjuster.raises) {
      alkalineAdjusters.push(ing.name);
      alkalineSupport += weight;
    } else {
      acidBuffers.push(ing.name);
      acidBufferSupport += weight;
    }
  }

  for (const signal of getExfoliantSignals(concentrationAnalysis)) {
    if (!findAcidDescriptor(signal.name)) continue;
    if (signal.role === 'core') acidEvidenceSupport += 0.5;
    else if (signal.role === 'supportive') acidEvidenceSupport += 0.25;
  }

  const acidPressureWeight =
    getAcidPressureWeight(acidAnalysis.totalAcidConc) + acidEvidenceSupport;
  const netDirection = alkalineSupport - (acidPressureWeight + acidBufferSupport * 0.6);
  const bufferingDirection =
    netDirection >= 0.85
      ? 'alkaline'
      : netDirection <= -0.55
        ? 'acidic'
        : acidPressure !== 'none' || alkalineSupport > 0 || acidBufferSupport > 0
          ? 'balanced'
          : 'unknown';

  // Если заявлен pH производителем — используем его
  if (claimedPh !== undefined) {
    const isOptimal = claimedPh >= 3.1 && claimedPh <= 4.2;
    const irritationRisk = claimedPh < 3.0;
    const effectivenessRisk = claimedPh > 4.5;
    const useMode = irritationRisk
      ? 'short_contact'
      : effectivenessRisk
        ? 'gentle_leave_on'
        : acidPressure === 'strong'
          ? 'standard_leave_on'
          : 'flexible';
    const score = isOptimal
      ? 96
      : irritationRisk
        ? 52
        : effectivenessRisk
          ? claimedPh > 5.0
            ? 28
            : 42
          : 70;
    return {
      score,
      estimatedPh: claimedPh,
      isOptimal,
      summary: `Заявленный pH: ${claimedPh} — ${isOptimal ? 'рабочий для кислотного профиля' : irritationRisk ? 'слишком низкий и может повышать раздражение' : effectivenessRisk ? 'высокий и может смягчать эксфолиацию' : 'пограничный для кислотного средства'}`,
      inferredFromFormula: false,
      confidence: 'high',
      bufferingDirection: claimedPh > 4.5 ? 'alkaline' : claimedPh < 3.2 ? 'acidic' : 'balanced',
      acidPressure,
      useMode,
      effectivenessRisk,
      irritationRisk,
      alkalineAdjusters: dedupeStrings(alkalineAdjusters),
      acidBuffers: dedupeStrings(acidBuffers),
    };
  }

  let estimatedPh: number | null = null;
  if (acidPressure === 'strong' && netDirection < 0.2) {
    estimatedPh = alkalineSupport > 0.45 ? 3.8 : 3.4;
  } else if (acidPressure === 'moderate' && netDirection < 0.35) {
    estimatedPh = alkalineSupport > 0.55 ? 4.2 : 3.9;
  } else if (netDirection >= 1.2) {
    estimatedPh = 5.0;
  } else if (netDirection >= 0.7) {
    estimatedPh = 4.7;
  } else if (acidPressure === 'low' && (acidBufferSupport > 0.35 || alkalineSupport > 0.2)) {
    estimatedPh = 4.4;
  }

  const irritationRisk = estimatedPh != null && estimatedPh < 3.1;
  const effectivenessRisk = estimatedPh != null && estimatedPh > 4.5;
  const isOptimal = estimatedPh != null && estimatedPh >= 3.1 && estimatedPh <= 4.2;
  const useMode = irritationRisk
    ? 'short_contact'
    : effectivenessRisk
      ? 'gentle_leave_on'
      : acidPressure === 'strong'
        ? 'standard_leave_on'
        : estimatedPh != null
          ? 'flexible'
          : 'unknown';
  const score =
    estimatedPh == null ? 52 : isOptimal ? 88 : irritationRisk ? 58 : effectivenessRisk ? 44 : 69;

  const summary =
    estimatedPh == null
      ? 'Без заявленного pH вывод ограничен: кислотный профиль виден, но формула не дает достаточно опор для уверенного диапазона.'
      : isOptimal
        ? `По формуле pH выглядит близким к рабочему диапазону (${estimatedPh}) для кислотного профиля.`
        : effectivenessRisk
          ? `По формуле pH выглядит смещенным вверх (~${estimatedPh}): щелочные нейтрализаторы (${formatIngredientList(alkalineAdjusters) || 'buffering agents'}) могут смягчать эксфолиацию.`
          : irritationRisk
            ? `По формуле pH выглядит очень низким (~${estimatedPh}), поэтому эффективность может быть высокой, но и риск раздражения заметнее.`
            : `По формуле pH выглядит пограничным (~${estimatedPh}): кислоты должны работать, но выраженность эффекта зависит от общей сборки формулы.`;

  return {
    score,
    estimatedPh,
    isOptimal,
    summary,
    inferredFromFormula: true,
    confidence: estimatedPh == null ? 'low' : acidPressure === 'strong' ? 'medium' : 'low',
    bufferingDirection,
    acidPressure,
    useMode,
    effectivenessRisk,
    irritationRisk,
    alkalineAdjusters: dedupeStrings(alkalineAdjusters),
    acidBuffers: dedupeStrings(acidBuffers),
  };
}

function analyzeSoothingAgents(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  score: number;
  found: string[];
  hasAntiInflammatory: boolean;
} {
  const found: string[] = [];
  const antiInflammatory = [
    'centella',
    'bisabolol',
    'allantoin',
    'green tea',
    'madecassoside',
    'panthenol',
  ];
  let hasAntiInflammatory = false;
  let soothingWeight = 0;

  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);
    const matchesByName = SOOTHING_AGENTS.some((agent) => name.includes(cleanName(agent)));
    const matchesByDb =
      dbEntry?.category === 'soothing' ||
      hasFunction(dbEntry, ['soothing', 'anti_inflammatory', 'barrier_repair', 'calming']);

    if (matchesByName || matchesByDb) {
      found.push(dbEntry?.name || ing.name);
      soothingWeight += getPositionSupportWeight(ing.position) * (matchesByDb ? 1.1 : 1);
      if (
        antiInflammatory.some((agent) => name.includes(cleanName(agent))) ||
        hasFunction(dbEntry, ['anti_inflammatory', 'calming', 'redness'])
      ) {
        hasAntiInflammatory = true;
      }
    }
  }

  const uniqueFound = dedupeStrings(found);
  let score = 28;
  if (soothingWeight >= 0.8) score = 48;
  if (soothingWeight >= 1.8) score = 66;
  if (soothingWeight >= 2.8) score = 80;
  if (soothingWeight >= 4) score = 92;

  return { score, found: uniqueFound, hasAntiInflammatory };
}

function analyzeHydration(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  hasHumectants: boolean;
  hasOcclusives: boolean;
  score: number;
  humectantsFound: string[];
  occlusivesFound: string[];
} {
  const humectantsFound: string[] = [];
  const occlusivesFound: string[] = [];
  let humectantWeight = 0;
  let occlusiveWeight = 0;

  const occlusives = ['petrolatum', 'mineral oil', 'dimethicone', 'shea butter'];
  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);
    const weight = getPositionSupportWeight(ing.position);
    const isHumectant =
      HYDRATION_BOOSTERS.some((marker) => name.includes(cleanName(marker))) ||
      dbEntry?.category === 'humectant' ||
      hasFunction(dbEntry, ['hydration', 'humectant', 'moistur']);
    const isOcclusive =
      occlusives.some((marker) => name.includes(cleanName(marker))) ||
      dbEntry?.category === 'emollient' ||
      dbEntry?.category === 'silicone' ||
      hasFunction(dbEntry, ['barrier_repair', 'occlusive', 'emollient']);

    if (isHumectant) {
      humectantsFound.push(dbEntry?.name || ing.name);
      humectantWeight += weight;
    }
    if (isOcclusive) {
      occlusivesFound.push(dbEntry?.name || ing.name);
      occlusiveWeight += weight;
    }
  }

  const uniqueHumectants = dedupeStrings(humectantsFound);
  const uniqueOcclusives = dedupeStrings(occlusivesFound);
  const hasHumectants = uniqueHumectants.length > 0;
  const hasOcclusives = uniqueOcclusives.length > 0;
  const score = clampScore(22 + humectantWeight * 18 + occlusiveWeight * 10);

  return {
    hasHumectants,
    hasOcclusives,
    score,
    humectantsFound: uniqueHumectants,
    occlusivesFound: uniqueOcclusives,
  };
}

function analyzeConflicts(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  concentrationAnalysis?: ConcentrationAnalysis,
): {
  found: { name: string; reason: string }[];
  score: number;
  summary: string;
} {
  const found = new Map<string, { name: string; reason: string }>();
  const signals = getExfoliantSignals(concentrationAnalysis);
  const acidSignalNames = new Set(
    signals
      .filter(
        (signal) =>
          (signal.role === 'core' || signal.role === 'supportive') &&
          !!findAcidDescriptor(signal.name),
      )
      .map((signal) => cleanName(signal.name)),
  );
  const visibleAcidNames = new Set(
    ingredients
      .filter((ingredient) => !!findAcidDescriptor(ingredient.name))
      .map((ingredient) => cleanName(ingredient.name)),
  );
  const acidPressurePresent = acidSignalNames.size > 0 || Array.from(visibleAcidNames).length > 0;

  for (const ing of ingredients) {
    const name = cleanName(ing.name);
    const dbEntry = dbMap.get(name);

    if (isRetinoid(ing.name, dbEntry) && acidPressurePresent) {
      found.set('retinoid', {
        name: 'retinoid',
        reason:
          acidSignalNames.size > 0
            ? 'Evidence-backed кислотный слой + ретиноид повышают риск раздражения. Лучше чередовать.'
            : 'Кислоты и ретиноид в одной рутине повышают риск раздражения. Лучше чередовать.',
      });
    }

    if (dbEntry?.conflicts?.length) {
      for (const conflict of dbEntry.conflicts) {
        const normalizedConflict = cleanName(conflict);
        if (
          ingredients.some(
            (item) =>
              cleanName(item.name).includes(normalizedConflict) ||
              normalizedConflict.includes(cleanName(item.name)),
          ) &&
          !found.has(conflict)
        ) {
          found.set(conflict, { name: conflict, reason: 'Конфликт подтвержден через DB/overlay.' });
        }
      }
    }

    for (const conflict of CONFLICTING_ACTIVES) {
      if (acidPressurePresent && name.includes(conflict.name) && !found.has(conflict.name)) {
        found.set(conflict.name, { name: conflict.name, reason: conflict.reason });
      }
    }
  }

  const foundItems = Array.from(found.values());
  const score = Math.max(0, 100 - foundItems.length * 25);

  const summary =
    foundItems.length === 0
      ? acidPressurePresent
        ? 'Для текущего кислотного слоя явных конфликтующих активов не видно'
        : 'Явных конфликтующих активов не видно'
      : `${foundItems.length} конфликт(ов): ${foundItems
          .slice(0, 2)
          .map((f) => f.name)
          .join(', ')}`;

  return { found: foundItems, score, summary };
}

function checkPhotosensitizers(ingredients: Ingredient[]): {
  hasPhotosensitizers: boolean;
  found: string[];
} {
  const found: string[] = [];

  for (const ing of ingredients) {
    const name = ing.name.toLowerCase();
    for (const ps of PHOTOSENSITIZERS) {
      if (name.includes(ps) && !found.includes(ps)) {
        found.push(ps);
      }
    }
  }

  return { hasPhotosensitizers: found.length > 0, found };
}

function estimateConcentration(
  ingredients: Ingredient[],
  acidAnalysis: ReturnType<typeof analyzeAcids>,
): 'low' | 'medium' | 'high' | 'very_high' {
  return acidAnalysis.totalAcidConc;
}

// ═══════════════════════════════════════════════════════════════
//  ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ SCORING
// ═══════════════════════════════════════════════════════════════

function calculateStrengthScore(
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
): number {
  if (exfoliantType.isPhysical) return 70; // Механика всегда moderate
  if (exfoliantType.isEnzyme) return 60; // Энзимы gentle

  // Для кислот — зависит от концентрации
  const scores = { low: 40, medium: 70, high: 90, very_high: 100 };
  return scores[acidAnalysis.totalAcidConc] || 50;
}

function getStrengthDescription(
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
): string {
  const parts: string[] = [];

  if (acidAnalysis.found.length > 0) {
    parts.push(`${acidAnalysis.found.length} кислот`);
    if (acidAnalysis.strongestAcid) {
      parts.push(`(сильнейшая: ${acidAnalysis.strongestAcid.name})`);
    }
  }

  if (exfoliantType.isPhysical) {
    parts.push('механическая эксфолиация');
  }

  if (exfoliantType.isEnzyme) {
    parts.push('энзимная эксфолиация');
  }

  return parts.join(' + ') || 'Тип эксфолианта не определен';
}

function calculateSafetyScore(
  soothing: ReturnType<typeof analyzeSoothingAgents>,
  hydration: ReturnType<typeof analyzeHydration>,
  conflicts: ReturnType<typeof analyzeConflicts>,
  ingredients: Ingredient[],
): number {
  let score = 50; // база
  score += soothing.score * 0.3;
  score += hydration.score * 0.2;
  score -= conflicts.found.length * 15;

  // Штрафы за сушащие компоненты (alcohol, fragrance)
  const hasAlcohol = ingredients.some(
    (i) =>
      i.name.toLowerCase().includes('alcohol denat') || i.name.toLowerCase().includes('sd alcohol'),
  );
  const hasFragrance = ingredients.some((i) =>
    ['fragrance', 'parfum'].some((f) => i.name.toLowerCase().includes(f)),
  );

  if (hasAlcohol) score -= 20;
  if (hasFragrance) score -= 10;

  return Math.max(0, Math.min(100, Math.round(score)));
}

function getSafetySummary(
  soothing: ReturnType<typeof analyzeSoothingAgents>,
  hydration: ReturnType<typeof analyzeHydration>,
  conflicts: ReturnType<typeof analyzeConflicts>,
): string {
  const parts: string[] = [];

  if (soothing.found.length > 0) {
    parts.push(`${soothing.found.length} успокаивающих агента`);
  }

  if (hydration.hasHumectants) {
    parts.push(`увлажнение (${hydration.humectantsFound.slice(0, 2).join(', ')})`);
  }

  if (hydration.hasOcclusives) {
    parts.push(`защита барьера (${hydration.occlusivesFound.slice(0, 2).join(', ')})`);
  }

  if (conflicts.found.length > 0) {
    parts.push(`${conflicts.found.length} конфликтов`);
  }

  return parts.join(' | ') || 'Стандартный профиль безопасности';
}

function soothingAgentsText(count: number): string {
  if (count === 0) return 'Нет';
  if (count === 1) return '1';
  if (count < 5) return `${count}`;
  return 'Отличный набор:';
}

function calculateMaxFrequency(
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  profile: UserProfile,
  phAnalysis?: ReturnType<typeof analyzePH>,
): string {
  const base =
    acidAnalysis.totalAcidConc === 'very_high'
      ? '1-2x неделю'
      : acidAnalysis.totalAcidConc === 'high'
        ? '2-3x неделю'
        : acidAnalysis.totalAcidConc === 'medium'
          ? '3-4x неделю'
          : 'ежедневно';

  if (phAnalysis?.irritationRisk) {
    return profile.skinType === 'sensitive' ? '1x в 7-10 дней' : '1-2x неделю с короткого контакта';
  }

  if (phAnalysis?.effectivenessRisk && acidAnalysis.totalAcidConc !== 'low') {
    return profile.skinType === 'sensitive'
      ? '2-3x неделю как мягкий эксфолиант'
      : '3-4x неделю как мягкий эксфолиант';
  }

  // Корректировка по типу кожи
  if (profile.skinType === 'sensitive') {
    if (acidAnalysis.totalAcidConc === 'high' || acidAnalysis.totalAcidConc === 'very_high') {
      return '1x неделю';
    }
  }

  return base;
}

// ═══════════════════════════════════════════════════════════════
//  RED FLAGS
// ═══════════════════════════════════════════════════════════════

function collectExfoliantRedFlags(
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  phAnalysis: ReturnType<typeof analyzePH>,
  soothingAnalysis: ReturnType<typeof analyzeSoothingAgents>,
  conflicts: ReturnType<typeof analyzeConflicts>,
  photosensCheck: ReturnType<typeof checkPhotosensitizers>,
  ingredients: Ingredient[],
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Нет эксфолианта вообще
  if (!exfoliantType.isChemical && !exfoliantType.isPhysical && !exfoliantType.isEnzyme) {
    flags.push({
      id: 'no_exfoliant',
      severity: 'critical',
      message: 'Не обнаружены эксфолиирующие компоненты',
      recommendation: 'Это не эксфолиант. Для эффекта добавьте AHA/BHA/PHA или энзимы.',
    });
    return flags;
  }

  // pH слишком высокий
  if (phAnalysis.effectivenessRisk && phAnalysis.estimatedPh) {
    flags.push({
      id: 'high_ph',
      severity: 'warning',
      message: `pH ${phAnalysis.estimatedPh} выше рабочего диапазона для выраженной эксфолиации`,
      recommendation:
        phAnalysis.alkalineAdjusters.length > 0
          ? `Формула выглядит пере-нейтрализованной (${formatIngredientList(phAnalysis.alkalineAdjusters)}). Ожидайте более мягкий эффект и не переоценивайте силу кислот.`
          : 'Кислоты при таком pH могут работать мягче ожидаемого. Считайте средство мягким эксфолиантом, а не агрессивным пилингом.',
    });
  }

  // pH слишком низкий
  if (phAnalysis.irritationRisk && phAnalysis.estimatedPh) {
    flags.push({
      id: 'low_ph',
      severity: 'warning',
      message: `pH ${phAnalysis.estimatedPh} очень низкий`,
      recommendation:
        profile.skinType === 'sensitive'
          ? 'Риск раздражения высокий. Начните с короткого контакта 3-5 минут и редкого введения.'
          : 'Риск раздражения повышен. Начните с короткого контакта 5-10 минут и оценивайте переносимость.',
    });
  }

  // Много кислот без успокаивающих
  if (acidAnalysis.found.length >= 3) {
    if (soothingAnalysis.score < 60) {
      flags.push({
        id: 'many_acids_no_soothing',
        severity: 'warning',
        message: `${acidAnalysis.found.length} кислот при ограниченной системе успокоения`,
        recommendation:
          'Компенсируйте формулу отдельным soothing/barrier уходом и не комбинируйте с другими агрессивными активами в один вечер.',
      });
    }
  }

  // Конфликты
  if (conflicts.found.length > 0) {
    const critical = conflicts.found.filter(
      (c) => c.name.includes('tretinoin') || c.name.includes('benzoyl'),
    );

    if (critical.length > 0) {
      flags.push({
        id: 'critical_conflict',
        severity: 'critical',
        message: `Критический конфликт: ${critical[0].name}`,
        recommendation: 'НЕ используйте вместе. Чередуйте: кислоты вечером, ретиноиды через день.',
      });
    }
  }

  // Фотосенсибилизаторы
  if (photosensCheck.hasPhotosensitizers && exfoliantType.isChemical) {
    flags.push({
      id: 'photosensitizer',
      severity: 'warning',
      message: `Фотосенсибилизаторы: ${photosensCheck.found.slice(0, 2).join(', ')}`,
      recommendation: 'Только вечернее использование + SPF 50+ обязательно!',
    });
  }

  // Беременность: единая проверка (ретиноиды, гидрохинон, салициловая кислота,
  // бензоилпероксид + DB-фолбэк). Прежний ad-hoc флаг bha_pregnancy удалён — он
  // дублировал caution-флаг общей проверки для салициловой кислоты (оба содержат
  // «беремен»), а роутер не может схлопнуть два pregnancy-флага одного анализатора.
  // Нюанс «leave-on >2%» теперь покрывает highDoseService (порог салициловой 2.5%).
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

// ═══════════════════════════════════════════════════════════════
//  ВЕРДИКТ
// ═══════════════════════════════════════════════════════════════

function generateExfoliantVerdict(
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  phAnalysis: ReturnType<typeof analyzePH>,
  soothingAnalysis: ReturnType<typeof analyzeSoothingAgents>,
  hydrationAnalysis: ReturnType<typeof analyzeHydration>,
  conflicts: ReturnType<typeof analyzeConflicts>,
): DetailedProductAnalysis['verdict'] {
  let category: string;
  let oneLiner: string;

  // Определяем категорию
  if (exfoliantType.isPhysical) {
    category = 'Механический эксфолиант';
    oneLiner = 'Физическое отшелушивание без evidence-подтвержденного кислотного ядра';
  } else if (exfoliantType.isEnzyme) {
    category = 'Энзимный эксфолиант';
    oneLiner =
      soothingAnalysis.score >= 70
        ? 'Мягкий энзимный эксфолиант с хорошей опорой по переносимости'
        : 'Мягкий энзимный эксфолиант, но система поддержки выглядит базовой';
  } else if (exfoliantType.primary === 'PHA') {
    category = 'PHA эксфолиант';
    oneLiner =
      soothingAnalysis.score >= 65
        ? 'Мягкое обновление для чувствительной кожи с хорошим буфером'
        : 'PHA-обновление выглядит мягким, но защита от раздражения умеренная';
  } else if (exfoliantType.primary === 'BHA') {
    category = 'BHA эксфолиант';
    oneLiner =
      acidAnalysis.totalAcidConc === 'high' || acidAnalysis.totalAcidConc === 'very_high'
        ? 'BHA-средство с выраженным pore-care сигналом'
        : 'BHA-средство для пор и воспалений, но интенсивность выглядит умеренной';
  } else if (exfoliantType.primary === 'AHA') {
    const strength = acidAnalysis.strongestAcid?.strength;
    category =
      strength === 'strong'
        ? 'AHA эксфолиант (сильный)'
        : strength === 'gentle'
          ? 'AHA эксфолиант (мягкий)'
          : 'AHA эксфолиант';
    oneLiner =
      acidAnalysis.totalAcidConc === 'high' || acidAnalysis.totalAcidConc === 'very_high'
        ? 'AHA-обновление выглядит активным и заметным по силе'
        : 'AHA-обновление выглядит рабочим, но без признаков высокой интенсивности';
  } else {
    category = 'Комбинированный эксфолиант';
    oneLiner =
      conflicts.found.length > 0
        ? 'Смешанный эксфолиант с активной, но не идеально собранной архитектурой'
        : 'Смешанный эксфолиант с многослойным обновляющим профилем';
  }

  const parts = createFaceVerdictList()
    .addWhen(
      acidAnalysis.found.length > 0,
      `Содержит ${acidAnalysis.found.length} кислот(ы), а общий кислотный слой выглядит как ${acidAnalysis.totalAcidConc.replace('_', ' ')} по интенсивности.`,
    )
    .addWhen(
      phAnalysis.isOptimal,
      'pH выглядит близким к рабочему диапазону для эффективности кислот.',
    )
    .addWhen(
      !phAnalysis.isOptimal && !!phAnalysis.estimatedPh,
      `pH ${phAnalysis.estimatedPh} — ${phAnalysis.estimatedPh && phAnalysis.estimatedPh > 4.0 ? 'эффективность может быть снижена' : 'риск раздражения'}.`,
    )
    .addWhen(
      !phAnalysis.isOptimal && !phAnalysis.estimatedPh && phAnalysis.inferredFromFormula,
      'По формуле pH остается оценен с низкой уверенностью, поэтому часть прогноза по силе эксфолиации остается осторожной.',
    )
    .addWhen(
      soothingAnalysis.found.length > 0,
      `${soothingAnalysis.found.length} успокаивающих компонента поддерживают переносимость.`,
    )
    .addWhen(
      soothingAnalysis.found.length === 0,
      'Выраженной успокаивающей опоры почти не видно, поэтому формула может ощущаться жестче.',
    )
    .addWhen(
      hydrationAnalysis.hasHumectants || hydrationAnalysis.hasOcclusives,
      `Компенсация по увлажнению и барьеру выглядит ${hydrationAnalysis.score >= 65 ? 'осмысленной' : 'базовой'}.`,
    )
    .addWhen(
      conflicts.found.length > 0,
      `${conflicts.found.length} конфликт(а) ограничивают безопасную совместимость с другими активами.`,
    );
  const bestFor = createFaceVerdictList(
    exfoliantType.primary === 'BHA'
      ? 'Жирная кожа, черные точки, акне'
      : exfoliantType.primary === 'AHA'
        ? 'Сухая/нормальная кожа, тусклость'
        : exfoliantType.primary === 'PHA'
          ? 'Чувствительная кожа, розацеа'
          : 'Все типы кожи',
    'Неровная текстура',
    'Тусклый цвет лица',
  );
  const avoidIf = createFaceVerdictList('Открытые раны, экзема', 'Активное солнечное ожог')
    .addWhen(exfoliantType.primary === 'BHA', 'Аллергия на аспирин')
    .addWhen(
      !!phAnalysis.estimatedPh && phAnalysis.estimatedPh < 3.2,
      'Очень чувствительная кожа (низкий pH)',
    );

  return buildFaceVerdict({
    scenario: { category, oneLiner },
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Эксфолиант для обновления кожи.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
  });
}

// ═══════════════════════════════════════════════════════════════
//  РЕКОМЕНДАЦИИ
// ═══════════════════════════════════════════════════════════════

function generateExfoliantRecommendations(
  exfoliantType: ReturnType<typeof classifyExfoliantType>,
  acidAnalysis: ReturnType<typeof analyzeAcids>,
  phAnalysis: ReturnType<typeof analyzePH>,
  soothingAnalysis: ReturnType<typeof analyzeSoothingAgents>,
  hydrationAnalysis: ReturnType<typeof analyzeHydration>,
  conflicts: ReturnType<typeof analyzeConflicts>,
  profile: UserProfile,
): string[] {
  const recs: string[] = [];

  // Базовые рекомендации
  recs.push('Используйте преимущественно на ночь — кислоты повышают фоточувствительность');
  recs.push('Обязательно SPF 30+ на следующее утро');

  // Частота
  const frequency = calculateMaxFrequency(acidAnalysis, profile, phAnalysis);
  recs.push(`Частота: ${frequency}`);

  // Время контакта
  if (phAnalysis.useMode === 'short_contact') {
    recs.push('Стартуйте с короткого контакта 5-10 минут, затем оценивайте жжение и сухость');
  } else if (phAnalysis.useMode === 'gentle_leave_on') {
    recs.push(
      'Не ждите агрессивной силы: средство логичнее использовать как мягкий leave-on эксфолиант',
    );
  } else if (acidAnalysis.totalAcidConc === 'high' || acidAnalysis.totalAcidConc === 'very_high') {
    recs.push(
      'Начните с 10-15 минут или через вечер, прежде чем переходить к более частому использованию',
    );
  } else if (!exfoliantType.isPhysical) {
    recs.push(
      'Если формат средства позволяет, можно оставлять на ночь; при чувствительности ограничьте контакт до 15-20 минут',
    );
  }

  // Увлажнение
  recs.push(
    soothingAnalysis.score < 60 || hydrationAnalysis.score < 55
      ? 'После эксфолианта обязательно закройте уход успокаивающим кремом или barrier-средством'
      : 'После эксфолианта завершайте уход увлажняющим или barrier-кремом',
  );

  // Конфликты
  if (conflicts.found.length > 0) {
    const criticalConflicts = conflicts.found.filter(
      (c) => c.name.includes('retinol') || c.name.includes('tretinoin'),
    );
    if (criticalConflicts.length > 0) {
      recs.push(
        `Не используйте с ${criticalConflicts.map((c) => c.name).join(', ')} — чередуйте вечерами`,
      );
    }
  }

  // Для чувствительной кожи
  if (profile.skinType === 'sensitive') {
    recs.push(
      phAnalysis.irritationRisk
        ? 'Для чувствительной кожи не смешивайте с другими активами в этот вечер и вводите средство максимально постепенно'
        : 'Для чувствительной кожи начинайте с редкого применения и не сочетайте в один вечер с ретиноидами и сильными кислотами',
    );
  }

  if (phAnalysis.effectivenessRisk) {
    recs.push(
      'Если нужен выраженный пилинг-эффект, ориентируйтесь на более кислую формулу или подтвержденный pH бренда',
    );
  }

  return recs;
}

// Экспорты для использования в других анализаторах
export { AHA_ACIDS, BHA_ACIDS, PHA_ACIDS, ENZYMES, CONFLICTING_ACTIVES, SOOTHING_AGENTS };

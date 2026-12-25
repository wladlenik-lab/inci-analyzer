/**
 * Product Type Profile Architecture
 *
 * Эта система заменяет универсальный overallScore на специфичные
 * профили анализа для каждого типа продукта.
 */

import {
  ComedogenicAnalysis,
  SkinTypeFitAnalysis,
  EndocrineAnalysis,
  FungalAcneAnalysis,
  ScoreTrace,
} from '../types';

// ═══════════════════════════════════════════════════════════════
//  БАЗОВЫЕ ИНТЕРФЕЙСЫ
// ═══════════════════════════════════════════════════════════════

export interface RedFlag {
  id: string;
  type?: 'warning' | 'info' | 'positive';
  severity: 'critical' | 'warning' | 'info' | 'low' | 'medium' | 'high';
  title?: string;
  description?: string;
  message?: string;
  recommendation?: string;
  ingredient?: string;
}

export interface ProductVerdict {
  category: string;
  oneLiner: string;
  detailedExplanation: string;
  bestFor: string[];
  avoidIf: string[];
}

export interface ProductDimension {
  id: string;
  name: string;
  score: number; // 0-100
  maxScore: number;
  description: string;
  impact: 'positive' | 'negative' | 'neutral' | 'warning';
  weight?: number; // adaptive weight applied for goal-driven scoring (0-1)
}

// ═══════════════════════════════════════════════════════════════
//  СПЕЦИФИЧНЫЕ ПРОФИЛИ ДЛЯ КАЖДОГО ТИПА ПРОДУКТА
// ═══════════════════════════════════════════════════════════════

/** Serum: специфичные метрики для сыворотки */
export interface SerumProfile {
  activesConcentration: {
    score: number;
    activesFound: string[];
    activesBelowThreshold: string[];
    summary: string;
  };
  activesCompatibility: {
    score: number;
    conflicts: string[];
    synergies: string[];
    summary: string;
  };
  penetrationSupport: {
    score: number;
    hasPenetrationEnhancers: boolean;
    enhancersFound: string[];
    summary: string;
  };
  formulaStability: {
    score: number;
    unstableActives: string[];
    stabilizersFound: string[];
    summary: string;
  };
}

/** Retinol: специфичные метрики для ретиноловых средств */
export interface RetinolProfile {
  retinolConcentration: {
    estimatedLevel: 'low' | 'medium' | 'high' | 'very_high' | 'none';
    hasEncapsulation: boolean;
    score: number;
  };
  stabilization: {
    score: number;
    stabilizersFound: string[];
    antioxidantsFound: string[];
    summary: string;
  };
  irritantLevel: {
    score: number; // чем выше, тем хуже
    irritantsFound: string[];
    fragranceFree: boolean;
    alcoholFree: boolean;
  };
  pHCompatibility: {
    optimal: boolean;
    estimatedPH?: number;
    bufferIngredients: string[];
  };
}

/** Exfoliant: специфичные метрики для эксфолиантов */
export interface ExfoliantProfile {
  exfoliationType: {
    type: 'aha' | 'bha' | 'pha' | 'enzyme' | 'physical' | 'mixed';
    acidsFound: string[];
    enzymesFound: string[];
    physicalParticles: boolean;
  };
  acidProfile: {
    acidsFound: { name: string; type: string; strength: string; position: number }[];
    totalConcentration: 'low' | 'medium' | 'high' | 'very_high';
    estimatedPh: number | null;
    summary: string;
    phScore: number;
    isOptimalPh: boolean;
    bufferingDirection: 'acidic' | 'balanced' | 'alkaline' | 'unknown';
    ahaPercentage: number;
    bhaPercentage: number;
    phaPercentage: number;
  };
  soothingBalance: {
    score: number;
    soothingAgentsFound: string[];
    hasAntiInflammatory: boolean;
  };
  usageRecommendations: {
    maxFrequency: string;
    bestTime: string;
    requiresSunscreen: boolean;
    waitTime: string;
  };
}

/** SPF: специфичные метрики для солнцезащиты */
export interface SPFProfile {
  uvCoverage: {
    hasUVB: boolean;
    hasUVA: boolean;
    broadSpectrum: boolean;
    uvaScore: number;
  };
  filterTypes: {
    chemical: number;
    physical: number;
    hybrid: boolean;
  };
  photostability: {
    score: number;
    hasUnstableAvobenzone: boolean;
    stabilizersFound: string[];
  };
  safetyRating: {
    reefSafe: boolean;
    pregnancySafe: boolean;
    sensitiveSkinSafe: boolean;
  };
}

/** Eye Cream: специфичные метрики для крема для глаз */
export interface EyeCreamProfile {
  ocularSafety: {
    fragranceFree: boolean;
    essentialOilFree: boolean;
    harshActivesFree: boolean;
    score: number;
  };
  activeGentleness: {
    retinolEncapsulated: boolean;
    acidFree: boolean;
    gentleActivesFound: string[];
    score: number;
  };
  targetConcerns: {
    darkCircles: string[];
    puffiness: string[];
    fineLines: string[];
    coverage: number; // % целевых проблем покрыто
  };
}

/** Cleanser: специфичные метрики для очищающих средств */
export interface CleanserProfile {
  cleansingType: {
    primaryMechanism: 'surfactant' | 'micellar' | 'oil' | 'enzyme' | 'soap' | 'unknown';
    isMicellar: boolean;
    isOilBased: boolean;
    isEnzyme: boolean;
    isSoap: boolean;
  };
  surfactantProfile: {
    harshAnionicCount: number;
    mildAnionicCount: number;
    amphotericCount: number;
    gentlenessScore: number;
    primarySurfactant: string | null;
  };
  pHProfile: {
    estimatedPH: number | null;
    isOptimal: boolean;
    isTooHigh: boolean;
    isTooLow: boolean;
    hasBuffer: boolean;
  };
  residueFeel: {
    squeakyCleanRisk: boolean;
    filmFormingIngredients: string[];
    strippedRisk: boolean;
  };
}

/** Face Oil: специфичные метрики для масел */
export interface FaceOilProfile {
  fattyAcidProfile: {
    oleicAcidDominant: boolean; // potentially disruptive for barrier
    linoleicAcidRich: boolean; // good for acne-prone
    balanced: boolean;
    score: number;
  };
  comedogenicity: {
    overallScore: number; // 0-5 calculated average
    highComedogenicOils: string[];
    nonComedogenicOils: string[];
  };
  absorptionRate: {
    dryOils: string[]; // быстро впитываются
    heavyOils: string[]; // остаются на поверхности
    score: number;
  };
  oxidationStability: {
    stableOils: string[];
    unstableOils: string[];
    antioxidantsPresent: string[];
    score: number;
  };
}

/** Spot Treatment: специфичные метрики для точечных средств */
export interface SpotTreatmentProfile {
  activeStrength: {
    primaryActive: string;
    concentrationEstimate: 'low' | 'medium' | 'high';
    score: number;
  };
  dryingRisk: {
    dryingIngredients: string[];
    alcoholContent: boolean;
    score: number; // чем ниже, тем лучше
  };
  antiInflammatorySupport: {
    ingredientsFound: string[];
    score: number;
  };
  scarPrevention: {
    ingredientsFound: string[];
    hasPIHPrevention: boolean;
    score: number;
  };
}

/** Toner: специфичные метрики для тонера */
export interface TonerProfile {
  tonerType: {
    primaryFunction:
      | 'hydrating'
      | 'exfoliating'
      | 'astringent'
      | 'soothing'
      | 'ph_balancing'
      | 'unknown';
    isHydrating: boolean;
    isExfoliating: boolean;
    isAstringent: boolean;
    isSoothing: boolean;
  };
  formulationQuality: {
    hydrationScore: number;
    hasHumectants: boolean;
    hasFilmFormers: boolean;
    potentialStickiness: boolean;
  };
}

/** Mask: специфичные метрики для масок */
export interface MaskProfile {
  intensityLevel: {
    type: 'sleeping' | 'wash_off_rinse' | 'wash_off_clay' | 'sheet';
    score: number;
  };
  occlusionEfficacy: {
    occlusiveIngredients: string[];
    score: number;
  };
  activeDelivery: {
    highConcentrationActives: string[];
    penetrationTime: number; // estimated minutes
    score: number;
  };
}

/** Cream: специфичные метрики для крема */
export interface CreamProfile {
  barrierSupport: {
    ceramidesFound: boolean;
    cholesterolFound: boolean;
    fattyAcidsFound: string[];
    nmfsFound: string[];
    score: number;
  };
  occlusionLevel: {
    level: 'light' | 'medium' | 'heavy';
    occlusiveIngredients: string[];
    suitableFor: 'oily' | 'combination' | 'dry' | 'very_dry';
    score: number;
  };
  textureMatch: {
    gelBased: boolean;
    creamBased: boolean;
    balmBased: boolean;
    suitableForSkinType: string;
  };
  dayNightSuitability: {
    hasSPF: boolean;
    photosensitizingIngredients: string[];
    recommendedTime: 'am' | 'pm' | 'both';
  };
}

/** Essence/Ampoule: лёгкие активные формы */
export interface LightweightActiveProfile {
  fermentationQuality: {
    fermentedIngredients: string[];
    score: number;
  };
  layeringCompatibility: {
    texture: 'watery' | 'viscous' | 'milky';
    layersWell: boolean;
    score: number;
  };
  penetrationEnhancement: {
    enhancesAbsorptionOf: string[];
    score: number;
  };
}

// ═══════════════════════════════════════════════════════════════
//  ВОЛОСЯНЫЕ ПРОФИЛИ (подготовка к Фазе 4-5)
// ═══════════════════════════════════════════════════════════════

/**
 * Совместимость формулы с типами волос (-1..+1). Свойство состава: одинаково для
 * любого профиля, поэтому profile-derived «ваш завиток» здесь больше не живёт.
 */
export interface HairTypeFit {
  straight: number;
  wavy: number;
  curly: number;
  coily: number;
  damaged?: number;
}

export interface ProteinMoistureAnalysis {
  ratio: number;
  category: 'protein_heavy' | 'balanced' | 'moisture_heavy';
  risk: 'low' | 'medium' | 'high';
  proteinIngredients: string[];
  moistureIngredients: string[];
}

export interface HumectantAnalysis {
  totalHumectantPct: number;
  dewPointFit: boolean;
  currentDewPoint?: number;
  riskOfFrizz: 'low' | 'medium' | 'high' | 'very_high';
  humectantsFound: string[];
  weatherContext?: {
    tempF: number;
    humidity: number;
    dewPoint: number;
    category: 'very_dry' | 'optimal' | 'high_humidity' | 'very_humid';
    warnings: string[];
    recommendations: string[];
  };
}

export interface BuildupAnalysis {
  filmFormers: string[];
  waterSoluble: boolean;
  needClarifying: boolean;
  buildupRisk: 'none' | 'light' | 'moderate' | 'heavy';
}

export interface ScalpCompatibility {
  /**
   * На что ориентирована формула (вывод из состава), а не тип из профиля:
   * 'unknown' — целевой скальп-сценарий в формуле не читается.
   */
  type: 'dry' | 'oily' | 'sensitive' | 'dandruff' | 'normal' | 'unknown';
  phBalance: boolean;
  fungalSafe: boolean;
  irritantsFound: string[];
  soothingIngredients?: string[];
  score: number;
}

/** Hair Mask: профессиональный анализ маски для волос */
export interface HairMaskProfile {
  hairTypeFit: HairTypeFit;
  proteinMoisture: ProteinMoistureAnalysis;
  humectantAnalysis: HumectantAnalysis;
  buildup: BuildupAnalysis;
  scalpCompatibility: ScalpCompatibility;
  deepConditioningScore: number;
  recommendedProcessingTime: string;
  richness: 'light' | 'medium' | 'rich';
  penetration: {
    hasPenetratingOils: boolean;
    penetratingOils: string[];
    hasCeramides: boolean;
    ceramides: string[];
  };
  repairLevel: 'low' | 'medium' | 'high';
}

/** Shampoo: профессиональный анализ шампуня */
export interface ShampooProfile {
  surfactantMildness: {
    sulfates: string[];
    mildSurfactants: string[];
    score: number;
  };
  scalpCompatibility: ScalpCompatibility;
  clarifyingPower: {
    isClarifying: boolean;
    removesBuildup: boolean;
    tooStripping: boolean;
    score: number;
  };
  curlFriendly: {
    sulfateFree: boolean;
    siliconeFree: boolean;
    approvedFor: ('straight' | 'wavy' | 'curly' | 'coily')[];
    score: number;
  };
}

/** Conditioner/Leave-in: профессиональный анализ кондиционера */
export interface ConditionerProfile {
  detanglingPower: {
    cationicSurfactants: string[];
    silicones: string[];
    score: number;
  };
  hairTypeFit: HairTypeFit;
  proteinMoisture: ProteinMoistureAnalysis;
  humectantAnalysis: HumectantAnalysis;
  buildup: BuildupAnalysis;
  heatProtection: {
    hasHeatProtection: boolean;
    protectorsFound: string[];
    score: number;
  };
}

/** Hair Oil/Serum: профессиональный анализ масел и сывороток */
export interface HairTreatmentProfile {
  penetrationLevel: {
    penetratesHair: boolean;
    sealsOnly: boolean;
    penetratingOils: string[];
    sealingOils: string[];
    oilsFound?: string[];
    siliconesFound?: string[];
  };
  hairTypeFit?: HairTypeFit;
  oilWeight?: ReturnType<typeof import('../services/analyzers/HairOilAnalyzer').analyzeOilWeight>;
  proteinMoisture: ProteinMoistureAnalysis;
  scalpBenefits: {
    stimulatesGrowth: boolean;
    growthIngredients: string[];
    dhtBlockers: string[];
    hasDhtBlockers?: boolean;
    scalpHealthScore: number;
  };
  shineAndFrizz: {
    antiFrizzIngredients: string[];
    shineBoosters: string[];
    score: number;
    shineScore?: number;
    frizzControlScore?: number;
  };
  heatProtection: {
    hasHeatProtection: boolean;
    protectants: string[];
    score: number;
  };
  antioxidantProtection?: {
    antioxidants: string[];
    uvProtectionScore: number;
  };
}

/** Hair SPF: профессиональный анализ солнцезащиты для волос */
export interface HairSPFProfile {
  uvProtection: {
    chemicalFilters: string[];
    physicalBlockers: string[];
    hasBroadSpectrum: boolean;
    totalFilters: number;
  };
  colorProtection: {
    antiFadeAgents: string[];
    colorProtectants: string[];
    score: number;
  };
  moistureRetention: {
    moistureAgents: string[];
    score: number;
  };
  waterResistance: {
    isWaterResistant: boolean;
    agents: string[];
    score: number;
  };
  antioxidantBoost: {
    antioxidants: string[];
    score: number;
  };
  heatProtection: {
    hasHeatProtection: boolean;
    protectants: string[];
    score: number;
  };
}

/** Styling: анализ стайлинговых средств */
export interface StylingProfile {
  holdLevel: 'light' | 'medium' | 'strong' | 'extreme';
  finish: 'matte' | 'shiny' | 'natural';
  polymers: string[];
  isWaterSoluble: boolean;
  dryingAlcohols: string[];
  humidityResistance: number;
}

/** Scalp Care: анализ средств для ухода за кожей головы */
export interface ScalpCareProfile {
  scalpCompatibility: ScalpCompatibility;
  proteinMoisture: ProteinMoistureAnalysis;
  humectantAnalysis: HumectantAnalysis;
  buildup: BuildupAnalysis;
  deepConditioningScore: number;
}

// ═══════════════════════════════════════════════════════════════
//  ОБЩИЙ ИНТЕРФЕЙС РЕЗУЛЬТАТА АНАЛИЗА
// ═══════════════════════════════════════════════════════════════

export interface DetailedProductAnalysis {
  // Базовая информация
  productType: string;
  overallScore: number;
  /**
   * v2 (17.08.2026): категорийный safety-потолок. После унификации overallScore
   * типонезависимым скорером safety-капы анализаторов (SPF/retinol/exfoliant и др.)
   * применяются роутером поверх универсального балла через это поле.
   */
  safetyCap?: number;

  /**
   * След расчёта итогового балла: слагаемые универсального скорера и шаги,
   * применённые к нему (потолки, wash-off, беременность). Роутер заполняет его,
   * чтобы UI мог показать разбор, который складывается ровно в показанное число.
   */
  scoreTrace?: ScoreTrace;

  // Новая система: разбивка по категориям
  dimensions: ProductDimension[];

  // Red flags специфичные для типа
  redFlags: RedFlag[];

  // Специфичный профиль (в зависимости от типа)
  typeSpecificProfile?:
    | SerumProfile
    | RetinolProfile
    | ExfoliantProfile
    | SPFProfile
    | EyeCreamProfile
    | CleanserProfile
    | FaceOilProfile
    | SpotTreatmentProfile
    | TonerProfile
    | MaskProfile
    | CreamProfile
    | LightweightActiveProfile
    | HairMaskProfile
    | ShampooProfile
    | ConditionerProfile
    | HairTreatmentProfile
    | HairSPFProfile
    | StylingProfile
    | ScalpCareProfile;

  // Вердикт для пользователя
  verdict: {
    category: string;
    oneLiner: string;
    detailedExplanation: string;
    bestFor: string[];
    avoidIf: string[];
  };

  // Новые поля Phase 4
  concentrationAnalysis?: import('../types').ConcentrationAnalysis;
  phConflicts?: ReturnType<typeof import('../services/phService').checkPHConflicts>;
  archetype?: import('../services/productArchetypeService').ProductArchetype;

  // Универсальные анализы
  comedogenicAnalysis?: ComedogenicAnalysis;
  skinTypeFit?: SkinTypeFitAnalysis;
  endocrine?: EndocrineAnalysis;
  fungalAcne?: FungalAcneAnalysis;
  categoryFit?: import('../services/scoring/categoryFit').CategoryFitResult;

  // Рекомендации
  nextSteps: string[];
  alternativeRecommendations?: string[];
}

// ═══════════════════════════════════════════════════════════════
//  ТИПЫ ДЛЯ ОТЧЁТОВ
// ═══════════════════════════════════════════════════════════════

export interface AnalysisReport {
  summary: string;
  keyFindings: string[];
  warnings: string[];
  recommendations: string[];
  ingredientHighlights: {
    beneficial: string[];
    concerning: string[];
    neutral: string[];
  };
}

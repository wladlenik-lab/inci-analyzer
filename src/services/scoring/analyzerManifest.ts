export type AnalyzerFamily = 'face' | 'hair' | 'legacy';
export type AnalyzerStrategy =
  | 'fixed_weighted_average'
  | 'adaptive_weighted_average'
  | 'weighted_average_with_bonus'
  | 'weighted_average_with_caps';
export type CalibrationPriority = 'critical' | 'high' | 'medium';

export interface AnalyzerScoringMode {
  modeId: string;
  weights: Record<string, number>;
  baselineBonus?: number;
  notes?: string[];
}

export interface AnalyzerManifestEntry {
  analyzerId: string;
  productTypes: string[];
  family: AnalyzerFamily;
  strategy: AnalyzerStrategy;
  filePath: string;
  /** Ровно те scale.id, которые анализатор отдаёт пользователю (порядок не важен). */
  dimensions: string[];
  /**
   * Ключ из modes[].weights → id видимой шкалы, которую это измерение объясняет.
   * Ключ отсутствует = тождество (имя веса и есть id шкалы). Отображение нужно,
   * потому что имена скоринга и подписи полосок в UI разошлись исторически:
   * `protein` показывает шкала `hair_strength`, `scarPrevention` — `pih_prevention`.
   * Массив — одно измерение, разнесённое по нескольким полоскам (eye_cream).
   */
  scaleIds?: Record<string, string | string[]>;
  modes: AnalyzerScoringMode[];
  scoreModifiers?: string[];
  calibrationPriority: CalibrationPriority;
  riskNotes: string[];
}

export const EXPECTED_SPECIALIZED_ANALYZERS = [
  'serum',
  'retinol',
  'exfoliant',
  'spf',
  'cleanser',
  'eye_cream',
  'toner',
  'face_oil',
  'spot_treatment',
  'mask',
  'cream',
  'essence',
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'hair_spf',
  'styling',
  'scalp_scrub',
] as const;

/**
 * Какие видимые шкалы объясняют измерение с ключом `key` из modes[].weights.
 * Без записи в scaleIds действует тождество: id шкалы = имя веса.
 */
export function scaleIdsFor(entry: AnalyzerManifestEntry, key: string): string[] {
  const mapped = entry.scaleIds?.[key];
  if (mapped === undefined) return [key];
  return Array.isArray(mapped) ? mapped : [mapped];
}

export const ANALYZER_SCORING_MANIFEST: AnalyzerManifestEntry[] = [
  {
    analyzerId: 'serum',
    productTypes: ['serum'],
    family: 'face',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/SerumAnalyzer.ts',
    dimensions: ['actives_concentration', 'actives_compatibility', 'penetration', 'stability'],
    scaleIds: { concentration: 'actives_concentration', compatibility: 'actives_compatibility' },
    modes: [
      {
        modeId: 'anti_aging',
        weights: { concentration: 0.35, compatibility: 0.1, penetration: 0.3, stability: 0.25 },
        baselineBonus: 0,
      },
      {
        modeId: 'anti_acne',
        weights: { concentration: 0.35, compatibility: 0.2, penetration: 0.25, stability: 0.2 },
        baselineBonus: 0,
      },
      {
        modeId: 'brightening',
        weights: { concentration: 0.35, compatibility: 0.15, penetration: 0.25, stability: 0.25 },
        baselineBonus: 0,
      },
      {
        modeId: 'barrier_repair',
        weights: { concentration: 0.2, compatibility: 0.3, penetration: 0.15, stability: 0.35 },
        baselineBonus: 0,
      },
      {
        modeId: 'hydration',
        weights: { concentration: 0.25, compatibility: 0.25, penetration: 0.15, stability: 0.35 },
        baselineBonus: 0,
      },
      {
        modeId: 'general',
        weights: { concentration: 0.35, compatibility: 0.3, penetration: 0.2, stability: 0.15 },
        baselineBonus: 0,
      },
    ],
    calibrationPriority: 'critical',
    riskNotes: [
      'Goal-driven weights still change semantics between serum subtypes.',
      'Concentration reinforcement is now headroom-limited, but subtype comparability still needs continued calibration.',
    ],
  },
  {
    analyzerId: 'retinol',
    productTypes: ['retinol'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/RetinolAnalyzer.ts',
    dimensions: ['retinol_concentration', 'stabilization', 'gentleness', 'compatibility'],
    scaleIds: { concentration: 'retinol_concentration' },
    modes: [
      {
        modeId: 'default',
        weights: { concentration: 0.3, stabilization: 0.25, gentleness: 0.25, compatibility: 0.2 },
      },
    ],
    calibrationPriority: 'critical',
    riskNotes: [
      'Retinoid efficacy is especially sensitive to real concentration and stabilization evidence.',
    ],
  },
  {
    analyzerId: 'exfoliant',
    productTypes: ['exfoliant'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/ExfoliantAnalyzer.ts',
    dimensions: ['exfoliant_strength', 'ph_optimization', 'safety_profile', 'gentleness'],
    scaleIds: {
      strength: 'exfoliant_strength',
      ph: 'ph_optimization',
      safety: 'safety_profile',
    },
    modes: [
      { modeId: 'default', weights: { strength: 0.25, ph: 0.3, safety: 0.25, gentleness: 0.2 } },
    ],
    calibrationPriority: 'critical',
    riskNotes: ['pH carries elevated risk and can dominate real-world performance.'],
  },
  {
    analyzerId: 'spf',
    productTypes: ['spf'],
    family: 'face',
    strategy: 'weighted_average_with_caps',
    filePath: 'src/services/analyzers/SPFAnalyzer.ts',
    dimensions: ['uvb_protection', 'uva_protection', 'photostability', 'safety_profile'],
    scaleIds: { uvb: 'uvb_protection', uva: 'uva_protection', safety: 'safety_profile' },
    modes: [
      { modeId: 'default', weights: { uvb: 0.3, uva: 0.25, photostability: 0.25, safety: 0.2 } },
    ],
    scoreModifiers: [
      'Cap overall score at 65 when safety score < 50.',
      'Cap overall score at 45 when safety score < 20.',
    ],
    calibrationPriority: 'critical',
    riskNotes: [
      'SPF scoring still mixes DB facts and deprecated fallback knowledge.',
      'Coverage and safety semantics need stricter calibration than cosmetics-only products.',
    ],
  },
  {
    analyzerId: 'cleanser',
    productTypes: ['cleanser', 'face-wash'],
    family: 'face',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/CleanserAnalyzer.ts',
    dimensions: ['cleansing_efficacy', 'ph_balance', 'gentleness', 'post_cleanse_care'],
    scaleIds: {
      efficacy: 'cleansing_efficacy',
      ph: 'ph_balance',
      postCleanse: 'post_cleanse_care',
    },
    modes: [
      {
        modeId: 'gentle_cleanse',
        weights: { efficacy: 0.05, ph: 0.25, gentleness: 0.5, postCleanse: 0.2 },
        baselineBonus: 0,
      },
      {
        modeId: 'deep_cleanse',
        // v2 (safety-floor): глубокая очистка больше не вознаграждает жёсткость —
        // gentleness поднят до 0.25, efficacy ограничен 0.35.
        weights: { efficacy: 0.35, ph: 0.2, gentleness: 0.25, postCleanse: 0.2 },
        baselineBonus: 0,
      },
      {
        modeId: 'makeup_removal',
        weights: { efficacy: 0.4, ph: 0.15, gentleness: 0.15, postCleanse: 0.3 },
        baselineBonus: 0,
      },
      {
        modeId: 'acne_control',
        weights: { efficacy: 0.35, ph: 0.2, gentleness: 0.25, postCleanse: 0.2 },
        baselineBonus: 0,
      },
      {
        modeId: 'general',
        weights: { efficacy: 0.25, ph: 0.3, gentleness: 0.25, postCleanse: 0.2 },
        baselineBonus: 0,
      },
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'Goal-driven cleanser weights can reward harsh cleansing in deep-cleanse mode (mitigated 17.08.2026: gentleness floor 0.25).',
    ],
  },
  {
    analyzerId: 'eye_cream',
    productTypes: ['eye_cream'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/EyeCreamAnalyzer.ts',
    dimensions: [
      'ocular_safety',
      'active_gentleness',
      'dark_circle_treatment',
      'puffiness_reduction',
      'anti_aging',
      'hydration_support',
      'texture_suitability',
    ],
    // targetConcerns — покрытие трёх целевых проблем; в UI оно разбито на три
    // отдельные полоски, поэтому вес у каждой трети измерения.
    scaleIds: {
      ocularSafety: 'ocular_safety',
      activeGentleness: 'active_gentleness',
      targetConcerns: ['dark_circle_treatment', 'puffiness_reduction', 'anti_aging'],
      hydration: 'hydration_support',
      texture: 'texture_suitability',
    },
    modes: [
      {
        modeId: 'default',
        weights: {
          ocularSafety: 0.3,
          activeGentleness: 0.15,
          targetConcerns: 0.15,
          hydration: 0.2,
          texture: 0.2,
        },
      },
    ],
    calibrationPriority: 'high',
    riskNotes: ['Eye-area safety deserves stricter penalty logic than standard face creams.'],
  },
  {
    analyzerId: 'toner',
    productTypes: ['toner'],
    family: 'face',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/TonerAnalyzer.ts',
    dimensions: ['hydration_level', 'ph_appropriateness', 'gentleness', 'functional_benefits'],
    scaleIds: {
      hydration: 'hydration_level',
      ph: 'ph_appropriateness',
      functional: 'functional_benefits',
    },
    modes: [
      {
        modeId: 'hydrating',
        weights: { hydration: 0.55, ph: 0.15, gentleness: 0.2, functional: 0.1 },
        baselineBonus: 0,
      },
      {
        modeId: 'exfoliating',
        weights: { hydration: 0.1, ph: 0.3, gentleness: 0.2, functional: 0.4 },
        baselineBonus: 0,
      },
      {
        modeId: 'soothing',
        weights: { hydration: 0.25, ph: 0.15, gentleness: 0.5, functional: 0.1 },
        baselineBonus: 0,
      },
      {
        modeId: 'ph_balancing',
        weights: { hydration: 0.1, ph: 0.4, gentleness: 0.2, functional: 0.3 },
        baselineBonus: 0,
      },
      {
        modeId: 'astringent',
        weights: { hydration: 0.1, ph: 0.2, gentleness: 0.4, functional: 0.3 },
        baselineBonus: 0,
      },
      {
        modeId: 'unknown',
        weights: { hydration: 0.25, ph: 0.25, gentleness: 0.25, functional: 0.25 },
        baselineBonus: 0,
      },
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'The same raw score can mean different quality profiles across toner archetypes unless calibrated.',
    ],
  },
  {
    analyzerId: 'face_oil',
    productTypes: ['face_oil'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/FaceOilAnalyzer.ts',
    dimensions: ['fatty_acid_balance', 'oxidation_stability', 'comedogenicity', 'absorption_speed'],
    scaleIds: {
      fattyAcidBalance: 'fatty_acid_balance',
      oxidationStability: 'oxidation_stability',
      absorption: 'absorption_speed',
    },
    modes: [
      {
        modeId: 'default',
        weights: {
          fattyAcidBalance: 0.25,
          comedogenicity: 0.25,
          absorption: 0.25,
          oxidationStability: 0.25,
        },
      },
    ],
    calibrationPriority: 'high',
    riskNotes: ['Equal weights may over-reward elegance over acne compatibility for some users.'],
  },
  {
    analyzerId: 'spot_treatment',
    productTypes: ['spot_treatment'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/SpotTreatmentAnalyzer.ts',
    dimensions: ['active_strength', 'drying_risk', 'anti_inflammatory', 'pih_prevention'],
    scaleIds: {
      activeStrength: 'active_strength',
      dryingRisk: 'drying_risk',
      antiInflammatory: 'anti_inflammatory',
      scarPrevention: 'pih_prevention',
    },
    modes: [
      {
        modeId: 'default',
        weights: {
          activeStrength: 0.35,
          dryingRisk: 0.25,
          antiInflammatory: 0.2,
          scarPrevention: 0.2,
        },
      },
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'Strong actives can dominate score unless irritation penalties are calibrated hard enough.',
    ],
  },
  {
    analyzerId: 'mask',
    productTypes: ['mask'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/MaskAnalyzer.ts',
    dimensions: ['intensity', 'occlusion', 'treatment_time', 'gentleness'],
    scaleIds: { treatmentTime: 'treatment_time' },
    modes: [
      {
        modeId: 'default',
        weights: { intensity: 0.3, occlusion: 0.25, treatmentTime: 0.25, gentleness: 0.2 },
      },
    ],
    calibrationPriority: 'medium',
    riskNotes: ['Wash-off vs sleeping mask semantics may need separate calibration bands.'],
  },
  {
    analyzerId: 'cream',
    productTypes: ['cream', 'moisturizer'],
    family: 'face',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/CreamAnalyzer.ts',
    dimensions: ['hydration_balance', 'barrier_repair', 'texture_appropriateness', 'anti_aging'],
    scaleIds: {
      hydration: 'hydration_balance',
      barrier: 'barrier_repair',
      texture: 'texture_appropriateness',
      antiAging: 'anti_aging',
    },
    modes: [
      {
        modeId: 'barrier-repair',
        weights: { hydration: 0.35, barrier: 0.4, texture: 0.2, antiAging: 0.05 },
        baselineBonus: 0,
      },
      {
        modeId: 'anti-aging',
        weights: { hydration: 0.25, barrier: 0.2, texture: 0.2, antiAging: 0.35 },
        baselineBonus: 0,
      },
      {
        modeId: 'nourishing',
        weights: { hydration: 0.25, barrier: 0.3, texture: 0.2, antiAging: 0.25 },
        baselineBonus: 0,
      },
      {
        modeId: 'hydrating',
        weights: { hydration: 0.45, barrier: 0.2, texture: 0.2, antiAging: 0.15 },
        baselineBonus: 0,
      },
      {
        modeId: 'basic',
        weights: { hydration: 0.3, barrier: 0.25, texture: 0.2, antiAging: 0.25 },
        baselineBonus: 0,
      },
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'Cream subtypes can receive different generosity from baseline bonuses and type inference.',
    ],
  },
  {
    analyzerId: 'essence',
    productTypes: ['essence', 'ampoule'],
    family: 'face',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/EssenceAnalyzer.ts',
    dimensions: [
      'fermentation_quality',
      'active_concentration',
      'penetration_boost',
      'texture_lightness',
    ],
    scaleIds: {
      fermentation: 'fermentation_quality',
      actives: 'active_concentration',
      penetration: 'penetration_boost',
      texture: 'texture_lightness',
    },
    modes: [
      {
        modeId: 'default',
        weights: { fermentation: 0.25, actives: 0.3, penetration: 0.2, texture: 0.25 },
      },
    ],
    calibrationPriority: 'medium',
    riskNotes: [
      'Essence and ampoule share one analyzer but may need different score expectations.',
    ],
  },
  {
    analyzerId: 'shampoo',
    productTypes: ['shampoo'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/ShampooAnalyzer.ts',
    dimensions: ['surfactants', 'scalp', 'colorSafe', 'curlFriendly'],
    modes: [
      {
        modeId: 'default',
        weights: { surfactants: 0.35, scalp: 0.25, colorSafe: 0.2, curlFriendly: 0.2 },
        notes: [
          'Score is a pure weighted average of formula dimensions. The old profile-fit bonus (+3 curl type / +3 scalp compatibility / +2 color-treated from the user profile) was removed: the same INCI must produce the same score regardless of the questionnaire.',
        ],
      },
    ],
    scoreModifiers: [
      'Scalp dimension reflects formula signals (antifungal, soothing, irritants) — never profile fields.',
      'Sulfate shampoos are capped by harshness severity rather than a single fixed ceiling.',
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'User profile no longer influences the shampoo score at all; personalization lives in Match/routine surfaces.',
    ],
  },
  {
    analyzerId: 'conditioner',
    productTypes: ['conditioner'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/ConditionerAnalyzer.ts',
    dimensions: [
      'detangling',
      'moisture',
      'nourishment',
      'repair',
      'silicone_balance',
      'cg_friendly',
    ],
    // cg_friendly — бытовая проверка метода Curly Girl, в балл не входит;
    // силиконовый баланс (0.15) наоборот, входит — поэтому он отдельной шкалой.
    scaleIds: { siliconeBalance: 'silicone_balance' },
    modes: [
      {
        modeId: 'default',
        weights: {
          detangling: 0.25,
          moisture: 0.25,
          nourishment: 0.2,
          repair: 0.15,
          siliconeBalance: 0.15,
        },
      },
    ],
    calibrationPriority: 'high',
    riskNotes: ['Hair-type fit lives outside overall score and can desync with headline rating.'],
  },
  {
    analyzerId: 'hair_mask',
    productTypes: ['hair_mask'],
    family: 'hair',
    strategy: 'weighted_average_with_bonus',
    filePath: 'src/services/analyzers/HairMaskAnalyzer.ts',
    dimensions: ['conditioning', 'repair', 'nourishment', 'protection'],
    modes: [
      {
        modeId: 'default',
        weights: { repair: 0.3, conditioning: 0.35, nourishment: 0.25 },
        notes: [
          'Protection uplift is now headroom-limited instead of a flat +10 antioxidant bonus.',
        ],
      },
    ],
    scoreModifiers: ['Small capped protection bonus when antioxidant support is present.'],
    calibrationPriority: 'high',
    riskNotes: [
      'Protection is still not a first-class weighted dimension, so hair mask comparability can improve further.',
    ],
  },
  {
    analyzerId: 'hair_oil',
    productTypes: ['hair_oil'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/HairOilAnalyzer.ts',
    dimensions: [
      'penetration',
      'sealing',
      'shine',
      'frizz_control',
      'heat_protection',
      'uv_antioxidant',
    ],
    // sealing — описание поведения масла, в балл не входит (0.10 уносит
    // uv_antioxidant); вес penetration и shine совпадают с id шкал.
    scaleIds: {
      frizzControl: 'frizz_control',
      heatProtection: 'heat_protection',
      uvAntioxidant: 'uv_antioxidant',
    },
    modes: [
      {
        modeId: 'default',
        weights: {
          penetration: 0.3,
          shine: 0.2,
          frizzControl: 0.2,
          heatProtection: 0.15,
          uvAntioxidant: 0.1,
        },
        notes: [
          'The porosity-based "versatility uplift" is gone: porosity was dropped from the product, so the score is the weighted average of formula dimensions only.',
        ],
      },
    ],
    scoreModifiers: [
      'No profile-based modifiers: weight, penetration and sealing are read from the INCI.',
    ],
    calibrationPriority: 'medium',
    riskNotes: ['Total weight remains 0.95, so normalization is still partially implicit.'],
  },
  {
    analyzerId: 'hair_serum',
    productTypes: ['hair_serum'],
    family: 'hair',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/HairSerumAnalyzer.ts',
    dimensions: [
      'growth_stimulation',
      'scalp_health',
      'dht_blockade',
      'hair_strength',
      'antioxidant_protection',
      'hydration',
    ],
    scaleIds: {
      growth: 'growth_stimulation',
      scalp: 'scalp_health',
      dht: 'dht_blockade',
      antioxidant: 'antioxidant_protection',
      // Протеины показаны как «Укрепление», влажность — как «Увлажнение».
      protein: 'hair_strength',
      moisture: 'hydration',
    },
    modes: [
      {
        modeId: 'hair_treatment',
        weights: {
          growth: 0.38,
          scalp: 0.22,
          dht: 0.18,
          antioxidant: 0.08,
          protein: 0.04,
          moisture: 0.1,
        },
        baselineBonus: 0,
      },
      {
        modeId: 'hair_serum',
        weights: {
          growth: 0.22,
          scalp: 0.24,
          dht: 0.1,
          antioxidant: 0.16,
          protein: 0.1,
          moisture: 0.18,
        },
        baselineBonus: 0,
      },
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'Treatment and supportive scalp serum are now closer semantically, but treatment efficacy still depends heavily on stronger evidence for growth and DHT support.',
    ],
  },
  {
    analyzerId: 'leave_in',
    productTypes: ['leave_in'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/LeaveInAnalyzer.ts',
    dimensions: ['detangling', 'moisture', 'heat_protection', 'anti_frizz', 'lightweight'],
    scaleIds: { heatProtection: 'heat_protection', antiFrizz: 'anti_frizz' },
    modes: [
      {
        modeId: 'default',
        weights: {
          detangling: 0.25,
          moisture: 0.25,
          heatProtection: 0.2,
          antiFrizz: 0.15,
          lightweight: 0.15,
        },
      },
      {
        modeId: 'humidity_control',
        weights: {
          detangling: 0.2,
          moisture: 0.15,
          heatProtection: 0.15,
          antiFrizz: 0.3,
          lightweight: 0.2,
        },
      },
      {
        modeId: 'thermal_styling',
        weights: {
          detangling: 0.2,
          moisture: 0.15,
          heatProtection: 0.35,
          antiFrizz: 0.15,
          lightweight: 0.15,
        },
      },
      {
        modeId: 'moisture_support',
        weights: {
          detangling: 0.2,
          moisture: 0.35,
          heatProtection: 0.15,
          antiFrizz: 0.1,
          lightweight: 0.2,
        },
      },
    ],
    calibrationPriority: 'medium',
    riskNotes: [
      'Leave-in score is now scenario-aware for humidity and heat styling, but application amount and layering still sit outside the current model.',
    ],
  },
  {
    analyzerId: 'scalp_care',
    productTypes: ['scalp_care'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/ScalpCareAnalyzer.ts',
    dimensions: [
      'scalp_soothing',
      'antimicrobial',
      'exfoliation',
      'growth_stimulation',
      'moisturizing',
    ],
    scaleIds: {
      soothing: 'scalp_soothing',
      exfoliating: 'exfoliation',
      growth: 'growth_stimulation',
    },
    modes: [
      {
        modeId: 'default',
        weights: {
          soothing: 0.25,
          antimicrobial: 0.2,
          exfoliating: 0.15,
          growth: 0.15,
          moisturizing: 0.25,
        },
      },
      {
        modeId: 'anti_dandruff',
        weights: {
          soothing: 0.2,
          antimicrobial: 0.4,
          exfoliating: 0.15,
          growth: 0.05,
          moisturizing: 0.2,
        },
      },
      {
        modeId: 'barrier_reset',
        weights: {
          soothing: 0.38,
          antimicrobial: 0.1,
          exfoliating: 0.05,
          growth: 0.07,
          moisturizing: 0.4,
        },
      },
      {
        modeId: 'oil_control',
        weights: {
          soothing: 0.15,
          antimicrobial: 0.22,
          exfoliating: 0.3,
          growth: 0.08,
          moisturizing: 0.25,
        },
      },
      {
        modeId: 'growth_support',
        weights: {
          soothing: 0.2,
          antimicrobial: 0.1,
          exfoliating: 0.1,
          growth: 0.4,
          moisturizing: 0.2,
        },
      },
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'Scalp-care score now distinguishes anti-dandruff, barrier, oil-control, and growth scenarios, but clinical disease semantics still need tighter evidence boundaries.',
    ],
  },
  {
    analyzerId: 'hair_spf',
    productTypes: ['hair_spf'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/HairSPFAnalyzer.ts',
    dimensions: [
      'uv_protection',
      'color_protection',
      'moisture_retention',
      'water_resistance',
      'antioxidant_boost',
      'heat_protection',
    ],
    scaleIds: {
      uv: 'uv_protection',
      color: 'color_protection',
      moisture: 'moisture_retention',
      waterResistance: 'water_resistance',
      antioxidant: 'antioxidant_boost',
      heat: 'heat_protection',
    },
    modes: [
      {
        modeId: 'default',
        weights: {
          uv: 0.35,
          color: 0.2,
          moisture: 0.15,
          waterResistance: 0.1,
          antioxidant: 0.1,
          heat: 0.1,
        },
      },
    ],
    calibrationPriority: 'critical',
    riskNotes: [
      'UV semantics for hair products still need explicit separation from face SPF confidence.',
    ],
  },
  {
    analyzerId: 'styling',
    productTypes: ['styling'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/StylingAnalyzer.ts',
    dimensions: ['hold', 'volume', 'texture', 'humidity_resistance', 'conditioning'],
    scaleIds: { humidityResistance: 'humidity_resistance' },
    modes: [
      {
        modeId: 'default',
        weights: {
          hold: 0.3,
          volume: 0.2,
          texture: 0.2,
          humidityResistance: 0.15,
          conditioning: 0.15,
        },
      },
    ],
    calibrationPriority: 'medium',
    riskNotes: ['Performance styling scores are not yet aligned with hair health semantics.'],
  },
  {
    analyzerId: 'scalp_scrub',
    productTypes: ['scalp_scrub'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/ScalpScrubAnalyzer.ts',
    dimensions: ['exfoliation', 'cleansing', 'soothing', 'moisturizing', 'gentleness'],
    // gentleness показывается как контекст (риск перегнуть палку при
    // отшелушивании), в базовый балл не входит.
    modes: [
      {
        modeId: 'default',
        weights: { exfoliation: 0.35, cleansing: 0.25, soothing: 0.2, moisturizing: 0.2 },
      },
    ],
    calibrationPriority: 'high',
    riskNotes: ['Exfoliation-heavy scores need stronger guardrails for over-stripping formulas.'],
  },
  {
    analyzerId: 'legacy_universal',
    productTypes: ['universal'],
    family: 'legacy',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/localAnalysisService.ts',
    dimensions: ['ingredient_quality', 'type_fit', 'safety', 'compatibility'],
    modes: [
      {
        modeId: 'legacy',
        weights: { ingredientQuality: 1 },
        notes: [
          'Composite legacy scoring with additive penalties and bonuses, not directly comparable to specialized analyzers.',
        ],
      },
    ],
    calibrationPriority: 'critical',
    riskNotes: [
      'Legacy universal score is not semantically aligned with specialized analyzers yet.',
    ],
  },
];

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
  dimensionCount: number;
  dimensions: string[];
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

export const ANALYZER_SCORING_MANIFEST: AnalyzerManifestEntry[] = [
  {
    analyzerId: 'serum',
    productTypes: ['serum'],
    family: 'face',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/SerumAnalyzer.ts',
    dimensionCount: 4,
    dimensions: ['actives_concentration', 'actives_compatibility', 'penetration', 'stability'],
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
    dimensionCount: 4,
    dimensions: ['retinol_concentration', 'stabilization', 'gentleness', 'compatibility'],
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
    dimensionCount: 4,
    dimensions: ['strength', 'ph', 'safety', 'gentleness'],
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
    dimensionCount: 4,
    dimensions: ['uvb_protection', 'uva_protection', 'photostability', 'safety_profile'],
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
    dimensionCount: 4,
    dimensions: ['cleansing_efficacy', 'ph', 'gentleness', 'post_cleanse_care'],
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
    dimensionCount: 5,
    dimensions: [
      'ocular_safety',
      'active_gentleness',
      'target_concerns',
      'hydration_support',
      'texture_fit',
    ],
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
    dimensionCount: 4,
    dimensions: ['hydration', 'ph', 'gentleness', 'functional_benefits'],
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
    dimensionCount: 4,
    dimensions: ['fatty_acid_balance', 'comedogenicity', 'absorption', 'oxidation_stability'],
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
    dimensionCount: 4,
    dimensions: ['active_strength', 'drying_risk', 'anti_inflammatory_support', 'scar_prevention'],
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
    dimensionCount: 4,
    dimensions: ['intensity', 'occlusion', 'treatment_time', 'gentleness'],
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
    dimensionCount: 4,
    dimensions: ['hydration_balance', 'barrier_repair', 'texture', 'anti_aging'],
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
    dimensionCount: 4,
    dimensions: [
      'fermentation_quality',
      'active_concentration',
      'penetration_boost',
      'texture_lightness',
    ],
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
    strategy: 'weighted_average_with_bonus',
    filePath: 'src/services/analyzers/ShampooAnalyzer.ts',
    dimensionCount: 4,
    dimensions: ['surfactants', 'scalp', 'color_safe', 'curl_friendly'],
    modes: [
      {
        modeId: 'default',
        weights: { surfactants: 0.35, scalp: 0.25, colorSafe: 0.2, curlFriendly: 0.2 },
        notes: [
          'Profile-fit adjustments are now headroom-limited and capped to prevent user-specific inflation.',
        ],
      },
    ],
    scoreModifiers: [
      'Small capped bonus when curl profile matches the user.',
      'Small capped bonus when scalp compatibility is excellent.',
      'Small capped bonus when safe for color-treated hair and the user needs it.',
      'Sulfate shampoos are capped by harshness severity rather than a single fixed ceiling.',
    ],
    calibrationPriority: 'high',
    riskNotes: [
      'User-profile fit still influences absolute score, but with materially lower distortion than before.',
    ],
  },
  {
    analyzerId: 'conditioner',
    productTypes: ['conditioner'],
    family: 'hair',
    strategy: 'fixed_weighted_average',
    filePath: 'src/services/analyzers/ConditionerAnalyzer.ts',
    dimensionCount: 5,
    dimensions: ['detangling', 'moisture', 'nourishment', 'repair', 'silicone_balance'],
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
    dimensionCount: 3,
    dimensions: ['repair', 'conditioning', 'nourishment'],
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
    strategy: 'weighted_average_with_bonus',
    filePath: 'src/services/analyzers/HairOilAnalyzer.ts',
    dimensionCount: 5,
    dimensions: ['penetration', 'shine', 'frizz_control', 'heat_protection', 'uv_antioxidant'],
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
          'Universal porosity fit now gives only a small headroom-limited versatility uplift.',
        ],
      },
    ],
    scoreModifiers: ['Small capped versatility bonus when porosity fit is "all".'],
    calibrationPriority: 'medium',
    riskNotes: [
      'Total weight remains 0.95 before the small versatility uplift, so normalization is still partially implicit.',
    ],
  },
  {
    analyzerId: 'hair_serum',
    productTypes: ['hair_serum'],
    family: 'hair',
    strategy: 'adaptive_weighted_average',
    filePath: 'src/services/analyzers/HairSerumAnalyzer.ts',
    dimensionCount: 6,
    dimensions: ['growth', 'scalp', 'dht', 'antioxidant', 'protein', 'moisture'],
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
    dimensionCount: 5,
    dimensions: ['detangling', 'moisture', 'heat_protection', 'anti_frizz', 'lightweight'],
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
    dimensionCount: 5,
    dimensions: ['soothing', 'antimicrobial', 'exfoliating', 'growth', 'moisturizing'],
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
    dimensionCount: 6,
    dimensions: ['uv', 'color', 'moisture', 'water_resistance', 'antioxidant', 'heat'],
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
    dimensionCount: 5,
    dimensions: ['hold', 'volume', 'texture', 'humidity_resistance', 'conditioning'],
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
    dimensionCount: 4,
    dimensions: ['exfoliation', 'cleansing', 'soothing', 'moisturizing'],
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
    dimensionCount: 4,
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

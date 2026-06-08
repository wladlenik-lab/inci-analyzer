/**
 * Product Type Analyzers Index
 * 
 * Экспорт всех специфичных анализаторов для каждого типа продукта.
 * Phase 2+ архитектуры — заменяет универсальный overallScore на профили.
 */

export { 
  analyzeSerum,
  ACTIVES_CONFLICTS,
  ACTIVES_SYNERGIES,
  PENETRATION_ENHANCERS,
  UNSTABLE_ACTIVES
} from './SerumAnalyzer';

export type { SerumAnalysisInput } from './SerumAnalyzer';

// Phase 3+ analyzers
export { analyzeRetinol } from './RetinolAnalyzer';
export type { RetinolAnalysisInput } from './RetinolAnalyzer';

export { analyzeExfoliant } from './ExfoliantAnalyzer';
export type { ExfoliantAnalysisInput } from './ExfoliantAnalyzer';

export { analyzeSPF } from './SPFAnalyzer';
export type { SPFAnalysisInput } from './SPFAnalyzer';

export { analyzeCleanser } from './CleanserAnalyzer';
export type { CleanserAnalysisInput } from './CleanserAnalyzer';

export { analyzeEyeCream } from './EyeCreamAnalyzer';
export type { EyeCreamAnalysisInput } from './EyeCreamAnalyzer';

export { analyzeToner } from './TonerAnalyzer';
export type { TonerAnalysisInput } from './TonerAnalyzer';

export { analyzeFaceOil } from './FaceOilAnalyzer';
export type { FaceOilAnalysisInput } from './FaceOilAnalyzer';

export { analyzeSpotTreatment } from './SpotTreatmentAnalyzer';
export type { SpotTreatmentAnalysisInput } from './SpotTreatmentAnalyzer';

export { analyzeMask } from './MaskAnalyzer';
export type { MaskAnalysisInput } from './MaskAnalyzer';

export { analyzeCream } from './CreamAnalyzer';
export type { CreamAnalysisInput } from './CreamAnalyzer';

export { analyzeEssence } from './EssenceAnalyzer';
export type { EssenceAnalysisInput } from './EssenceAnalyzer';

// Hair analyzers — Phase 4 (H1 — базовые заглушки)
export { analyzeShampoo } from './ShampooAnalyzer';
export type { ShampooAnalysisInput } from './ShampooAnalyzer';

export { analyzeConditioner } from './ConditionerAnalyzer';
export type { ConditionerAnalysisInput } from './ConditionerAnalyzer';

export { analyzeHairMask } from './HairMaskAnalyzer';
export type { HairMaskAnalysisInput } from './HairMaskAnalyzer';

export { analyzeHairOil } from './HairOilAnalyzer';
export type { HairOilAnalysisInput } from './HairOilAnalyzer';

export { analyzeHairSerum } from './HairSerumAnalyzer';
export type { HairSerumAnalysisInput } from './HairSerumAnalyzer';

export { analyzeLeaveIn } from './LeaveInAnalyzer';
export type { LeaveInAnalysisInput } from './LeaveInAnalyzer';

export { analyzeScalpCare } from './ScalpCareAnalyzer';
export type { ScalpCareAnalysisInput } from './ScalpCareAnalyzer';

export { analyzeHairSPF } from './HairSPFAnalyzer';
export type { HairSPFAnalysisInput } from './HairSPFAnalyzer';

export { analyzeStyling } from './StylingAnalyzer';
export type { StylingAnalysisInput } from './StylingAnalyzer';

export { analyzeScalpScrub } from './ScalpScrubAnalyzer';
export type { ScalpScrubAnalysisInput } from './ScalpScrubAnalyzer';

// ═══════════════════════════════════════════════════════════════
//  HAIR ANALYSIS SERVICES — Phase 5 Professional
// ═══════════════════════════════════════════════════════════════

export {
  calculateDewPoint,
  analyzeDewPoint,
  checkProductWeatherCompatibility,
  getSeasonalDewPointEstimate,
  analyzeProteinMoistureBalance,
  analyzeCurlTypeCompatibility,
  getProteinMoistureSchedule,
  type DewPointAnalysis,
  type CurlType,
  type CurlTypeAnalysis,
  type ProteinMoistureResult,
} from '../hair';

// TODO: Phase 3+ — добавить остальные анализаторы
// export { analyzeSPF } from './SPFAnalyzer';
// export { analyzeEyeCream } from './EyeCreamAnalyzer';
// export { analyzeCleanser } from './CleanserAnalyzer';
// export { analyzeFaceOil } from './FaceOilAnalyzer';
// export { analyzeSpotTreatment } from './SpotTreatmentAnalyzer';
// export { analyzeToner } from './TonerAnalyzer';
// export { analyzeMask } from './MaskAnalyzer';
// export { analyzeCream } from './CreamAnalyzer';
// export { analyzeEssence } from './EssenceAnalyzer';

// Hair analyzers — Phase 4+
// export { analyzeHairMask } from './hair/HairMaskAnalyzer';
// export { analyzeShampoo } from './hair/ShampooAnalyzer';
// export { analyzeConditioner } from './hair/ConditionerAnalyzer';
// export { analyzeHairTreatment } from './hair/HairTreatmentAnalyzer';

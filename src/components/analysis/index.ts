export { AIConclusionCard } from './AIConclusionCard';
export { ComedogenicSection } from './ComedogenicSection';
export { GoalBadge } from './GoalBadge';
export { HiddenPitfallsCard } from './HiddenPitfallsCard';
export { IngredientsList } from './IngredientsList';
export { ProductProfileCard } from './ProductProfileCard';
export { SafetyStatsGrid } from './SafetyStatsGrid';
export { ScoreBreakdownSection } from './ScoreBreakdownSection';
export { SynergiesConflictsSection } from './SynergiesConflictsSection';
export { ProFeature } from './ProFeature';

export { ProConcentrationAnalysis } from './ProConcentrationAnalysis';
export { ProFormulaQuality } from './ProFormulaQuality';
export { ProSynergiesConflicts } from './ProSynergiesConflicts';

// Analyzer Suite v2 — Rich report sections (P1.1-P1.8)
// Ф10: SkinTypeFitCard/ComedogenicCard/UVFilterCard/FungalAcneCard/EndocrineCard/
// ConcentrationCard/RoutineCard/PHConflictsCard убраны — продакшен-потребителей не было
// (заменены консолидированными SafetyCompatGrid/ProductSummaryCard/Pro-секциями),
// сами компоненты и их unit-тесты удалены.
export { ProductFitCard } from './ProductFitCard';
export { SafetySummaryCard } from './SafetySummaryCard';

// Phase 5: Professional hair analysis
export {
  DewPointCard,
  ProteinMoistureCard,
  CurlCompatibilityCard,
  HairPorosityMatchCard,
} from './DewPointCard';

// Phase 6: Expert Article Tips
export { ExpertTipCard } from './ExpertTipCard';

// Redesign v2 — consolidated layout components
export { ResultHeroCard } from './ResultHeroCard';
export { ProductIdentityCard } from './ProductIdentityCard';
export { SafetyCompatGrid } from './SafetyCompatGrid';
export { SmartMetricsPanel } from './SmartMetricsPanel';
export { ProductSummaryCard } from './ProductSummaryCard';
export { QuickGlanceStrip } from './QuickGlanceStrip';

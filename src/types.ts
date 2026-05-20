export type AppScreen =
  | "onboarding"
  | "home"
  | "subcategory"
  | "input"
  | "result"
  | "history"
  | "spirit"
  | "progress"
  | "profile"
  | "routine"
  | "cosmeticbag"
  | "cosmeticbag-result";

export type SkinType = "oily" | "dry" | "sensitive" | "combination" | "normal";
export type CategoryType = "face" | "hair";

export type SubscriptionTier = "free" | "pro" | "premium";

export interface SubscriptionPlan {
  tier: SubscriptionTier;
  label: string;
  priceStars: number;
  priceLabel: string;
  description: string;
  features: string[];
  highlighted?: boolean;
}

export interface Subcategory {
  id: string;
  title: string;
  description: string;
  icon: string;
  type: CategoryType;
}

export interface Ingredient {
  name: string;
  russianName?: string;
  englishName?: string;
  rating: "good" | "warning" | "bad" | "unknown";
  functions: string[];
  functionsEn?: string[];
  concentration: string;
  isMarketing: boolean;
  position: number;
}

export interface AnalysisScale {
  id: string;
  name: string;
  score: number;
  maxScore: number;
  inverted: boolean;
  description: string;
}

export interface ScoreBreakdownItem {
  id: string;
  title: string;
  score: number;
  impact: "positive" | "mixed" | "negative";
  summary: string;
}

export interface AlternativeBlueprint {
  title: string;
  why: string;
  traits: string[];
}

// Structured micro-report from new LLM format
export interface StructuredReportFinding {
  icon: "✅" | "⚠️" | "❌" | "💡";
  name: string;
  note: string;
}

export interface StructuredReportSkinMatch {
  type: string; // 'Жирная' | 'Сухая' | etc.
  verdict: string; // '✅ Подходит' | '⚠️ Осторожно' | '❌ Риск'
  reason: string;
}

export interface StructuredReport {
  flash_verdict: string; // За 5 секунд
  findings: StructuredReportFinding[]; // По ключевым ингредиентам
  skin_match: StructuredReportSkinMatch[]; // Кому подходит
  conclusion: string; // Итоговый вердикт
}

// Product profile block (returned by backend ProductProfiler) — high-signal
// "what is this thing?" overlay shown above the score on the result screen.
export type ProductActionAxis =
  | "hydration"
  | "barrier"
  | "antioxidant"
  | "soothing"
  | "brightening"
  | "exfoliation"
  | "anti_aging"
  | "sebum_control"
  | "sun_protection"
  | "anti_acne";

export interface ProductAction {
  axis: ProductActionAxis;
  labelRu: string;
  strength: 0 | 1 | 2 | 3;
  contributors: string[];
}

export interface ProductFlag {
  code: string;
  labelRu: string;
  tone: "positive" | "neutral" | "warning";
}

export interface ProductProfile {
  archetype: string;
  archetypeLabelRu: string;
  oneLiner: string;
  actions: ProductAction[];
  flags: ProductFlag[];
  bestFor: string[];
  avoidIf: string[];
  /** 0..1 — share of ingredients with explicit % concentration. */
  concentrationConfidence: number;
}

export interface AnalysisResult {
  id: string;
  date: string;
  productType: string;
  productTypeRu: string;
  rawComposition: string;
  overallScore: number;
  algorithmVerdict: string;
  ingredients: Ingredient[];
  scales: AnalysisScale[];
  comedogenic: { name: string; rating: number; description: string }[];
  warnings: string[];
  conflicts: string[];
  synergies: string[];
  hasMarketingDoses: boolean;
  // Новые поля: маркетинговые дозы
  marketingIngredients: string[]; // Список ингредиентов в trace-количестве
  marketingDoseCount: number; // Счётчик
  aiConclusion?: string; // Legacy: свободный текст (report_summary)
  structuredReport?: StructuredReport; // Новый: структурированный микрорепорт
  isFromPhoto?: boolean;
  scoreBreakdown?: ScoreBreakdownItem[];
  nextSteps?: string[];
  alternativeBlueprints?: AlternativeBlueprint[];
  /** New v2 product overview from ProductProfiler. */
  productProfile?: ProductProfile;
}

export interface RoutineComparisonResult {
  overallCompatibility: number;
  compatibilityLabel: string;
  conflicts: string[];
  synergies: string[];
  aiConclusion: string;
  actionPlan?: string[];
}

export interface ShelfAnalysisResult {
  shelfScore: number;
  summary: string;
  conflicts: string[];
  synergies: string[];
  duplicateActives: string[];
  missingSteps: string[];
  recommendations: string[];
}

export interface ProgressEntry {
  id: number;
  clientId: string;
  analysisId?: number;
  moodScore: number;
  symptomLevel: number;
  note: string;
  createdAt: string;
}

export interface SpiritChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
}

export interface User {
  id: number;
  email: string | null;
  authProvider: AuthProvider;
  isPremium: boolean;
  createdAt: string | null;
  profile: UserProfile;
}

export interface SpiritAnswer {
  answer: string;
  cached: boolean;
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/types.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/types.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/types.ts
<<<<<<< C:/Users/MSI-notebook/OneDrive/Рабочий стол/inci-analyzer-—-состав/src/types.ts
  source: "groq" | "ollama" | "gemini" | "fallback";
=======
  source: "backend" | "fallback";
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/types.ts
=======
  source: "backend" | "fallback";
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/types.ts
=======
  source: "backend" | "fallback";
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/types.ts
=======
  source: "backend" | "fallback";
>>>>>>> C:/Users/MSI-notebook/.windsurf/worktrees/inci-analyzer-—-состав/inci-analyzer-—-состав-0c58ca27/src/types.ts
}

export interface FrontScanResult {
  brand: string;
  productName: string;
  productTypeClue: string;
  ingredientsText: string;
}

export interface UserProfile {
  firstName?: string;
  lastName?: string;
  email?: string;
  age?: number;
  gender?: string;
  skinType: SkinType;
  sensitivity: "low" | "medium" | "high";
  concerns: string[];
  allergies?: string[];
  pregnancy: boolean;
  strictMode: boolean;
  hairType?: string;
  hairConcerns?: string[];
  showUnknownIngredients: boolean;
  // FIX #28: aligned with backend VALID_CONCENTRATION_UNITS.
  // 'percent' kept for backward-compat with persisted localStorage state;
  // backend also accepts it after the users.py patch in Block 7.
  concentrationUnit: "percent" | "percentage" | "ratio" | "ppm";
  showConflicts: boolean;
  // FIX #29: aligned with backend VALID_LANGUAGES = ['ru','en','de','fr','es']
  language: "ru" | "en" | "de" | "fr" | "es";
  theme: "light" | "dark" | "system";
  notificationsEnabled: boolean;
  haptics?: boolean;
}

export type AuthProvider = "email" | "google" | "telegram" | "apple";

/**
 * Identity-side fields hydrated from ``GET /api/v1/users/me``.
 *
 * Kept separate from ``UserProfile`` because these are sourced from the
 * ``users`` table (read-only: e-mail, auth provider, premium status,
 * created-at) rather than the ``user_profiles`` row that the user can
 * edit through the Profile tab.
 */
export interface AccountInfo {
  id: number;
  email: string | null;
  authProvider: AuthProvider;
  isPremium: boolean;
  createdAt: string | null;
}

// ===== SMART COSMETIC BAG TYPES =====
export type ProductType =
  | "cleanser"
  | "toner"
  | "serum"
  | "cream"
  | "mask"
  | "spf"
  | "eye_cream"
  | "essence"
  | "ampoule"
  | "other";
export type RoutineType = "am" | "pm";

export type CosmeticGoal =
  | "brightening"
  | "antiaging"
  | "hydration"
  | "acne"
  | "pore_minimizing"
  | "barrier_repair"
  | "even_tone"
  | "soothing"
  | "firming";

export interface CosmeticBagItem {
  id: string;
  name: string;
  productType: ProductType;
  ingredients: Ingredient[];
  rawComposition?: string;
  isFromCatalog?: boolean;
  catalogProductId?: string;
  addedAt: string;
  timeOfDay: "am" | "pm" | "both"; // когда использовать
  position?: number; // позиция в рутине для drag&drop
}

// Conflict between products
export interface RoutineConflict {
  severity: "critical" | "warning" | "info";
  products: string[];
  reason: string;
  recommendation: string;
}

// Synergy between products
export interface RoutineSynergy {
  products: string[];
  benefit: string;
  mechanism: string;
}

// Missing step in routine
export interface MissingStep {
  step: string;
  importance: "critical" | "recommended";
  reason: string;
  suggestedProducts: string[];
}

// Routine order entry
export interface RoutineOrderEntry {
  productId: string;
  step: number;
  waitTime?: number; // seconds to wait before next step
}

// Weekly schedule entry
export interface WeeklyScheduleEntry {
  day: string;
  am: string[];
  pm: string[];
  notes?: string;
}

// Usage tracking for progress
export interface ProductUsageLog {
  productId: string;
  date: string;
  timeOfDay: "am" | "pm";
  skipped: boolean;
  reaction?: "none" | "mild" | "moderate" | "severe";
  notes?: string;
}

// Routine Intelligence layer — added in v2 of the cosmetic-bag analysis.
export interface ActiveOverlap {
  activeClass: string;
  labelRu: string;
  products: string[];
  severity: "low" | "medium" | "high";
  adviceRu: string;
}

export interface LayeringStep {
  order: number;
  productName: string;
  layerLabelRu: string;
  /** Recommended pause (in seconds) before applying the next layer. */
  waitSeconds: number;
  noteRu?: string;
}

export interface PhotostabilityWarning {
  productName: string;
  issueRu: string;
  severity: "low" | "medium" | "high";
}

export interface SeasonalAdvice {
  season: "winter" | "spring" | "summer" | "autumn";
  notes: string[];
}

export interface RoutineIntelligence {
  overlaps: ActiveOverlap[];
  amLayering: LayeringStep[];
  pmLayering: LayeringStep[];
  photostabilityWarnings: PhotostabilityWarning[];
  seasonal: SeasonalAdvice | null;
}

export interface CosmeticBagAnalysis {
  // Core scores
  overallScore: number;
  compatibilityScore: number;
  goalCoverage: number;

  // Detailed analysis
  conflicts: RoutineConflict[];
  synergies: RoutineSynergy[];
  missingSteps: MissingStep[];

  // Routine ordering with wait times
  routineOrder: {
    am: RoutineOrderEntry[];
    pm: RoutineOrderEntry[];
  };

  // Weekly schedule recommendations
  weeklySchedule: WeeklyScheduleEntry[];

  // Personalization based on profile
  skinTypeMatch: number;
  concernsAddressed: string[];
  concernsMissed: string[];

  /** Routine intelligence overlay (v2): overlap detection, layering with
   *  waiting times, photostability warnings, seasonal advice. */
  intelligence?: RoutineIntelligence;

  // Legacy fields (for compatibility)
  items: CosmeticBagItem[];
  selectedGoal: CosmeticGoal;
  goalLabel: string;
  missingActives: {
    name: string;
    importance: "critical" | "recommended" | "optional";
    reason: string;
  }[];
  duplicateActives: { name: string; count: number; products: string[] }[];
  recommendations: string[];
  aiConclusion?: string;
}

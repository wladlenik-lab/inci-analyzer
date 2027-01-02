export type AppScreen =
  | 'onboarding'
  | 'home'
  | 'subcategory'
  | 'input'
  | 'result'
  | 'history'
  | 'match'
  | 'profile'
  | 'admin'
  | 'cosmeticbag'
  | 'cosmeticbag-result';

export type SkinType = 'oily' | 'dry' | 'sensitive' | 'combination' | 'normal';
export type CategoryType = 'face' | 'hair' | 'body' | 'makeup';

// ═══════════════════════════════════════════════════════════════
//  HAIR PROFILE TYPES — Phase 4 Professional
// ═══════════════════════════════════════════════════════════════

export type HairType = 'straight' | 'wavy' | 'curly' | 'coily';
export type HairThickness = 'fine' | 'medium' | 'thick';
export type HairDensity = 'sparse' | 'normal' | 'dense';
export type ScalpType = 'dry' | 'oily' | 'normal' | 'sensitive' | 'dandruff';
/** Curl chart pattern (Andre Walker); профильное описание пользователя */
export type CurlType = '2a' | '2b' | '2c' | '3a' | '3b' | '3c' | '4a' | '4b' | '4c';
export type HairConcern =
  | 'growth'
  | 'dandruff'
  | 'frizz'
  | 'volume'
  | 'breakage'
  | 'oiliness'
  | 'dryness'
  | 'color_protection'
  | 'heat_protection'
  | 'split_ends';

export type SubscriptionTier = 'free' | 'premium';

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
  rating: 'good' | 'warning' | 'bad' | 'unknown' | 'neutral';
  functions: string[];
  functionsEn?: string[];
  concentration: string;
  isMarketing: boolean;
  position: number;
  /**
   * Вещество входит в COSING Annex II (список запрещённых в косметике ЕС).
   * Отдельный сигнал, а не `rating: 'bad'`: рейтинг приходит из COSING и
   * запрета не выражает (замер 18.10.2026 — гидрохинон приезжал как «good»).
   */
  prohibited?: boolean;
  /** 4-уровневый регуляторный статус (острый запрет / региональный / эко-REACH / концентрация). */
  regulatoryTier?:
    | 'banned_health'
    | 'regional_eu_ban'
    | 'eco_restricted'
    | 'concentration_restricted';
}

export interface RegulatoryFindingSummary {
  name: string;
  tier: 'banned_health' | 'regional_eu_ban' | 'eco_restricted' | 'concentration_restricted';
  labelRu: string;
  labelEn: string;
  reasonRu: string;
  reasonEn: string;
  triggersSensitiveSkin?: boolean;
  aerosolWarning?: boolean;
}

export interface AnalysisScale {
  id: string;
  name: string;
  score: number;
  maxScore: number;
  inverted: boolean;
  description: string;
  weight?: number; // adaptive weight applied for goal-driven scoring (0-1)
}

export interface ScoreBreakdownItem {
  id: string;
  title: string;
  score: number;
  impact: 'positive' | 'mixed' | 'negative';
  summary: string;
  weight?: number; // adaptive weight applied for goal-driven scoring (0-1)
}

/**
 * Одна строка разбора итогового балла: слагаемое, которое реально входит в
 * число на экране. Числа берутся из универсального скорера (единый источник
 * overallScore), а не из измерений типоспецифичного анализатора.
 */
export interface ScorePart {
  id: string;
  /** Ключ i18n для подписи строки. */
  labelKey: string;
  /** Вклад в итог по 10-балльной шкале, со знаком (одна десятичная). */
  points: number;
}

/** Шаг пост-обработки балла (потолок, wash-off, потолок доказательности). */
export interface ScoreAdjustment {
  id: string;
  labelKey: string;
  /** Сдвиг в 100-балльном масштабе (отрицательный для скидок и потолков). */
  delta: number;
}

/** Полный след расчёта: слагаемые формулы + применённые к ней шаги. */
export interface ScoreTrace {
  parts: Record<string, number>;
  adjustments: ScoreAdjustment[];
}

export interface AlternativeBlueprint {
  title: string;
  why: string;
  traits: string[];
}

// Structured micro-report from new LLM format
export interface StructuredReportFinding {
  icon: '✅' | '⚠️' | '❌' | '💡';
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
  | 'hydration'
  | 'barrier'
  | 'antioxidant'
  | 'soothing'
  | 'brightening'
  | 'exfoliation'
  | 'anti_aging'
  | 'sebum_control'
  | 'sun_protection'
  | 'anti_acne';

export interface ProductAction {
  axis: ProductActionAxis;
  labelRu: string;
  strength: 0 | 1 | 2 | 3;
  /** Continuous accumulated weight, used for deterministic dominant-axis sort. */
  weight?: number;
  contributors: string[];
}

export interface ProductFlag {
  code: string;
  labelRu: string;
  tone: 'positive' | 'neutral' | 'warning';
}

export interface ProductProfile {
  archetype: string;
  archetypeLabelRu: string;
  archetypeLabelEn?: string;
  oneLiner: string;
  actions: ProductAction[];
  flags: ProductFlag[];
  bestFor: string[];
  avoidIf: string[];
  /** 0..1 — share of ingredients with explicit % concentration. */
  concentrationConfidence: number;
}

/**
 * Rich Analyzer Suite Report sections (P1.1-P1.8)
 * These extend the analysis with detailed section data from the backend analyzers
 */
export type SkinTypeScore = {
  skinType: 'oily' | 'dry' | 'sensitive' | 'acne';
  score: number; // -1 to +1
  rating: 'excellent' | 'good' | 'neutral' | 'poor' | 'avoid';
  contributors: { ingredient: string; impact: number; reason: string }[];
};

export type SkinTypeFitAnalysis = {
  oily: SkinTypeScore;
  dry: SkinTypeScore;
  sensitive: SkinTypeScore;
  acne: SkinTypeScore;
  confidence?: MetricConfidence;
};

export type ComedogenicAnalysis = {
  productIndex: number; // 0-5
  riskLevel: 'none' | 'low' | 'moderate' | 'high' | 'very_high';
  flaggedIngredients: { name: string; rating: number }[];
  summary: string;
  confidence?: MetricConfidence;
};

export type UVFilterInfo = {
  name: string;
  generation: number;
  type: 'mineral' | 'chemical';
  uvb: boolean;
  uva: boolean;
  stable: boolean;
  reefSafe: boolean;
  endocrineRisk: boolean;
};

export type UVFilterAnalysis = {
  hasUVFilters: boolean;
  filters: UVFilterInfo[];
  coverage: 'none' | 'uvb_only' | 'uva_only' | 'broad_spectrum' | 'broad_spectrum_mineral';
  stability: 'stable' | 'unstable' | 'mixed';
  hasMineral: boolean;
  hasChemical: boolean;
  badFilters: string[];
  summary: string;
};

export type FungalAcneAnalysis = {
  isSafe: boolean;
  flaggedIngredients: { name: string; reason: string }[];
  summary: string;
  confidence?: MetricConfidence;
};

export type EndocrineDisruptor = {
  name: string;
  severity: 'high' | 'medium' | 'low';
  note: string;
};

export type EndocrineAnalysis = {
  hasDisruptors: boolean;
  disruptors: EndocrineDisruptor[];
  severityScore: number; // 0-10
  summary: string;
  confidence?: MetricConfidence;
};

export type EvidenceSource =
  | 'database'
  | 'declared_by_brand'
  | 'inci_position_estimate'
  | 'heuristic'
  | 'unknown';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type MetricConfidence = {
  level: ConfidenceLevel;
  source: EvidenceSource;
  score: number; // 0-100 (e.g., percentage of recognized ingredients)
  reason?: string;
};

export type ConcentrationThresholdVerdict =
  | 'above_effective_threshold'
  | 'possible_working_range'
  | 'below_likely_threshold'
  | 'insufficient_data';

export type ParsedConcentration = {
  ingredient: string;
  rawValue: string;
  numericValue: number | null;
  unit: '%' | 'ppm' | 'mg/g' | 'unknown';
  confidence: ConfidenceLevel;
  source: EvidenceSource;
  note?: string;
};

export type KeyActiveConcentration = {
  name: string;
  concentrationLabel: string;
  source: EvidenceSource;
  confidence: ConfidenceLevel;
  verdict: ConcentrationThresholdVerdict;
  note: string;
  minEffectivePct: number | null;
  estimatedPctValue: number | null;
};

export type ActiveSignalRole = 'core' | 'supportive' | 'weak' | 'trace';

export type ActiveEvidenceSignal = {
  name: string;
  concentrationLabel: string;
  source: EvidenceSource;
  confidence: ConfidenceLevel;
  verdict: ConcentrationThresholdVerdict;
  note: string;
  minEffectivePct: number | null;
  estimatedPctValue: number | null;
  overallEvidenceScore: number; // 0-32 ranked evidence score
  categoryRelevanceScore: number; // 0-1
  concentrationEvidenceScore: number; // 0-1
  functionalEvidenceScore: number; // 0-1
  prominenceScore: number; // 0-1
  confidenceComponentScore: number; // 0-1
  role: ActiveSignalRole;
  tier: 'high' | 'medium' | 'low' | 'unsupported';
  lowDoseActive: boolean;
  dbBacked: boolean;
  whyIncluded: string;
  whyLimited?: string;
};

export type ActiveCoverageSummary = {
  recognizedActives: number;
  evidenceBackedActives: number;
  workingRangeActives: number;
  supportiveActives: number;
  weakSignals: number;
  coverageScore: number; // 0-100
  coverageLabel: 'strong' | 'moderate' | 'limited' | 'minimal';
  gaps: string[];
  summary: string;
};

export type ConcentrationAnalysis = {
  detected: ParsedConcentration[];
  keyActives: KeyActiveConcentration[];
  activeSignals?: ActiveEvidenceSignal[];
  coverage?: ActiveCoverageSummary;
  confidenceScore: number;
};

// ═══════════════════════════════════════════════════════════════
//  CLAIM RECONCILIATION + HIGH-DOSE SAFETY
//  (концентрационный разбор «заявлено vs фактически» и предупреждения
//   о слишком высоких дозах реактивных активов)
// ═══════════════════════════════════════════════════════════════

/**
 * Результат сопоставления заявленного назначения средства с тем, что реально
 * делает формула. `weak_dose` / `absent` / `mismatch` — это «маркетинговый разрыв»,
 * который нужно объяснить пользователю, чтобы корректный вердикт не выглядел ошибкой.
 */
export type ClaimVerdict = 'confirmed' | 'weak_dose' | 'absent' | 'mismatch';

/** Один ингредиент, относящийся к заявленной оси, с его дозой и вердиктом. */
export type ClaimEvidenceIngredient = {
  name: string;
  /** 0-based позиция в INCI-списке. */
  position: number;
  /** «<1%», «2%», «3-10%» — как оценили дозу. */
  estimatedLabel: string;
  /** Числовая оценка дозы (%) из сигнала — для позиционирования в рабочем диапазоне. */
  estimatedPctValue?: number | null;
  /** Рабочий порог ингредиента из базы (минимум для эффекта). */
  minEffectivePct: number | null;
  /** Верхняя граница рабочего диапазона из базы. */
  maxSafePct: number | null;
  verdict: ConcentrationThresholdVerdict;
};

export type ClaimCheck = {
  claimedAxis: ProductActionAxis;
  claimedLabelRu: string;
  claimedLabelEn: string;
  /** Фактически доминирующая ось (что средство реально делает). */
  actualAxis: ProductActionAxis | null;
  actualLabelRu: string;
  actualLabelEn: string;
  verdict: ClaimVerdict;
  /** Только ингредиенты заявленной оси — без обобщения на весь состав. */
  evidence: ClaimEvidenceIngredient[];
  explanationRu: string;
  explanationEn: string;
  confidence: ConfidenceLevel;
  /** Как определили заявленное назначение: ввод пользователя / категория / ключевые слова. */
  claimSource: 'user' | 'category' | 'keyword';
};

/**
 * Предупреждение о слишком высокой дозе реактивного актива (например 20%
 * ниацинамида). Формируется только по кураторскому реестру irritantDoseRegistry —
 * успокаивающие/увлажняющие компоненты (центелла, глицерин, ГК) сюда не попадают.
 */
export type DoseWarning = {
  ingredient: string;
  estimatedPct: number;
  source: EvidenceSource;
  confidence: ConfidenceLevel;
  /** Порог из реестра, выше которого возможна реакция. */
  cautionPct: number;
  severity: 'info' | 'warning' | 'high';
  /** true — процент заявлен брендом (утвердительно); false — оценка по позиции («вероятно»). */
  assertive: boolean;
  reactionRu: string;
  reactionEn: string;
};

export type ProductCategory =
  | 'cleanser'
  | 'serum'
  | 'moisturizer'
  | 'sunscreen'
  | 'toner'
  | 'mask'
  | 'exfoliant'
  | 'eye cream'
  | 'other';

export type ProductTypeScore = {
  category: ProductCategory;
  fitScore: number; // 0-100
  requiredPresent: string[];
  requiredMissing: string[];
  niceToHavePresent: string[];
  niceToHaveMissing: string[];
  redFlags: string[];
  summary: string;
};

export type IngredientConflict = {
  type: 'dangerous' | 'ineffective' | 'irritating' | 'redundant';
  ingredientsA: string[];
  ingredientsB: string[];
  message: string;
  severity: 'high' | 'medium' | 'low';
};

export type IngredientSynergy = {
  ingredients: string[];
  message: string;
};

export type IngredientRoutineAnalysis = {
  conflicts: IngredientConflict[];
  synergies: IngredientSynergy[];
  duplicateActives: { ingredient: string; count: number }[];
  missingSteps: string[];
  summary: string;
};

export interface AnalysisResult {
  id: string;
  /** Local persistence scope only; never part of ingredient analysis semantics. */
  ownerKey?: string;
  date: string;
  productType: string;
  productTypeRu: string;
  /** Опциональное имя средства, которое пользователь дал при разборе. */
  productName?: string;
  rawComposition: string;
  overallScore: number;
  /**
   * Балл самой формулы, без поправок на беременность и чувствительность. Есть, только
   * если они сработали. Нужен там, где рядом стоит ответ «Подходит мне?».
   */
  formula?: Pick<
    AnalysisResult,
    'overallScore' | 'scoreParts' | 'algorithmVerdict' | 'scoreExplanation'
  >;
  /**
   * ENG-03: доля распознанных ингредиентов (0..1). При < 0.5 числовой балл
   * не показывается пользователю (scoreWithheld) — оценка была бы гаданием.
   */
  recognitionRate?: number;
  /** Числовой балл скрыт из-за низкого распознавания состава. */
  scoreWithheld?: boolean;
  /** Почему балл скрыт, если дело не в распознавании. */
  withheldBecause?: 'uv-filters';
  algorithmVerdict: string;
  ingredients: Ingredient[];
  scales: AnalysisScale[];
  /**
   * Сервисная шкала безопасности формулы (0..100) для сравнения средств.
   * Не входит в scales: те — взвешенные измерения манифеста анализатора.
   * У офлайн-ветки роль этой метрики играет scales[id='safety'].
   */
  safetyScale?: AnalysisScale;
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
  /**
   * Разбор именно итогового балла: строки складываются в overallScore.
   * Отсутствует у анализов, посчитанных до появления поля (история в IndexedDB).
   */
  scoreParts?: ScorePart[];
  nextSteps?: string[];
  alternativeBlueprints?: AlternativeBlueprint[];
  /** New v2 product overview from ProductProfiler. */
  productProfile?: ProductProfile;
  /** Rich Analyzer Suite sections (P1.1-P1.8) */
  skinTypeFit?: SkinTypeFitAnalysis;
  comedogenicAnalysis?: ComedogenicAnalysis;
  uvProtection?: UVFilterAnalysis;
  fungalAcne?: FungalAcneAnalysis;
  endocrine?: EndocrineAnalysis;
  concentrationAnalysis?: ConcentrationAnalysis;
  analysisConfidence?: MetricConfidence;
  phConflicts?: ReturnType<typeof import('./services/phService').checkPHConflicts>;
  archetype?: import('./services/productArchetypeService').ProductArchetype;
  productFit?: ProductTypeScore;
  routineAnalysis?: IngredientRoutineAnalysis;
  /** Phase 5: Dew point weather context for hair products */
  weatherContext?: {
    tempF: number;
    humidity: number;
    dewPoint: number;
    category: 'very_dry' | 'optimal' | 'high_humidity' | 'very_humid';
    warnings: string[];
    recommendations: string[];
    source: 'api' | 'seasonal_estimate';
  };
  /** Phase 5: Protein vs moisture balance */
  proteinMoistureAnalysis?: {
    ratio: number;
    category: 'protein_heavy' | 'balanced' | 'moisture_heavy';
    risk: 'low' | 'medium' | 'high';
    proteinIngredients: string[];
    moistureIngredients: string[];
    explanation?: string;
    schedule?: string;
  };
  /**
   * Совместимость формулы с типами волос (-1..+1). Это свойство состава, а не
   * пользователя: разбор обязан показывать его одинаково для любого профиля.
   */
  hairTypeFit?: { straight: number; wavy: number; curly: number; coily: number; damaged?: number };

  /** Computed product-level comedogenic index (0-5) */
  comedogenicIndex: number;

  /** Comedogenic risk level based on index */
  comedogenicRisk: 'none' | 'low' | 'moderate' | 'high' | 'very_high';

  /** Smart explanation for overall score */
  scoreExplanation: string;

  pregnancySafety?: 'safe' | 'unsafe' | 'unknown';
  pregnancyUnsafeIngredients?: string[];
  pregnancyUnknownIngredients?: string[];
  /** Известные «осторожно» (UV-фильтры, ароматические аллергены) — не противопоказание. */
  pregnancyCautionIngredients?: string[];
  /**
   * Аромат-аллергены из обязательного к декларации в ЕС списка (COSING
   * `allergenFlag`). Отдельное поле, а не строка в `warnings`: предупреждение
   * должно доходить до экрана, а не оседать в нечитаемом массиве.
   */
  allergens?: string[];

  /**
   * Вещества, запрещённые в косметике ЕС (COSING Annex II — острый риск для здоровья).
   * Структурное поле, а не строка в `warnings`: про них обязана появиться отдельная
   * красная стоп-карточка. Региональные/устаревшие баны и экологические ограничения
   * REACH вынесены в отдельные поля `regionalBanned` и `ecoRestricted`.
   */
  prohibited?: string[];
  /** Региональные / недавние запреты ЕС (Lilial, Lyral, 4-MBC, OTC-активы и т.п.). */
  regionalBanned?: RegulatoryFindingSummary[];
  /** Экологические ограничения ЕС (REACH PBT/vPvB: Cyclomethicone, D5, D6) — безопасно для кожи. */
  ecoRestricted?: RegulatoryFindingSummary[];
  /** Проверка функционального соответствия выбранной категории средства. */
  categoryFit?: import('./services/scoring/categoryFit').CategoryFitResult;

  /**
   * Заявленное назначение средства («зачем я его купил»). Заполняется вручную
   * пользователем на экране результата (гибридный режим) и имеет приоритет над
   * автоопределением. Используется для сверки «маркетинг vs факт».
   */
  declaredClaim?: ProductActionAxis;
  /** Сверка заявленного назначения с фактическим направлением формулы. */
  claimCheck?: ClaimCheck;
  /** Предупреждения о слишком высоких дозах реактивных активов. */
  doseWarnings?: DoseWarning[];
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

export interface User {
  id: number;
  email: string | null;
  authProvider: AuthProvider;
  isPremium: boolean;
  createdAt: string | null;
  profile: UserProfile;
}

export interface FrontScanResult {
  brand: string;
  productName: string;
  productTypeClue: string;
  ingredientsText: string;
}

/**
 * Профиль — источник персонализации ВНЕ разбора состава: «Мэтч», подбор рутины,
 * косметичка. Разбор (анализаторы + нарратив + балл) обязан оставаться
 * независимым от типов кожи/волос из этого среза: тот же INCI даёт тот же вывод
 * независимо от того, заполнен профиль, заполнен наполовину или пропущен.
 * Исключение — safety-состояния (pregnancy / strictMode / allergies): они
 * добавляют предупреждения, а не «подстраивают вкус» оценки.
 */
export interface UserProfile {
  firstName?: string;
  lastName?: string;
  email?: string;
  age?: number;
  gender?: string;
  skinType: SkinType;
  sensitivity: 'low' | 'medium' | 'high';
  concerns: string[];
  allergies?: string[];
  pregnancy: boolean;
  strictMode: boolean;
  /**
   * Фронтенд-флаг «профиль заполнен осознанно» (не в Supabase): скип
   * онбординга оставляет false, выбор типа кожи/целей ставит true.
   */
  personalized?: boolean;
  // ═══════════════════════════════════════════════════════════════
  //  HAIR PROFILE FIELDS — Phase 4 Professional
  // ═══════════════════════════════════════════════════════════════
  hairType?: HairType;
  hairThickness?: HairThickness;
  hairDensity?: HairDensity;
  scalpType?: ScalpType;
  /** Curl chart type (2A–4C) */
  curlType?: CurlType;
  colorTreated?: boolean;
  hairConcerns?: HairConcern[];
  // ═══════════════════════════════════════════════════════════════
  showUnknownIngredients: boolean;
  // FIX #28: aligned with backend VALID_CONCENTRATION_UNITS.
  // 'percent' kept for backward-compat with persisted localStorage state;
  // backend also accepts it after the users.py patch in Block 7.
  concentrationUnit: 'percent' | 'percentage' | 'ratio' | 'ppm';
  showConflicts: boolean;
  /** Островок ухода на главной: развёрнут (по умолчанию) или убран в значок сверху. */
  homeCare?: boolean;
  // Only ru/en translations are currently available
  language: 'ru' | 'en';
  theme: 'light' | 'dark' | 'system';
  /** Syncable cosmetic bag (Phase 1 migration) */
  cosmeticBag?: CosmeticBagItem[];
}

export type AuthProvider = 'email' | 'google' | 'telegram' | 'apple';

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
  isAdmin?: boolean;
  createdAt: string | null;
}

// ===== SMART COSMETIC BAG TYPES =====
export type ProductType =
  | 'cleanser'
  | 'toner'
  | 'serum'
  | 'cream'
  | 'mask'
  | 'spf'
  | 'eye_cream'
  | 'essence'
  | 'ampoule'
  // Лицевые формы, которые экран выбора предлагает, а косметичка раньше не умела
  // хранить: тип приходилось подменять «сывороткой» или «кремом», и разбор
  // уходил не в тот анализатор. Для каждого есть своя категория
  // (src/constants/categories.ts) и своя подпись в i18n (categories.<id>.title).
  | 'exfoliant'
  | 'face_oil'
  | 'retinol'
  | 'spot_treatment'
  | 'shampoo'
  | 'conditioner'
  | 'hair_mask'
  | 'hair_oil'
  | 'hair_serum'
  | 'leave_in'
  | 'scalp_care'
  | 'hair_spf'
  | 'styling'
  | 'scalp_scrub'
  | 'pads'
  | 'other';
export type RoutineType = 'am' | 'pm' | 'shelf';

export type ActiveRequirementMode = 'anyOf' | 'allOf';

export type CosmeticGoal =
  | 'brightening'
  | 'antiaging'
  | 'hydration'
  | 'acne'
  | 'pore_minimizing'
  | 'barrier_repair'
  | 'even_tone'
  | 'soothing'
  | 'firming';

export interface CosmeticBagItem {
  id: string;
  name: string;
  productType: ProductType;
  ingredients: Ingredient[];
  rawComposition?: string;
  isFromCatalog?: boolean;
  catalogProductId?: string;
  /** Immutable provenance of a source-checked catalog formula at the time of saving. */
  catalogFormula?: { sourceUrl: string; checkedAt: string; version: string };
  /**
   * Является ли состав ПОЛНОЙ, сверенной с этикеткой формулой. `true` — ввёл/отсканировал
   * сам пользователь; `false` — состав взят из каталога (только совпавшее подмножество
   * INCI, может быть неполным, позиции не гарантируют полную формулу). Отсутствие —
   * полнота неизвестна. Не даёт выдавать частичный каталожный состав за полную формулу.
   */
  compositionComplete?: boolean;
  addedAt: string;
  timeOfDay: 'am' | 'pm' | 'both' | 'shelf'; // когда использовать
  position?: number; // позиция в рутине для drag&drop
  isPlaceholder?: boolean; // заглушка из шаблона
  archived?: boolean; // помечен как закончившийся
  expiryDate?: string; // срок годности ISO
}

// Conflict between products
export interface RoutineConflict {
  severity: 'critical' | 'warning' | 'info';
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
  importance: 'critical' | 'recommended';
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

// Routine scenarios — separate routine folders, each with its own products.
// Phase 2: a scenario is also a "routine card" — it carries cosmetic goals,
// manual slot overrides and the auto-assembly timestamp.
export interface RoutineScenario {
  id: string;
  name: string;
  items: CosmeticBagItem[];
  createdAt: string;
  /** Cosmetic goals the card is assembled for (empty = no goals yet). */
  goals?: CosmeticGoal[];
  /** Id выбранной рекомендационной карточки (мини-экскурс берётся из неё). */
  comboId?: string;
  /** Когда в последний раз нажимали «Проверить косметичку»: до этого календарь не собирает неделю. */
  analyzedAt?: string;
  /** Ручные правки вечеров дней: генератор недели их не затирает. */
  dayEdits?: Record<
    number,
    { eveningKind?: 'retinoid' | 'exfoliant' | 'support' | 'rest' | 'brightening' | 'hydrating' }
  >;
  /** Manual overrides: routine slot → CosmeticBagItem id. */
  manualOverrides?: Record<string, string>;
  /** ISO timestamp of the last auto-assembly run (undefined = never assembled). */
  autoAssembledAt?: string;
  /** Ключи слотов шаблона, скрытые пользователем («не нужна эта рекомендация»). */
  dismissedSlotKeys?: string[];
  /** Кастомизация слотов шаблона: slotKey → желаемый тип/активы. */
  slotEdits?: Record<string, import('./services/routine/types').SlotEdit>;
}

// Usage tracking for progress
export interface ProductUsageLog {
  productId: string;
  date: string;
  timeOfDay: 'am' | 'pm';
  skipped: boolean;
  reaction?: 'none' | 'mild' | 'moderate' | 'severe';
  notes?: string;
}

// Routine Intelligence layer — added in v2 of the cosmetic-bag analysis.
export interface ActiveOverlap {
  activeClass: string;
  labelRu: string;
  products: string[];
  severity: 'low' | 'medium' | 'high';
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
  severity: 'low' | 'medium' | 'high';
}

export interface SeasonalAdvice {
  season: 'winter' | 'spring' | 'summer' | 'autumn';
  notes: string[];
}

export interface RoutineIntelligence {
  overlaps: ActiveOverlap[];
  amLayering: LayeringStep[];
  pmLayering: LayeringStep[];
  photostabilityWarnings: PhotostabilityWarning[];
  seasonal: SeasonalAdvice | null;
}

// Inline analysis result for the live cosmetic bag view
export interface InlineRoutineAnalysis {
  health: 'green' | 'yellow' | 'red';
  healthLabel: string;
  healthLabelCount?: number;
  conflicts: RoutineConflict[];
  synergies: RoutineSynergy[];
  missingSteps: MissingStep[];
  duplicateActives: { name: string; products: string[] }[];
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
    importance: 'critical' | 'recommended' | 'optional';
    reason: string;
  }[];
  duplicateActives: { name: string; count: number; products: string[] }[];
  recommendations: string[];
  aiConclusion?: string;
}

// ═══════════════════════════════════════════════════════════════
//  PRODUCT ANALYSIS ARCHITECTURE (Phase 2+)
// ═══════════════════════════════════════════════════════════════

export * from './types/productAnalysis';

export type IngredientCategory =
  | 'active'
  | 'emollient'
  | 'surfactant'
  | 'uv_filter'
  | 'antioxidant'
  | 'soothing'
  | 'humectant'
  | 'peptide'
  | 'protein'
  | 'amino_acid'
  | 'botanical'
  | 'preservative'
  | 'emulsifier'
  | 'fragrance'
  | 'silicone'
  | 'additive'
  | 'moisturizer'
  | 'other';

export type IngredientRating = 'good' | 'warning' | 'bad' | 'unknown' | 'neutral';

/**
 * Уровень достоверности записи/значения (Волна 0 — «честные уровни»).
 * - `expert`        — курируемая запись в ingredient-knowledge.json (точное имя/синоним).
 * - `class_inferred`— значение унаследовано от класса/семейства по regex (пептиды, ферменты);
 *                     это предположение о классе, а НЕ верифицированный факт об ингредиенте.
 * - `registry_only` — только реестр COSING (имя/категория/функции), без экспертной оценки.
 */
export type EvidenceTier = 'expert' | 'class_inferred' | 'registry_only';

/** Структурированный конфликт (сохраняет причину и тяжесть, а не только имя). */
export interface IngredientConflict {
  with: string;
  reason?: string;
  reasonEn?: string;
  severity?: 'low' | 'medium' | 'high';
}

/** Структурированная синергия. */
export interface IngredientSynergy {
  with: string;
  reason?: string;
  reasonEn?: string;
}

export interface IngredientInteractions {
  conflicts: IngredientConflict[];
  synergies: IngredientSynergy[];
}

/** Official EU Cosmetics Regulation Annex entry attached to a matched INCI. */
export interface RegulatoryRestriction {
  annex: 'II' | 'III' | 'V' | 'VI';
  referenceNumber: string;
  casNumbers: string[];
  ecNumbers: string[];
  maximumConcentration: string;
  productTypes: string;
  conditions: string;
}

/** Происхождение данных (для честного бейджа и аудита). */
export interface IngredientProvenance {
  source?: string;
  evidenceGrade?: string;
  lastReviewed?: string;
}

export interface SkinTypeFit {
  oily: number; // +1 = beneficial, 0 = neutral, -1 = harmful
  dry: number;
  sensitive: number;
  acne: number;
}

// ═══════════════════════════════════════════════════════════════
//  HAIR-SPECIFIC FIT INTERFACES — Phase 4 Professional
// ═══════════════════════════════════════════════════════════════

export interface HairTypeFit {
  straight: number; // -1 to +1
  wavy: number;
  curly: number;
  coily: number;
  damaged?: number; // optional for protein treatment
}

export interface ScalpTypeFit {
  dry: number; // -1 to +1
  oily: number;
  normal: number;
  sensitive: number;
  dandruff: number;
}

export interface IngredientDBEntry {
  id?: string;
  name: string;
  aliases: string[];
  category: IngredientCategory;
  rating: IngredientRating;
  pregnancySafe: boolean | null;
  pregnancyCaution?: boolean | null;
  comedogenic: number | null; // 0–5 scale
  functions: string[];
  conflicts: string[];
  synergies: string[];
  /**
   * Заявленная польза из курированной базы (concern-теги). Нужна не для
   * косметических обещаний, а как различение «актив vs технологический
   * компонент»: у соли и загустителя базовых функций нет, но и bestFor пуст.
   */
  bestFor?: string[];
  /**
   * ENG-08: отсутствие поля = НЕТ данных о совместимости с типом кожи.
   * Раньше всем 36k записей подставлялся DEFAULT_SKIN_FIT из нулей, и
   * confidence считал его доказательством данных (уверенность 95–100%).
   */
  skinTypeFit?: SkinTypeFit;
  uvFilterGeneration: number | null; // 1=legacy, 2=acceptable, 3=modern
  minEffectivePct: number | null; // minimum % for efficacy
  maxSafePct: number | null; // safety ceiling %
  typicalConcentration: string;
  fungalAcneSafe: boolean | null;
  endocrineDisruptor: boolean | null;
  carcinogenFlag: boolean | null;
  allergenFlag: boolean | null;
  /** CAS / EC identifiers from the CosIng inventory and Annex tables. */
  casNumbers?: string[];
  ecNumbers?: string[];
  regulatoryRestrictions?: RegulatoryRestriction[];
  /** Preservative releases formaldehyde; this is not an IARC carcinogen flag. */
  formaldehydeReleaser?: boolean | null;
  /**
   * Вещество числится в COSING Annex II — списке запрещённых в косметике ЕС.
   * Ставится на загрузке данных (`applyAnnexIIProhibition`), а не из курированного
   * оверлея: источник — официальный экспорт регулятора. Без этого флага
   * гидрохинон, ртуть и бензол приезжали из реестра с рейтингом `good`,
   * потому что он выводится из присутствия в COSING (замер 18.10.2026).
   */
  prohibitedFlag?: boolean;
  /** 4-tier regulatory severity classification (banned_health / regional_eu_ban / eco_restricted / concentration_restricted). */
  regulatoryTier?:
    | 'banned_health'
    | 'regional_eu_ban'
    | 'eco_restricted'
    | 'concentration_restricted';

  // ═══════════════════════════════════════════════════════════════
  //  HAIR-SPECIFIC FIELDS — Phase 4 Professional
  // ═══════════════════════════════════════════════════════════════
  hairFunctions?: string[]; // 'cleansing', 'conditioning', 'moisturizing', etc.
  scalpIrritant?: boolean; // Раздражает кожу головы?
  hairTypeFit?: HairTypeFit; // Совместимость с типом волос
  scalpTypeFit?: ScalpTypeFit; // Совместимость с типом кожи головы
  sulfateFree?: boolean; // Sulfate-free?
  waterSoluble?: boolean; // Водорастворимый?
  filmForming?: boolean; // Образует плёнку?
  dhtBlocker?: boolean; // Блокирует DHT?
  proteinSensitive?: boolean; // Чувствителен к протеинам?
  fungalScalpSafe?: boolean; // Безопасен для грибковой кожи?

  description: string;
  notes: string;
  source: string;
  tier: number; // 1=master, 2=rule, 3=raw
  /**
   * `verified` теперь означает «подтверждено экспертом», а не «есть в реестре».
   * true только при evidenceTier === 'expert'. COSING-записи по умолчанию false.
   */
  verified: boolean;
  /** Уровень достоверности (см. EvidenceTier). Драйвер честных бейджей в UI. */
  evidenceTier?: EvidenceTier;
  /** Структурированные конфликты/синергии с причинами и тяжестью (не теряются при декоде). */
  interactions?: IngredientInteractions;
  /** Происхождение курируемых данных. */
  provenance?: IngredientProvenance;

  // Precomputed lowercase lookups (filled by cosingDecode) so the search hot
  // path never allocates strings per query.
  nameLower?: string;
  descLower?: string;
  aliasesLower?: string[];
}

// For backward compatibility during migration
export interface LegacyIngredientDBEntry {
  id?: string;
  name: string;
  rating: 'good' | 'warning' | 'bad';
  category: string;
  description: string;
  functions: string[];
  pregnancySafe: boolean;
  comedogenic: number | null;
  conflicts: string[];
  synergies: string[];
  typicalConcentration: string;
  notes: string;
  aliases?: string[];
}

export interface SearchFilters {
  category?: IngredientCategory;
  pregnancySafe?: boolean;
  fungalAcneSafe?: boolean;
  comedogenicMax?: number;
  rating?: IngredientRating;
}

export type IngredientCategory =
  | "active"
  | "emollient"
  | "surfactant"
  | "uv_filter"
  | "antioxidant"
  | "soothing"
  | "humectant"
  | "peptide"
  | "protein"
  | "amino_acid"
  | "botanical"
  | "preservative"
  | "emulsifier"
  | "fragrance"
  | "silicone"
  | "additive"
  | "moisturizer"
  | "other";

export type IngredientRating = "good" | "warning" | "bad" | "unknown" | "neutral";

export interface SkinTypeFit {
  oily: number;      // +1 = beneficial, 0 = neutral, -1 = harmful
  dry: number;
  sensitive: number;
  acne: number;
}

// ═══════════════════════════════════════════════════════════════
//  HAIR-SPECIFIC FIT INTERFACES — Phase 4 Professional
// ═══════════════════════════════════════════════════════════════

export interface HairPorosityFit {
  low: number;       // -1 to +1
  medium: number;
  high: number;
}

export interface HairTypeFit {
  straight: number;  // -1 to +1
  wavy: number;
  curly: number;
  coily: number;
  damaged?: number;  // optional for protein treatment
}

export interface ScalpTypeFit {
  dry: number;       // -1 to +1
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
  comedogenic: number | null;       // 0–5 scale
  functions: string[];
  conflicts: string[];
  synergies: string[];
  skinTypeFit: SkinTypeFit;
  uvFilterGeneration: number | null; // 1=legacy, 2=acceptable, 3=modern
  minEffectivePct: number | null;   // minimum % for efficacy
  maxSafePct: number | null;         // safety ceiling %
  typicalConcentration: string;
  fungalAcneSafe: boolean | null;
  endocrineDisruptor: boolean | null;
  carcinogenFlag: boolean | null;
  allergenFlag: boolean | null;
  
  // ═══════════════════════════════════════════════════════════════
  //  HAIR-SPECIFIC FIELDS — Phase 4 Professional
  // ═══════════════════════════════════════════════════════════════
  hairFunctions?: string[];           // 'cleansing', 'conditioning', 'moisturizing', etc.
  scalpIrritant?: boolean;             // Раздражает кожу головы?
  hairPorosityFit?: HairPorosityFit;  // Совместимость с пористостью
  hairTypeFit?: HairTypeFit;          // Совместимость с типом волос
  scalpTypeFit?: ScalpTypeFit;        // Совместимость с типом кожи головы
  sulfateFree?: boolean;              // Sulfate-free?
  waterSoluble?: boolean;             // Водорастворимый?
  filmForming?: boolean;              // Образует плёнку?
  dhtBlocker?: boolean;               // Блокирует DHT?
  proteinSensitive?: boolean;         // Чувствителен к протеинам?
  fungalScalpSafe?: boolean;          // Безопасен для грибковой кожи?
  
  description: string;
  notes: string;
  source: string;
  tier: number;                       // 1=master, 2=rule, 3=raw
  verified: boolean;
}

// For backward compatibility during migration
export interface LegacyIngredientDBEntry {
  id?: string;
  name: string;
  rating: "good" | "warning" | "bad";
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

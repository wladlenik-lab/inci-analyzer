/**
 * Analysis result types for P1.x analyzer suite.
 */

import type { MasterEntry } from '../known-database.js';

export type SkinType = 'oily' | 'dry' | 'sensitive' | 'acne';
export type ProductCategory = 'cleanser' | 'serum' | 'moisturizer' | 'sunscreen' | 'toner' | 'mask' | 'exfoliant' | 'eye cream' | 'other';

/* ── P1.1 Skin-type scoring ── */
export interface SkinTypeScore {
  skinType: SkinType;
  score: number; // -1 (bad) to +1 (good), 0 = neutral
  rating: 'excellent' | 'good' | 'neutral' | 'poor' | 'avoid';
  contributors: { ingredient: string; impact: number; reason: string }[];
}

/* ── P1.2 Comedogenic analysis ── */
export interface ComedogenicAnalysis {
  productIndex: number; // weighted average 0–5
  riskLevel: 'none' | 'low' | 'moderate' | 'high' | 'very_high';
  flaggedIngredients: { name: string; rating: number }[];
  summary: string;
}

/* ── P1.3 UV filter analysis ── */
export interface UVFilterAnalysis {
  hasUVFilters: boolean;
  filters: {
    name: string;
    generation: number;
    type: 'mineral' | 'chemical';
    uvb: boolean;
    uva: boolean;
    stable: boolean;
    reefSafe: boolean;
    endocrineRisk: boolean;
  }[];
  coverage: 'none' | 'uvb_only' | 'uva_only' | 'broad_spectrum' | 'broad_spectrum_mineral';
  stability: 'stable' | 'unstable' | 'mixed';
  hasMineral: boolean;
  hasChemical: boolean;
  badFilters: string[]; // oxybenzone, octinoxate, etc.
  summary: string;
}

/* ── P1.4 Concentration detection ── */
export interface ParsedConcentration {
  ingredient: string;
  rawValue: string;
  numericValue: number | null; // percentage
  unit: '%' | 'ppm' | 'mg/g' | 'unknown';
  confidence: 'high' | 'medium' | 'low';
}

/* ── P1.5 Fungal acne safety ── */
export interface FungalAcneAnalysis {
  isSafe: boolean;
  flaggedIngredients: { name: string; reason: string }[];
  summary: string;
}

/* ── P1.6 Endocrine disruptor flags ── */
export interface EndocrineAnalysis {
  hasDisruptors: boolean;
  disruptors: { name: string; severity: 'high' | 'medium' | 'low'; note: string }[];
  severityScore: number; // 0–10
  summary: string;
}

/* ── P1.7 Routine analysis ── */
export interface RoutineConflict {
  type: 'dangerous' | 'ineffective' | 'irritating' | 'redundant';
  ingredientsA: string[];
  ingredientsB: string[];
  message: string;
  severity: 'high' | 'medium' | 'low';
}

export interface RoutineAnalysis {
  productsAnalyzed: number;
  conflicts: RoutineConflict[];
  duplicates: { ingredient: string; count: number; products: string[] }[];
  missingSteps: string[];
  goodSynergies: { ingredients: string[]; message: string }[];
  summary: string;
}

/* ── P1.8 Product-type scoring ── */
export interface ProductTypeScore {
  category: ProductCategory;
  fitScore: number; // 0–100
  requiredPresent: string[];
  requiredMissing: string[];
  niceToHavePresent: string[];
  niceToHaveMissing: string[];
  redFlags: string[];
  summary: string;
}

/* ── P1.9 Structured report ── */
export interface StructuredReport {
  timestamp: string;
  version: string;
  productName?: string;
  ingredientsAnalyzed: number;
  sections: {
    safety: {
      overallRating: 'excellent' | 'good' | 'moderate' | 'poor';
      pregnancySafe: boolean | null;
      endocrineRisk: boolean;
      carcinogenRisk: boolean;
      allergenRisk: boolean;
      notes: string[];
    };
    skinTypeFit: Record<SkinType, SkinTypeScore>;
    comedogenic: ComedogenicAnalysis;
    uvProtection: UVFilterAnalysis;
    fungalAcne: FungalAcneAnalysis;
    endocrine: EndocrineAnalysis;
    concentration: {
      detected: ParsedConcentration[];
      keyActives: { name: string; estimatedPct: string; withinRange: boolean | null }[];
    };
    conflictsAndSynergies: {
      conflicts: string[];
      synergies: string[];
    };
    productFit: ProductTypeScore | null;
  };
  overallScore: number; // 0–100
  verdict: string;
}

/* ── Shared ingredient wrapper ── */
export interface AnalyzedIngredient {
  name: string;
  displayName: string;
  entry: MasterEntry | null; // null if not in known database
  parsedConcentration: ParsedConcentration | null;
}

/**
 * types.ts — shared types for the «Мэтч» client layer (plan Step 1).
 *
 * CompactProduct from productsCompile is the on-disk shape; the client layer
 * treats it as MatchProduct. All matching logic is pure/deterministic — no LLM.
 */
import type { BudgetTier, CompactProduct, MatchCategoryId } from './productsCompile';

export type { BudgetTier, MatchCategoryId };

/** Alias kept for plan compatibility (MatchCategory === MatchCategoryId). */
export type MatchCategory = MatchCategoryId;

/** A product as consumed by the Match UI. */
export type MatchProduct = CompactProduct;

/** Relevant profile facts for matching (subset of UserProfile). */
export interface MatchProfileContext {
  pregnancy: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  strictMode: boolean;
  allergies?: string[];
  /** App concern keys (onboarding goals), mapped to knowledge `bestFor` tags. */
  concerns?: string[];
  /** Hair concern keys (UserProfile.hairConcerns) for hair goal seeding. */
  hairConcerns?: string[];
  colorTreated?: boolean;
  /**
   * Порядок равных по запросу средств под этого человека: что ему близко и что он
   * уже видел. Состав выдачи и совпадение с запросом это не меняет.
   */
  personal?: { weight: (product: MatchProduct) => number; seed: string };
}

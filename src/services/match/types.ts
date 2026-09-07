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

export type SwipeCardKind = 'ingredient' | 'trait';

/**
 * One swipeable card. Step 2 fills the catalog with copy/palettes; the
 * engine-facing shape is fixed here.
 */
export interface SwipeCard {
  id: string;
  kind: SwipeCardKind;
  /** Canonical INCI name (ingredient card) or trait id (trait card). */
  ref: string;
  /** Categories where the card may appear; empty/undefined = all. */
  categories?: MatchCategoryId[];
}

/** Accumulated swipe decisions for one session. Ingredient names are the
 *  canonical INCI ids used in MatchProduct.ci; trait ids match MatchProduct.tr. */
export interface SwipeConstraints {
  /** Liked ingredient cards (canonical INCI names). */
  likes: string[];
  /** Disliked ingredient cards (canonical INCI names). */
  dislikes: string[];
  /** Liked trait cards — become must-have filters (relaxable). */
  traitLikes: string[];
  /** Disliked trait cards — informational only (user just doesn't care). */
  traitDislikes: string[];
}

export const EMPTY_CONSTRAINTS: SwipeConstraints = {
  likes: [],
  dislikes: [],
  traitLikes: [],
  traitDislikes: [],
};

/** Relevant profile facts for matching (subset of UserProfile). */
export interface MatchProfileContext {
  pregnancy: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  strictMode: boolean;
  allergies?: string[];
  /** App concern keys (onboarding goals), mapped to knowledge `bestFor` tags. */
  concerns?: string[];
}

/** One ranked result with the honest "X/Y of your choices" metric. */
export interface MatchResult {
  product: MatchProduct;
  /** Scoring points (internal ordering only — never shown as "probability"). */
  score: number;
  /** Liked ingredients (and traits) actually present in this product. */
  matchedChoices: string[];
  /** Total user choices considered (ingredient likes + trait likes). */
  totalChoices: number;
}

/** What relaxConstraints() removed to escape an empty result set. */
export interface RelaxedConstraint {
  kind: 'trait';
  id: string;
}

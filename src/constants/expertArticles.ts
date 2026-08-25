/**
 * expertArticles.ts
 *
 * Quality rule-based expert advice engine for cosmetic analysis.
 * Provides personalized tips, ingredient guides, and safety warnings
 * integrated with the ResultScreen analysis flow.
 *
 * Architecture:
 * - expertTips: Static database of categorized tips referenced by i18n keys
 * - generatePersonalizedTip(): Generates a context-aware tip from current analysis + user profile
 * - getArticleByIds(): Returns full articles filtered by analysis context
 * - NO hardcoded Russian text — all strings via t() at render time
 */

export type AdviceCategory =
  | 'ingredient_spotlight'
  | 'routine_order'
  | 'safety_warning'
  | 'personalization'
  | 'seasonal'
  | 'conflict_resolution';

/** A single expert tip — data-only, no display strings */
export interface ExpertTip {
  id: string;
  /** i18n key prefix — the tip title */
  titleKey: string;
  /** i18n key prefix — the tip body text */
  bodyKey: string;
  category: AdviceCategory;
  /** Trigger tags: if analysis ingredients/tags intersect these, this tip is relevant */
  triggerTags: string[];
  /** Relevance weight (higher = more important contextually) */
  weight: number;
  /** When true, this tip should only show once per session */
  oncePerSession: boolean;
}

/**
 * Expert tips database.
 * All display strings are i18n keys resolved via useTranslation() at render time:
 *   t(`expertTips.title.${tip.titleKey}`)
 *   t(`expertTips.body.${tip.bodyKey}`)
 */
export const expertTips: ExpertTip[] = [
  // ═══════════════════════════════════════════════════════════════════
  //  1. INGREDIENT SPOTLIGHT — education about detected key actives
  // ═══════════════════════════════════════════════════════════════════
  {
    id: 'spotlight_retinol',
    titleKey: 'retinol',
    bodyKey: 'retinol',
    category: 'ingredient_spotlight',
    triggerTags: ['retinol', 'retinaldehyde', 'tretinoin', 'adapalene', 'tazarotene'],
    weight: 10,
    oncePerSession: true,
  },
  {
    id: 'spotlight_vitamin_c',
    titleKey: 'vitamin_c',
    bodyKey: 'vitamin_c',
    category: 'ingredient_spotlight',
    triggerTags: [
      'ascorbic acid',
      'ascorbyl glucoside',
      'tetrahexyldecyl ascorbate',
      'sodium ascorbyl phosphate',
      'magnesium ascorbyl phosphate',
    ],
    weight: 8,
    oncePerSession: false,
  },
  {
    id: 'spotlight_niacinamide',
    titleKey: 'niacinamide',
    bodyKey: 'niacinamide',
    category: 'ingredient_spotlight',
    triggerTags: ['niacinamide', 'nicotinamide'],
    weight: 7,
    oncePerSession: false,
  },
  {
    id: 'spotlight_ceramides',
    titleKey: 'ceramides',
    bodyKey: 'ceramides',
    category: 'ingredient_spotlight',
    triggerTags: ['ceramide', 'ceramide np', 'ceramide ap', 'ceramide eop'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'spotlight_acids',
    titleKey: 'aha_bha',
    bodyKey: 'aha_bha',
    category: 'ingredient_spotlight',
    triggerTags: [
      'glycolic acid',
      'lactic acid',
      'mandelic acid',
      'salicylic acid',
      'aha',
      'bha',
      'pha',
    ],
    weight: 8,
    oncePerSession: true,
  },
  {
    id: 'spotlight_squalane',
    titleKey: 'squalane',
    bodyKey: 'squalane',
    category: 'ingredient_spotlight',
    triggerTags: ['squalane', 'squalene'],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'spotlight_panthenol',
    titleKey: 'panthenol',
    bodyKey: 'panthenol',
    category: 'ingredient_spotlight',
    triggerTags: ['panthenol', 'dexpanthenol'],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'spotlight_centella',
    titleKey: 'centella',
    bodyKey: 'centella',
    category: 'ingredient_spotlight',
    triggerTags: [
      'centella asiatica',
      'madecassoside',
      'asiaticoside',
      'madecassic acid',
      'asiatic acid',
    ],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'spotlight_hydrolyzed_ha',
    titleKey: 'hyaluronic_acid',
    bodyKey: 'hyaluronic_acid',
    category: 'ingredient_spotlight',
    triggerTags: [
      'hyaluronic acid',
      'sodium hyaluronate',
      'hydrolyzed hyaluronic acid',
      'acetylated hyaluronate',
    ],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'spotlight_zinc_oxide',
    titleKey: 'zinc_oxide',
    bodyKey: 'zinc_oxide',
    category: 'ingredient_spotlight',
    triggerTags: ['zinc oxide'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'spotlight_titanium_dioxide',
    titleKey: 'titanium_dioxide',
    bodyKey: 'titanium_dioxide',
    category: 'ingredient_spotlight',
    triggerTags: ['titanium dioxide'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'spotlight_arbutin',
    titleKey: 'arbutin',
    bodyKey: 'arbutin',
    category: 'ingredient_spotlight',
    triggerTags: ['arbutin', 'alpha-arbutin', 'beta-arbutin', 'deoxyarbutin'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'spotlight_tranexamic_acid',
    titleKey: 'tranexamic_acid',
    bodyKey: 'tranexamic_acid',
    category: 'ingredient_spotlight',
    triggerTags: ['tranexamic acid'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'spotlight_glycerin',
    titleKey: 'glycerin',
    bodyKey: 'glycerin',
    category: 'ingredient_spotlight',
    triggerTags: ['glycerin', 'glycerol'],
    weight: 4,
    oncePerSession: false,
  },
  {
    id: 'spotlight_urea',
    titleKey: 'urea',
    bodyKey: 'urea',
    category: 'ingredient_spotlight',
    triggerTags: ['urea'],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'spotlight_allantoin',
    titleKey: 'allantoin',
    bodyKey: 'allantoin',
    category: 'ingredient_spotlight',
    triggerTags: ['allantoin'],
    weight: 5,
    oncePerSession: false,
  },

  // ═══════════════════════════════════════════════════════════════════
  //  2. ROUTINE ORDER — best practices for layering
  // ═══════════════════════════════════════════════════════════════════
  {
    id: 'routine_order_actives',
    titleKey: 'routine_actives',
    bodyKey: 'routine_actives',
    category: 'routine_order',
    triggerTags: ['routine_actives_trigger'],
    weight: 7,
    oncePerSession: true,
  },
  {
    id: 'routine_order_spf',
    titleKey: 'routine_spf',
    bodyKey: 'routine_spf',
    category: 'routine_order',
    triggerTags: ['spf', 'uv_protection', 'uv filter'],
    weight: 9,
    oncePerSession: false,
  },
  {
    id: 'routine_order_double_cleanse',
    titleKey: 'double_cleanse',
    bodyKey: 'double_cleanse',
    category: 'routine_order',
    triggerTags: ['double_cleanse_trigger'],
    weight: 5,
    oncePerSession: false,
  },

  // ═══════════════════════════════════════════════════════════════════
  //  3. SAFETY WARNINGS — triggered by detected risks
  // ═══════════════════════════════════════════════════════════════════
  {
    id: 'warning_pregnancy_retinol',
    titleKey: 'pregnancy_retinol',
    bodyKey: 'pregnancy_retinol',
    category: 'safety_warning',
    triggerTags: ['pregnancy_warning_retinol'],
    weight: 10,
    oncePerSession: true,
  },
  {
    id: 'warning_pregnancy_sa',
    titleKey: 'pregnancy_sa',
    bodyKey: 'pregnancy_sa',
    category: 'safety_warning',
    triggerTags: ['pregnancy_warning_bha'],
    weight: 8,
    oncePerSession: true,
  },
  {
    id: 'warning_endocrine',
    titleKey: 'endocrine',
    bodyKey: 'endocrine',
    category: 'safety_warning',
    triggerTags: ['endocrine', 'endocrine_disruptor'],
    weight: 9,
    oncePerSession: false,
  },
  {
    id: 'warning_fragrance_sensitive',
    titleKey: 'fragrance_sensitive',
    bodyKey: 'fragrance_sensitive',
    category: 'safety_warning',
    triggerTags: ['fragrance_sensitive_trigger'],
    weight: 7,
    oncePerSession: false,
  },
  {
    id: 'warning_comedogenic',
    titleKey: 'comedogenic',
    bodyKey: 'comedogenic',
    category: 'safety_warning',
    triggerTags: ['comedogenic_trigger'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'warning_high_active_count',
    titleKey: 'high_active_count',
    bodyKey: 'high_active_count',
    category: 'safety_warning',
    triggerTags: ['high_active_count_trigger'],
    weight: 6,
    oncePerSession: false,
  },

  // ═══════════════════════════════════════════════════════════════════
  //  4. PERSONALIZATION — skin-type / concern matched advice
  // ═══════════════════════════════════════════════════════════════════
  {
    id: 'personal_dry_lack_moisturizer',
    titleKey: 'dry_lack_moisture',
    bodyKey: 'dry_lack_moisture',
    category: 'personalization',
    triggerTags: ['skin_dry', 'moisturizer_needed'],
    weight: 8,
    oncePerSession: false,
  },
  {
    id: 'personal_oily_lack_sebum_control',
    titleKey: 'oily_lack_sebum',
    bodyKey: 'oily_lack_sebum',
    category: 'personalization',
    triggerTags: ['skin_oily', 'sebum_control_needed'],
    weight: 8,
    oncePerSession: false,
  },
  {
    id: 'personal_sensitive_soothe',
    titleKey: 'sensitive_soothe',
    bodyKey: 'sensitive_soothe',
    category: 'personalization',
    triggerTags: ['skin_sensitive', 'irritant_risk'],
    weight: 9,
    oncePerSession: false,
  },
  {
    id: 'personal_hair_heat_protection',
    titleKey: 'hair_heat',
    bodyKey: 'hair_heat',
    category: 'personalization',
    triggerTags: ['hair_concern_heat'],
    weight: 7,
    oncePerSession: false,
  },
  {
    id: 'personal_hair_protein_overload',
    titleKey: 'hair_protein',
    bodyKey: 'hair_protein',
    category: 'personalization',
    triggerTags: ['hair_protein_overload'],
    weight: 8,
    oncePerSession: false,
  },

  // ═══════════════════════════════════════════════════════════════════
  //  5. SEASONAL — month-aware advice
  // ═══════════════════════════════════════════════════════════════════
  {
    id: 'seasonal_winter',
    titleKey: 'winter',
    bodyKey: 'winter',
    category: 'seasonal',
    triggerTags: ['season_winter'],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'seasonal_spring',
    titleKey: 'spring',
    bodyKey: 'spring',
    category: 'seasonal',
    triggerTags: ['season_spring'],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'seasonal_summer',
    titleKey: 'summer',
    bodyKey: 'summer',
    category: 'seasonal',
    triggerTags: ['season_summer'],
    weight: 5,
    oncePerSession: false,
  },
  {
    id: 'seasonal_autumn',
    titleKey: 'autumn',
    bodyKey: 'autumn',
    category: 'seasonal',
    triggerTags: ['season_autumn'],
    weight: 5,
    oncePerSession: false,
  },

  // ═══════════════════════════════════════════════════════════════════
  //  6. CONFLICT RESOLUTION — detected ingredient conflicts
  // ═══════════════════════════════════════════════════════════════════
  {
    id: 'conflict_retinol_acid',
    titleKey: 'conflict_retinol_acid',
    bodyKey: 'conflict_retinol_acid',
    category: 'conflict_resolution',
    triggerTags: ['conflict_retinol_with_acid'],
    weight: 9,
    oncePerSession: true,
  },
  {
    id: 'conflict_vitc_niacinamide',
    titleKey: 'conflict_vitc_niacinamide',
    bodyKey: 'conflict_vitc_niacinamide',
    category: 'conflict_resolution',
    triggerTags: ['conflict_vitc_with_niacinamide'],
    weight: 6,
    oncePerSession: false,
  },
  {
    id: 'conflict_bpo_retinol',
    titleKey: 'conflict_bpo_retinol',
    bodyKey: 'conflict_bpo_retinol',
    category: 'conflict_resolution',
    triggerTags: ['conflict_bpo_with_retinol'],
    weight: 9,
    oncePerSession: true,
  },
  {
    id: 'conflict_peptide_acid',
    titleKey: 'conflict_peptide_acid',
    bodyKey: 'conflict_peptide_acid',
    category: 'conflict_resolution',
    triggerTags: ['conflict_peptide_with_acid'],
    weight: 7,
    oncePerSession: false,
  },
];

// ─────────────────────────────────────────────────────────────────
//  HELPERS — rule-based tip selection
// ─────────────────────────────────────────────────────────────────

export interface AnalysisContext {
  /** Lowercased ingredient names detected in the analysis */
  detectedIngredients: string[];
  /** Warning strings from the analysis engine */
  warnings: string[];
  /** User profile flags */
  isPregnant: boolean;
  skinType: string;
  sensitivity: string;
  concerns: string[];
  /** Product type */
  productType: string;
  /** Cosmetic bag items for routine context */
  cosmeticBagTypes: string[];
  /** Comedogenic ingredients found */
  comedogenic: Array<{ name: string; rating: number }>;
}

/**
 * Build trigger tags from analysis context.
 */
function buildTriggerTags(ctx: AnalysisContext): Set<string> {
  const tags = new Set<string>();
  const ing = ctx.detectedIngredients.map((n) => n.toLowerCase());

  // ── Ingredient matches ──
  for (const tip of expertTips) {
    for (const tTag of tip.triggerTags) {
      if (ing.some((name) => name.includes(tTag))) {
        tags.add(tTag);
      }
    }
  }

  // ── Strategic triggers ──
  const hasRetinoid = ing.some(
    (n) =>
      n.includes('retinol') ||
      n.includes('tretinoin') ||
      n.includes('adapalene') ||
      n.includes('tazarotene'),
  );
  const hasAcid = ing.some(
    (n) =>
      (n.includes('acid') && !n.includes('hyaluronic') && !n.includes('amino')) ||
      n.includes('aha') ||
      n.includes('bha'),
  );
  const hasBPO = ing.some((n) => n.includes('benzoyl peroxide'));
  const hasVC = ing.some(
    (n) => n.includes('ascorbic') || n.includes('ascorbyl') || n.includes('tetrahexyldecyl'),
  );
  const hasNiacinamide = ing.some((n) => n.includes('niacinamide') || n.includes('nicotinamide'));
  const hasPeptide = ing.some((n) => n.includes('peptide'));
  const activeCount = ing.filter(
    (n) =>
      n.includes('retinol') ||
      n.includes('acid') ||
      n.includes('ascorbic') ||
      n.includes('niacinamide') ||
      n.includes('peptide'),
  ).length;

  if (hasRetinoid && hasAcid) tags.add('conflict_retinol_with_acid');
  if (hasVC && hasNiacinamide) tags.add('conflict_vitc_with_niacinamide');
  if (hasBPO && hasRetinoid) tags.add('conflict_bpo_with_retinol');
  if (hasPeptide && hasAcid) tags.add('conflict_peptide_with_acid');
  if (activeCount >= 5) tags.add('high_active_count_trigger');
  if (hasRetinoid && ctx.isPregnant) tags.add('pregnancy_warning_retinol');
  if (hasAcid && ctx.isPregnant) tags.add('pregnancy_warning_bha');

  if (
    ctx.skinType === 'dry' &&
    !ctx.cosmeticBagTypes.some((t) => ['cream', 'essence', 'moisturizer'].includes(t))
  ) {
    tags.add('skin_dry');
    tags.add('moisturizer_needed');
  }
  if (
    ctx.skinType === 'oily' &&
    !ing.some((n) => n.includes('niacinamide') || n.includes('zinc'))
  ) {
    tags.add('skin_oily');
    tags.add('sebum_control_needed');
  }
  if (ctx.sensitivity === 'high') {
    tags.add('skin_sensitive');
    tags.add('fragrance_sensitive_trigger');
  }

  if (ctx.comedogenic.some((c) => c.rating >= 4)) tags.add('comedogenic_trigger');

  if (ctx.concerns.includes('heat_protection')) tags.add('hair_concern_heat');
  if (ctx.concerns.includes('breakage') || ctx.concerns.includes('protein_sensitive'))
    tags.add('hair_protein_overload');

  // ── Product type triggers ──
  if (ctx.productType === 'spf' || ctx.productType === 'hair_spf') tags.add('spf');
  else tags.add('routine_actives_trigger');

  // ── Seasonal ──
  const month = new Date().getMonth();
  if (month <= 1 || month === 11) tags.add('season_winter');
  else if (month <= 4) tags.add('season_spring');
  else if (month <= 7) tags.add('season_summer');
  else tags.add('season_autumn');

  return tags;
}

/**
 * Generate personalized expert tip for the current analysis context.
 * Returns the best-matching tip or null if nothing relevant found.
 */
export function pickExpertTip(ctx: AnalysisContext): ExpertTip | null {
  const tags = buildTriggerTags(ctx);

  // Score all tips
  const scored = expertTips
    .map((tip) => {
      const matchCount = tip.triggerTags.filter((t) => tags.has(t)).length;
      return { tip, score: matchCount > 0 ? matchCount * tip.weight : 0 };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return null;

  // Pick the best tip
  return scored[0].tip;
}

/**
 * Generate multiple tips for a detail view (up to `limit`).
 */
export function pickExpertTips(ctx: AnalysisContext, limit = 3): ExpertTip[] {
  const tags = buildTriggerTags(ctx);

  // Score all tips
  const scored = expertTips
    .map((tip) => {
      const matchCount = tip.triggerTags.filter((t) => tags.has(t)).length;
      return { tip, score: matchCount > 0 ? matchCount * tip.weight : 0 };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) return [];

  // Deduplicate by category (prefer diverse tips)
  const seenCategories = new Set<AdviceCategory>();
  const result: ExpertTip[] = [];
  for (const { tip } of scored) {
    if (result.length >= limit) break;
    if (!seenCategories.has(tip.category)) {
      result.push(tip);
      seenCategories.add(tip.category);
    } else if (result.length < limit - 1) {
      // Allow a second tip from same category if we have room
      result.push(tip);
    }
  }

  return result;
}

/**
 * Response Builder for Spirit AI Expert System.
 *
 * Generates formatted markdown responses based on intent + entities + context.
 * Each intent type has a dedicated response formatter. All user-facing strings
 * are localized via `labels.ts` / `content.ts` (RU + EN).
 */

import { IntentResult, IntentType, QuestionFormat } from './intentClassifier';
import { ExtractedEntities } from './entityExtractor';
import {
  EnrichedIngredient,
  getEnrichedIngredients,
  localizedReason,
} from './knowledgeOverlay';
import {
  Lang,
  labels,
  categoryLabel,
  functionLabel,
  concernLabel,
  productTypeLabel,
  RATING_EMOJI,
} from './labels';
import {
  helpText,
  generalRoutineGuide,
  greetingText,
  seasonalAdvice,
  howToGuide,
  detectRoutineGoal,
  routineGuide,
  compareGuide,
  generalSkincare,
  profileHint,
  productTypeAdvice,
  categorySearchPrompt,
} from './content';
import { getClassVerdict } from './conflictClasses';

// ─── Context types ─────────────────────────────────────────────────────────────

export interface ResponseContext {
  cosmeticBag?: Array<{ name?: string; ingredients?: string[] }>;
  profile?: {
    skinType?: string;
    concerns?: string[];
    isPregnant?: boolean;
    isSensitive?: boolean;
  };
  seasonalNotes?: string[];
  lang?: Lang;
}

// ─── Main entry ────────────────────────────────────────────────────────────────

export async function buildResponse(
  intent: IntentResult,
  entities: ExtractedEntities,
  context: ResponseContext,
): Promise<string> {
  const format = intent.questionFormat ?? 'detailed';

  // Handle compound questions: primary + secondary
  if (intent.isCompound && intent.secondaryIntent) {
    const primary = await buildForIntent(intent.intent, entities, context, format);
    const secondary = await buildForIntent(intent.secondaryIntent, entities, context, format);
    return `${primary}\n\n---\n\n${secondary}`;
  }

  return buildForIntent(intent.intent, entities, context, format);
}

async function buildForIntent(
  intent: IntentType,
  entities: ExtractedEntities,
  context: ResponseContext,
  format: QuestionFormat = 'detailed',
): Promise<string> {
  const lang: Lang = context.lang ?? 'ru';
  switch (intent) {
    case 'INGREDIENT_INFO':
      return buildIngredientInfo(entities, context, format);
    case 'INGREDIENT_SAFETY':
      return buildIngredientSafety(entities, context, format);
    case 'INGREDIENT_CONCENTRATION':
      return buildIngredientConcentration(entities, context, format);
    case 'INGREDIENT_COMPARE':
      return buildIngredientCompare(entities, context);
    case 'INGREDIENT_COMBINE':
      return buildIngredientCombine(entities, context);
    case 'HOW_TO_USAGE':
      return buildHowToUsage(entities, context);
    case 'ROUTINE_BUILD':
      return buildRoutineBuild(entities, context);
    case 'USAGE_TIMING':
      return buildUsageTiming(entities, lang);
    case 'ROUTINE_ANALYSIS':
      return buildRoutineAnalysis(entities, context);
    case 'CATEGORY_SEARCH':
      return buildCategorySearch(entities, context);
    case 'SEASONAL_ADVICE':
      return buildSeasonalAdvice(context);
    case 'GENERAL_SKINCARE':
      return buildGeneralSkincare(entities, context);
    case 'HELP':
      return helpText(lang);
    default:
      return helpText(lang);
  }
}

// ─── INGREDIENT_INFO ───────────────────────────────────────────────────────────

async function buildIngredientInfo(
  entities: ExtractedEntities,
  context: ResponseContext = {},
  format: QuestionFormat = 'detailed',
): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities, context.lang ?? 'ru');

  if (ingredients.length === 0) {
    return buildSmartFallback(entities, context);
  }

  const lang = context.lang ?? 'ru';
  const cardMode: 'full' | 'safety' | 'concentration' | 'brief' =
    format === 'brief' ? 'brief' : 'full';
  const parts = ingredients.map(ing => formatIngredientCard(ing, cardMode, lang));
  const result = parts.join('\n\n---\n\n');

  // For yesNo format: prepend a direct answer based on the ingredient's rating
  if (format === 'yesNo' && ingredients.length > 0) {
    const L = labels(lang);
    const ing = ingredients[0];
    const directAnswer = ing.rating === 'good' ? L.yesAnswer
      : ing.rating === 'bad' ? L.noAnswer
      : L.dependsAnswer;
    return `${directAnswer}\n\n${result}`;
  }

  // For brief format: append hint to ask for more
  if (format === 'brief') {
    return result + labels(lang).briefHint;
  }

  return result;
}

function formatIngredientCard(
  ing: EnrichedIngredient,
  mode: 'full' | 'safety' | 'concentration' | 'brief',
  lang: Lang,
): string {
  const L = labels(lang);
  const lines: string[] = [];

  // Header
  const cat = categoryLabel(lang, ing.category);
  const ratingEmoji = RATING_EMOJI[ing.rating] ?? '';
  lines.push(`**${ing.name}** — ${cat} ${ratingEmoji}`);
  lines.push('');

  // ── Brief mode: concise card (name + 1 function + safety flag) ──
  if (mode === 'brief') {
    if (ing.functions.length > 0) {
      lines.push(`**${L.functions}:** ${functionLabel(lang, ing.functions[0])}`);
    }
    const safetyParts: string[] = [];
    if (ing.pregnancySafe === true) safetyParts.push(L.pregnancySafe);
    else if (ing.pregnancySafe === false) safetyParts.push(L.pregnancyUnsafe);
    if (ing.comedogenic != null && ing.comedogenic > 2) {
      safetyParts.push(L.comedogenicScore(ing.comedogenic));
    }
    if (safetyParts.length > 0) {
      lines.push(`**${L.safety}:** ${safetyParts.join(' • ')}`);
    }
    return lines.join('\n');
  }

  // Description
  if (ing.description) {
    lines.push(ing.description);
    lines.push('');
  }

  // Functions
  if (ing.functions.length > 0) {
    const funcLabels = ing.functions.map(f => functionLabel(lang, f)).join(', ');
    lines.push(`**${L.functions}:** ${funcLabels}`);
  }

  // Concentration (always in 'full' and 'concentration' modes)
  if (mode !== 'safety' && ing.workingConcentrations) {
    const wc = ing.workingConcentrations;
    const concParts: string[] = [];
    if (wc.min != null) concParts.push(`${L.from} ${wc.min}%`);
    if (wc.max != null) concParts.push(`${L.to} ${wc.max}%`);
    if (wc.typical) concParts.push(L.typically(wc.typical));
    lines.push(`**${L.workingConcentration}:** ${concParts.join(' ')}`);
  }

  // Usage timing
  if (ing.usageTiming) {
    lines.push(`**${L.whenToApply}:** ${ing.usageTiming}`);
  }

  // Safety info (always in 'full' and 'safety' modes)
  if (mode !== 'concentration') {
    const safetyParts: string[] = [];
    if (ing.pregnancySafe === true) safetyParts.push(L.pregnancySafe);
    else if (ing.pregnancySafe === false) safetyParts.push(L.pregnancyUnsafe);
    if (ing.comedogenic != null && ing.comedogenic > 2) {
      safetyParts.push(L.comedogenicScore(ing.comedogenic));
    }
    if (ing.comedogenic != null && ing.comedogenic <= 1) {
      safetyParts.push(L.nonComedogenic);
    }
    if (safetyParts.length > 0) {
      lines.push(`**${L.safety}:** ${safetyParts.join(' • ')}`);
    }
  }

  // Best for
  if (ing.bestFor.length > 0) {
    lines.push(`**${L.bestFor}:** ${ing.bestFor.map(c => concernLabel(lang, c)).join(', ')}`);
  }

  // Avoid if
  if (ing.avoidIf.length > 0) {
    lines.push(`**${L.avoidIf}:** ${ing.avoidIf.map(c => concernLabel(lang, c)).join(', ')}`);
  }

  // Conflicts
  if (ing.conflicts.length > 0 && mode !== 'concentration') {
    lines.push('');
    lines.push(`**${L.conflicts}:**`);
    for (const c of ing.conflicts) {
      const sevIcon = c.severity === 'high' ? '🔴' : c.severity === 'medium' ? '🟡' : '🟢';
      lines.push(`- ${sevIcon} ${c.with}: ${localizedReason(c, lang)}`);
    }
  }

  // Synergies
  if (ing.synergies.length > 0) {
    lines.push('');
    lines.push(`**${L.synergies}:**`);
    for (const s of ing.synergies) {
      lines.push(`- ✨ ${s.with}: ${localizedReason(s, lang)}`);
    }
  }

  // Alternatives
  if (ing.overlay?.alternatives && ing.overlay.alternatives.length > 0) {
    lines.push('');
    lines.push(`**${L.alternatives}:** ${ing.overlay.alternatives.join(', ')}`);
  }

  // Fun fact
  if (mode === 'full' && ing.overlay?.funFactRu) {
    lines.push('');
    lines.push(`💡 *${ing.overlay.funFactRu}*`);
  }

  return lines.join('\n');
}

// ─── INGREDIENT_SAFETY ─────────────────────────────────────────────────────────

async function buildIngredientSafety(
  entities: ExtractedEntities,
  context: ResponseContext,
  format: QuestionFormat = 'detailed',
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const L = labels(lang);
  const ingredients = await getEnrichedFromEntities(entities, lang);
  if (ingredients.length === 0) return buildSmartFallback(entities, context);

  const cardMode: 'full' | 'safety' | 'concentration' | 'brief' =
    format === 'brief' ? 'brief' : 'safety';

  const parts = ingredients.map(ing => {
    const lines: string[] = [];
    lines.push(formatIngredientCard(ing, cardMode, lang));

    // Personalised warnings based on profile (skip in brief)
    if (context.profile && format !== 'brief') {
      const warnings: string[] = [];
      if (context.profile.isPregnant && ing.pregnancySafe === false) {
        warnings.push(L.notRecommendedDuringPregnancy(ing.name));
        if (ing.overlay?.alternatives?.length) {
          warnings.push(L.safeAlternatives(ing.overlay.alternatives.join(', ')));
        }
      }
      if (context.profile.isSensitive && ing.comedogenic != null && ing.comedogenic >= 3) {
        warnings.push(L.highComedogenic(ing.comedogenic));
      }
      if (warnings.length > 0) {
        lines.push('');
        lines.push(warnings.join('\n'));
      }
    }

    return lines.join('\n');
  });

  const result = parts.join('\n\n---\n\n');

  // yes/no: prepend direct answer based on first ingredient's safety
  if (format === 'yesNo' && ingredients.length > 0) {
    const ing = ingredients[0];
    const isSafe = ing.pregnancySafe !== false &&
      (ing.comedogenic == null || ing.comedogenic <= 2);
    const directAnswer = isSafe ? L.yesAnswer : L.noAnswer;
    return `${directAnswer}\n\n${result}`;
  }

  if (format === 'brief') return result + L.briefHint;

  return result;
}

// ─── INGREDIENT_CONCENTRATION ──────────────────────────────────────────────────

async function buildIngredientConcentration(
  entities: ExtractedEntities,
  context: ResponseContext = {},
  format: QuestionFormat = 'detailed',
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const L = labels(lang);
  const ingredients = await getEnrichedFromEntities(entities, lang);
  if (ingredients.length === 0) return buildSmartFallback(entities, context);

  const cardMode: 'full' | 'safety' | 'concentration' | 'brief' =
    format === 'brief' ? 'brief' : 'concentration';

  const parts = ingredients.map(ing => formatIngredientCard(ing, cardMode, lang));
  const result = parts.join('\n\n---\n\n');

  // yes/no: prepend direct answer (concentration questions → "depends" is most honest)
  if (format === 'yesNo' && ingredients.length > 0) {
    return `${L.dependsAnswer}\n\n${result}`;
  }

  if (format === 'brief') return result + L.briefHint;

  return result;
}

// ─── INGREDIENT_COMPARE ────────────────────────────────────────────────────────

async function buildIngredientCompare(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const L = labels(lang);
  const ingredients = await getEnrichedFromEntities(entities, lang);

  if (ingredients.length < 2) {
    if (ingredients.length === 1) {
      return `${L.needTwoToCompare}\n\n---\n\n${formatIngredientCard(ingredients[0], 'full', lang)}`;
    }
    // "что лучше для увлажнения" and similar — route to topical advice instead of a dead end
    return buildSmartFallback(entities, context);
  }

  const [a, b] = ingredients;

  // Curated head-to-head explainer takes priority (e.g. salicylic vs mandelic)
  const curated = compareGuide(lang, a.name.toLowerCase(), b.name.toLowerCase());
  if (curated) return curated;

  const lines: string[] = [];
  lines.push(`**${a.name} vs ${b.name}**\n`);

  // Comparison table
  lines.push('| | ' + a.name + ' | ' + b.name + ' |');
  lines.push('|--|--------|--------|');
  lines.push(`| ${L.category} | ${categoryLabel(lang, a.category)} | ${categoryLabel(lang, b.category)} |`);
  lines.push(`| ${L.rating} | ${RATING_EMOJI[a.rating] ?? ''} ${a.rating} | ${RATING_EMOJI[b.rating] ?? ''} ${b.rating} |`);
  lines.push(`| ${L.functions} | ${a.functions.slice(0, 3).map(f => functionLabel(lang, f)).join(', ')} | ${b.functions.slice(0, 3).map(f => functionLabel(lang, f)).join(', ')} |`);

  if (a.workingConcentrations || b.workingConcentrations) {
    const aConc = a.workingConcentrations?.typical ?? '—';
    const bConc = b.workingConcentrations?.typical ?? '—';
    lines.push(`| ${L.concentration} | ${aConc} | ${bConc} |`);
  }

  lines.push(`| ${L.pregnancy} | ${a.pregnancySafe === true ? L.yes : a.pregnancySafe === false ? L.no : L.unknown} | ${b.pregnancySafe === true ? L.yes : b.pregnancySafe === false ? L.no : L.unknown} |`);

  if (a.comedogenic != null || b.comedogenic != null) {
    lines.push(`| ${L.comedogenicity} | ${a.comedogenic ?? '?'} / 5 | ${b.comedogenic ?? '?'} / 5 |`);
  }

  // Cross-conflict check (overlay entries first, class matrix as safety net)
  lines.push('');
  const conflict = findCrossConflict(a, b, lang);
  if (conflict) {
    lines.push(`⚠️ **${L.conflictLabel}:** ${conflict.reason}`);
  } else {
    lines.push(L.noDirectConflicts);
  }

  // Summary
  lines.push('');
  const aFuncs = new Set(a.functions);
  const bFuncs = new Set(b.functions);
  const commonFuncs = [...aFuncs].filter(f => bFuncs.has(f));
  if (commonFuncs.length > 0) {
    lines.push(`${L.commonFunctions}: ${commonFuncs.map(f => functionLabel(lang, f)).join(', ')}`);
  }

  return lines.join('\n');
}

// ─── INGREDIENT_COMBINE ────────────────────────────────────────────────────────

async function buildIngredientCombine(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const L = labels(lang);
  const ingredients = await getEnrichedFromEntities(entities, lang);

  if (ingredients.length < 2) {
    if (ingredients.length === 1) {
      const ing = ingredients[0];
      const lines: string[] = [];
      lines.push(L.compatibilityOf(ing.name));
      if (ing.conflicts.length > 0) {
        lines.push(L.avoidCombiningWith);
        for (const c of ing.conflicts) {
          const sev = c.severity === 'high' ? '🔴' : c.severity === 'medium' ? '🟡' : '🟢';
          lines.push(`- ${sev} ${c.with}: ${localizedReason(c, lang)}`);
        }
      } else {
        lines.push(L.noKnownConflicts);
      }
      if (ing.synergies.length > 0) {
        lines.push('');
        lines.push(L.bestPairings);
        for (const s of ing.synergies) {
          lines.push(`- ${s.with}: ${localizedReason(s, lang)}`);
        }
      }
      return lines.join('\n');
    }
    return buildSmartFallback(entities, context);
  }

  const [a, b] = ingredients;
  const lines: string[] = [];
  lines.push(L.compatibilityAB(a.name, b.name));

  // Check synergies (overlay free-text)
  const aSynergizesWithB = a.synergies.find(s =>
    b.name.toLowerCase().includes(s.with.toLowerCase()) ||
    s.with.toLowerCase().includes(b.name.toLowerCase()),
  );
  const bSynergizesWithA = b.synergies.find(s =>
    a.name.toLowerCase().includes(s.with.toLowerCase()) ||
    s.with.toLowerCase().includes(a.name.toLowerCase()),
  );

  if (aSynergizesWithB || bSynergizesWithA) {
    const syn = aSynergizesWithB ?? bSynergizesWithA;
    lines.push(L.greatCombo);
    lines.push(`✨ ${localizedReason(syn!, lang)}`);
  } else {
    const conflict = findCrossConflict(a, b, lang);
    if (conflict) {
      const sev = conflict.severity === 'high' ? '🔴' : conflict.severity === 'medium' ? '🟡' : '🟢';
      lines.push(L.notRecommendedCombo);
      lines.push(`${sev} ${conflict.reason}`);
      if (conflict.severity === 'high') {
        lines.push('\n' + L.doNotUseTogether);
      } else if (conflict.severity === 'medium') {
        lines.push('\n' + L.recommendationAltTiming);
      }
    } else {
      lines.push(L.canCombine);
    }
  }

  // Show individual timing
  if (a.usageTiming || b.usageTiming) {
    lines.push(`\n**${L.whenToApply}:**`);
    if (a.usageTiming) lines.push(`- ${a.name}: ${a.usageTiming}`);
    if (b.usageTiming) lines.push(`- ${b.name}: ${b.usageTiming}`);
  }

  return lines.join('\n');
}

// ─── HOW_TO_USAGE ──────────────────────────────────────────────────────────────

async function buildHowToUsage(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const q = (entities.rawQuestion ?? '').toLowerCase();

  // Curated step-by-step guides for the most-asked actives
  const guideId = detectHowToGuideId(entities, q);
  if (guideId) {
    const guide = howToGuide(lang, guideId);
    if (guide) return guide;
  }

  // Fall back to ingredient card with timing + conflicts
  const ingredients = await getEnrichedFromEntities(entities, lang);
  if (ingredients.length > 0) {
    const L = labels(lang);
    const parts = ingredients.map(ing => {
      const lines: string[] = [L.howToTitle(ing.name)];
      if (ing.description) {
        lines.push(ing.description, '');
      }
      if (ing.usageTiming) lines.push(`⏰ **${L.whenToApply}:** ${ing.usageTiming}`);
      if (ing.workingConcentrations) {
        const wc = ing.workingConcentrations;
        const conc = [
          wc.min != null ? `${L.from} ${wc.min}%` : null,
          wc.max != null ? `${L.to} ${wc.max}%` : null,
          wc.typical ? L.typically(wc.typical) : null,
        ].filter(Boolean).join(' ');
        if (conc) lines.push(`**${L.workingConcentration}:** ${conc}`);
      }
      if (ing.conflicts.length > 0) {
        lines.push('');
        lines.push(L.doNotPairWith);
        for (const c of ing.conflicts) {
          lines.push(`- ${c.with}: ${localizedReason(c, lang)}`);
        }
      }
      return lines.join('\n');
    });
    return parts.join('\n\n---\n\n');
  }

  return buildSmartFallback(entities, context);
}

/** Map the question/terms to a curated how-to guide id, or null. */
function detectHowToGuideId(entities: ExtractedEntities, q: string): string | null {
  const terms = [
    ...(entities.canonicalTerms ?? []),
    ...(entities.rawIngredientTerms ?? []),
  ].join(' ').toLowerCase();
  const hay = `${q} ${terms}`;
  // Specific ingredients first (before broad acid pattern)
  if (/retin|ретино/i.test(hay)) return 'retinol';
  if (/vitamin\s*c|витамин\s*c|вит\.?\s*c|ascorb|аскорбин/i.test(hay)) return 'vitamin_c';
  if (/niacinamid|ниацинамид|nicotinamid|никотинамид/i.test(hay)) return 'niacinamide';
  if (/hyaluron|гиалурон/i.test(hay)) return 'hyaluronic_acid';
  if (/salicyl|салицил|bha/i.test(hay)) return 'salicylic_acid';
  if (/azelaic|азелаин/i.test(hay)) return 'azelaic_acid';
  if (/centella|центел|cica|мадекасс/i.test(hay)) return 'centella';
  if (/peptid|пептид|меди.*пепт|copper.*pept/i.test(hay)) return 'peptides';
  if (/ceramid|церамид/i.test(hay)) return 'ceramides';
  if (/spf.*filter|sun.*filter|солнц.*фильтр|uv.*filter/i.test(hay)) return 'spf_filters';
  if (/bakuchiol|бакучиол/i.test(hay)) return 'bakuchiol';
  if (/\bzinc\b|\bцинк\b|zinc\s*pca/i.test(hay)) return 'zinc';
  if (/panthenol|пантенол|provitamin\s*b5|провитамин\s*b5/i.test(hay)) return 'panthenol';
  if (/squalan|сквалан/i.test(hay)) return 'squalane';
  // Broad acid pattern last (catches AHA, PHA, glycolic, mandelic, lactic)
  if (/a-?ha|p-?ha|acid|кислот|гликол|миндал|молочн/i.test(hay)) return 'aha_bha';
  return null;
}

// ─── ROUTINE_BUILD ─────────────────────────────────────────────────────────────

async function buildRoutineBuild(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const q = entities.rawQuestion ?? '';
  let goal = detectRoutineGoal(q);

  // Promote to sensitive+acne plan when both signals are present
  const concerns = entities.concerns;
  if (goal === 'acne' &&
      (concerns.includes('sensitive') || context.profile?.isSensitive)) {
    goal = 'sensitive_acne';
  }

  return routineGuide(lang, goal);
}

// ─── USAGE_TIMING ──────────────────────────────────────────────────────────────

async function buildUsageTiming(entities: ExtractedEntities, lang: Lang): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities, lang);
  const L = labels(lang);

  if (ingredients.length === 0) {
    // No specific ingredient found — give general routine order guide
    return generalRoutineGuide(lang);
  }

  const parts = ingredients.map(ing => {
    const lines: string[] = [];
    lines.push(L.whenToApplyTitle(ing.name));
    if (ing.usageTiming) {
      lines.push(`⏰ ${ing.usageTiming}`);
    } else {
      lines.push(L.noSpecificTiming);
    }
    if (ing.conflicts.length > 0) {
      lines.push('');
      lines.push(L.doNotPairWith);
      for (const c of ing.conflicts) {
        lines.push(`- ${c.with}: ${localizedReason(c, lang)}`);
      }
    }
    return lines.join('\n');
  });

  return parts.join('\n\n---\n\n');
}

// ─── ROUTINE_ANALYSIS ──────────────────────────────────────────────────────────

async function buildRoutineAnalysis(
  _entities: ExtractedEntities,
  context: ResponseContext,
): Promise<string> {
  const lang = context.lang ?? 'ru';
  const L = labels(lang);
  const bag = context.cosmeticBag;
  if (!bag || bag.length === 0) {
    return L.emptyBag;
  }

  const lines: string[] = [];
  lines.push(L.routineTitle(bag.length));

  // List products
  for (const product of bag) {
    lines.push(`• ${product.name ?? L.noName} (${L.ingredientsCount(product.ingredients?.length ?? 0)})`);
  }

  // Collect all ingredients from all products
  const allIngredientNames = bag.flatMap(p => p.ingredients ?? []);
  const enriched = await getEnrichedIngredients(allIngredientNames, lang);

  // Find cross-product conflicts
  if (enriched.length > 0) {
    const conflicts: string[] = [];
    for (let i = 0; i < enriched.length; i++) {
      for (let j = i + 1; j < enriched.length; j++) {
        const a = enriched[i];
        const b = enriched[j];
        if (a.name === b.name) continue;
        const conflict = findCrossConflict(a, b, lang);
        if (conflict) {
          conflicts.push(`⚠️ **${a.name}** + **${b.name}**: ${conflict.reason}`);
        }
      }
    }

    // Deduplicate
    const uniqueConflicts = [...new Set(conflicts)];
    if (uniqueConflicts.length > 0) {
      lines.push('');
      lines.push(L.detectedConflicts);
      lines.push(...uniqueConflicts.slice(0, 5));
    } else {
      lines.push('');
      lines.push(L.noConflictsBetweenProducts);
    }

    // Summary stats
    const goodCount = enriched.filter(i => i.rating === 'good').length;
    const badCount = enriched.filter(i => i.rating === 'bad').length;
    const warnCount = enriched.filter(i => i.rating === 'warning').length;
    lines.push('');
    lines.push(L.summary(goodCount, warnCount, badCount));

    // Pregnancy warning
    if (context.profile?.isPregnant) {
      const unsafe = enriched.filter(i => i.pregnancySafe === false);
      if (unsafe.length > 0) {
        lines.push('');
        lines.push(L.pregnancyNotRecommended(unsafe.map(i => i.name).join(', ')));
      }
    }
  }

  return lines.join('\n');
}

// ─── CATEGORY_SEARCH ───────────────────────────────────────────────────────────

async function buildCategorySearch(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const lang = context.lang ?? 'ru';

  // If user mentioned a concern, give concrete ingredient recommendations
  if (entities.concerns.length > 0) {
    return buildGeneralSkincare(entities, context);
  }

  // If user mentioned a product type, explain what to look for
  if (entities.productTypes.length > 0) {
    const type = entities.productTypes[0];
    return productTypeAdvice(lang, type, productTypeLabel(lang, type));
  }

  return categorySearchPrompt(lang);
}

// ─── SEASONAL_ADVICE ───────────────────────────────────────────────────────────

function buildSeasonalAdvice(context: ResponseContext): string {
  const lang = context.lang ?? 'ru';
  const month = new Date().getMonth();
  return seasonalAdvice(lang, month, context.seasonalNotes ?? []);
}

// ─── GENERAL_SKINCARE ──────────────────────────────────────────────────────────

function buildGeneralSkincare(entities: ExtractedEntities, context: ResponseContext): string {
  const lang = context.lang ?? 'ru';
  const q = `${entities.rawQuestion ?? ''} ${entities.rawIngredientTerms.join(' ')}`.toLowerCase();
  const hint = profileHint(lang, context.profile, c => concernLabel(lang, c));
  return generalSkincare(lang, q, entities.concerns, hint);
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Fallback: convert raw key like 'film_forming' to 'film forming' */
export function humanizeLabel(key: string): string {
  return key.replace(/_/g, ' ');
}

// Greeting / small-talk detection. JS \b is ASCII-only and breaks on Cyrillic,
// so we match prefixes for longer words and exact tokens for short ones.
const GREETING_PREFIXES = ['привет', 'здравствуй', 'добрый день', 'доброе утро', 'добрый вечер', 'спасибо', 'благодар', 'hello', 'thank'];
const GREETING_EXACT = new Set(['хай', 'hi', 'hey', 'yo', 'ок', 'окей', 'ok', 'thanks']);

function isGreeting(q: string): boolean {
  const s = q.toLowerCase().replace(/[!,.?…]+$/, '').trim();
  if (!s) return false;
  if (GREETING_EXACT.has(s)) return true;
  return GREETING_PREFIXES.some(g => s === g || s.startsWith(g + ' '));
}

/**
 * Context-aware fallback when no specific ingredient was resolved.
 * Routes the user to genuinely useful advice instead of a dead end.
 */
function buildSmartFallback(entities: ExtractedEntities, context: ResponseContext): string {
  const lang = context.lang ?? 'ru';
  const q = (entities.rawQuestion ?? '').trim();

  // Greeting / small talk
  if (isGreeting(q)) {
    return greetingText(lang);
  }

  // Concern mentioned (e.g. "как избавиться от прыщей", "сухая кожа") → topical advice
  if (entities.concerns.length > 0) {
    return buildGeneralSkincare(entities, context);
  }

  // Product type mentioned (e.g. "какой крем выбрать") → what to look for
  if (entities.productTypes.length > 0) {
    const type = entities.productTypes[0];
    return productTypeAdvice(lang, type, productTypeLabel(lang, type));
  }

  // User typed something that looked like an ingredient name but nothing matched
  if (entities.rawIngredientTerms.length > 0) {
    return labels(lang).noIngredientFound;
  }

  // Truly generic — give a helpful general answer (better than an error)
  return buildGeneralSkincare(entities, context);
}

/**
 * Resolve enriched ingredient records for the question.
 * Canonical (overlay-key) terms take priority: they stay clean even when
 * COSING only knows a chemical synonym ("Benzoic acid, 2-hydroxy-").
 */
async function getEnrichedFromEntities(
  entities: ExtractedEntities,
  lang: Lang,
): Promise<EnrichedIngredient[]> {
  if (entities.canonicalTerms && entities.canonicalTerms.length > 0) {
    return getEnrichedIngredients(entities.canonicalTerms, lang);
  }
  if (entities.ingredients.length > 0) {
    return getEnrichedIngredients(entities.ingredients.map(i => i.name), lang);
  }
  if (entities.rawIngredientTerms.length > 0) {
    return getEnrichedIngredients(entities.rawIngredientTerms, lang);
  }
  return [];
}

/**
 * Cross-conflict lookup: overlay free-text entries first, then the canonical
 * class matrix (conflictClasses) as a safety net. Returns a localized reason.
 */
function findCrossConflict(
  a: EnrichedIngredient,
  b: EnrichedIngredient,
  lang: Lang,
): { reason: string; severity: 'low' | 'medium' | 'high' } | null {
  const overlayHit =
    a.conflicts.find(c =>
      b.name.toLowerCase().includes(c.with.toLowerCase()) ||
      c.with.toLowerCase().includes(b.name.toLowerCase()),
    ) ??
    b.conflicts.find(c =>
      a.name.toLowerCase().includes(c.with.toLowerCase()) ||
      c.with.toLowerCase().includes(a.name.toLowerCase()),
    );
  if (overlayHit) {
    return { reason: localizedReason(overlayHit, lang), severity: overlayHit.severity };
  }

  // Class-level safety net (works even for COSING synonym names)
  const verdict = getClassVerdict(a.name, b.name);
  if (verdict) {
    return {
      reason: lang === 'en' ? verdict.reasonEn : verdict.reasonRu,
      severity: verdict.severity,
    };
  }
  return null;
}

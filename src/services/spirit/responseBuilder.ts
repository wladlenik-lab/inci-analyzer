/**
 * Response Builder for Spirit AI Expert System.
 *
 * Generates formatted markdown responses based on intent + entities + context.
 * Each intent type has a dedicated response formatter. All user-facing strings
 * are localized via `labels.ts` / `content.ts` (RU + EN).
 */

import { IntentResult, IntentType, QuestionFormat } from './intentClassifier';
import { ExtractedEntities } from './entityExtractor';
import { EnrichedIngredient, getEnrichedIngredients, localizedReason } from './knowledgeOverlay';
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
  personalRoutineAdvice,
  SKIN_TYPE_LABELS,
  CONCERN_LABELS,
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
    /** Заполнен ли профиль осознанно (не дефолты после скипа онбординга). */
    personalized?: boolean;
  };
  seasonalNotes?: string[];
  /** Активная карточка косметички: имя, цели, составы утра и вечера. */
  routineCard?: { cardName?: string; goals?: string[]; am?: string[]; pm?: string[] };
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
  const lang = context.lang ?? 'ru';

  // Check for vitamin group tokens BEFORE trying to find specific ingredients
  const rawTerms = entities.rawIngredientTerms.join(' ').toLowerCase();
  const canonicalTerms = (entities.canonicalTerms ?? []).join(' ').toLowerCase();
  const allTerms = `${rawTerms} ${canonicalTerms}`;

  if (
    allTerms.includes('@@vitamin_group_b@@') ||
    /витамины\s+группы\s*[bвб]|b\s+vitamins?/i.test(entities.rawQuestion ?? '')
  ) {
    return vitaminGroupResponse(lang, 'B');
  }
  if (
    allTerms.includes('@@vitamin_group_a@@') ||
    /витамины\s+группы\s*[aа]|a\s+vitamins?/i.test(entities.rawQuestion ?? '')
  ) {
    return vitaminGroupResponse(lang, 'A');
  }

  // Check for timing questions (утром/вечером) - these should NOT trigger category responses
  // e.g., "можно ли ретинол утром" should give timing advice, not retinoids category
  const rawQuestion = (entities.rawQuestion ?? '').toLowerCase();

  // Check for mechanism questions BEFORE category detection
  // e.g., "механизм действия ретинола" should return mechanism, not retinoids category
  const isMechanismQuestion =
    /(как\s*работ|механизм|how\s+does\s+.+\s+work|how\s+(it|they)\s+work|mechanism)/i.test(
      rawQuestion,
    );

  if (
    /(утром|вечером|когда\s*нанос|когда\s*использ|timing|morning|evening|am\s*or\s*pm)/i.test(
      rawQuestion,
    )
  ) {
    // Let the normal intent classification handle this (USAGE_TIMING intent)
    // Don't return category response for timing questions
  } else if (isMechanismQuestion) {
    // Let mechanism handler below deal with it
  } else {
    // Check for ingredient category queries (acids, peptides, ceramides, etc.)
    // Check the RAW question, not just extracted entities, because the entity
    // extractor may have matched a category keyword to a specific ingredient
    // (e.g., "пептиды" → "Saccharomyces Polypeptides")
    const category = detectCategory(rawQuestion, rawTerms);
    if (category) {
      const response = categoryResponse(lang, category);
      if (response) return response;
    }
  }

  const ingredients = await getEnrichedFromEntities(entities, lang);

  if (ingredients.length === 0) {
    return buildSmartFallback(entities, context);
  }
  const L = labels(lang);

  // Check for mechanism questions ("как работает", "механизм действия", "how does it work")
  if (isMechanismQuestion) {
    const ing = ingredients[0];
    const mechanism =
      lang === 'en'
        ? (ing.overlay?.mechanismEn ?? ing.overlay?.mechanismRu)
        : (ing.overlay?.mechanismRu ?? ing.overlay?.mechanismEn);
    if (mechanism) {
      return `**${L.howItWorksTitle(ing.name)}**\n\n${mechanism}`;
    }
    // Fallback to description if no mechanism field
    if (ing.description) {
      return `**${L.howItWorksTitle(ing.name)}**\n\n${ing.description}`;
    }
  }

  // For yesNo format: direct verdict + brief summary (no full card)
  if (format === 'yesNo' && ingredients.length > 0) {
    const ing = ingredients[0];

    // Special handling for timing questions (утром/вечером)
    if (/(утром|вечером|morning|evening|am\s*or\s*pm)/i.test(rawQuestion)) {
      const L = labels(lang);
      const parts: string[] = [];
      if (ing.usageTiming) {
        parts.push(` **${L.whenToApply}:** ${ing.usageTiming}`);
      } else {
        parts.push(L.noSpecificTiming);
      }
      // Add safety note if relevant
      if (ing.pregnancySafe === false) {
        parts.push('');
        parts.push(L.pregnancyUnsafe);
      }
      return parts.join('\n');
    }

    const directAnswer =
      ing.rating === 'good' ? L.yesAnswer : ing.rating === 'bad' ? L.noAnswer : L.dependsAnswer;
    const parts: string[] = [directAnswer, ''];
    // Compact summary: description + key data
    if (ing.description) parts.push(ing.description);
    const summaryParts: string[] = [];
    if (ing.functions.length > 0) {
      summaryParts.push(
        `**${L.functions}:** ${ing.functions
          .slice(0, 2)
          .map((f) => functionLabel(lang, f))
          .join(', ')}`,
      );
    }
    if (ing.pregnancySafe === true) summaryParts.push(L.pregnancySafe);
    else if (ing.pregnancySafe === false) summaryParts.push(L.pregnancyUnsafe);
    if (summaryParts.length > 0) parts.push(summaryParts.join(' · '));
    return parts.join('\n');
  }

  const cardMode: 'full' | 'safety' | 'concentration' | 'brief' =
    format === 'brief' ? 'brief' : 'full';
  const parts = ingredients.map((ing) => formatIngredientCard(ing, cardMode, lang));
  const result = parts.join('\n\n---\n\n');

  // For brief format: append the dialog prompt (14-3)
  if (format === 'brief') {
    return result + L.morePrompt;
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
    const funcLabels = ing.functions.map((f) => functionLabel(lang, f)).join(', ');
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
    lines.push(`**${L.bestFor}:** ${ing.bestFor.map((c) => concernLabel(lang, c)).join(', ')}`);
  }

  // Avoid if
  if (ing.avoidIf.length > 0) {
    lines.push(`**${L.avoidIf}:** ${ing.avoidIf.map((c) => concernLabel(lang, c)).join(', ')}`);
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

  const ing = ingredients[0];
  const profile = context.profile;

  // ── yesNo: direct verdict + personalised context (no full card) ──
  if (format === 'yesNo') {
    return buildSafetyVerdict(ing, profile, L, lang);
  }

  // ── brief: compact safety summary + short card ──
  if (format === 'brief') {
    const lines: string[] = [];
    // Personalised lead note when profile flags are active
    if (profile?.isPregnant && ing.pregnancySafe === false) {
      lines.push(L.pregnancyUnsafeWarning(ing.name));
      if (ing.overlay?.alternatives?.length) {
        lines.push(L.safeAlternativesList(ing.overlay.alternatives.join(', ')));
      }
      const foundInBrief = lang === 'ru' ? ing.overlay?.foundInRu : ing.overlay?.foundInEn;
      const actionBrief = lang === 'ru' ? ing.overlay?.actionRu : ing.overlay?.actionEn;
      if (foundInBrief) lines.push(L.foundIn(foundInBrief));
      if (actionBrief) lines.push(L.expertAction(actionBrief));
      lines.push('');
    } else if (profile?.isSensitive && ing.comedogenic != null && ing.comedogenic >= 3) {
      lines.push(L.highComedogenicWarning(ing.name, ing.comedogenic));
      lines.push('');
    }
    lines.push(formatIngredientCard(ing, 'brief', lang));
    return lines.join('\n') + L.morePrompt;
  }

  // ── detailed: полная карточка + персональные предупреждения (14-3: «да» → подробнее) ──
  const parts = ingredients.map((ingItem) => {
    const lines: string[] = [];
    lines.push(formatIngredientCard(ingItem, 'full', lang));

    if (profile) {
      const warnings: string[] = [];
      if (profile.isPregnant && ingItem.pregnancySafe === false) {
        warnings.push(L.notRecommendedDuringPregnancy(ingItem.name));
        if (ingItem.overlay?.alternatives?.length) {
          warnings.push(L.safeAlternatives(ingItem.overlay.alternatives.join(', ')));
        }
      }
      if (profile.isSensitive && ingItem.comedogenic != null && ingItem.comedogenic >= 3) {
        warnings.push(L.highComedogenic(ingItem.comedogenic));
      }
      if (warnings.length > 0) {
        lines.push('');
        lines.push(warnings.join('\n'));
      }
    }

    return lines.join('\n');
  });

  return parts.join('\n\n---\n\n');
}

/**
 * Build a concise safety verdict for yes/no questions.
 * Leads with a direct answer, then personalised context (pregnancy, sensitivity),
 * then safe alternatives — no full ingredient card.
 */
function buildSafetyVerdict(
  ing: EnrichedIngredient,
  profile: ResponseContext['profile'] | undefined,
  L: ReturnType<typeof labels>,
  lang: Lang,
): string {
  const lines: string[] = [];

  // Determine context-aware verdict
  const isPregnancyRisk = profile?.isPregnant && ing.pregnancySafe === false;
  const isComedogenicRisk = profile?.isSensitive && ing.comedogenic != null && ing.comedogenic >= 2;

  let verdict: string;
  if (isPregnancyRisk) {
    verdict = L.safetyVerdictNo(ing.name);
  } else if (ing.pregnancySafe === false || (ing.comedogenic != null && ing.comedogenic >= 3)) {
    verdict = L.safetyVerdictDepends(ing.name);
  } else if (ing.pregnancySafe === true && (ing.comedogenic == null || ing.comedogenic <= 1)) {
    verdict = L.safetyVerdictYes(ing.name);
  } else {
    verdict = L.safetyVerdictDepends(ing.name);
  }
  lines.push(verdict);
  lines.push('');

  // Personalised explanation
  if (isPregnancyRisk) {
    lines.push(L.pregnancyUnsafeWarning(ing.name));
    if (ing.overlay?.alternatives?.length) {
      lines.push(L.safeAlternativesList(ing.overlay.alternatives.join(', ')));
    }
  } else if (isComedogenicRisk) {
    lines.push(L.highComedogenicWarning(ing.name, ing.comedogenic!));
  } else if (profile?.isPregnant && ing.pregnancySafe === true) {
    lines.push(L.pregnancySafeNote(ing.name));
  }

  // Структурированная экспертная добавка (шаг 10-1): где встречается
  // ингредиент и практическая рекомендация «что делать».
  const foundIn = lang === 'ru' ? ing.overlay?.foundInRu : ing.overlay?.foundInEn;
  const action = lang === 'ru' ? ing.overlay?.actionRu : ing.overlay?.actionEn;
  if (foundIn) lines.push(L.foundIn(foundIn));
  if (action) lines.push(L.expertAction(action));

  // Compact safety data (1-2 lines)
  const safetyParts: string[] = [];
  if (ing.pregnancySafe === true) safetyParts.push(L.pregnancySafe);
  else if (ing.pregnancySafe === false) safetyParts.push(L.pregnancyUnsafe);
  if (ing.comedogenic != null) {
    safetyParts.push(ing.comedogenic <= 1 ? L.nonComedogenic : L.comedogenicScore(ing.comedogenic));
  }
  if (safetyParts.length > 0) {
    lines.push('');
    lines.push(`**${L.safety}:** ${safetyParts.join(' · ')}`);
  }

  // 14-3: короткий вердикт завершается диалоговым вопросом «узнать больше?».
  lines.push(L.morePrompt);

  return lines.join('\n');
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

  const parts = ingredients.map((ing) => formatIngredientCard(ing, cardMode, lang));
  const result = parts.join('\n\n---\n\n');

  // yes/no: prepend direct answer (concentration questions → "depends" is most honest)
  if (format === 'yesNo' && ingredients.length > 0) {
    return `${L.dependsAnswer}\n\n${result}`;
  }

  if (format === 'brief') return result + L.morePrompt;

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
  lines.push(
    `| ${L.category} | ${categoryLabel(lang, a.category)} | ${categoryLabel(lang, b.category)} |`,
  );
  lines.push(
    `| ${L.rating} | ${RATING_EMOJI[a.rating] ?? ''} ${a.rating} | ${RATING_EMOJI[b.rating] ?? ''} ${b.rating} |`,
  );
  lines.push(
    `| ${L.functions} | ${a.functions
      .slice(0, 3)
      .map((f) => functionLabel(lang, f))
      .join(', ')} | ${b.functions
      .slice(0, 3)
      .map((f) => functionLabel(lang, f))
      .join(', ')} |`,
  );

  if (a.workingConcentrations || b.workingConcentrations) {
    const aConc = a.workingConcentrations?.typical ?? '—';
    const bConc = b.workingConcentrations?.typical ?? '—';
    lines.push(`| ${L.concentration} | ${aConc} | ${bConc} |`);
  }

  lines.push(
    `| ${L.pregnancy} | ${a.pregnancySafe === true ? L.yes : a.pregnancySafe === false ? L.no : L.unknown} | ${b.pregnancySafe === true ? L.yes : b.pregnancySafe === false ? L.no : L.unknown} |`,
  );

  if (a.comedogenic != null || b.comedogenic != null) {
    lines.push(
      `| ${L.comedogenicity} | ${a.comedogenic ?? '?'} / 5 | ${b.comedogenic ?? '?'} / 5 |`,
    );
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
  const commonFuncs = [...aFuncs].filter((f) => bFuncs.has(f));
  if (commonFuncs.length > 0) {
    lines.push(
      `${L.commonFunctions}: ${commonFuncs.map((f) => functionLabel(lang, f)).join(', ')}`,
    );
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
  const aSynergizesWithB = a.synergies.find(
    (s) =>
      b.name.toLowerCase().includes(s.with.toLowerCase()) ||
      s.with.toLowerCase().includes(b.name.toLowerCase()),
  );
  const bSynergizesWithA = b.synergies.find(
    (s) =>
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
      const sev =
        conflict.severity === 'high' ? '🔴' : conflict.severity === 'medium' ? '🟡' : '🟢';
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
    const parts = ingredients.map((ing) => {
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
        ]
          .filter(Boolean)
          .join(' ');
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
  const terms = [...(entities.canonicalTerms ?? []), ...(entities.rawIngredientTerms ?? [])]
    .join(' ')
    .toLowerCase();
  const hay = `${q} ${terms}`;
  // Specific ingredients first (before broad acid pattern)
  // Ретиналь/HPR/ретинил ретиноат проверяем ДО ретинола: «ретиналь» иначе
  // матчится на /retin|ретино/ и уходит в ретинольный гайд.
  if (/retinal|ретинал|hydroxypinacolone|hpr|retinyl retinoate|ретинил ретиноат/i.test(hay))
    return 'new_retinoids';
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
  // Калибровка 14-5: трендовые гайды.
  if (/ectoin|эктоин/i.test(hay)) return 'ectoin';
  if (/tranexam|транексам/i.test(hay)) return 'tranexamic';
  if (
    /\bpha\b|глюконолактон|gluconolactone|лактобионов|lactobionic|мальтобионов|maltobionic/i.test(
      hay,
    )
  )
    return 'pha';
  if (/\burea\b|мочевин/i.test(hay)) return 'urea';
  if (
    /arbutin|арбутин|kojic|коев|thiamidol|тиамидол|butylresorcinol|бутилрезорцинол|осветл|пигмент/i.test(
      hay,
    )
  )
    return 'brightening';
  if (
    /inulin|инулин|пребиотик|prebiotic|постбиотик|postbiotic|лизат|lysate|фермент|микробиом/i.test(
      hay,
    )
  )
    return 'prebiotics';
  if (/ferulic|ферулов/i.test(hay)) return 'ferulic';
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
  const L = labels(lang);
  const q = entities.rawQuestion ?? '';
  let goal = detectRoutineGoal(q);

  // Promote to sensitive+acne plan when both signals are present
  const concerns = entities.concerns;
  if (goal === 'acne' && (concerns.includes('sensitive') || context.profile?.isSensitive)) {
    goal = 'sensitive_acne';
  }

  // Без заполненного профиля персональный подбор невозможен: просим пользователя
  // сначала рассказать о себе (тип кожи/цели), затем повторить вопрос.
  // personalized === false явно означает «скип онбординга, дефолты» — даже при
  // дефолтном skinType='normal' рутину не выдаём. undefined (юнит-тесты,
  // старые вызовы) совместим со старым поведением.
  const prof = context.profile;
  const hasData = !!prof && (!!prof.skinType || (prof.concerns?.length ?? 0) > 0);
  const hasProfile = hasData && prof!.personalized !== false;
  if (!hasProfile) {
    return L.routineNeedProfile;
  }

  // Персональный ответ: профиль → рекомендации (что/почему/с чем сочетать) → план.
  const bits: string[] = [];
  if (prof!.skinType) {
    const skinLabel = SKIN_TYPE_LABELS[lang][prof!.skinType] ?? prof!.skinType;
    bits.push(`${lang === 'ru' ? 'тип кожи' : 'skin type'} — ${skinLabel}`);
  }
  if (prof!.isSensitive)
    bits.push(lang === 'ru' ? 'повышенная чувствительность' : 'high sensitivity');
  if ((prof!.concerns?.length ?? 0) > 0) {
    const concernNames = prof!.concerns!.map((c) => CONCERN_LABELS[lang][c] ?? c);
    bits.push(`${lang === 'ru' ? 'цели' : 'goals'} — ${concernNames.join(', ')}`);
  }
  if (prof!.isPregnant) bits.push(lang === 'ru' ? 'беременность' : 'pregnancy');

  // Совет видит текущую карточку: что уже стоит утром/вечером, чтобы не
  // предлагать дубликаты и учитывать конфликты («в утре уже кислота»).
  const rc = context.routineCard;
  const cardLine = rc
    ? lang === 'ru'
      ? `Сейчас активна карточка «${rc.cardName ?? 'без названия'}»${rc.goals?.length ? ` (цели: ${rc.goals.join(', ')})` : ''}. Утром уже стоит: ${rc.am?.length ? rc.am.join(', ') : 'пока пусто'}; вечером: ${rc.pm?.length ? rc.pm.join(', ') : 'пока пусто'}.`
      : `Active card: “${rc.cardName ?? 'untitled'}”${rc.goals?.length ? ` (goals: ${rc.goals.join(', ')})` : ''}. Morning already has: ${rc.am?.length ? rc.am.join(', ') : 'nothing yet'}; evening: ${rc.pm?.length ? rc.pm.join(', ') : 'nothing yet'}.`
    : '';

  return [
    L.personalRoutineIntro(bits.join('; ') || (lang === 'ru' ? 'заполнен' : 'filled in')),
    '',
    cardLine,
    personalRoutineAdvice(lang, prof!, L.personalRecsTitle),
    '',
    routineGuide(lang, goal),
  ]
    .filter((s) => s !== '')
    .join('\n');
}

// ─── USAGE_TIMING ──────────────────────────────────────────────────────────────

async function buildUsageTiming(entities: ExtractedEntities, lang: Lang): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities, lang);
  const L = labels(lang);

  if (ingredients.length === 0) {
    // No specific ingredient found — give general routine order guide
    return generalRoutineGuide(lang);
  }

  const parts = ingredients.map((ing) => {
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
    lines.push(
      `• ${product.name ?? L.noName} (${L.ingredientsCount(product.ingredients?.length ?? 0)})`,
    );
  }

  // Collect all ingredients from all products
  const allIngredientNames = bag.flatMap((p) => p.ingredients ?? []);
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
    const goodCount = enriched.filter((i) => i.rating === 'good').length;
    const badCount = enriched.filter((i) => i.rating === 'bad').length;
    const warnCount = enriched.filter((i) => i.rating === 'warning').length;
    lines.push('');
    lines.push(L.summary(goodCount, warnCount, badCount));

    // Pregnancy warning
    if (context.profile?.isPregnant) {
      const unsafe = enriched.filter((i) => i.pregnancySafe === false);
      if (unsafe.length > 0) {
        lines.push('');
        lines.push(L.pregnancyNotRecommended(unsafe.map((i) => i.name).join(', ')));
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

  // Check for vitamin group tokens
  const rawTerms = entities.rawIngredientTerms.join(' ').toLowerCase();
  const canonicalTerms = (entities.canonicalTerms ?? []).join(' ').toLowerCase();
  const allTerms = `${rawTerms} ${canonicalTerms}`;

  if (
    allTerms.includes('@@vitamin_group_b@@') ||
    /витамины\s+группы\s*[bвб]|b\s+vitamins?/i.test(entities.rawQuestion ?? '')
  ) {
    return vitaminGroupResponse(lang, 'B');
  }
  if (
    allTerms.includes('@@vitamin_group_a@@') ||
    /витамины\s+группы\s*[aа]|a\s+vitamins?/i.test(entities.rawQuestion ?? '')
  ) {
    return vitaminGroupResponse(lang, 'A');
  }

  // Check for skin type questions
  const rawQuestion = (entities.rawQuestion ?? '').toLowerCase();
  if (
    /(тип\s*кож|какая\s*кожа|жирная\s*кожа|сухая\s*кожа|чувствительная\s*кожа|нормальная\s*кожа|комбинированная\s*кожа)/i.test(
      rawQuestion,
    )
  ) {
    return skinTypeResponse(lang, rawQuestion);
  }

  // Check for timing questions (утром/вечером) - these should NOT trigger category responses
  // e.g., "можно ли ретинол утром" should give timing advice, not retinoids category
  if (
    /(утром|вечером|когда\s*нанос|когда\s*использ|timing|morning|evening|am\s*or\s*pm)/i.test(
      rawQuestion,
    )
  ) {
    // Let the normal intent classification handle this (USAGE_TIMING intent)
    // Don't return category response for timing questions
  } else {
    // Check for ingredient category queries
    const category = detectCategory(entities.rawQuestion ?? '', rawTerms);
    if (category) {
      const response = categoryResponse(lang, category);
      if (response) return response;
    }
  }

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

/**
 * Generate a response about a vitamin group (A, B, C, etc.)
 * Provides overview of the group, key members, and their benefits.
 */
function vitaminGroupResponse(lang: Lang, group: string): string {
  if (lang === 'en') {
    const responses: Record<string, string> = {
      B: `**B Vitamins in Skincare**\n\nB vitamins are a group of water-soluble vitamins that play crucial roles in skin health:\n\n• **Niacinamide (B3)** — The most popular B vitamin in skincare. Strengthens barrier, reduces sebum, brightens hyperpigmentation, anti-inflammatory. Works for almost all skin types.\n\n• **Panthenol (B5)** — Universal repair agent. Hydrates, soothes irritation, accelerates healing. Great for sensitive and damaged skin.\n\n• **Biotin (B7)** — Supports keratin production. Often found in hair and nail supplements, less common in topical skincare.\n\n**Key benefits:** Barrier repair, hydration, sebum control, anti-inflammatory.\n\n**Best for:** All skin types, especially oily, acne-prone, and sensitive skin.\n\n**Safety:** All B vitamins are pregnancy-safe and well-tolerated.`,
      A: `**Vitamin A in Skincare**\n\nVitamin A and its derivatives (retinoids) are the gold standard for anti-aging and acne treatment:\n\n• **Retinol** — The most studied form. Stimulates cell turnover, collagen production, evens tone and texture. Requires gradual introduction and SPF protection.\n\n• **Retinal (Retinaldehyde)** — Stronger than retinol, works faster. Good for those who've built tolerance to retinol.\n\n• **Bakuchiol** — Plant-based alternative. Activates similar genes as retinol but without irritation. Safe during pregnancy.\n\n**Key benefits:** Anti-aging, cell renewal, acne treatment, hyperpigmentation.\n\n**Best for:** Aging skin, acne, hyperpigmentation, uneven texture.\n\n**⚠️ Safety:** Retinol and retinal are NOT safe during pregnancy. Bakuchiol is a safe alternative.`,
    };
    return (
      responses[group] ??
      `**Vitamin ${group}**\n\nInformation about vitamin ${group} group is not yet available. Try asking about specific vitamins like "niacinamide" or "retinol".`
    );
  }

  const responses: Record<string, string> = {
    B: `**Витамины группы B в косметике**\n\nВитамины группы B — это водорастворимые витамины, которые играют ключевую роль в здоровье кожи:\n\n• **Ниацинамид (B3)** — Самый популярный витамин B в косметике. Укрепляет барьер, снижает выработку себума, осветляет гиперпигментацию, обладает противовоспалительным действием. Подходит практически всем типам кожи.\n\n• **Пантенол (B5)** — Универсальный восстановитель. Увлажняет, успокаивает раздражение, ускоряет заживление. Отлично подходит для чувствительной и поврежденной кожи.\n\n• **Биотин (B7)** — Поддерживает выработку кератина. Чаще встречается в добавках для волос и ногтей, реже в topical косметике.\n\n**Ключевые преимущества:** Восстановление барьера, увлажнение, контроль себума, противовоспалительное действие.\n\n**Подходит для:** Всех типов кожи, особенно жирной, склонной к акне и чувствительной.\n\n**Безопасность:** Все витамины группы B безопасны при беременности и хорошо переносятся.`,
    A: `**Витамин A в косметике**\n\nВитамин A и его производные (ретиноиды) — золотой стандарт антивозрастного ухода и лечения акне:\n\n• **Ретинол** — Самая изученная форма. Стимулирует обновление клеток, выработку коллагена, выравнивает тон и текстуру. Требует постепенного введения и обязательной SPF-защиты.\n\n• **Ретиналь (Ретинальдегид)** — Сильнее ретинола, работает быстрее. Подходит для тех, кто уже адаптировался к ретинолу.\n\n• **Бакучиол** — Растительная альтернатива. Активирует те же гены, что и ретинол, но без раздражения. Безопасен при беременности.\n\n**Ключевые преимущества:** Антивозрастное действие, обновление клеток, лечение акне, гиперпигментация.\n\n**Подходит для:** Возрастной кожи, акне, гиперпигментации, неровной текстуры.\n\n**⚠️ Безопасность:** Ретинол и ретиналь НЕ безопасны при беременности. Бакучиол — безопасная альтернатива.`,
  };
  return (
    responses[group] ??
    `**Витамин ${group}**\n\nИнформация о группе витаминов ${group} пока недоступна. Попробуйте спросить о конкретных витаминах, например «ниацинамид» или «ретинол».`
  );
}

/**
 * Generate a response about skin types and how to determine them.
 */
function skinTypeResponse(lang: Lang, question: string): string {
  if (lang === 'en') {
    return `**How to Determine Your Skin Type**\n\nSkin types are determined by how much sebum (oil) your skin produces:\n\n• **Normal** — Balanced, not too oily or dry. Small pores, few imperfections.\n\n• **Oily** — Shiny throughout the day, enlarged pores, prone to blackheads and acne. Sebum production is high.\n\n• **Dry** — Tight feeling, flaky, rough texture. Small pores, may show fine lines early.\n\n• **Combination** — Oily T-zone (forehead, nose, chin) but normal or dry cheeks. Most common type.\n\n• **Sensitive** — Reacts easily to products, redness, stinging, or irritation. Can be any of the above types.\n\n**Simple test:** Wash your face, wait 1 hour without applying anything. If your face feels tight → dry. If shiny all over → oily. If only T-zone is shiny → combination. If comfortable → normal.\n\n**Why it matters:** Different skin types need different ingredients and textures. What works for oily skin may be too heavy for dry skin, and vice versa.`;
  }

  return `**Как определить свой тип кожи**\n\nТип кожи определяется количеством себума (кожного сала), которое вырабатывает ваша кожа:\n\n• **Нормальная** — Сбалансированная, не слишком жирная и не сухая. Маленькие поры, мало несовершенств.\n\n• **Жирная** — Блеск в течение дня, расширенные поры, склонность к чёрным точкам и акне. Высокая выработка себума.\n\n• **Сухая** — Чувство стянутости, шелушение, шероховатая текстура. Маленькие поры, могут рано появляться морщинки.\n\n• **Комбинированная** — Жирная Т-зона (лоб, нос, подбородок), но нормальные или сухие щёки. Самый распространённый тип.\n\n• **Чувствительная** — Легко реагирует на продукты, покраснения, покалывание или раздражение. Может быть любым из вышеперечисленных типов.\n\n**Простой тест:** Умойте лицо, подождите 1 час без нанесения чего-либо. Если лицо стянуто → сухая. Если блестит вся → жирная. Если только Т-зона → комбинированная. Если комфортно → нормальная.\n\n**Почему это важно:** Разные типы кожи нуждаются в разных ингредиентах и текстурах. То, что подходит для жирной кожи, может быть слишком тяжёлым для сухой, и наоборот.`;
}

/**
 * Detect if the question is about an ingredient category/group.
 * Returns the category key if detected, null otherwise.
 *
 * IMPORTANT: Only triggers for general category queries (e.g., "what are acids?"),
 * NOT for specific ingredient queries (e.g., "what is hyaluronic acid?").
 */
function detectCategory(question: string, rawTerms: string): string | null {
  const q = `${question} ${rawTerms}`.toLowerCase();

  // Skip category detection if user is asking about a specific ingredient
  // (contains "что такое", "what is", "расскажи про", "tell me about")
  const isSpecificIngredientQuery =
    /(что такое|what is|расскажи про|tell me about|подробно про)/i.test(question);
  if (isSpecificIngredientQuery) return null;

  // Note: \b doesn't work with Cyrillic in JS regex, so we use simple substring matching
  // Acids - only match general acid queries, not specific acids
  if (
    /(кислоты|acids|\baha\b|\bbha\b|\bpha\b|альфа-гидрокси|бета-гидрокси|поли-гидрокси)/i.test(q) &&
    !/(гиалурон|hyaluron|салицил|salicylic|гликол|glycolic|молочн|lactic|миндал|mandelic|азелаин|azelaic)/i.test(
      q,
    )
  ) {
    return 'acids';
  }
  // Peptides
  if (
    /(пептиды|peptides|медный пептид|copper peptide|матриксил|matrixyl|аргирелин|argireline)/i.test(
      q,
    )
  )
    return 'peptides';
  // Ceramides
  if (/(церамиды|ceramides|керамиды)/i.test(q)) return 'ceramides';
  // Humectants - only general queries
  if (/(увлажнители|humectants|увлажняющие компоненты)/i.test(q)) return 'humectants';
  // Antioxidants - only general queries
  if (
    /(антиоксиданты|antioxidants)/i.test(q) &&
    !/(витамин\s*c|vitamin\s*c|ферул|ferulic|ресвератрол|resveratrol)/i.test(q)
  )
    return 'antioxidants';
  // Preservatives
  if (/(консерванты|preservatives)/i.test(q)) return 'preservatives';
  // Emulsifiers
  if (/(эмульгаторы|emulsifiers)/i.test(q)) return 'emulsifiers';
  // Surfactants
  if (/(пав|surfactants|ПАВ)/i.test(q) && !/(конкретн|specific)/i.test(q)) return 'surfactants';
  // Oils - only general queries
  if (
    /(масла|oils|растительные масла)/i.test(q) &&
    !/(кокос|coconut|жожоба|jojoba|арган|argan|ши|shea|абрикос|apricot)/i.test(q)
  )
    return 'oils';
  // Silicones
  if (/(силиконы|silicones)/i.test(q)) return 'silicones';
  // Retinoids
  if (/(ретиноиды|retinoids)/i.test(q)) return 'retinoids';
  // Niacinamide family - only general queries
  if (/(ниацинамид|niacinamide)/i.test(q) && /(семейств|family|групп|group)/i.test(q))
    return 'niacinamide';

  return null;
}

/**
 * Generate a response about an ingredient category.
 */
function categoryResponse(lang: Lang, category: string): string | null {
  const responses: Record<string, { ru: string; en: string }> = {
    acids: {
      ru: `**Кислоты в косметике**\n\nКислоты — одни из самых эффективных активных ингредиентов:\n\n• **AHA (альфа-гидроксикислоты)** — гликолевая, молочная, миндальная. Отшелушивают поверхность, выравнивают тон и текстуру. Рабочая концентрация: 5-10%.\n\n• **BHA (бета-гидроксикислоты)** — салициловая кислота. Проникает в поры, очищает, противовоспалительное. Рабочая концентрация: 1-2%.\n\n• **PHA (поли-гидроксикислоты)** — глюконолактон, лактобионовая кислота. Мягкое отшелушивание для чувствительной кожи.\n\n• **Азелаиновая кислота** — универсальная: акне, розацеа, пигментация. Безопасна при беременности.\n\n**Как использовать:** Начинайте с 1-2 раз в неделю, постепенно увеличивая. Всегда используйте SPF утром.\n\n**️ Не сочетайте:** с ретинолом в одно время (чередуйте дни).`,
      en: `**Acids in Skincare**\n\nAcids are among the most effective active ingredients:\n\n• **AHA (alpha-hydroxy acids)** — glycolic, lactic, mandelic. Exfoliate surface, even tone and texture. Working concentration: 5-10%.\n\n• **BHA (beta-hydroxy acids)** — salicylic acid. Penetrates pores, clears, anti-inflammatory. Working concentration: 1-2%.\n\n• **PHA (poly-hydroxy acids)** — gluconolactone, lactobionic acid. Gentle exfoliation for sensitive skin.\n\n• **Azelaic acid** — universal: acne, rosacea, pigmentation. Pregnancy-safe.\n\n**How to use:** Start 1-2 times per week, gradually increase. Always use SPF in the morning.\n\n**⚠️ Don't combine:** with retinol at the same time (alternate days).`,
    },
    peptides: {
      ru: `**Пептиды в косметике**\n\nПептиды — короткие цепочки аминокислот, сигнальные молекулы для кожи:\n\n• **Медный пептид (Copper Tripeptide-1)** — Стимулирует выработку коллагена, заживление, противовоспалительное.\n\n• **Matrixyl (Palmitoyl Pentapeptide-4)** — Стимулирует коллаген I и IV типа, уменьшает морщины.\n\n• **Argireline (Acetyl Hexapeptide-8)** — «Ботокс в бутылке», расслабляет мимические морщины.\n\n• **Palmitoyl Tripeptide-1 + Palmitoyl Tetrapeptide-7** — Комплекс Matrixyl 3000, мощный антивозрастной эффект.\n\n**Ключевые преимущества:** Антивозрастное, стимуляция коллагена, заживление, укрепление барьера.\n\n**Подходит для:** Всех типов кожи, особенно возрастной и поврежденной.\n\n**Безопасность:** Все пептиды безопасны при беременности и хорошо переносятся.`,
      en: `**Peptides in Skincare**\n\nPeptides are short amino acid chains, signaling molecules for skin:\n\n• **Copper Tripeptide-1** — Stimulates collagen production, healing, anti-inflammatory.\n\n• **Matrixyl (Palmitoyl Pentapeptide-4)** — Stimulates collagen I and IV, reduces wrinkles.\n\n• **Argireline (Acetyl Hexapeptide-8)** — "Botox in a bottle", relaxes expression lines.\n\n• **Palmitoyl Tripeptide-1 + Palmitoyl Tetrapeptide-7** — Matrixyl 3000 complex, powerful anti-aging.\n\n**Key benefits:** Anti-aging, collagen stimulation, healing, barrier strengthening.\n\n**Best for:** All skin types, especially aging and damaged skin.\n\n**Safety:** All peptides are pregnancy-safe and well-tolerated.`,
    },
    ceramides: {
      ru: `**Церамиды в косметике**\n\nЦерамиды — липиды, составляющие 50% защитного барьера кожи:\n\n• **Ceramide NP (Ceramide 3)** — Самый распространенный. Восстанавливает барьер, удерживает влагу.\n\n• **Ceramide AP (Ceramide 9)** — Поддерживает целостность барьера, противовоспалительное.\n\n• **Ceramide EOP (Ceramide 1)** — Связывает церамиды с холестерином и жирными кислотами.\n\n• **Phytosphingosine** — Предшественник церамидов, антимикробное.\n\n**Ключевые преимущества:** Восстановление барьера, увлажнение, защита от раздражителей.\n\n**Подходит для:** Сухой, чувствительной, поврежденной кожи, экземы, розацеа.\n\n**Безопасность:** Все церамиды безопасны при беременности. Идеальны для чувствительной кожи.`,
      en: `**Ceramides in Skincare**\n\nCeramides are lipids making up 50% of skin's protective barrier:\n\n• **Ceramide NP (Ceramide 3)** — Most common. Restores barrier, retains moisture.\n\n• **Ceramide AP (Ceramide 9)** — Maintains barrier integrity, anti-inflammatory.\n\n• **Ceramide EOP (Ceramide 1)** — Links ceramides with cholesterol and fatty acids.\n\n• **Phytosphingosine** — Ceramide precursor, antimicrobial.\n\n**Key benefits:** Barrier restoration, hydration, protection from irritants.\n\n**Best for:** Dry, sensitive, damaged skin, eczema, rosacea.\n\n**Safety:** All ceramides are pregnancy-safe. Ideal for sensitive skin.`,
    },
    humectants: {
      ru: `**Увлажнители (Humectants) в косметике**\n\nУвлажнители притягивают и удерживают влагу в коже:\n\n• **Гиалуроновая кислота** — Удерживает до 1000x своего веса в воде. Разные молекулярные веса для разных слоев кожи.\n\n• **Глицерин** — Золотой стандарт увлажнения. Дешевый, эффективный, универсальный.\n\n• **Пантенол (B5)** — Увлажняет, успокаивает, ускоряет заживление.\n\n• **Мочевина (Urea)** — Увлажняет и мягко отшелушивает. 5-10% для увлажнения, 10-40% для отшелушивания.\n\n• **Трегалоза, бетаин, PCA натрия** — Дополнительные увлажнители.\n\n**Ключевые преимущества:** Глубокое увлажнение, укрепление барьера, комфорт кожи.\n\n**Подходит для:** Всех типов кожи, особенно сухой и обезвоженной.\n\n**Безопасность:** Все увлажнители безопасны при беременности.`,
      en: `**Humectants in Skincare**\n\nHumectants attract and retain moisture in skin:\n\n• **Hyaluronic Acid** — Holds up to 1000x its weight in water. Different molecular weights for different skin layers.\n\n• **Glycerin** — Gold standard of hydration. Cheap, effective, universal.\n\n• **Panthenol (B5)** — Hydrates, soothes, accelerates healing.\n\n• **Urea** — Hydrates and gently exfoliates. 5-10% for hydration, 10-40% for exfoliation.\n\n• **Trehalose, Betaine, Sodium PCA** — Additional humectants.\n\n**Key benefits:** Deep hydration, barrier strengthening, skin comfort.\n\n**Best for:** All skin types, especially dry and dehydrated.\n\n**Safety:** All humectants are pregnancy-safe.`,
    },
    antioxidants: {
      ru: `**Антиоксиданты в косметике**\n\nАнтиоксиданты защищают кожу от свободных радикалов и преждевременного старения:\n\n• **Витамин C (L-Ascorbic Acid)** — Самый мощный. Осветляет, стимулирует коллаген, защищает от UV. Рабочая концентрация: 10-20%.\n\n• **Витамин E (Tocopherol)** — Питает, защищает, усиливает действие витамина C.\n\n• **Феруловая кислота** — Стабилизирует витамины C и E, усиливает их эффективность.\n\n• **Ресвератрол** — Из красного вина. Мощный антиоксидант, противовоспалительное.\n\n• **Коэнзим Q10 (Ubiquinone)** — Энергия для клеток, антивозрастное.\n\n• **Глутатион** — «Мастер-антиоксидант», осветляет, защищает.\n\n**Ключевые преимущества:** Защита от старения, осветление, стимуляция коллагена.\n\n**Подходит для:** Всех типов кожи, особенно тусклой и возрастной.\n\n**Безопасность:** Большинство антиоксидантов безопасны при беременности.`,
      en: `**Antioxidants in Skincare**\n\nAntioxidants protect skin from free radicals and premature aging:\n\n• **Vitamin C (L-Ascorbic Acid)** — Most powerful. Brightens, stimulates collagen, protects from UV. Working concentration: 10-20%.\n\n• **Vitamin E (Tocopherol)** — Nourishes, protects, enhances vitamin C.\n\n• **Ferulic Acid** — Stabilizes vitamins C and E, boosts their effectiveness.\n\n• **Resveratrol** — From red wine. Powerful antioxidant, anti-inflammatory.\n\n• **Coenzyme Q10 (Ubiquinone)** — Energy for cells, anti-aging.\n\n• **Glutathione** — "Master antioxidant", brightens, protects.\n\n**Key benefits:** Anti-aging protection, brightening, collagen stimulation.\n\n**Best for:** All skin types, especially dull and aging skin.\n\n**Safety:** Most antioxidants are pregnancy-safe.`,
    },
    preservatives: {
      ru: `**Консерванты в косметике**\n\nКонсерванты предотвращают рост бактерий и грибков:\n\n• **Феноксиэтанол (Phenoxyethanol)** — Самый распространенный. Безопасен до 1%. Может раздражать чувствительную кожу.\n\n• **Сорбат калия (Potassium Sorbate)** — Мягкий консервант. Часто используется в органической косметике.\n\n• **Бензоат натрия (Sodium Benzoate)** — Работает при низком pH. Безопасен.\n\n• **Каприлилгликоль (Caprylyl Glycol)** — Увлажняет и консервирует. Мягкий.\n\n• **Этилгексилглицерин (Ethylhexylglycerin)** — Усиливает действие других консервантов.\n\n**Важно:** Консерванты необходимы для безопасности продукта. «Без консервантов» часто означает более короткий срок годности или риск загрязнения.\n\n**Безопасность:** Все разрешенные консерванты безопасны в установленных концентрациях.`,
      en: `**Preservatives in Skincare**\n\nPreservatives prevent bacterial and fungal growth:\n\n• **Phenoxyethanol** — Most common. Safe up to 1%. May irritate sensitive skin.\n\n• **Potassium Sorbate** — Mild preservative. Often used in organic cosmetics.\n\n• **Sodium Benzoate** — Works at low pH. Safe.\n\n• **Caprylyl Glycol** — Hydrates and preserves. Mild.\n\n• **Ethylhexylglycerin** — Boosts other preservatives.\n\n**Important:** Preservatives are necessary for product safety. "Preservative-free" often means shorter shelf life or contamination risk.\n\n**Safety:** All approved preservatives are safe at established concentrations.`,
    },
    emulsifiers: {
      ru: `**Эмульгаторы в косметике**\n\nЭмульгаторы смешивают воду и масло в кремах:\n\n• **Цетеариловый спирт (Cetearyl Alcohol)** — Жирный спирт, не сушит. Смягчает, стабилизирует эмульсию.\n\n• **Глицерил стеарат (Glyceryl Stearate)** — Натуральный эмульгатор. Смягчает кожу.\n\n• **Полисорбат 80 (Polysorbate 80)** — Растворяет масла в воде. Может раздражать чувствительную кожу.\n\n• **Цетеарил глюкозид (Cetearyl Glucoside)** — Мягкий эмульгатор из растительных источников.\n\n**Важно:** Эмульгаторы необходимы для создания кремов и лосьонов. Без них продукт расслаивается.\n\n**Безопасность:** Большинство эмульгаторов хорошо переносятся.`,
      en: `**Emulsifiers in Skincare**\n\nEmulsifiers mix water and oil in creams:\n\n• **Cetearyl Alcohol** — Fatty alcohol, doesn't dry. Softens, stabilizes emulsion.\n\n• **Glyceryl Stearate** — Natural emulsifier. Softens skin.\n\n• **Polysorbate 80** — Dissolves oils in water. May irritate sensitive skin.\n\n• **Cetearyl Glucoside** — Mild emulsifier from plant sources.\n\n**Important:** Emulsifiers are necessary for creating creams and lotions. Without them, products separate.\n\n**Safety:** Most emulsifiers are well-tolerated.`,
    },
    surfactants: {
      ru: `**ПАВ (Поверхностно-активные вещества) в косметике**\n\nПАВ очищают кожу и создают пену:\n\n• **SLS (Sodium Lauryl Sulfate)** — Сильный очиститель. Может сушить и раздражать. Избегайте при чувствительной коже.\n\n• **SLES (Sodium Laureth Sulfate)** — Мягче SLS. Чаще используется в шампунях.\n\n• **Cocamidopropyl Betaine** — Мягкий ПАВ из кокоса. Хорошо переносится.\n\n• **Decyl Glucoside, Lauryl Glucoside** — Очень мягкие ПАВ из сахара. Для чувствительной кожи.\n\n• **Sodium Cocoyl Isethionate** — Мягкий ПАВ, создает кремовую пену.\n\n**Важно:** ПАВ необходимы для очищения. Ключ — выбрать подходящий для вашего типа кожи.\n\n**Для чувствительной кожи:** Избегайте SLS, выбирайте глюкозиды и бетаины.`,
      en: `**Surfactants in Skincare**\n\nSurfactants cleanse skin and create foam:\n\n• **SLS (Sodium Lauryl Sulfate)** — Strong cleanser. Can dry and irritate. Avoid for sensitive skin.\n\n• **SLES (Sodium Laureth Sulfate)** — Milder than SLS. Often used in shampoos.\n\n• **Cocamidopropyl Betaine** — Mild surfactant from coconut. Well-tolerated.\n\n• **Decyl Glucoside, Lauryl Glucoside** — Very mild surfactants from sugar. For sensitive skin.\n\n• **Sodium Cocoyl Isethionate** — Mild surfactant, creates creamy foam.\n\n**Important:** Surfactants are necessary for cleansing. Key is choosing the right one for your skin type.\n\n**For sensitive skin:** Avoid SLS, choose glucosides and betaines.`,
    },
    oils: {
      ru: `**Масла в косметике**\n\nНатуральные масла питают и защищают кожу:\n\n• **Кокосовое масло** — Комедогенность 4/5. Может забивать поры. Лучше для тела, чем для лица.\n\n• **Масло жожоба** — Комедогенность 2/5. Похоже на себум кожи. Универсальное.\n\n• **Аргановое масло** — Комедогенность 0/5. Богато витамином E. Для всех типов кожи.\n\n• **Масло шиповника** — Комедогенность 1/5. Богато ретиноевой кислотой. Антивозрастное.\n\n• **Масло ши (Shea Butter)** — Комедогенность 0-2/5. Питательное, защитное.\n\n**Комедогенность:** 0-2 — безопасно для пор, 3-4 — может забивать, 5 — точно забивает.\n\n**Для жирной кожи:** Выбирайте масла с комедогенностью 0-2.`,
      en: `**Oils in Skincare**\n\nNatural oils nourish and protect skin:\n\n• **Coconut Oil** — Comedogenicity 4/5. May clog pores. Better for body than face.\n\n• **Jojoba Oil** — Comedogenicity 2/5. Similar to skin sebum. Universal.\n\n• **Argan Oil** — Comedogenicity 0/5. Rich in vitamin E. For all skin types.\n\n• **Rosehip Oil** — Comedogenicity 1/5. Rich in retinoic acid. Anti-aging.\n\n• **Shea Butter** — Comedogenicity 0-2/5. Nourishing, protective.\n\n**Comedogenicity:** 0-2 — safe for pores, 3-4 — may clog, 5 — definitely clogs.\n\n**For oily skin:** Choose oils with comedogenicity 0-2.`,
    },
    silicones: {
      ru: `**Силиконы в косметике**\n\nСиликоны создают гладкую текстуру и защитную пленку:\n\n• **Диметикон (Dimethicone)** — Самый распространенный. Смягчает, защищает, не комедогенен.\n\n• **Циклопентасилоксан (Cyclopentasiloxane)** — Летучий силикон. Создает легкую текстуру, испаряется.\n\n• **Фенил триметикон (Phenyl Trimethicone)** — Придает блеск, часто в средствах для волос.\n\n**Миф:** «Силиконы забивают поры» — на самом деле диметикон некомедогенен.\n\n**Правда:** Силиконы не питают кожу, только создают временный эффект.\n\n**Для кого:** Отлично для мгновенного сглаживания纹理. Не заменяют увлажнение.`,
      en: `**Silicones in Skincare**\n\nSilicones create smooth texture and protective film:\n\n• **Dimethicone** — Most common. Softens, protects, non-comedogenic.\n\n• **Cyclopentasiloxane** — Volatile silicone. Creates light texture, evaporates.\n\n• **Phenyl Trimethicone** — Adds shine, often in hair products.\n\n**Myth:** "Silicones clog pores" — actually dimethicone is non-comedogenic.\n\n**Truth:** Silicones don't nourish skin, only create temporary effect.\n\n**For whom:** Great for instant smoothing. Don't replace hydration.`,
    },
    retinoids: {
      ru: `**Ретиноиды в косметике**\n\nРетиноиды — производные витамина A, золотой стандарт антивозрастного ухода:\n\n• **Ретинол (Retinol)** — Самая изученная форма. Требует постепенного введения. Рабочая концентрация: 0.1-1%.\n\n• **Ретиналь (Retinaldehyde)** — Сильнее ретинола, работает быстрее. Для опытных пользователей.\n\n• **Адапален (Adapalene)** — Синтетический ретиноид. Для акне. Отпускается по рецепту.\n\n• **Третиноин (Tretinoin)** — Самый сильный. Только по рецепту.\n\n• **Бакучиол (Bakuchiol)** — Растительная альтернатива. Безопасен при беременности.\n\n**⚠️ Беременность:** Ретинол, ретиналь, адапален, третиноин НЕ безопасны. Бакучиол — безопасная альтернатива.\n\n**Как использовать:** Только вечером. Начинайте с 1-2 раз в неделю. SPF утром обязателен.`,
      en: `**Retinoids in Skincare**\n\nRetinoids are vitamin A derivatives, gold standard of anti-aging:\n\n• **Retinol** — Most studied form. Requires gradual introduction. Working concentration: 0.1-1%.\n\n• **Retinaldehyde** — Stronger than retinol, works faster. For experienced users.\n\n• **Adapalene** — Synthetic retinoid. For acne. Prescription only.\n\n• **Tretinoin** — Strongest. Prescription only.\n\n• **Bakuchiol** — Plant-based alternative. Pregnancy-safe.\n\n**⚠️ Pregnancy:** Retinol, retinal, adapalene, tretinoin are NOT safe. Bakuchiol is a safe alternative.\n\n**How to use:** Evening only. Start 1-2 times per week. SPF in the morning is mandatory.`,
    },
    niacinamide: {
      ru: `**Ниацинамид (Витамин B3)**\n\nНиацинамид — один из самых универсальных и изученных ингредиентов:\n\n**Что делает:**\n• Укрепляет защитный барьер кожи\n• Снижает выработку себума\n• Осветляет гиперпигментацию\n• Противовоспалительное действие\n• Уменьшает видимые поры\n\n**Рабочая концентрация:** 2-10% (оптимально 5%)\n\n**Когда наносить:** Утро и вечер. Утром — под SPF, вечером — для восстановления барьера.\n\n**Совместимость:** Отлично сочетается с большинством ингредиентов. Может снижать эффективность витамина C при низком pH (разделяйте нанесение на 5-10 мин).\n\n**Подходит для:** Всех типов кожи, особенно жирной, склонной к акне, с гиперпигментацией.\n\n**Безопасность:** Безопасен при беременности. Не комедогенен.`,
      en: `**Niacinamide (Vitamin B3)**\n\nNiacinamide is one of the most versatile and studied ingredients:\n\n**What it does:**\n• Strengthens skin barrier\n• Reduces sebum production\n• Brightens hyperpigmentation\n• Anti-inflammatory\n• Minimizes visible pores\n\n**Working concentration:** 2-10% (optimal 5%)\n\n**When to apply:** Morning and evening. Morning — under SPF, evening — for barrier repair.\n\n**Compatibility:** Pairs well with most ingredients. May reduce vitamin C effectiveness at low pH (separate application by 5-10 min).\n\n**Best for:** All skin types, especially oily, acne-prone, hyperpigmentation.\n\n**Safety:** Pregnancy-safe. Non-comedogenic.`,
    },
  };

  const response = responses[category];
  if (!response) return null;

  return lang === 'en' ? response.en : response.ru;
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
  const rawQuestion = (entities.rawQuestion ?? '').toLowerCase();

  // Check for skin type questions
  if (
    /(тип\s*кож|какая\s*кожа|жирная\s*кожа|сухая\s*кожа|чувствительная\s*кожа|нормальная\s*кожа|комбинированная\s*кожа)/i.test(
      rawQuestion,
    )
  ) {
    return skinTypeResponse(lang, rawQuestion);
  }

  const q = `${rawQuestion} ${entities.rawIngredientTerms.join(' ')}`;
  const hint = profileHint(lang, context.profile, (c) => concernLabel(lang, c));
  return generalSkincare(lang, q, entities.concerns, hint);
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Fallback: convert raw key like 'film_forming' to 'film forming' */
export function humanizeLabel(key: string): string {
  return key.replace(/_/g, ' ');
}

// Greeting / small-talk detection. JS \b is ASCII-only and breaks on Cyrillic,
// so we match prefixes for longer words and exact tokens for short ones.
const GREETING_PREFIXES = [
  'привет',
  'здравствуй',
  'добрый день',
  'доброе утро',
  'добрый вечер',
  'спасибо',
  'благодар',
  'hello',
  'thank',
];
const GREETING_EXACT = new Set(['хай', 'hi', 'hey', 'yo', 'ок', 'окей', 'ok', 'thanks']);

function isGreeting(q: string): boolean {
  const s = q
    .toLowerCase()
    .replace(/[!,.?…]+$/, '')
    .trim();
  if (!s) return false;
  if (GREETING_EXACT.has(s)) return true;
  return GREETING_PREFIXES.some((g) => s === g || s.startsWith(g + ' '));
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
    return getEnrichedIngredients(
      entities.ingredients.map((i) => i.name),
      lang,
    );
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
    a.conflicts.find(
      (c) =>
        b.name.toLowerCase().includes(c.with.toLowerCase()) ||
        c.with.toLowerCase().includes(b.name.toLowerCase()),
    ) ??
    b.conflicts.find(
      (c) =>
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

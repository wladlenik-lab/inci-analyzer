/**
 * Spirit Service — main orchestrator for the Spirit AI Expert System.
 *
 * Replaces the old generateLocalSpiritResponse in apiClient.ts.
 * Pipeline: classify intent → extract entities → enrich from knowledge → build response.
 */

import { UserProfile, SpiritChatMessage, SpiritAnswer } from '../../types';
import { classifyIntent } from './intentClassifier';
import { extractEntities, ExtractedEntities } from './entityExtractor';
import { buildResponse, ResponseContext } from './responseBuilder';
import { isCosingLoaded, loadCosingData } from '../cosingLoader';
import { resolveLang, labels, Lang } from './labels';

export type { SpiritAnswer };

export type { SpiritChatMessage };

/**
 * Process a Spirit AI question using the local expert system.
 *
 * @param question - User's question
 * @param profile - User profile (skin type, concerns, etc.)
 * @param history - Previous chat messages (used for follow-up questions)
 * @param cosmeticBag - User's cosmetic products
 * @param seasonalNotes - User's seasonal notes
 * @param routineAnalysis - Optional routine analysis data
 */
export async function askSpirit(
  question: string,
  profile: UserProfile,
  history: SpiritChatMessage[] = [],
  cosmeticBag: any[] = [],
  seasonalNotes: string[] = [],
  routineAnalysis: any = null,
): Promise<SpiritAnswer> {
  const normalized = question.trim();
  const lang: Lang = resolveLang(profile?.language, normalized);

  if (!normalized) {
    return {
      answer: labels(lang).emptyPrompt,
      cached: false,
      source: 'local-expert',
    };
  }

  // Ensure the ingredient database is ready so entity extraction can resolve names
  if (!isCosingLoaded()) {
    await loadCosingData();
  }

  // 14-3: диалоговые продолжения «узнать больше?» / «нет».
  // «да/подробнее/больше» без нового ингредиента → полная карточка по теме
  // истории; «нет» → вежливое закрытие диалога.
  const MORE_RE =
    /^(да|ага|yes|yep|more|больше|подробнее|расскажи\s+подробнее|хочу\s+узнать\s+больше|ещё)/i;
  const NO_RE = /^(нет|no)[!.?]*$/i;
  const isMore = MORE_RE.test(normalized) && normalized.length <= 40;
  const isNo = NO_RE.test(normalized);

  // 1. Classify intent
  const intent = classifyIntent(normalized);

  // 2. Extract entities (ingredients, product types, concerns)
  let entities = await extractEntities(normalized);

  const ownIngredient =
    entities.ingredients.length > 0 ||
    (entities.canonicalTerms?.length ?? 0) > 0 ||
    entities.rawIngredientTerms.length > 0;

  // «Нет» без нового ингредиента — закрываем диалог, не наследуя тему.
  if (isNo && !ownIngredient && history.length > 0) {
    return { answer: labels(lang).closingLine, cached: false, source: 'local-expert' };
  }

  // 2b. Dialog context: follow-ups like "а он безопасен?" / "is it safe?"
  // carry no ingredient of their own — inherit from the previous question.
  // isMore форсирует наследование даже если «да» похоже на ингредиентное слово.
  const forceInherit = isMore && !ownIngredient;
  entities = await inheritFromHistory(entities, history, forceInherit);

  // «Да» → полная карточка по унаследованному ингредиенту: «да» само по себе
  // классифицируется как HELP, поэтому явно переключаем интент.
  const inheritedTopic =
    entities.ingredients.length > 0 ||
    (entities.canonicalTerms?.length ?? 0) > 0 ||
    entities.rawIngredientTerms.length > 0;
  const effectiveIntent =
    forceInherit && inheritedTopic
      ? { ...intent, intent: 'INGREDIENT_INFO' as const, questionFormat: 'detailed' as const }
      : intent;

  // 3. Build response context from profile + cosmetic bag
  const context: ResponseContext = {
    cosmeticBag: mapCosmeticBag(cosmeticBag),
    profile: mapProfile(profile),
    seasonalNotes,
    routineCard: routineAnalysis ?? undefined,
    lang,
  };

  // 4. Build formatted response
  const response = await buildResponse(effectiveIntent, entities, context);

  return {
    answer: response,
    cached: false,
    source: 'local-expert',
  };
}

// ─── Dialog context ────────────────────────────────────────────────────────────

/**
 * If the current question mentions no ingredient, re-extract entities from the
 * most recent user question that did — enables follow-ups ("а с чем его можно
 * сочетать?", "when should I apply it?").
 *
 * CRITICAL: Only inherit when the current question has NO ingredient-like terms
 * at all. If the user typed what looks like an ingredient name (even if extraction
 * failed), do NOT inherit from history — this prevents wrong answers like showing
 * retinol info when user asks about niacinamide.
 */
async function inheritFromHistory(
  entities: ExtractedEntities,
  history: SpiritChatMessage[],
  forceInherit = false,
): Promise<ExtractedEntities> {
  const hasIngredient =
    entities.ingredients.length > 0 ||
    (entities.canonicalTerms?.length ?? 0) > 0 ||
    entities.rawIngredientTerms.length > 0;
  if (hasIngredient || history.length === 0) return entities;

  // CRITICAL: Check if the current question contains ingredient-like terms
  // (Cyrillic or Latin words that look like ingredient names).
  // If yes, do NOT inherit — the extraction may have failed but the user
  // clearly asked about a specific ingredient.
  const rawQ = (entities.rawQuestion ?? '').trim();
  if (!forceInherit && rawQ.length > 0) {
    // Check for Cyrillic words (likely Russian ingredient names)
    const cyrillicWords = rawQ.match(/[а-яеё]{3,}/gi);
    // Check for Latin words that look like INCI names (2+ chars, not stopwords)
    const latinWords = rawQ.match(/\b[a-z]{3,}\b/gi);
    const stopwords = new Set([
      'что',
      'это',
      'такое',
      'как',
      'где',
      'когда',
      'зачем',
      'почему',
      'можно',
      'нужно',
      'ли',
      'или',
      'и',
      'а',
      'но',
      'в',
      'на',
      'для',
      'от',
      'по',
      'из',
      'к',
      'о',
      'об',
      'при',
      'до',
      'после',
      'the',
      'a',
      'an',
      'is',
      'are',
      'was',
      'were',
      'be',
      'been',
      'being',
      'have',
      'has',
      'had',
      'do',
      'does',
      'did',
      'will',
      'would',
      'could',
      'should',
      'may',
      'might',
      'shall',
      'can',
      'need',
      'what',
      'which',
      'who',
      'whom',
      'whose',
      'where',
      'when',
      'how',
      'why',
      'in',
      'on',
      'at',
      'to',
      'for',
      'of',
      'with',
      'by',
      'from',
      'about',
      'and',
      'or',
      'but',
      'not',
      'no',
      'nor',
      'so',
      'yet',
      'both',
      'either',
      'my',
      'your',
      'his',
      'her',
      'its',
      'our',
      'their',
      'me',
      'you',
      'him',
      'us',
      'them',
      'this',
      'that',
      'these',
      'those',
      'some',
      'any',
      'all',
      'each',
    ]);

    const hasCyrillicIngredient =
      cyrillicWords && cyrillicWords.some((w) => !stopwords.has(w.toLowerCase()));
    const hasLatinIngredient =
      latinWords && latinWords.some((w) => !stopwords.has(w.toLowerCase()) && w.length >= 4);

    // If question has ingredient-like words, do NOT inherit from history
    if (hasCyrillicIngredient || hasLatinIngredient) {
      return entities;
    }
  }

  // Walk history backwards, only user messages
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    if (msg.role !== 'user') continue;
    const prev = (msg.content ?? '').trim();
    if (!prev) continue;
    const prevEntities = await extractEntities(prev);
    const prevHasIngredient =
      prevEntities.ingredients.length > 0 ||
      (prevEntities.canonicalTerms?.length ?? 0) > 0 ||
      prevEntities.rawIngredientTerms.length > 0;
    if (prevHasIngredient) {
      // Pronoun follow-ups ("а он безопасен?", "is it safe?") refer to a
      // single ingredient — keep only the first (primary topic) one.
      const singular =
        /(^|[^а-яеёa-z])(он|она|оно|его|её|ей|им|it|its|he|she)([^а-яеёa-z]|$)/i.test(
          entities.rawQuestion ?? '',
        );
      const cut = singular ? 1 : Infinity;
      return {
        ...entities,
        ingredients: prevEntities.ingredients.slice(0, cut),
        canonicalTerms: prevEntities.canonicalTerms?.slice(0, cut),
        rawIngredientTerms: prevEntities.rawIngredientTerms.slice(0, cut),
      };
    }
  }
  return entities;
}

// ─── Context mappers ───────────────────────────────────────────────────────────

function mapProfile(profile: UserProfile): ResponseContext['profile'] {
  return {
    skinType: profile.skinType,
    concerns: profile.concerns ?? [],
    isPregnant: profile.pregnancy ?? false,
    isSensitive: profile.sensitivity === 'high',
    // «Профиль заполнен осознанно»: скип онбординга даёт дефолтный профиль,
    // и эксперт просит его заполнить вместо выдачи дефолтной рутины.
    // undefined (нет флага) = легаси-поведение «профиль заполнен».
    personalized: profile.personalized,
  };
}

function mapCosmeticBag(bag: any[]): ResponseContext['cosmeticBag'] {
  if (!bag || bag.length === 0) return [];
  return bag.map((item) => ({
    name: item.name ?? item.productName ?? 'Без названия',
    ingredients: item.ingredients ?? item.ingredientList ?? [],
  }));
}

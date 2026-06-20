/**
 * Entity Extractor for Spirit AI Expert System.
 *
 * Extracts ingredient names, product types, and skin concerns from user questions.
 * Uses cosingResolver fuzzy search for ingredient matching.
 */

import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { searchIngredientFuzzy, findIngredientByName } from '../cosingResolver';

export interface ExtractedEntities {
  ingredients: IngredientDBEntry[];
  productTypes: string[];
  concerns: string[];
  rawIngredientTerms: string[]; // original terms from question (for display)
  rawQuestion?: string; // original (trimmed) question text
}

// ─── Known product types (RU + EN) ─────────────────────────────────────────────
const PRODUCT_TYPES: Record<string, string> = {
  // Russian
  'крем': 'cream', 'сыворотка': 'serum', 'серум': 'serum', 'тоник': 'toner',
  'тонер': 'toner', 'гель': 'gel', 'лосьон': 'lotion', 'маска': 'mask',
  'скраб': 'scrub', 'пилинг': 'peel', 'пенка': 'cleanser', 'мыло': 'soap',
  'шампунь': 'shampoo', 'бальзам': 'balm', 'кондиционер': 'conditioner',
  'масло': 'oil', 'спрей': 'spray', 'эссенция': 'essence',
  // English
  'cream': 'cream', 'serum': 'serum', 'toner': 'toner', 'gel': 'gel',
  'lotion': 'lotion', 'mask': 'mask', 'scrub': 'scrub', 'peel': 'peel',
  'cleanser': 'cleanser', 'shampoo': 'shampoo', 'conditioner': 'conditioner',
  'balm': 'balm', 'oil': 'oil', 'spray': 'spray', 'essence': 'essence',
  'moisturizer': 'moisturizer', 'sunscreen': 'sunscreen', 'spf': 'spf',
};

// ─── Known skin types / concerns (RU + EN) ──────────────────────────────────────
const SKIN_CONCERNS: Record<string, string> = {
  // Russian
  'жирная': 'oily', 'сухая': 'dry', 'чувствительная': 'sensitive',
  'комбинированная': 'combination', 'нормальная': 'normal',
  'акне': 'acne', 'прыщи': 'acne', 'угри': 'acne',
  'пигментация': 'hyperpigmentation', 'пятна': 'hyperpigmentation',
  'морщины': 'wrinkles', 'старение': 'aging', 'омоложение': 'anti-aging',
  'покраснения': 'redness', 'раздражение': 'irritation',
  'обезвоженная': 'dehydrated', 'тусклая': 'dull',
  'поры': 'pores', 'черные точки': 'blackheads',
  'купероз': 'couperose', 'розацеа': 'rosacea',
  // English
  'oily': 'oily', 'dry': 'dry', 'sensitive': 'sensitive',
  'combination': 'combination', 'normal': 'normal',
  'acne': 'acne', 'breakout': 'acne', 'pimple': 'acne',
  'hyperpigmentation': 'hyperpigmentation', 'dark spots': 'hyperpigmentation',
  'wrinkles': 'wrinkles', 'aging': 'aging', 'anti-aging': 'anti-aging',
  'redness': 'redness', 'irritation': 'irritation',
  'dehydrated': 'dehydrated', 'dull': 'dull',
  'pores': 'pores', 'blackheads': 'blackheads',
  'couperose': 'couperose', 'rosacea': 'rosacea',
};

// ─── Russian → English ingredient name mapping ─────────────────────────────────
// COSING uses INCI (English) names. This map lets us resolve common Russian names.
const RU_TO_EN_INGREDIENT: Record<string, string> = {
  // Vitamins & actives
  'ниацинамид': 'niacinamide', 'никотинамид': 'niacinamide',
  'ретинол': 'retinol', 'ретинальдегид': 'retinaldehyde', 'ретинилпальмитат': 'retinyl palmitate',
  'бакучиол': 'bakuchiol',
  'витамин с': 'vitamin c', 'аскорбиновая кислота': 'ascorbic acid', 'л-аскорбиновая кислота': 'l-ascorbic acid',
  'витамин е': 'vitamin e', 'токоферол': 'tocopherol',
  'витамин а': 'vitamin a',
  'пантенол': 'panthenol', 'провитамин в5': 'panthenol', 'пантотеновая кислота': 'pantothenic acid',
  // Acids
  'салициловая кислота': 'salicylic acid',
  'гликолевая кислота': 'glycolic acid',
  'молочная кислота': 'lactic acid',
  'азелаиновая кислота': 'azelaic acid',
  'миндальная кислота': 'mandelic acid',
  'пировиноградная кислота': 'pyruvic acid',
  'лимонная кислота': 'citric acid',
  'винная кислота': 'tartaric acid',
  'яблочная кислота': 'malic acid',
  'феруловая кислота': 'ferulic acid',
  'транексамовая кислота': 'tranexamic acid',
  // Humectants & moisturizers
  'гиалуроновая кислота': 'hyaluronic acid', 'гиалуронат натрия': 'sodium hyaluronate',
  'глицерин': 'glycerin',
  'мочевина': 'urea',
  'сквалан': 'squalane', 'сквален': 'squalene',
  'аллантоин': 'allantoin',
  'бетаин': 'betaine',
  // Botanicals
  'центелла': 'centella asiatica', 'центелла азиатская': 'centella asiatica', 'цика': 'centella asiatica',
  'алоэ вера': 'aloe vera', 'алоэ': 'aloe vera',
  'зелёный чай': 'green tea', 'зеленый чай': 'green tea', 'камелия': 'camellia sinensis',
  'ромашка': 'chamomile',
  'чайное дерево': 'tea tree', 'мелалеука': 'melaleuca alternifolia',
  'календула': 'calendula',
  // Barrier & lipids
  'церамиды': 'ceramide np', 'церамид': 'ceramide np', 'керамиды': 'ceramide np',
  'холестерин': 'cholesterol',
  'жирные кислоты': 'fatty acids',
  'лецитин': 'lecithin',
  'фосфолипиды': 'phospholipids',
  // Exfoliants & enzymes
  'папаин': 'papain', 'бромелаин': 'bromelain',
  // Sunscreen filters
  'оксид цинка': 'zinc oxide',
  'диоксид титана': 'titanium dioxide',
  'авобензон': 'avobenzone',
  'октокрилен': 'octocrylene',
  // Preservatives & others
  'бензоиловый пероксид': 'benzoyl peroxide', 'бензоилпероксид': 'benzoyl peroxide',
  'парабены': 'parabens', 'метилпарабен': 'methylparaben',
  'феноксиэтанол': 'phenoxyethanol',
  // Oils
  'кокосовое масло': 'coconut oil', 'масло кокоса': 'coconut oil',
  'масло жожоба': 'jojoba oil', 'жожоба': 'jojoba oil',
  'ши': 'shea butter', 'масло ши': 'shea butter', 'карите': 'shea butter',
  'миндальное масло': 'almond oil',
  'оливковое масло': 'olive oil',
  'подсолнечное масло': 'sunflower oil',
  'касторовое масло': 'castor oil',
  'аргановое масло': 'argan oil',
  'масло виноградных косточек': 'grape seed oil',
  // Silicones
  'диметикон': 'dimethicone',
  'циклопентасилоксан': 'cyclopentasiloxane',
  // Peptides
  'пептиды': 'peptides', 'матриксил': 'matrixyl',
  'медные пептиды': 'copper peptides',
  // Thickeners & polymers
  'карбомер': 'carbomer',
  'ксантановая камедь': 'xanthan gum',
  // Niacinamide-related
  'цинк': 'zinc pca', 'пиритион цинка': 'zinc pyrithione',
  // Common actives
  'кофеин': 'caffeine',
  'арбутин': 'arbutin', 'альфа-арбутин': 'alpha-arbutin',
  'койевая кислота': 'kojic acid',
  'ресвератрол': 'resveratrol',
  'куркумин': 'curcumin',
  'бета-глюкан': 'beta-glucan',
  'сера': 'sulfur',
  'коллаген': 'collagen',
  'эластин': 'elastin',
  'биотин': 'biotin',
  // Surfactants
  'лаурилсульфат натрия': 'sodium lauryl sulfate',
  'лауретсульфат натрия': 'sodium laureth sulfate',
  'кокамидопропилбетаин': 'cocamidopropyl betaine',
};

// ─── Common "stopwords" to ignore when searching for ingredients ─────────────────
const STOPWORDS = new Set([
  'что', 'это', 'такой', 'такая', 'такое', 'как', 'где', 'когда', 'зачем',
  'почему', 'можно', 'нужно', 'ли', 'ли', 'или', 'и', 'а', 'но', 'в', 'на',
  'для', 'от', 'с', 'по', 'из', 'к', 'о', 'об', 'при', 'до', 'после',
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'need', 'dare', 'ought',
  'what', 'which', 'who', 'whom', 'whose', 'where', 'when', 'how', 'why',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'about',
  'and', 'or', 'but', 'not', 'no', 'nor', 'so', 'yet', 'both', 'either',
  'my', 'your', 'his', 'her', 'its', 'our', 'their',
  'me', 'you', 'him', 'us', 'them',
  'this', 'that', 'these', 'those', 'some', 'any', 'all', 'each',
  'tell', 'show', 'give', 'find', 'search', 'list', 'describe', 'explain',
  'расскажи', 'опиши', 'найди', 'покажи', 'помоги', 'подскажи',
  'могу', 'моё', 'моя', 'мой', 'мои', 'моей', 'своей',
  'очень', 'довольно', 'немного', 'много', 'мало',
]);

/**
 * Extract entities from a user question.
 */
export async function extractEntities(question: string): Promise<ExtractedEntities> {
  const q = question.trim();
  const qLower = q.toLowerCase();

  // 1. Extract product types
  const productTypes = extractProductTypes(qLower);

  // 2. Extract skin concerns
  const concerns = extractConcerns(qLower);

  // 3. Extract ingredient names (async — uses COSING fuzzy search)
  const { ingredients, rawIngredientTerms } = await extractIngredients(q);

  return { ingredients, productTypes, concerns, rawIngredientTerms, rawQuestion: q };
}

// ─── Concern stems (Russian declensions / EN) ──────────────────────────────────
// Matched as substrings so we catch declined forms ("прыщей", "сухой", "жирная").
const CONCERN_STEMS: Array<[string, string]> = [
  ['прыщ', 'acne'], ['угр', 'acne'], ['акне', 'acne'], ['высыпан', 'acne'],
  ['жирн', 'oily'], ['себум', 'oily'], ['жирност', 'oily'],
  ['сух', 'dry'], ['шелуш', 'dry'], ['стянут', 'dry'],
  ['обезвож', 'dehydrated'],
  ['чувствительн', 'sensitive'], ['реактивн', 'sensitive'],
  ['комбинир', 'combination'], ['смешанн', 'combination'],
  ['пигмент', 'hyperpigmentation'], ['пятн', 'hyperpigmentation'],
  ['морщин', 'wrinkles'], ['старен', 'aging'], ['омолож', 'aging'], ['возрастн', 'aging'],
  ['покрасн', 'redness'], ['раздраж', 'irritation'],
  ['тускл', 'dull'], ['расширенн', 'pores'], ['черн', 'blackheads'], ['чёрн', 'blackheads'],
  ['купероз', 'couperose'], ['розацеа', 'rosacea'], ['розаце', 'rosacea'],
];

function extractProductTypes(qLower: string): string[] {
  const found: string[] = [];
  for (const [term, type] of Object.entries(PRODUCT_TYPES)) {
    if (qLower.includes(term) && !found.includes(type)) {
      found.push(type);
    }
  }
  return found;
}

function extractConcerns(qLower: string): string[] {
  const found: string[] = [];
  // Check multi-word terms first, then single words
  const sortedTerms = Object.keys(SKIN_CONCERNS).sort((a, b) => b.length - a.length);
  for (const term of sortedTerms) {
    if (qLower.includes(term)) {
      const concern = SKIN_CONCERNS[term];
      if (!found.includes(concern)) {
        found.push(concern);
      }
    }
  }
  // Stem matching for Russian declensions
  for (const [stem, concern] of CONCERN_STEMS) {
    if (qLower.includes(stem) && !found.includes(concern)) {
      found.push(concern);
    }
  }
  return found;
}

/**
 * Translate a Russian ingredient term to its English INCI equivalent.
 * Checks multi-word phrases first (e.g. "гиалуроновая кислота"), then single words.
 */
function translateRuTerm(term: string): string | null {
  const lower = term.toLowerCase();
  // Direct match
  if (RU_TO_EN_INGREDIENT[lower]) return RU_TO_EN_INGREDIENT[lower];
  return null;
}

/**
 * Extract ingredient names by trying n-gram combinations and fuzzy matching.
 * Also translates common Russian ingredient names to English INCI names.
 */
async function extractIngredients(question: string): Promise<{
  ingredients: IngredientDBEntry[];
  rawIngredientTerms: string[];
}> {
  const words = question
    .toLowerCase()
    .replace(/[?!,.]/g, '')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));

  if (words.length === 0) {
    return { ingredients: [], rawIngredientTerms: [] };
  }

  const found: IngredientDBEntry[] = [];
  const rawTerms: string[] = [];
  const usedIndices = new Set<number>();

  // ── Step 1: Try multi-word Russian name translations (2-3 word phrases) ──
  for (let ngram = Math.min(3, words.length); ngram >= 2; ngram--) {
    for (let i = 0; i <= words.length - ngram; i++) {
      const range = Array.from({ length: ngram }, (_, k) => i + k);
      if (range.some(idx => usedIndices.has(idx))) continue;
      const phrase = words.slice(i, i + ngram).join(' ');
      const translated = translateRuTerm(phrase);
      if (translated) {
        try {
          // Use exact lookup for clean INCI names from dictionary
          const exact = await findIngredientByName(translated);
          if (exact) {
            if (!found.some(f => f.name === exact.name)) {
              found.push(exact);
              rawTerms.push(phrase);
              range.forEach(idx => usedIndices.add(idx));
            }
          } else {
            // Fallback to fuzzy if exact miss
            const results = await searchIngredientFuzzy(translated, 3);
            if (results.length > 0) {
              const best = results[0];
              if (!found.some(f => f.name === best.name)) {
                found.push(best);
                rawTerms.push(phrase);
                range.forEach(idx => usedIndices.add(idx));
              }
            }
          }
        } catch { /* COSING not loaded */ }
      }
    }
  }

  // ── Step 2: Try single-word Russian translations ──
  for (let i = 0; i < words.length; i++) {
    if (usedIndices.has(i)) continue;
    const word = words[i];
    const translated = translateRuTerm(word);
    if (translated) {
      try {
        // Use exact lookup for clean INCI names from dictionary
        const exact = await findIngredientByName(translated);
        if (exact) {
          if (!found.some(f => f.name === exact.name)) {
            found.push(exact);
            rawTerms.push(word);
            usedIndices.add(i);
          }
        } else {
          // Fallback to fuzzy if exact miss
          const results = await searchIngredientFuzzy(translated, 3);
          if (results.length > 0) {
            const best = results[0];
            if (!found.some(f => f.name === best.name)) {
              found.push(best);
              rawTerms.push(word);
              usedIndices.add(i);
            }
          }
        }
      } catch { /* COSING not loaded */ }
    }
  }

  // ── Step 3: Standard n-gram fuzzy search for unmatched words (EN names, etc.) ──
  for (let ngram = 3; ngram >= 1; ngram--) {
    for (let i = 0; i <= words.length - ngram; i++) {
      const range = Array.from({ length: ngram }, (_, k) => i + k);
      if (range.some(idx => usedIndices.has(idx))) continue;

      const term = words.slice(i, i + ngram).join(' ');
      if (ngram === 1 && term.length < 4) continue;

      try {
        const results = await searchIngredientFuzzy(term, 3);
        if (results.length === 0) continue;

        const best = results[0];
        const bestName = best.name.toLowerCase();

        const isGoodMatch =
          bestName.includes(term) ||
          term.includes(bestName) ||
          best.aliases.some(a => a.toLowerCase().includes(term) || term.includes(a.toLowerCase())) ||
          (term.length >= 5 && levenshteinRatio(term, bestName) > 0.7);

        if (isGoodMatch) {
          if (!found.some(f => f.name === best.name)) {
            found.push(best);
            rawTerms.push(term);
            range.forEach(idx => usedIndices.add(idx));
          }
        }
      } catch {
        // COSING not loaded yet — ignore
      }
    }
  }

  // ── Step 4: For any remaining untranslated RU terms, add them as raw terms
  // so the overlay can try to match them (overlay keys might have RU aliases).
  for (let i = 0; i < words.length; i++) {
    if (usedIndices.has(i)) continue;
    const translated = translateRuTerm(words[i]);
    if (translated) {
      // COSING didn't find it, but the overlay might know the English name
      rawTerms.push(translated);
      usedIndices.add(i);
    }
  }

  return { ingredients: found, rawIngredientTerms: rawTerms };
}

/**
 * Compute similarity ratio between two strings (0-1).
 * Simple character overlap heuristic — not full Levenshtein for performance.
 */
function levenshteinRatio(a: string, b: string): number {
  if (a === b) return 1;
  const longer = a.length > b.length ? a : b;
  const shorter = a.length > b.length ? b : a;
  if (longer.length === 0) return 1;

  let matches = 0;
  for (const ch of shorter) {
    if (longer.includes(ch)) matches++;
  }
  return matches / longer.length;
}

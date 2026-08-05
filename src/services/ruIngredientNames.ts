/**
 * ruIngredientNames.ts
 *
 * Shared Russian → INCI (English) ingredient name dictionary.
 * COSING stores INCI names only, so Cyrillic queries ("ретинол",
 * "гиалуроновая кислота") must be translated before lookup.
 *
 * Used by both the Spirit entity extractor and the global ingredient search.
 * Keep this module dependency-free to avoid import cycles.
 */

// ─── Russian → English ingredient name mapping ─────────────────────────────────
// Values are canonical overlay keys whenever possible.
export const RU_TO_EN_INGREDIENT: Record<string, string> = {
  // Vitamins & actives
  'ниацинамид': 'niacinamide', 'никотинамид': 'niacinamide',
  'ретинол': 'retinol', 'ретиналь': 'retinal', 'ретинальдегид': 'retinaldehyde',
  'ретинилпальмитат': 'retinyl palmitate', 'адапален': 'adapalene', 'третиноин': 'tretinoin',
  'бакучиол': 'bakuchiol',
  'витамин с': 'vitamin c', 'витамин c': 'vitamin c',
  'аскорбиновая кислота': 'ascorbic acid', 'л-аскорбиновая кислота': 'l-ascorbic acid',
  'витамин е': 'vitamin e', 'витамин e': 'vitamin e', 'токоферол': 'tocopherol',
  'витамин а': 'vitamin a', 'витамин a': 'vitamin a',
  'витамин в3': 'niacinamide', 'витамин b3': 'niacinamide',
  'витамин в5': 'panthenol', 'витамин b5': 'panthenol',
  'пантенол': 'panthenol', 'провитамин в5': 'panthenol', 'пантотеновая кислота': 'pantothenic acid',
  // Acids
  'салициловая кислота': 'salicylic acid', 'салициловая': 'salicylic acid',
  'гликолевая кислота': 'glycolic acid', 'гликолевая': 'glycolic acid',
  'молочная кислота': 'lactic acid', 'молочная': 'lactic acid',
  'азелаиновая кислота': 'azelaic acid', 'азелаиновая': 'azelaic acid',
  'миндальная кислота': 'mandelic acid', 'миндальная': 'mandelic acid',
  'пировиноградная кислота': 'pyruvic acid',
  'лимонная кислота': 'citric acid',
  'винная кислота': 'tartaric acid',
  'яблочная кислота': 'malic acid',
  'феруловая кислота': 'ferulic acid',
  'транексамовая кислота': 'tranexamic acid',
  'койевая кислота': 'kojic acid',
  // Humectants & moisturizers
  'гиалуроновая кислота': 'hyaluronic acid', 'гиалуроновая': 'hyaluronic acid',
  'гиалуронка': 'hyaluronic acid', 'гиалуронат натрия': 'sodium hyaluronate',
  'глицерин': 'glycerin',
  'мочевина': 'urea',
  'сквалан': 'squalane', 'сквален': 'squalene',
  'аллантоин': 'allantoin',
  'бетаин': 'betaine',
  'полиглутаминовая кислота': 'polyglutamic acid',
  // Botanicals
  'центелла': 'centella asiatica', 'центелла азиатская': 'centella asiatica', 'цика': 'centella asiatica',
  'алоэ вера': 'aloe vera', 'алоэ': 'aloe vera',
  'зелёный чай': 'green tea extract', 'зеленый чай': 'green tea extract', 'камелия': 'camellia sinensis',
  'ромашка': 'chamomile',
  'чайное дерево': 'tea tree oil', 'мелалеука': 'melaleuca alternifolia',
  'календула': 'calendula',
  'полынь': 'mugwort extract',
  'солодка': 'licorice root extract', 'лакрица': 'licorice root extract',
  'гамамелис': 'witch hazel',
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
  'оксибензон': 'oxybenzone',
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
  'масло шиповника': 'rosehip oil',
  // Silicones
  'диметикон': 'dimethicone',
  'циклопентасилоксан': 'cyclopentasiloxane',
  // Peptides
  'пептиды': 'peptides', 'матриксил': 'matrixyl',
  'медные пептиды': 'copper peptide',
  // Thickeners & polymers
  'карбомер': 'carbomer',
  'ксантановая камедь': 'xanthan gum',
  // Niacinamide-related
  'цинк': 'zinc pca', 'пиритион цинка': 'zinc pyrithione',
  // Common actives
  'кофеин': 'caffeine',
  'арбутин': 'arbutin', 'альфа-арбутин': 'alpha arbutin',
  'ресвератрол': 'resveratrol',
  'куркумин': 'curcumin',
  'бета-глюкан': 'beta-glucan',
  'сера': 'sulfur',
  'коллаген': 'collagen',
  'эластин': 'elastin',
  'биотин': 'biotin',
  'улиточный муцин': 'snail mucin', 'муцин улитки': 'snail mucin', 'муцин': 'snail mucin',
  'прополис': 'propolis',
  // Surfactants
  'лаурилсульфат натрия': 'sodium lauryl sulfate',
  'лауретсульфат натрия': 'sodium laureth sulfate',
  'кокамидопропилбетаин': 'cocamidopropyl betaine',
};

/**
 * Russian stem prefixes for declined forms ("ретинолом", "ниацинамида",
 * "гиалуроновую"). Matched with startsWith when the stem is long enough.
 */
export const RU_STEMS: Array<[string, string]> = [
  ['ниацинамид', 'niacinamide'], ['никотинамид', 'niacinamide'],
  ['ретинол', 'retinol'], ['ретинал', 'retinal'], ['бакучиол', 'bakuchiol'],
  ['пантенол', 'panthenol'], ['токоферол', 'tocopherol'],
  ['глиалурон', 'hyaluronic acid'], ['гиалурон', 'hyaluronic acid'],
  ['глицерин', 'glycerin'], ['сквалан', 'squalane'],
  ['аллантоин', 'allantoin'], ['бетаин', 'betaine'], ['мочевин', 'urea'],
  ['салицилов', 'salicylic acid'], ['гликолев', 'glycolic acid'],
  ['молочн', 'lactic acid'], ['азелаин', 'azelaic acid'], ['азелаинов', 'azelaic acid'],
  ['миндальн', 'mandelic acid'], ['ферулов', 'ferulic acid'],
  ['транексамов', 'tranexamic acid'], ['койев', 'kojic acid'],
  ['аскорбин', 'ascorbic acid'],
  ['центелл', 'centella asiatica'], ['цика', 'centella asiatica'],
  ['ромашк', 'chamomile'], ['календул', 'calendula'],
  ['церамид', 'ceramide np'], ['керамид', 'ceramide np'],
  ['феноксиэтанол', 'phenoxyethanol'], ['бензоилпероксид', 'benzoyl peroxide'],
  ['диметикон', 'dimethicone'], ['карбомер', 'carbomer'],
  ['кофеин', 'caffeine'], ['арбутин', 'arbutin'], ['ресвератрол', 'resveratrol'],
  ['биотин', 'biotin'], ['коллаген', 'collagen'], ['эластин', 'elastin'],
  ['пептид', 'peptides'], ['жожоба', 'jojoba oil'],
  ['адапален', 'adapalene'], ['третиноин', 'tretinoin'],
  ['муцин', 'snail mucin'], ['прополис', 'propolis'],
];

/**
 * Translate a Russian search query to its canonical INCI (English) term.
 * Returns null when the query has no Cyrillic or no known translation.
 */
export function translateRuIngredientQuery(rawQuery: string): string | null {
  const q = rawQuery.toLowerCase().replace(/ё/g, 'е').trim();
  if (!q || !/[а-я]/.test(q)) return null;

  const exact = RU_TO_EN_INGREDIENT[q];
  if (exact) return exact;

  // Declined forms via stem prefixes ("ретинолом" → retinol)
  for (const word of q.split(/[\s,;]+/)) {
    if (word.length < 4) continue;
    for (const [stem, en] of RU_STEMS) {
      if (word.startsWith(stem)) return en;
    }
  }
  return null;
}

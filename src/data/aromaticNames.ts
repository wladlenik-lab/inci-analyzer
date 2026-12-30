/** Чем пахнет косметика: отдушки, душистые аллергены из списка ЕС и эфирные масла. */

export const FRAGRANCE_PATTERNS: readonly RegExp[] = [
  /\bparfum\b/i,
  /\bfragrance\b/i,
  /\bperfume\b/i,
  /\baroma\b/i,
];

export const EU_FRAGRANCE_ALLERGEN_PATTERNS: readonly RegExp[] = [
  /\blimonene\b/i,
  /\blinalool\b/i,
  /\bcitronellol\b/i,
  /\bgeraniol\b/i,
  /\bcitral\b/i,
  /\beugenol\b/i,
  /\bisoeugenol\b/i,
  /\bcoumarin\b/i,
  /\bfarnesol\b/i,
  /\bcinnamal\b/i,
  /\bcinnamyl alcohol\b/i,
  /\bhexyl cinnamal\b/i,
  /\bhydroxycitronellal\b/i,
  /\bbenzyl salicylate\b/i,
  /\bbenzyl benzoate\b/i,
  /\bbenzyl cinnamate\b/i,
  /\balpha[- ]isomethyl ionone\b/i,
  /\bamyl cinnamal\b/i,
  /\banise alcohol\b/i,
  /\bbutylphenyl methylpropional\b/i,
  /\blilial\b/i,
  /\blyral\b/i,
];

const ESSENTIAL_OIL_PATTERNS: readonly RegExp[] = [
  /\bessential oil\b/i,
  /\bmentha (?:piperita|arvensis|viridis)\b.*\boil\b/i,
  /\bpeppermint oil\b/i,
  /\beucalyptus\b.*\boil\b/i,
  /\bzingiber officinale\b.*\boil\b/i,
  /\bginger\b.*\boil\b/i,
  /\blavandula\b.*\boil\b/i,
  /\blavender oil\b/i,
  /\bcitrus (?:limon|aurantium|paradisi|sinensis|bergamia|nobilis|reticulata)\b.*\boil\b/i,
  /\brosmarinus officinalis\b.*\boil\b/i,
  /\bpelargonium\b.*\boil\b/i,
  /\bcymbopogon\b.*\boil\b/i,
  /\bcananga odorata\b.*\boil\b/i,
  /\bmelaleuca alternifolia\b.*\boil\b/i,
  /\btea tree oil\b/i,
  /\banthemis nobilis\b.*\boil\b/i,
  /\bsalvia\b.*\boil\b/i,
  /\bthymus\b.*\boil\b/i,
  /\bcedrus\b.*\boil\b/i,
  /\bjasminum\b.*\boil\b/i,
  /\brosa damascena\b.*\boil\b/i,
];

/**
 * Эфирное масло, а не жирное из семян того же рода: масло чиа (Salvia hispanica
 * seed oil) попадало сюда из-за шалфея и зря пугало чувствительную кожу.
 */
export const isEssentialOil = (name: string): boolean =>
  ESSENTIAL_OIL_PATTERNS.some((pattern) => pattern.test(name)) && !/\bseed oil\b/i.test(name);

/**
 * Масла, которые движок раздражителей не учитывает, но для человека с аллергией
 * на отдушки это те же душистые вещества.
 */
const MORE_AROMATIC_OILS =
  /\b(?:citrus|litsea cubeba|pogostemon|juniperus|eugenia caryophyllus|syzygium aromaticum|cinnamomum|origanum|ocimum|abies|pinus|commiphora|boswellia|vetiveria|chrysopogon|foeniculum|illicium|aniba|cupressus|santalum|laurus nobilis|coriandrum|mentha|melissa|myristica|amyris|gaultheria|vanilla|ylang|patchouli|bergamot|neroli|petitgrain|clove|sandalwood|frankincense)\b.*\b(?:oil|water|absolute)\b/i;

export const isAromatic = (name: string): boolean =>
  FRAGRANCE_PATTERNS.some((pattern) => pattern.test(name)) ||
  EU_FRAGRANCE_ALLERGEN_PATTERNS.some((pattern) => pattern.test(name)) ||
  isAromaticOil(name);

export const isAromaticOil = (name: string): boolean =>
  isEssentialOil(name) || (MORE_AROMATIC_OILS.test(name) && !/\bseed oil\b/i.test(name));

/**
 * Название средства без витрины.
 *
 * Магазины кладут в название акцию, фасовку и количество в коробке:
 * «🎖️ TOP | BUY 1 ➕ GET 2 FREE | Best-Selling mixsoon Bean Collagen Hydrogel Mask
 * (5 Sheets × 3)». На карточке должно остаться «Bean Collagen Hydrogel Mask».
 */

const PROMO =
  /\b(?:buy\s*\d|get\s*\d|\d\s*\+\s*\d\s*(?:free|sale)?|free gifts?|gift with|best[\s-]?sell\w*|sale|\d+\s*%\s*off|deal|limited(?:\s+\w+)?\s+edition|exclusive|new arrival|hot item)\b/i;
const EMOJI =
  /\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]|[\u{1F3FB}-\u{1F3FF}]|\u200d|\ufe0f|\u20e3/gu;
/** «8 Fl. Oz», «1.7 Oz», «150ml», «(2x8ml)», «354ML/12 FLZ». */
const AMOUNT = String.raw`\d+(?:[.,]\d+)?\s?(?:ml|cl|l|g|gr|fl\.?\s?oz|flz|oz|мл|г|гр)\b\.?`;
const SIZE = new RegExp(
  String.raw`[\s,(–-]*(?:\b\d+\s?[x×*]\s?)?${AMOUNT}(?:\s?[/·]\s?${AMOUNT})?\s?\)?\s*\+?`,
  'giu',
);
/** Сколько штук в коробке: к самому средству отношения не имеет. */
const COUNT =
  /[\s,*×–-]*[([]?\s*(?:set of \d+ \w+|pack of \d+|\d+[\s-]?packs?|maxi pack|family pack|\d+\s*(?:sheets?|count|pcs|ea|pads?|wipes|stk|шт)\b(?:\s*[×x]\s*\d+)?|single|copy|(?:pump\s+)?refill(?: pouch)?|renewed)\s*[)\]]?(?=$|[\s,)–-])/giu;
const FORMAT =
  /(?<![\p{L}-])(?:travel[\s-]?size|mini(?!\s?(?:mal|m))|supersize|jumbo|deluxe size|value size)(?![\p{L}-])\s*[-–:]?\s*/giu;
/** В середине английского названия эти слова остаются заглавными. */
const KEEP_CAPS =
  /^(?:SPF|PA\+*|UV[AB]?|AHA|BHA|PHA|LHA|HA|PDRN|DNA|NMF|NAD|EGF|CC|BB|AM|PM|SA|PRO|SOS|CICA|TECA|TXA|MG|pH|II|III|IV|C|E|A|B\d+|Q10|[A-Z]\d+|\d+[A-Z]*)$/;

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function calmCaps(title: string): string {
  const letters = title.replace(/[^\p{L}]/gu, '');
  if (letters.length < 8 || letters !== letters.toUpperCase()) return title;
  return title
    .split(/(\s+|-)/)
    .map((word) =>
      KEEP_CAPS.test(word) || !/\p{L}/u.test(word)
        ? word
        : word.charAt(0) + word.slice(1).toLowerCase(),
    )
    .join('');
}

export function cleanProductTitle(raw: string, brand = ''): string {
  let title = raw
    .normalize('NFC')
    .replace(/&amp;/g, '&')
    .replace(/&(?:quot|#34);|["«»“”]/g, '')
    .replace(/&(?:#39|apos|rsquo);/g, "'")
    .replace(/[®™©℠]/g, '')
    .replace(EMOJI, ' ');
  // «TOP | BUY 1 GET 2 FREE | Best-Selling …»: рекламные куски между чертами.
  if (title.includes('|')) {
    const parts = title.split('|').map((part) => part.trim());
    const real = parts.filter(
      (part) =>
        part && !/^(?:top|new|hot|sale|event)$/i.test(part) && !/\b(?:buy|get)\s*\d/i.test(part),
    );
    title =
      real.sort(
        (a, b) => Number(PROMO.test(a)) - Number(PROMO.test(b)) || b.length - a.length,
      )[0] ?? title;
  }
  title = title
    .replace(new RegExp(PROMO.source, 'gi'), ' ')
    .replace(/\[\s*(?:new|renewed|event)\s*\]/gi, ' ')
    .replace(SIZE, ' ')
    .replace(COUNT, ' ')
    .replace(FORMAT, ' ')
    .replace(/\(\s*(?:hygiene)?\s*\)|\[\s*\]|\([^()]*\($/gi, ' ')
    .replace(/\s+([,.:;)])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,.:;|/+–—-]+|[\s,.:;|/–—-]+$/g, '')
    .trim();
  // «Aveeno Aveeno Baby», «Gloss Gloss»: одно слово дважды подряд. «Ylang Ylang» — имя.
  title = title.replace(/(?<!\p{L})(?!ylang|muru)(\p{L}{4,}) \1(?!\p{L})/giu, '$1');
  // «L'Oreal Revitalift» у марки «L'Oréal Paris»: то же имя другим написанием.
  if (/^l'or[eé]al/i.test(brand)) title = title.replace(/^l'?or[eé]al(?: paris)?\s+/i, '');
  if (brand) {
    // «La Roche Posay Effaclar»: дефис в названии часто теряют.
    const name = escape(brand).replace(/[-\s]+/g, '[-\\s]+');
    const rest = title.replace(new RegExp(`^(?:${name})(?:\\s*[-–:,]\\s*|\\s+)`, 'i'), '');
    // «Nivea Soft» без марки стало бы просто «Soft».
    if (rest !== title && rest.length >= 9 && /\s/.test(rest)) title = rest;
  }
  title = calmCaps(title);
  if (title.length < 3) return raw.replace(/\s+/g, ' ').trim();
  // «aPAD» и «pH Cleanser» начинаются со строчной намеренно.
  return /^\p{Ll}\p{Lu}/u.test(title) ? title : title.charAt(0).toUpperCase() + title.slice(1);
}

/** Юрлицо или соседняя марка вместо настоящей: «BRYNILD GRUPPEN AS — Nivea Men». */
const MISPLACED: Array<[brand: RegExp, title: RegExp, real: string]> = [
  [/^(?:brynild gruppen as|nivea)$/i, /^nivea\b/i, 'Nivea'],
  [/^aspire brands as$/i, /^batiste\b/i, 'Batiste'],
  [/^swiss toniq geneva$/i, /^swiss toniq\b/i, 'Swiss Toniq'],
  [/^e beauty planet$/i, /^love beauty/i, 'Love Beauty and Planet'],
  [/^hul$/i, /^vaseline\b/i, 'Vaseline'],
  [
    /^(?:l'or[eé]al(?: paris)?|loving)$/i,
    /^(?:garnier|ultra doux|fructis|wahre sch[aä]tze|loving blends|blends)\b/i,
    'Garnier',
  ],
];

/** Одна марка в разных написаниях. Ключ: строчными, без знаков. */
const SPELLINGS: Record<string, string> = {
  'it s a 10': "It's a 10",
  'paula s choice': "Paula's Choice",
  'paula s coiche': "Paula's Choice",
  'parent s choice': "Parent's Choice",
  'carol s daughter': "Carol's Daughter",
  'palmer s': "Palmer's",
  'phyt s': "Phyt's",
  'simond s': "Simond's",
  'kiehl s since 1851': "Kiehl's",
  'johnson s baby': "Johnson's",
  't is for tame': 'T is for Tame',
  'nature clean frank t ross': 'Nature Clean',
  'spa sentials': 'Spa•scentials',
  'nordic sense a s': 'Nordic Sense',
  'allison a s': 'Allison',
  'n a e': 'N.A.E.',
  schwarkzopf: 'Schwarzkopf',
  'schwarzkopf henkel': 'Schwarzkopf',
  'heads and shoulders': 'Head & Shoulders',
  'clean and clear': 'Clean & Clear',
  'petrole hahn': 'Pétrole Hahn',
  elseve: "L'Oréal Paris",
  'l oreal paris studio line': "L'Oréal Paris",
  fructis: 'Garnier',
  'garnier fructis': 'Garnier',
  'garnier ambre solaire sensitive expert': 'Garnier',
  soonjung: 'Etude',
  'cms lab inc': 'Cell Fusion C',
  'lea nature laboratoire': 'Léa Nature',
  'dm alverde': 'Alverde',
  'dm alverde naturkosmetik': 'Alverde',
  'syoss men': 'Syoss',
  'sun dance': 'Sundance',
  'the inkey list': 'The INKEY List',
  'the beautydept': 'Beautydept.',
  'body shop': 'The Body Shop',
  cocokind: 'Cocokind',
  'isana rossmann': 'Isana',
  'balea med dm': 'Balea med',
  'manava marque repère': 'Marque Repère',
  'nutribela15 made by qualá s a': 'Nutribela',
  'filoclen inbiotech': 'Filoclen',
  'herbal essences shampoo': 'Herbal Essences',
  'benow inc': 'Numbuzin',
  'beauty selection co ltd': 'Biodance',
  'bonaventura sales': 'Simple',
  'bonaventura sales as': 'Simple',
  'hej organic gmbh': 'Hej Organic',
  '360': '360 Hair Professional',
  '180 ml': "L'Oréal Paris",
};

export function realBrand(brand: string, title: string): string {
  const misplaced = MISPLACED.find(
    ([from, starts]) => from.test(brand.trim()) && starts.test(title.trim()),
  );
  if (misplaced) return misplaced[2];
  const key = brand
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return SPELLINGS[key] ?? brand;
}

/** Набор из нескольких средств: одного состава у него нет, разбирать нечего. */
const BUNDLE =
  /\bcoffret\b|\bgift set\b|month supply|\b(?:starter|hair colou?r|radiant) kit\b|\b(?:shampoo|conditioner|serum|mask|brush|gel)\b.*(?:\+|&|\band\b|,).*\b(?:shampoo|conditioner|serum|mask|brush|oil)\b.*\bset\b|\bserum set\b|\bduo\b.*\b(?:shampoo|gel)\b.*\+.*\b(?:conditioner|serum)\b|\(.*\bgel\b.*\+.*\bserum\b.*\)|\bbuilder\+? system\b|leave-in mask & finishing oil|\bsachets?\b/i;

export const isBundleTitle = (title: string): boolean => BUNDLE.test(title);

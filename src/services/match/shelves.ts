/**
 * Полки подбора: что лежит в категории и какие внутри неё подразделы.
 *
 * «Скрабы и кислоты» — полка по действию, а не по виду флакона. Каталог
 * раскладывает средства по виду, поэтому кислотный тоник числился тонером, пэды с
 * BHA — пэдами, и на полке оставалось 17 карточек. Здесь средство попадает на неё
 * по названию и составу, а его собственная категория не меняется: в уходе тоник
 * по-прежнему стоит на шаге тоника.
 */
import type { HairSubCategory, MatchCategoryId } from './productsCompile';
import type { MatchProduct } from './types';

export type ExfoliantKind = 'scrub' | 'acid' | 'enzyme';
export const EXFOLIANT_KINDS: ExfoliantKind[] = ['acid', 'scrub', 'enzyme'];
export const HAIR_KINDS: HairSubCategory[] = [
  'shampoo',
  'conditioner',
  'hair_mask',
  'leave_in',
  'hair_oil',
  'hair_serum',
  'scalp',
  'styling',
];

// Граница слова через \p{L}: `\b` в JS не понимает кириллицу.
const word = (source: string) => new RegExp(`(?<!\\p{L})(?:${source})`, 'iu');

/** Тело, губы, волосы и снимаемые плёнкой маски: полка здесь лицевая и про отшелушивание. */
const NOT_FACE = word(
  'body|corps|körper|korper|vücut|vucut|cuerpo|corporal|ciała|tělo|foot|feet|fuß|fuss|pieds|lip\\b|lips|lèvres|hand|hände|mains|cuticle|тел[ао]|ступн|ног\\b|ногам|рук\\b|губ|scalp|hair|cheveux|haar|saç|elseve|elvital|timotei|damage therapy|peel-?off|dismutase',
);
const SCRUB = word(
  'scrub|gommage|esfoliante|exfoliating (?:face )?(?:wash|cleanser)|face polish|facial polish|microdermabrasion|waschpeeling|peelingseife|скраб|гоммаж',
);
const ENZYME = word(
  'enzym|энзим|papain|peeling gel|gel peeling|peeling powder|пилинг-?скатк|скатк',
);
const ACID_NAME = word(
  'aha\\b|bha\\b|pha\\b|lha\\b|glycolic|glykol|lactic acid|mandelic|salicyl|azelaic|gluconolactone|lactobionic|acid (?:toner|peel|exfoliat|pad)|exfoliat|exfoliant|peel|resurfac|кислот|салицил|гликолев|миндальн|молочн\\p{L}* кислот|пилинг|эксфолиа',
);
const ACIDS = [
  'glycolic acid',
  'lactic acid',
  'mandelic acid',
  'salicylic acid',
  'capryloyl salicylic acid',
  'betaine salicylate',
  'gluconolactone',
  'lactobionic acid',
  'tartaric acid',
  'malic acid',
  'azelaic acid',
];
/** Молочная и яблочная кислоты в конце списка только правят pH. */
const WORKING_POSITION = 7;
const ENZYMES = ['papain', 'bromelain', 'subtilisin', 'protease', 'carica papaya fruit extract'];
const ABRASIVES = [
  'perlite',
  'pumice',
  'juglans regia shell powder',
  'prunus armeniaca seed powder',
  'prunus amygdalus dulcis shell powder',
  'oryza sativa bran powder',
  'hydrated silica',
  'maris sal',
];
/** Кислоты работают в том, что остаётся на коже. Санскрин и умывалка — не пилинг. */
const LEAVE_ON: MatchCategoryId[] = ['toner', 'serum', 'pads', 'mask', 'exfoliant'];

const cache = new WeakMap<MatchProduct, ExfoliantKind | null>();

function classify(product: MatchProduct): ExfoliantKind | null {
  const { n: name, c: shelves, ci } = product;
  if (shelves.includes('hair') || shelves.includes('spf')) return null;
  const dedicated = shelves.includes('exfoliant');
  if (!dedicated && NOT_FACE.test(name)) return null;

  if (SCRUB.test(name)) return 'scrub';
  const top = ci.slice(0, 12);
  if (ENZYME.test(name)) return 'enzyme';
  const leaveOn = LEAVE_ON.some((shelf) => shelves.includes(shelf));
  const acidAt = ci.findIndex((inci) => ACIDS.includes(inci));
  if (acidAt >= 0 && ACID_NAME.test(name) && (leaveOn || dedicated)) return 'acid';
  if (acidAt >= 0 && acidAt < WORKING_POSITION && leaveOn) return 'acid';
  if (!dedicated) return null;
  if (top.some((inci) => ENZYMES.includes(inci))) return 'enzyme';
  return ci.some((inci) => ABRASIVES.includes(inci)) || acidAt < 0 ? 'scrub' : 'acid';
}

/** Подраздел «Скрабов и кислот» или null, если средство не отшелушивает. */
export function exfoliantKind(product: MatchProduct): ExfoliantKind | null {
  let kind = cache.get(product);
  if (kind === undefined) {
    kind = classify(product);
    cache.set(product, kind);
  }
  return kind;
}

/** Лежит ли средство на полке: один ответ для счётчика, поиска и топов. */
export function onShelf(product: MatchProduct, category: MatchCategoryId): boolean {
  return category === 'exfoliant' ? exfoliantKind(product) !== null : product.c.includes(category);
}

/** Подраздел полки: вид отшелушивания или шаг ухода за волосами. */
export type ShelfKind = ExfoliantKind | HairSubCategory;

export const SHELF_KINDS: Partial<Record<MatchCategoryId, readonly ShelfKind[]>> = {
  exfoliant: EXFOLIANT_KINDS,
  hair: HAIR_KINDS,
};

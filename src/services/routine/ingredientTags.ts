/**
 * ingredientTags.ts — детерминированная классификация средств косметички
 * по активным классам (тегам) на основе INCI-сигнатур.
 *
 * Правила:
 * - Чистая функция: только item.ingredients + item.rawComposition (+ опционально
 *   COSING dbMap для UV-фильтров по функциям/поколению фильтра).
 * - Никакой магии по брендам/ценам — только состав и productType.
 * - Медь (copper) определяется ДО пептидов, чтобы copper tripeptide не стал
 *   просто «пептидом».
 */

import type { CosmeticBagItem, Ingredient, ProductType } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { resolveIngredientsByNamesSync } from '../ingredientDbService';
import { RETINOID_PATTERNS } from '../retinoids';
import { findUvFilter } from '../../data/uvRegistry';
import type { ActiveTag } from './types';

/** Все имена проверяются в нижнем регистре. */
function lower(value: string): string {
  return value.toLowerCase();
}

/**
 * Сигнатуры INCI-имён для активных классов.
 * Проверяются по каждому ингредиенту (name), а «сырые» паттерны — ещё и по
 * rawComposition целиком.
 */
const INGREDIENT_SIGNATURES: Array<{ tag: ActiveTag; patterns: RegExp[] }> = [
  // Витамин C: аскорбиновая кислота и стабильные производные
  {
    tag: 'vitamin_c',
    patterns: [
      /\bascorbic acid\b/i,
      /\bascorbyl\b/i, // ascorbyl glucoside, tetrahexyldecyl ascorbate и пр.
      /\bsodium ascorbyl\b/i,
      /\bmagnesium ascorbyl\b/i,
      /\b3-o-ethyl ascorbic acid\b/i,
      /\bvitamin c\b/i,
    ],
  },
  // AHA-кислоты. Citric/malic/tartaric вынесены в BUFFER_ACID_PATTERNS: в
  // большинстве формул они буфер pH в следовой дозе, и тег «aha» из них
  // давал ложные предупреждения «отшелушивающие кислоты» на мягких пенках
  // и SPF (бета-аудит 11.12.2026).
  {
    tag: 'aha',
    patterns: [
      /\bglycolic acid\b/i,
      /\blactic acid\b/i,
      /\bmandelic acid\b/i,
      /\balpha hydroxy\b/i,
      /\baha\b/i,
      /\bsodium glycolate\b/i,
      /\blactobionic acid\b/i, // PHA, относим к мягким AHA-подобным
      /\bgluconolactone\b/i,
    ],
  },
  // BHA
  {
    tag: 'bha',
    patterns: [
      /\bsalicylic acid\b/i,
      /\bbetaine salicylate\b/i,
      /\bwillow bark\b/i, // природный источник салицилатов
      /\bsalix\b/i,
    ],
  },
  // Энзимы (энзимная пудра и пр.)
  {
    tag: 'enzyme',
    patterns: [
      /\bpapain\b/i,
      /\bbromelain\b/i,
      /\bsubtilisin\b/i,
      /\bficin\b/i,
      /\bactinidin\b/i,
      /\btrypsin\b/i,
      /\bpumpkin enzyme\b/i,
      /\bbacillus\/soybean ferment\b/i,
      /\blactococcus ferment\b/i,
    ],
  },
  // Ниацинамид
  {
    tag: 'niacinamide',
    patterns: [/\bniacinamide\b/i, /\bnicotinamide\b/i, /\bvitamin b3\b/i],
  },
  // Чайное дерево
  {
    tag: 'tea_tree',
    patterns: [/\bmelaleuca alternifolia\b/i, /\btea tree\b/i, /\bчайн\w+ дерев/i],
  },
  // Медные пептиды — ДО обычных пептидов
  {
    tag: 'copper',
    patterns: [
      /\bcopper tripeptide\b/i,
      /\btripeptide-\d+\s*(?:and\s*)?copper\b/i,
      /\bghk-cu\b/i,
      /\bcopper peptide\b/i,
    ],
  },
  // Пептиды (после меди; покрывает составные INCI-формы вроде hexapeptide-8)
  {
    tag: 'peptide',
    patterns: [
      /(?:poly|oligo|di|tri|tetra|penta|hexa|hepta|octa|nona|deca|acetyl\s+hexa)?peptide\b/i,
      /\bmatrixyl\b/i,
      /\barginireline\b/i,
      /\bargireline\b/i,
    ],
  },
  // Бензоил пероксид
  {
    tag: 'benzoyl_peroxide',
    patterns: [/\bbenzoyl peroxide\b/i],
  },
  // Азелаиновая кислота
  {
    tag: 'azelaic',
    patterns: [/\bazelaic acid\b/i, /\bpotassium azeloyl diglycinate\b/i],
  },
  // Арбутин
  {
    tag: 'arbutin',
    patterns: [/\barbutin\b/i],
  },
  // Транексамовая кислота
  {
    tag: 'tranexamic',
    patterns: [/\btranexamic acid\b/i],
  },
  // Гидрохинон
  {
    tag: 'hydroquinone',
    patterns: [/\bhydroquinone\b/i],
  },
  // Гиалуроновая кислота
  {
    tag: 'hyaluronic',
    patterns: [/\bhyaluronic\b/i, /\bsodium hyaluronate\b/i],
  },
  // Пантенол
  {
    tag: 'panthenol',
    patterns: [/\bpanthenol\b/i, /\bprovitamin b5\b/i],
  },
  // Церамиды
  {
    tag: 'ceramide',
    patterns: [/\bceramide\b/i, /\bцерамид/i, /\bкерамид/i],
  },
  // Холестерол — отдельный компонент липидной комбинации, не синоним церамидов.
  {
    tag: 'cholesterol',
    patterns: [/\bcholesterol\b/i],
  },
  // Цинк — отдельный актив, чтобы правила allOf не подменяли его ниацинамидом.
  {
    tag: 'zinc',
    patterns: [/\bzinc\b/i, /\bцинк/i],
  },
  // Центелла / мадекассозид
  {
    tag: 'centella',
    patterns: [/\bcentella\b/i, /\bmadecassoside\b/i, /\basiaticoside\b/i],
  },
];

/** UV-фильтры: минеральные и органические (покрывает и homologs вроде homosalate). */
const UV_FILTER_NAME_PATTERNS: RegExp[] = [
  /\btitanium dioxide\b/i,
  /\bzinc oxide\b/i,
  /\bhomosalate\b/i,
  /\boctocrylene\b/i,
  /\bavobenzone\b/i,
  /\boctisalate\b/i,
  /\bethylhexyl methoxycinnamate\b/i,
  /\boctinoxate\b/i,
  /\bbis-ethylhexyloxyphenol methoxyphenyl triazine\b/i,
  /\bmethylene bis-benzotriazolyl\b/i,
  /\bdrometrizole trisiloxane\b/i,
  /\bterephthalylidene dicamphor sulfonic acid\b/i,
  /\bdiethylamino hydroxybenzoyl hexyl benzoate\b/i,
  /\bethylhexyl triazone\b/i,
  /\bphenylbenzimidazole sulfonic acid\b/i,
];

/** Слова-маркеры SPF-средства в названии/сыром составе. */
const SPF_WORD_PATTERN =
  /\bspf\s*\d+|\bsunscreen\b|\bsun screen\b|\bsunblock\b|\buv\s*filter\b|\bсолнцезащит/i;

/** Гидрофильное масло: PEG-глицериды + масло, сорбет-олеат, либо прямые маркеры. */
const CLEANSING_OIL_PATTERNS: RegExp[] = [
  /peg-\d+\s*glyceryl\s*\w*(?:cocoate|trioleate|triisostearate|isostearate|coconut|olive)/i,
  /peg-\d+\s*glyceryl/i,
  /\bsorbeth-\d+\s*tetraoleate\b/i,
  /\bsorbeth-30\b/i,
  /\bpolyglyceryl-\d+\s*(?:oleate|laurate|stearate|isostearate)/i,
];
const CLEANSING_OIL_WORD_PATTERN =
  /гидрофильн\w+ масл|hydrophilic oil|cleansing oil|масло для (снятия )?макияжа/i;

/**
 * Кислоты-AHA по химии, но в косметике почти всегда буфер pH в следовой дозе.
 * Считаются эксфолиантом только в заметной позиции состава (первые 5 строк
 * INCI): там они действительно рабочий актив пилинга, а не регулировка pH.
 */
const BUFFER_ACID_PATTERNS: RegExp[] = [
  /\bcitric acid\b/i,
  /\bmalic acid\b/i,
  /\btartaric acid\b/i,
];
const BUFFER_ACID_ACTIVE_INDEX = 4;

/** Поверхностно-активные маркеры очищающих средств. */
const SURFACTANT_PATTERNS: RegExp[] = [
  /\bcoco-glucoside\b/i,
  /\bdecyl glucoside\b/i,
  /\blauryl glucoside\b/i,
  /\bsodium cocoyl\b/i,
  /\bdisodium cocoyl\b/i,
  /\bcocamidopropyl betaine\b/i,
  /\bsodium lauroyl\b/i,
  /\bsodium laureth\b/i,
  /\bsodium lauryl\b/i,
  /\bpotassium cocoyl\b/i,
  /\bmethyl cocoyl taurate\b/i,
];

/** Увлажнители, делающие тонер «увлажняющим». */
const HUMECTANT_PATTERNS: RegExp[] = [
  /\bhyaluronic\b/i,
  /\bsodium hyaluronate\b/i,
  /\bglycerin\b/i,
  /\bpanthenol\b/i,
  /\bbetaine\b/i,
  /\btrehalose\b/i,
  /\bbutylene glycol\b/i,
  /\ballantoin\b/i,
  /\burea\b/i,
];

/** Эмоленты/окклюзивы, делающие крем «увлажняющим/питательным». */
const MOISTURIZER_PATTERNS: RegExp[] = [
  /\bceramide\b/i,
  /\bsqualane\b/i,
  /\bshea butter\b/i,
  /\bbutyrospermum\b/i,
  /\bdimethicone\b/i,
  /\bcaprylic\/capric triglyceride\b/i,
  /\bcholesterol\b/i,
  /\bpetrolatum\b/i,
  /\bmineral oil\b/i,
  /\bjojoba\b/i,
];

const FACE_PRODUCT_TYPES = new Set([
  'cleanser',
  'toner',
  'serum',
  'cream',
  'mask',
  'spf',
  'eye_cream',
  'essence',
  'ampoule',
  // Формы, ставшие доступными после расширения ProductType: без них тег
  // «увлажняющий крем» не доезжал до кислот, ретиноида и масла для лица.
  'exfoliant',
  'retinol',
  'spot_treatment',
  'face_oil',
  'other',
]);

function matchAny(text: string, patterns: RegExp | RegExp[]): boolean {
  const list = Array.isArray(patterns) ? patterns : [patterns];
  return list.some((p) => p.test(text));
}

function ingredientNamesOf(item: CosmeticBagItem): string[] {
  return (item.ingredients || []).map((ing) => lower(ing.name));
}

function dbMarksUvFilter(entry: IngredientDBEntry | undefined): boolean {
  if (!entry) return false;
  if (typeof entry.uvFilterGeneration === 'number') return true;
  return (entry.functions || []).some((fn) => /uv.?filter|sunscreen|sun.?protection/i.test(fn));
}

/**
 * Классифицирует одно средство по составу. Детерминированно: одинаковый
 * вход всегда даёт одинаковый отсортированный набор тегов.
 *
 * @param item средство из косметички
 * @param dbMap опциональный COSING-резолв (normalizeIngredientName → entry).
 *              Если не передан, classifyBag сам вызовет resolveIngredientsByNamesSync.
 */
export function classifyItem(
  item: CosmeticBagItem,
  dbMap?: Map<string, IngredientDBEntry>,
): ActiveTag[] {
  const tags = new Set<ActiveTag>();
  const names = ingredientNamesOf(item);
  const raw = lower(item.rawComposition || '');
  const productName = lower(item.name || '');

  // --- Ретиноиды (переиспользуем единый registry из retinoids.ts) ---
  if (
    names.some((n) => RETINOID_PATTERNS.some((p) => p.test(n))) ||
    matchAny(raw, RETINOID_PATTERNS)
  ) {
    tags.add('retinoid');
  }

  // --- Сигнатуры активов по ингредиентам ---
  for (const { tag, patterns } of INGREDIENT_SIGNATURES) {
    if (tags.has(tag)) continue;
    if (names.some((n) => matchAny(n, patterns)) || matchAny(raw, patterns)) {
      tags.add(tag);
    }
  }

  // --- Буферные кислоты: тег aha только при рабочей позиции в составе ---
  if (!tags.has('aha')) {
    const rawParts = raw.split(',');
    const position = names.findIndex((n) => matchAny(n, BUFFER_ACID_PATTERNS));
    const bufferPosition =
      position !== -1 ? position : rawParts.findIndex((p) => matchAny(p, BUFFER_ACID_PATTERNS));
    if (bufferPosition !== -1 && bufferPosition <= BUFFER_ACID_ACTIVE_INDEX) {
      tags.add('aha');
    }
  }

  // --- SPF: UV-фильтры по именам, COSING-функциям и словам-маркерам ---
  const hasUvFilterIngredient =
    names.some((n) => matchAny(n, UV_FILTER_NAME_PATTERNS) || findUvFilter(n) !== undefined) ||
    matchAny(raw, UV_FILTER_NAME_PATTERNS) ||
    names.some((n) => dbMarksUvFilter(dbMap?.get(normalizeIngredientName(n))));
  const hasSpfWords =
    item.productType === 'spf' ||
    matchAny(productName, SPF_WORD_PATTERN) ||
    matchAny(raw, SPF_WORD_PATTERN);
  if (hasUvFilterIngredient || hasSpfWords) {
    tags.add('spf');
  }

  // --- Гидрофильное масло (первый шаг двойного очищения) ---
  const looksLikeOilPhase =
    names.some(
      (n) =>
        /oil$| oil\b|seed oil|fruit oil|butter\b/i.test(n) ||
        CLEANSING_OIL_PATTERNS.some((p) => p.test(n)),
    ) || matchAny(raw, CLEANSING_OIL_PATTERNS);
  const oilWord =
    matchAny(productName, CLEANSING_OIL_WORD_PATTERN) || matchAny(raw, CLEANSING_OIL_WORD_PATTERN);
  if ((looksLikeOilPhase && (oilWord || item.productType === 'cleanser')) || oilWord) {
    tags.add('cleansing_oil');
  }

  // --- Очищающие средства ---
  if (
    item.productType === 'cleanser' ||
    names.some((n) => matchAny(n, SURFACTANT_PATTERNS)) ||
    matchAny(raw, SURFACTANT_PATTERNS)
  ) {
    tags.add('cleanser');
  }

  // --- Увлажняющий тонер ---
  if (
    item.productType === 'toner' &&
    (names.some((n) => matchAny(n, HUMECTANT_PATTERNS)) || matchAny(raw, HUMECTANT_PATTERNS))
  ) {
    tags.add('hydrating_toner');
  }

  // --- Крем / увлажнитель ---
  if (
    item.productType === 'cream' ||
    item.productType === 'eye_cream' ||
    (FACE_PRODUCT_TYPES.has(item.productType) &&
      (names.some((n) => matchAny(n, MOISTURIZER_PATTERNS)) ||
        matchAny(raw, MOISTURIZER_PATTERNS)) &&
      !tags.has('cleanser'))
  ) {
    tags.add('moisturizer');
  }

  // Детерминированный порядок вывода
  return Array.from(tags).sort() as ActiveTag[];
}

/**
 * Классифицирует всю косметичку.
 *
 * @returns Map itemId → набор тегов.
 */
export function classifyBag(
  items: CosmeticBagItem[],
  dbMap?: Map<string, IngredientDBEntry>,
): Map<string, ActiveTag[]> {
  // Синхронный резолв по кэшу COSING — если caller не передал свой dbMap.
  const resolved =
    dbMap ??
    resolveIngredientsByNamesSync(
      items.flatMap((item) => (item.ingredients || []).map((ing) => ing.name)),
    );

  const result = new Map<string, ActiveTag[]>();
  for (const item of items) {
    result.set(item.id, classifyItem(item, resolved));
  }
  return result;
}

/** Теги-эксфолианты: суммарная частота AHA+BHA+энзимы ≤ 2–3 р/нед. */
export const EXFOLIANT_TAGS: ActiveTag[] = ['aha', 'bha', 'enzyme'];

/** Теги, исключаемые при беременности (переиспользуют правила pregnancySafety/retinoids). */
export const PREGNANCY_UNSAFE_TAGS: ActiveTag[] = [
  'retinoid',
  'hydroquinone',
  'bha',
  'benzoyl_peroxide',
];

// ---------------------------------------------------------------------------
// Общий язык активов: «Мэтч» (каталог) и наставник (косметичка) должны решать
// «содержит ли средство нужный актив» ОДИНАКОВО. Иначе слот, которому движок
// хочет ретиноид, каталог заполняет «чем попало», а проверка всё равно ругается.
// ---------------------------------------------------------------------------

/**
 * Строка актива из GOAL_PLANS (напр. 'ascorbic acid', 'retinol', 'peptide') →
 * тег движка. Порядок важен: медь проверяется до пептидов (как в сигнатурах).
 * Не все активы имеют тег ('zinc', 'cholesterol') — для них остаётся
 * подстрочный поиск по каноническим INCI-именам в routineBuilder.
 */
const ACTIVE_STRING_TO_TAG: Array<{ re: RegExp; tag: ActiveTag }> = [
  { re: /copper tripeptide|ghk-cu|copper peptide|медн/i, tag: 'copper' },
  { re: /ascorbic|vitamin c|аскорб/i, tag: 'vitamin_c' },
  { re: /retinol|retinoid|retinal|retinyl|tretinoin|adapalene|ретино/i, tag: 'retinoid' },
  { re: /niacinamide|nicotinamide|vitamin b3|ниацинамид/i, tag: 'niacinamide' },
  { re: /salicylic|салицил/i, tag: 'bha' },
  { re: /glycolic|lactic acid|mandelic|\baha\b|гликол|молочн/i, tag: 'aha' },
  { re: /azelaic|азелаи/i, tag: 'azelaic' },
  { re: /arbutin|арбутин/i, tag: 'arbutin' },
  { re: /tranexamic|транексам/i, tag: 'tranexamic' },
  { re: /hydroquinone|гидрохинон/i, tag: 'hydroquinone' },
  { re: /hyaluronic|hyaluronate|гиалурон/i, tag: 'hyaluronic' },
  { re: /panthenol|pantothen|пантенол/i, tag: 'panthenol' },
  { re: /ceramide|церамид|керамид/i, tag: 'ceramide' },
  { re: /centella|madecassoside|asiaticoside|центелл|мадекасс/i, tag: 'centella' },
  { re: /peptide|пептид/i, tag: 'peptide' },
  { re: /tea tree|melaleuca|чайн/i, tag: 'tea_tree' },
  { re: /benzoyl peroxide/i, tag: 'benzoyl_peroxide' },
  { re: /cholesterol|холестерин/i, tag: 'cholesterol' },
  { re: /zinc|цинк/i, tag: 'zinc' },
];

/** Строки активов слота → множество тегов движка (пусто, если тегов нет). */
export function activeStringsToTags(actives: string[]): ActiveTag[] {
  const out = new Set<ActiveTag>();
  for (const a of actives) {
    for (const { re, tag } of ACTIVE_STRING_TO_TAG) {
      if (re.test(a)) {
        out.add(tag);
        break;
      }
    }
  }
  return [...out];
}

/**
 * Классифицирует СПИСОК канонических INCI-имён теми же сигнатурами, что и
 * средство из косметички (classifyItem). Это даёт каталогу «Мэтч» и движку
 * наставника общий ответ на «какие активы здесь есть» — без дублирования правил.
 */
export function classifyInciList(
  names: string[],
  productName: string,
  productType: ProductType,
): ActiveTag[] {
  const item: CosmeticBagItem = {
    id: '',
    name: productName,
    productType,
    ingredients: names.map(
      (n, i): Ingredient => ({
        name: n,
        russianName: n,
        rating: 'unknown',
        functions: [],
        concentration: '',
        isMarketing: false,
        position: i,
      }),
    ),
    rawComposition: names.join(', '),
    addedAt: '',
    timeOfDay: 'both',
  };
  return classifyItem(item);
}

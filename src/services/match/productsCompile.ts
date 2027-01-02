/**
 * productsCompile.ts — pure build-time logic for the «Мэтч» product database.
 *
 * Turns raw Open Beauty Facts records (+ curated seed) into compact,
 * match-ready product entries. No I/O here: all functions take data as
 * parameters so they are unit-testable in isolation.
 *
 * Pipeline position: scripts/download-obf-products.ts (raw)
 *   → productsCompile.ts (this file)
 *   → scripts/build-products-db.ts (writes src/data/products-compiled.json)
 */

import type { CuratedFaceProduct } from './faceTypes';
import { semicolonSynonyms } from '../../data/ingestRegistry';

export type MatchCategoryId =
  | 'serum'
  | 'cream'
  | 'spf'
  | 'mask'
  | 'toner'
  | 'cleanser'
  | 'pads'
  | 'exfoliant'
  | 'hair';

/** 0 = budget, 1 = mid, 2 = premium, 3 = luxury */
export type BudgetTier = 0 | 1 | 2 | 3;

/**
 * Порядок классов цены для фильтров (0 — доступнее всего).
 *
 * Класс цены — единственный честный ценовой фильтр каталога: точную цену мы
 * видели у 14 карточек из 1427, и обещать «до 3000 ₽» на остальных значило бы
 * фильтровать молчанием. Класс берётся из сверенной таблицы брендов (`t`), а не
 * из наблюдения за полкой.
 */
export const PRICE_CLASSES: BudgetTier[] = [0, 1, 2, 3];

/** Ключ подписи класса — тот же словарь, что читают карточки результатов. */
export const priceClassLabelKey = (cls: BudgetTier): string =>
  `match.picker.tiers.${['budget', 'mid', 'premium', 'luxury'][cls]}`;

/**
 * Названный в рублях бюджет → класс цены (верхняя граница).
 *
 * Человек вправе написать «до 2000 рублей», и выбрасывать это нельзя; но
 * проверить рубль по 1413 карточкам без цен мы не можем, поэтому просьба
 * превращается в ограничение по классу и ОБЯЗАНА быть сказанной вслух (см.
 * `match.search.classFromBudget` в выдаче).
 */
export function priceClassFromBudget(rubles: number): BudgetTier {
  if (rubles <= 1500) return 0;
  if (rubles <= 3000) return 1;
  if (rubles <= 6000) return 2;
  return 3;
}

/**
 * Обратная сторона того же разложения: верхняя граница класса в рублях.
 * `null` — границы нет (люкс). Нужна единственному потребителю — курастию
 * (`faceRanking`), где цена всё ещё реальна: там она наблюдена, а не вымышлена.
 */
export function budgetCeilingForClass(cls: BudgetTier | null | undefined): number | null {
  if (cls === undefined || cls === null) return null;
  return [1500, 3000, 6000, null][cls] ?? null;
}

/**
 * Декоративная (тон/губы/глаза) косметика, которая из-за слов в названии попадает
 * в уходовые категории каталога: «Long-wear cream shadow stick» → `cream`.
 * Показывать её в подборе ухода — обещать не то, что просили. Критерий только
 * по имени/бренду: состава для вывода не хватает. Используется и поиском «Мэтча»,
 * и анкетами подбора, чтобы две поверхности не давали разный ответ.
 *
 * Для кириллицы граница `\b` непригодна (в JS `\w` — только ASCII), поэтому левая
 * граница слова сделана через `(?<![\p{L}])` с флагом `u`: без неё «тени»
 * находилось внутри «растений», и крем с экстрактом растений молча исчезал
 * из подбора. Правая граница не ставится намеренно: альтернативы — основа
 * («помад», «румян»), которую надо ловить во всех падежах.
 */
const DECORATIVE_RE =
  /\b(shadow|shadows|blush|concealer|foundation|lipstick|mascara|eyeliner|lip tint|lip gloss|highlighter|bronzer|setting spray|nail|allık|allik)\b|\bbb cream\b|\bcc cream\b|\bface powder\b|\bmineral powder\b|(?<![\p{L}])тени|(?<![\p{L}])помад|(?<![\p{L}])тональн|(?<![\p{L}])кушон|(?<![\p{L}])румян|(?<![\p{L}])пудра|(?<![\p{L}])карандаш для глаз/iu;

export function isDecorativeCosmetic(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  // Кура-позиции собраны руками из разделов ухода — перепроверять их по названию
  // смысла нет, а «Foundation» в названии кура-крема был бы ложным отсевом.
  if (p.face) return false;
  return DECORATIVE_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);
}

/**
 * Аромат, который каталог из-за слова в названии записал в уход:
 * «Eternity Amber Essence for Women Parfum Intense» → `serum` (из-за «Essence»).
 * Показать духи в подборе сыворотки — то же самое обещание не того, что просили,
 * что и декоративка, поэтому они отсекаются тем же механизмом.
 */
const FRAGRANCE_RE =
  /\b(eau de (parfum|toilette|cologne)|parfum|perfume|body spray|body mist|fragrance mist|cologne)\b|(?<![\p{L}])парфюмерн|(?<![\p{L}])колонка|(?<![\p{L}])туалетная вода|(?<![\p{L}])духи/iu;

/** «Sans parfum» = «без отдушки»: это косметика, а не аромат. */
const FRAGRANCE_NEGATION_RE =
  /sans parfum|ohne parfum|fragrance.?free|parfum.?free|unscented|без отдуш|не аромат/i;

/**
 * Формат ухода в том же названии: «Hair Perfume» и «Body Spray Solare SPF» —
 * реальные средства (несмываемый уход для волос, солнцезащитный спрей для тела),
 * а не духи. Без этой границы правило отсявало бы их из подбора.
 *
 * Короткие токены обязаны быть с границами слова: без `\b` «oil» находилось
 * внутри «Toilette», и Eau de Toilette молча оставалось в подборе ухода.
 * `spray` сюда намеренно НЕ входит: «body spray» — это и есть аромат.
 */
const CARE_FORMAT_RE =
  /hair|волос|scalp|кожи головы|shampoo|sampu|şampuan|conditioner|кондиционер|бальзам|\bspf\b|solare|\bsun\b|sunscreen|suncare|солнц|lotion|молочк|creme|crèm|cream|крем|\bgel\b|\bгел\b|\boils?\b|\bbalm\b|butter|баттер|deodor|дезодорант|antiperspir|\bwash\b|умыв|soap|\bmask\b|маска|serum|сыворотк|\btonic\b|\bтоник\b|\bcleanser\b|\beye\b/i;

export function isFragranceProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  if (p.face) return false;
  const text = `${p.b ?? ''} ${p.n ?? ''}`;
  if (FRAGRANCE_NEGATION_RE.test(text)) return false;
  if (!FRAGRANCE_RE.test(text)) return false;
  /* «Hair & Body Perfume Mist» — парфюм для тела, который можно и на волосы.
     Голый `hair` в CARE_FORMAT_RE спасал его как уход, хотя средства ухода в
     карточке нет: если название говорит «body», аромат остаётся ароматом.

     Ограничение обязательное: «Body Spray Solare SPF» — солнцезащитный спрей,
     и он же был первым же примером в тесте на обратное. Без границы по защите
     от солнца новое правило съедало реальный уход, поэтому `spf|solare|sun`
     оставляют карточку в подборе. */
  if (
    /\bbody\b/i.test(text) &&
    !/\bspf\b|solare|sunscreen|\bsun\b|sun care|защит от солнц/i.test(text)
  )
    return true;
  return !CARE_FORMAT_RE.test(text);
}

/**
 * Краска для волос — не уход. Перманентный краситель меняет цвет, а не состояние
 * волос, и цели подбора («против перхоти», «восстановление») к нему неприменимы:
 * их маркеры в краске ничего не значат, а карточка всё равно попадала в выдачу
 * «уход за волосами». Замер по каталогу: 9 таких записей (Wella Koleston, Revlon
 * ColorSilk, L'Oréal Casting, «tinta per capelli»).
 *
 * Уход с защитой цвета намеренно НЕ задет: в шаблонах нет ни голого `color`, ни
 * «цвета», поэтому «Color Protect Shampoo», «Elseve Color Vive» и «шампунь для
 * защиты цвета» остаются в подборе.
 */
const HAIR_DYE_RE =
  /hair ?dye|dye cream|koleston|colorsilk|color silk|tinta per capelli|tinta capelli|saç boyası|sac boyasi|coloration|haarfärb|haarfarb|haarentfärb|haarentfarb|farba do włosów|permanent colo[u]?r|color kit|окрашива/i;

/**
 * Краска для волос по составу: окислительные красители в уходе не встречаются.
 * По названию её не узнать: «Excellence Crème Dark Brown» стояла на полке кремов.
 */
export const isHairDyeFormula = (ci: readonly string[]): boolean =>
  ci.some((name) => /p-phenylenediamine|toluene-2,5-diamine|[mop]-aminophenol/i.test(name));

export function isHairDyeProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  if (p.face) return false;
  return HAIR_DYE_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);
}

/**
 * Средство для удаления волос — не уход за кожей и не уход за волосами.
 *
 * Замер 15.10.2026 на живых ответах: «Veet Tüy Dökücü Krem Sprey» сидел на
 * полке `cream`, а «Bielenda Hair Removal Cream» — на полке `hair`, и оба
 * попадали в подбор («крем» → 225 ответов, «крем для волос» → 205). Показать
 * крем для депиляции человеку, который ищет увлажняющий крем, — тот же класс
 * обмана, что и тушь в подборе сыворотки: слово «крем» в названии есть, а
 * назначение у средства противоположное.
 */
const DEPILATORY_RE =
  /hair removal|remove hair|depilat|epilat|ontharer|haarentfernung|tüy dökücü|tuy dokucu|kıl döken|удаление волос|депиляц|депилят|воск для удаления|shave removal|nair\b/iu;

export function isDepilatoryProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  if (p.face) return false;
  return DEPILATORY_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);
}

/**
 * Средство для полости рта — не косметика.
 *
 * Замер 15.10.2026 на живом запросе «немецкий аптечный крем для атопичной
 * кожи»: в верху выдачи стояли «MAXIM Zahncreme Kräuter» и «prokudent Med
 * Zahncreme» — зубные пасты, потому что немецкое `Zahncreme` содержит «creme»,
 * а полка `cream` строится по словам названия. Для человека это не «не та
 * полка», а предмет совсем другого назначения.
 */
const ORAL_CARE_RE =
  /zahncreme|zahnputz|zahnpasta|toothpaste|tooth ?brush|dentifrice|mouthwash|gum care|зубн[а-яё]* паст|зубн|полости рта|десн[а-яё]* (кровоточ|средств)|oral care|\bteeth\b|\btooth\b|\bdental\b|\bfloss\b|hismile|\bv34\b|colour corrector|color corrector|smile (pen|kit|glue)|brightening (pen|kit)/iu;

export function isOralCareProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  if (p.face) return false;
  return ORAL_CARE_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);
}

/**
 * Предмет личной гигиены, а не уход за кожей.
 *
 * Замер 16.10.2026 по каталогу (1411 карточка):
 *   • 5 карточек «Detergente intimo» (Esselunga, lactacyd, Neutromed, DEC, Clymia)
 *     сидели на полке `cleanser` и попадали в ответ на запрос про умывалку для
 *     лица — лактацид вообще бренд интимной гигиены, а не косметики для кожи;
 *   • «Poise Fresh Protection Pads» сидел на полке `pads` (лицевые пэды), а его
 *     состав — cellulose, sodium polyacrylate, polypropylene, polyethylene,
 *     pigment blue 15 — то есть впитывающая прокладка с суперарбсорбентом.
 * Приложение разбирает INCI ухода за лицом и волосами; у этих предметов нет
 * ни одной позиции, которую разбор мог бы объяснить человеку.
 *
 * Чего здесь НАМЕРЕННО нет: слова `dog`/`cat` для «средств для животных». В
 * каталоге есть «Bull dog Sensitive Aftershave Balm» (бренд Bulldog, разрыв
 * написания в OBF) и «I Dew Care Namaste Kitten … Cleanser» — оба лицевые
 * средства с лицевым INCI, и грубое слово-детектор вырезал бы их заживо.
 */
const HYGIENE_RE =
  /detergente intim|intim[oa]e? (wash|gel|soap)|higien(e|a) intim|pour lavages intimes?|intimate wash|intimate (gel|hygiene)|hygiene intime|higiene íntima|do higieny intymn|для интимной гигиены|интимн[а-яё]* (гигиен|средств|мыл|гел)|\bintimo\b|gyneco|vaginal|кандид|lactacyd|epigen|femina|femfresh|saforelle|\b(poise|tampax|o\.b\.)\b|panty liner|incontinence|urinary (pad|protection)|slipeinlage|menstrual|period (pad|leak)|sanitary (pad|napkin)|tampon|diaper|nappy|подгузник|пелёнк|makeup brush|sponge shampoo/iu;

export function isHygieneProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  if (p.face) return false;
  return HYGIENE_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);
}

/**
 * Бритвы, дезодоранты, жидкость для снятия лака, мелки для волос, средство
 * для посуды, рецептурный третиноин. В базе они лежат рядом с уходом, но
 * подбирать и хвалить их приложению нельзя.
 */
const NOT_CARE_RE =
  /rasier(?!wasser)|\brazors?\b|shaving (?:foam|gel|cream|soap)|(?:mousse|gel|crème|savon) (?:à|de) raser|\bdei? ?cr[eè]me|\bdeo ?cr[eè]me|deodor|d[ée]odorant|antiperspir|dissolvant|nagell|dish (?:spray|soap)|sp[üu]lmittel|hair ?chalk|glitter guest|hair (?:mascara|make ?up)|colorista|nutrisse|tretinoin|perfume mist|tanning (?:sun )?oil|\bepil\b|trend it up|d[ée]colorant|activador en crema|wet wipes|fixierungsb|cream powder|\bbb[- ](?:cr[eè]m|kr)|\bcc[- ](?:cr[eè]m|kr)/iu;

export const isOtherGoods = (p: { b?: string; n?: string; face?: object }): boolean =>
  !p.face && NOT_CARE_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);

/**
 * Один вопрос на две поверхности (поиск «Мэтча» и анкеты подбора): показывать ли
 * эту карточку в подборе ухода. Две отдельные проверки в двух местах рано или
 * поздно разошлись бы ответами, поэтому они собраны здесь.
 */
export function isNonCareProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  return (
    isDecorativeCosmetic(p) ||
    isFragranceProduct(p) ||
    isHairDyeProduct(p) ||
    isDepilatoryProduct(p) ||
    isOralCareProduct(p) ||
    isHygieneProduct(p) ||
    isOtherGoods(p)
  );
}

/**
 * Hair sub-type. The Match category `hair` is monolithic (one bucket for every
 * hair product), which makes "what kind of hair product do you need?" impossible
 * to ask. `hc` refines a `c:['hair']` product into a concrete step so goals,
 * questions and filters can be product-type aware. Derived purely from the
 * brand + display name (offline). Undefined for non-hair or unrecognized names.
 */
export type HairSubCategory =
  | 'shampoo'
  | 'conditioner'
  | 'hair_mask'
  | 'hair_oil'
  | 'hair_serum'
  | 'leave_in'
  | 'scalp'
  | 'styling';

export interface RawProductRecord {
  code: string;
  product_name?: string;
  generic_name?: string;
  brands?: string;
  categories_tags_en?: string[];
  ingredients_tags?: string[];
  image_url?: string;
}

export interface SeedProduct {
  id: string;
  brand: string;
  name: string;
  categories: MatchCategoryId[];
  inci: string[];
  img: string;
  spf?: number;
  tier?: BudgetTier;
}

/** Compact product entry as stored in products-compiled.json */
export interface CompactProduct {
  i: string; // id: barcode or seed slug
  b: string; // brand
  n: string; // display name
  c: MatchCategoryId[]; // matched categories, priority-ordered
  ci: string[]; // canonical INCI names (lowercase, ordered as on label)
  tr: string[]; // trait ids (see TRAIT_* sets below)
  t: BudgetTier; // budget tier from curated brand table
  img: string; // remote image URL (never bundled)
  /** Optional additional studio angles (front, box, texture) for product gallery. */
  imgs?: string[];
  /** Optional short editorial/catalog description (plain string or localized RU/EN). */
  description?: string | { ru?: string; en?: string };
  spf?: number; // parsed SPF value when present in name
  p?: 1; // contains >=1 knowledge-overlay ingredient with pregnancySafe=false
  cf?: string[]; // concern-fit tags: union of knowledge `bestFor` across INCI
  rt?: string[]; // retailer ids where the brand is sold (plan Step 6)
  q?: number; // quality score 0..100 (plan Step 7) — gate low-quality out
  pop?: number; // popularity proxy 0..100 (retail+tier+seed) (plan Step 7)
  /**
   * Востребованность 0..100 — заменяет `pop` в ранжировании и в подписи
   * «популярности». `pop` остаётся на месте: его читает частотный курирующий
   * конвейер (`scripts/mine-ingredient-frequency.ts`), и менять его смысл
   * задним числом — значит молча сдвинуть приоритеты курирования.
   */
  dem?: number;
  /** Какие факторы реально дали балл: карточка обязана уметь это назвать. */
  demSrc?: DemandFactorKey[];
  /** ISO-дата, когда карточка появилась в НАШЕМ каталоге (не дата релиза). */
  firstSeen?: string;
  /** Hair sub-type for `c:['hair']` products (see HairSubCategory). Derived offline. */
  hc?: HairSubCategory;
  /** Top-positioned actives (subset of `ci`) for result-card chips. Derived offline. */
  hero?: string[];
  /**
   * Флаг intended-use «для кожи вокруг глаз» (1 = да). Выводится из названия офлайн.
   * Не даёт рутине выдавать обычный крем за крем для глаз: отсутствие флага —
   * средство НЕ подтверждено как eye-care.
   */
  eye?: 1;
  src: 'obf' | 'seed';
  /** Source-checked face data, independent of legacy q/pop proxies. */
  face?: CuratedFaceProduct;
}

// ─── INCI canonization ───────────────────────────────────────────────────────

/**
 * Canonize an OBF ingredient tag ("en:niacinamide", "en:ci-77891") into a
 * lowercase lookup key ("niacinamide", "ci 77891"). Returns null for tags
 * we cannot use (non-English, empty, junk).
 */
export function canonizeObfTag(tag: string): string | null {
  if (!tag.startsWith('en:')) return null;
  const raw = tag.slice(3).replace(/-/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (raw.length < 2) return null;
  return raw;
}

/**
 * Build variant → canonical lookup map from COSING compact entries and
 * knowledge-overlay keys. All keys are lowercase; canonical form is the
 * COSING display name lowercased.
 *
 * For every canonical name we also register loose variants, because OBF tags
 * normalize punctuation differently ("en:peg-40-..." → "peg 40 ..." while
 * COSING keeps "PEG-40 ..."; "Alcohol Denat." keeps the dot):
 *   - hyphens → spaces
 *   - dots removed
 *   - parenthetical qualifiers dropped ("Oryza Sativa (Rice) Bran Water"
 *     → "oryza sativa bran water")
 * extraAliases: curated [alias, canonical] pairs for high-frequency OBF names
 * that are not INCI ("fragrance" → "parfum").
 */
export function buildInciNameIndex(
  cosingEntries: Array<{ n: string; a?: string[] }>,
  knowledgeKeys: string[],
  extraAliases: Array<[string, string]> = [],
): Map<string, string> {
  const index = new Map<string, string>();
  const addVariant = (key: string, canonical: string) => {
    if (key.length >= 2 && !index.has(key)) index.set(key, canonical);
  };
  const addAllVariants = (key: string, canonical: string) => {
    addVariant(key, canonical);
    const noHyphens = key.replace(/-/g, ' ').replace(/\s+/g, ' ').trim();
    if (noHyphens !== key) addVariant(noHyphens, canonical);
    const noDots = key.replace(/\./g, '').trim();
    if (noDots !== key) addVariant(noDots, canonical);
    const noParens = key
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (noParens !== key) addVariant(noParens, canonical);
    // Slash blends: "Caprylic/Capric Triglyceride" — OBF often tags only the
    // tail part ("en:capric-triglyceride").
    if (key.includes('/')) {
      const tail = key.split('/').slice(1).join(' ').trim();
      addVariant(tail, canonical);
    }
    // COSING joins synonyms of one substance with ";" ("2-Aminopyridin-3-ol;
    // 2-Amino-3-Hydroxypyridine"), while labels print a single half. Same rule as
    // the runtime index (`buildIndexes`): the half must resolve to the full entry.
    for (const syn of semicolonSynonyms(key)) addAllVariants(syn, canonical);
  };

  for (const e of cosingEntries) {
    const canonical = e.n.toLowerCase();
    index.set(canonical, canonical);
    addAllVariants(canonical, canonical);
    for (const alias of e.a ?? []) {
      addAllVariants(alias.toLowerCase().trim(), canonical);
    }
  }
  for (const [alias, canonical] of extraAliases) {
    addVariant(alias.toLowerCase().trim(), canonical.toLowerCase());
  }
  for (const key of knowledgeKeys) {
    const k = key.toLowerCase().trim();
    if (!index.has(k)) index.set(k, k);
  }
  return index;
}

export interface ResolvedInci {
  /** Canonical names, deduplicated, in label order. */
  matched: string[];
  /** Total usable (en:) ingredient tags on the raw product. */
  total: number;
  /**
   * Сколько тегов удалось сопоставить с каноническими именами ДО дедупликации.
   * Вместе с `total` даёт честную полноту состава (resolvedRaw/total): доля
   * строки этикетки, которую каталог действительно распознал. `matched` для
   * этого не годится — он схлопывает дубликаты/синонимы.
   */
  resolvedRaw: number;
}

/** Resolve OBF ingredient tags against the name index. Order preserved. */
export function resolveInci(tags: string[], index: Map<string, string>): ResolvedInci {
  const matched: string[] = [];
  const seen = new Set<string>();
  let total = 0;
  let resolvedRaw = 0;
  for (let i = 0; i < tags.length; i++) {
    let tag = tags[i];
    // OBF splits chemical locants like "1,2-Hexanediol" on comma into "en:1" + "en:2-hexanediol".
    const d1 = /^en:(\d{1,2})$/.exec(tag);
    if (d1 && i + 1 < tags.length) {
      const rest = /^en:(\d{1,2}-.+)$/.exec(tags[i + 1]);
      if (rest) {
        tag = `en:${d1[1]},${rest[1]}`;
        i++;
      }
    }
    const key = canonizeObfTag(tag);
    if (!key) continue;
    total++;
    const canonical = index.get(key);
    if (canonical) {
      resolvedRaw++;
      if (!seen.has(canonical)) {
        seen.add(canonical);
        matched.push(canonical);
      }
    }
  }
  return { matched: repairSplitNames(matched, index), total, resolvedRaw };
}

/**
 * Слова-формы, которые сами по себе не являются ингредиентом: «butter», «oil»,
 * «extract». OBF иногда отдаёт их отдельным тегом вслед за полным названием
 * («butyrospermum parkii butter» + «butter»), и в составе появляется лишний
 * «ингредиент», который ещё и сдвигает позиции для оценки концентраций.
 */
const GENERIC_FORM_WORDS = new Set([
  'butter',
  'oil',
  'extract',
  'powder',
  'water',
  'seed',
  'leaf',
  'flower',
  'kernel',
]);

/**
 * OBF режет названия со слэшем на два тега: «Styrene/Acrylates Copolymer»
 * приезжает как `en:styrene` + `en:acrylates-copolymer`, и оба резолвятся в
 * COSING по отдельности — в составе появляются стирол и акрилатный сополимер
 * вместо одного сополимера. Для разбора карточки это не косметика: фантомные
 * строки пугают пользователя и ломают оценку «N из M активов в рабочей дозе».
 *
 * Склеиваем обратно только соседние пары и только если объединённое имя
 * действительно есть в индексе — то есть ничего не выдумываем: «aqua» +
 * «glycerin» остаются двумя ингредиентами, потому что «aqua/glycerin» в COSING
 * нет. Тем же проходом убираем одиночное слово-форму, которым заканчивается
 * предыдущее название.
 */
export function repairSplitNames(names: string[], index: Map<string, string>): string[] {
  const out: string[] = [];
  for (let i = 0; i < names.length; i++) {
    const current = names[i];
    const next = names[i + 1];
    if (next) {
      const joined = index.get(`${current}/${next}`);
      if (joined) {
        out.push(joined);
        i++; // второй тег поглощён склейкой
        continue;
      }
      const nextIsForm = !next.includes(' ') && GENERIC_FORM_WORDS.has(next);
      if (nextIsForm && current.split(' ').pop() === next) {
        out.push(current);
        i++; // хвост-дубликат («butter» после «… parkii butter») поглощён
        continue;
      }
    }
    out.push(current);
  }
  return out;
}

// ─── Categorization ──────────────────────────────────────────────────────────

const OBF_CAT_MAP: Array<[string, MatchCategoryId]> = [
  ['sunscreens', 'spf'],
  // diag-obf-cats: OBF also uses these singular/legacy tags (~145 INCI-rich hits)
  ['sunscreen', 'spf'],
  ['suncare', 'spf'],
  ['in-sun-protections', 'spf'],
  ['face-masks', 'mask'],
  ['sheet-masks', 'mask'],
  ['serums', 'serum'],
  ['face-serums', 'serum'],
  ['toner', 'toner'], // singular variant seen in raw tags
  ['toners', 'toner'],
  ['face-toners', 'toner'],
  ['face-cleansers', 'cleanser'],
  ['facial-cleansers', 'cleanser'],
  ['cleansers', 'cleanser'],
  ['face-creams', 'cream'],
  ['face-moisturizers', 'cream'],
  ['moisturizers', 'cream'],
  ['hair-care', 'hair'],
  ['shampoos', 'hair'],
  ['hair-conditioners', 'hair'],
  ['hair-masks', 'hair'],
];

/** Hair products are their own match category (plan Step 7) — no longer out of scope. */
// `shampoo\w*`, а не `\bshampoo\b`: по-французский шаг называется
// «Shampooing» (Le Petit Marseillais, Ducray, Klorane), и с жёсткой границей
// слова такая умывалка для волос попадала в лицевую `cleanser` (найдено
// 16.10.2026 при сверке карточек с двойной полкой).
const HAIR_RE =
  /\b(shampoo\w*|conditioner|hair mask|hairmask|scalp|kopfhaut\w*|hair serum|hair oil|haar\w*)\b|hair|saç|şampuan|sampuan|cabello|capelli|шампун|для волос|роста волос|кожи головы|кондиционер для волос/iu;

/** Face pads (peeling/toner pads) and eye/spot patches — own category (plan Step 7). */
const PADS_RE =
  /\b(toner\s?pads?|peeling\s?pads?|cotton\s?pads?|pads?|eye\s?patch(?:es)?|lifting[- ]?patches|wrinkle\s?patches|patch(?:es)?)\b|пэд|пэды|патчи/iu;

/** Dedicated exfoliants (peeling gels, gommages, enzyme powders, acid peeling solutions). */
const EXFOLIANT_RE =
  /\b(peeling\s+gel|peeling\s+solution|peeling\s+creme|peeling\s+serum|gommage|exfoliant|exfoliating\s+(?:gel|liquid|fluid|solution|powder|serum))\b|enzyme\s+powder(?:\s+peeling)?|powder\s+exfoliator|face\s+peeling|peeling\s+gruboziarnisty|creme\s+öl\s+peeling|пилинг[- ]?скатк|пилинг[- ]?гел|гель[- ]?пилинг|пилинг[- ]?сыворотк|гоммаж|эксфолиант/iu;

/** Step formats that keep their primary category instead of being hijacked into `exfoliant`. */
const EXFOLIANT_EXCLUDE_RE =
  /\b(peel[- ]?off|peelingmaske|peeling\s+tuchmaske|masque\s+peel|mask\s+micro-peeling|peel\s+mask|masque\s+exfoliant|peeling\s+pads?|exfoliating\s+(?:toner|pads?|cleanser|wash|facial\s+wash|face\s+wash|cleansing)|peeling\s+(?:toner|cleanser|cleansing)|wasch-?peeling|cleansing\s+gel|gel\s+nettoyant|face\s+wash|facial\s+wash|toner\s?pads?|scalp|kopfhaut|hair)\b|маска\s+энзимная|энзимная\s+маска/iu;

/** Non-face, non-hair products are out of scope for «Мэтч».
 *  Includes Turkish/Spanish/Italian/German body & hair words — OBF is
 *  heavily multilingual (diag: vücut, saç, dudak, şampuan, ampuan...).
 *  `hair` is a substring (not \b) to catch compounds like PhytoHair. */
const BODY_RE =
  /\b(body|hand|hands|foot|feet|shampoo|conditioner|shower|deodorant|scalp|beard|bath|soap|intimate|sun oil|lash|lashes|brow|nail|nails)\b|hair|vücut|saç|dudak|şampuan|sampuan|ampuan|sabun|ayak|cabello|capelli|haar\b|el kremi|tırnak|bacak/i;

/** Lip products are never in scope — hard-excluded even when a face signal
 *  (e.g. OBF `sunscreens` tag on a lip balm) would otherwise rescue them. */
const LIP_RE = /\blips?\b|dudak|ruj\b|lèvre|labial|lippen|labbra/i;

const CATEGORY_RULES: Array<{ cat: MatchCategoryId; re: RegExp }> = [
  {
    // \b is ASCII-only in JS — non-ASCII words (güneş, sérum) use plain substring.
    cat: 'spf',
    re: /\b(spf\s*:?\s*\d+|lsf\s*:?\s*\d+|sunscreen|sunblock|sun\s?(cream|milk|spray|lotion|gel|essence|serum)|solaire|sun protection|sun protect|uv protect)\b|güneş|protector solar|sonnen(creme|milch|schutz)|солнцезащит/iu,
  },
  {
    cat: 'exfoliant',
    re: EXFOLIANT_RE,
  },
  {
    cat: 'mask',
    // `maske` as substring catches compounds (Gesichtsmaske) and Turkish
    // inflections (maskesi); maseczka is Polish for face mask.
    re: /\b(mask|masque|peel[- ]off|clay mask|sheet mask|sleeping pack|overnight mask|mascarilla|maschera|maseczka)\b|maske|маска/iu,
  },
  {
    cat: 'serum',
    re: /serum|sérum|ampoule|ampule|\bampul|concentrate|booster|elixir|essence|facial oil|face oil|\bsiero\b|сыворотк/iu,
  },
  {
    cat: 'toner',
    re: /\b(toner|tonic|tonique|face mist|facial mist|facial lotion|face lotion|tonico|gesichtswasser)\b|\btonik\b|тоник|тонер|лосьон|мист/iu,
  },
  {
    cat: 'cleanser',
    // `reinigung` as substring catches German compounds (Reinigungsgel)
    re: /\b(cleanser|cleansing|face wash|facial wash|wasch-?peeling|micellar|micellaire|nettoyant|foaming|limpiador|limpiadora|detergente)\b|reinigung|temizleyici|temizleme|yüz yıkama|пенка|умыван|очищающ|мицелляр|гидрофильн/iu,
  },
  {
    cat: 'cream',
    // cream(?!soap): "Cream Soap" bars are cleansers, not moisturisers.
    // `creme` as substring catches German compounds (Tagescreme, Nachtcreme,
    // Gesichtscreme, Augencreme) which have no word boundary before "creme".
    re: /\b(cream(?!\s+soap)|crème|crema|moisturizer|moisturiser|emulsion|gel[- ]cream|balm\b(?![^)]*lip)|day care|night care|eye (cream|contour|gel|care))\b|creme|\bkremi\b|\bkrem\b|nemlendirici|крем(?!-?\s*сыворотк)|флюид|эмульси/iu,
  },
  {
    cat: 'pads',
    re: PADS_RE,
  },
];

/**
 * «Оставь на коже» — форматы, слово которых в названии часто описывает
 * текстуру, а не шаг ухода: «cream-to-foam cleanser», «Nemlendirici Sprey
 * Tonik», «Nemlendirici Yüz Maskesi».
 */
const LEAVE_ON_CATS: MatchCategoryId[] = ['cream', 'serum', 'toner', 'pads'];

/**
 * Многоступенчатое средство, названное прямо: «2 in 1», «2-en-1»,
 * «Cleanser + Toner», «Limpiador, exfoliante, mascarilla». Такие карточки
 * закрывают несколько шагов, и снимать у них категорию нельзя — это уже не
 * текстура, а обещание двух продуктов в одном.
 *
 * Союзы «y» и «ve» сюда не входят (замер на живом каталоге): в турецких
 * названиях они склеивают типы кожи — «Yüz Yıkama Jeli Kuru ve Hassas
 * Ciltler» — и каждая такая связка ошибочно спасала крем внутри очищения.
 */
const COMBO_RE =
  /\b[23]\s?(?:in|en|w)\s?[12]\b|\b[23]\+1\b|[23]\s?[- ]?\s?steps?\b|\s\+\s|\s&\s|\s\band\b|\s\bet\b|\s\bund\b|,\s/i;

/**
 * Разрешает коллизию «шаг vs текстура» в списке категорий.
 *
 * Категория проставляется по названию, а производитель пишет в название и
 * формат, и ощущение от него: «Foaming Cream Cleanser» — это очищение, крем
 * там лишь текстура. После слияния Match в один сценарий «сначала тип
 * средства» такая карточка попадала в выдачу «Крем», то есть подбор
 * обещал одно, а показывал другое (замер 07.10.2026: 18 карточек
 * очищение+крем, 3 тоник+крем, 2 маска+крем из 119 двухкатегорийных;
 * 63 пары крем+SPF при этом настоящие — крем с SPF действительно и то и
 * другое, его не трогаем).
 *
 * Убранная категория не теряет путь в подбор: средство остаётся в своём шаге
 * и в поиске по названию/составу.
 */
const NON_SERUM_FORMAT_RE =
  /\b(cream(?!\s+serum)|creme|crème|crema|krem|kremi|lotion|losyon|moisturizer|moisturiser|sunscreen|sunblock|sun\s?(?:cream|milk|spray|lotion)|cleanser|cleansing|face\s?wash|facial\s?wash|sheet\s?mask|clay\s?mask|essence\s?mask|ampoule[- ]?mask|serum[- ]?mask|gel[- ]?mask|peel[- ]?off[- ]?mask|hydrogel[- ]?mask|sleeping\s?pack|overnight\s?mask|bb\s?cream|peeling\s+gel|peeling\s+solution|peeling\s+creme|gommage)\b|yüz kremi|güneş kremi|крем(?!-?\s*сыворотк)|лосьон|маск/iu;

/**
 * Средства после загара, автозагар и масла для загара OBF кладёт к «sunscreens».
 * Защиты в них нет, и на полке SPF их быть не должно: человек, который ищет
 * защиту, получил бы лосьон без единого фильтра.
 */
const NOT_SUN_PROTECTION_RE =
  /after[- ]?sun|apr?[eèé]s?[- ]?(?:sol|sun|lotion)|doposole|after bronz|r[ée]parateur apr|self[- ]?tan|auto[- ]?bronz|h[âa]le progressif|tanning (?:sun )?oil|mono[iï] de tahiti|после (?:загара|солнца)|автозагар/iu;
const CLAIMS_PROTECTION_RE = /\b(?:spf|lsf|fps|ip)\s?\d|sun ?(?:screen|block)|солнцезащит/iu;

/** Genuine leave-on cream+serum hybrids ("Serum-cream", "Cream serum", "Retinal Shot Booster krem"). */
const SERUM_CREAM_HYBRID_RE =
  /\b(?:serum[- ]?crea?m|crea?m[- ]?serum|serum[- ]?krem|krem[- ]?serum|booster[- ]?(?:cream|krem))\b|сыворотк[а-я]*[- ]?крем|крем[- ]?сыворотк/iu;

export function resolveCategoryCollisions(
  cats: MatchCategoryId[],
  productName: string,
): MatchCategoryId[] {
  // ── Орган важнее формата ─────────────────────────────────────────────
  // У средства для волос не может быть лицевой полки. Замер 16.10.2026: 9
  // карточек из 1411 (все — сырой OBF, ни одной курантской) несли `hair` плюс
  // `serum`/`cream`/`mask`, и из-за этого «увлажняющая сыворотка для сухой кожи»
  // показывала кондиционер для волос с «100% совпадение»: matchesCategory честен
  // (`p.c.includes(cat)`), но враньё в полке превращает честный подсчёт в
  // нерелевантную выдачу. Обратно — 0 лицевых карточек с ложным `hair`, так что
  // правило одностороннее ничего не теряет.
  if (cats.includes('hair')) {
    const organs = cats.filter((c) => !FACE_SHELF_CATS.includes(c));
    return organs.length > 0 ? organs : ['hair'];
  }

  let out = cats;
  if (
    out.includes('spf') &&
    NOT_SUN_PROTECTION_RE.test(productName) &&
    !CLAIMS_PROTECTION_RE.test(productName)
  ) {
    out = out.filter((c) => c !== 'spf');
    if (out.length === 0) out = ['cream'];
  }
  // Кремы, лосьоны, санскрины, умывалки и листовые/глиняные/эссенс-маски
  // не должны попадать на полку `serum` даже при словах `concentrate`/`essence`/`serum in cream`.
  // Исключение — настоящие гибриды cream+serum («Serum-cream», «Booster krem»).
  const isSerumCreamHybrid =
    out.includes('cream') &&
    out.includes('serum') &&
    !out.some(
      (c) =>
        c === 'cleanser' ||
        c === 'mask' ||
        c === 'spf' ||
        c === 'toner' ||
        c === 'pads' ||
        c === 'exfoliant',
    ) &&
    SERUM_CREAM_HYBRID_RE.test(productName);
  if (out.includes('serum') && !isSerumCreamHybrid && NON_SERUM_FORMAT_RE.test(productName)) {
    out = out.filter((c) => c !== 'serum');
    if (out.length === 0) {
      if (/\b(sunscreen|sunblock|spf|lsf)\b|güneş/i.test(productName)) out = ['spf'];
      else if (/\b(cleanser|cleansing|face\s?wash|facial\s?wash)\b/i.test(productName))
        out = ['cleanser'];
      else if (EXFOLIANT_RE.test(productName) && !EXFOLIANT_EXCLUDE_RE.test(productName))
        out = ['exfoliant'];
      else if (
        /\b(sheet\s?mask|clay\s?mask|essence\s?mask|ampoule[- ]?mask|serum[- ]?mask|gel[- ]?mask|peel[- ]?off[- ]?mask|hydrogel[- ]?mask|mask|masque)\b|маск/iu.test(
          productName,
        )
      )
        out = ['mask'];
      else out = ['cream'];
    }
  }

  // Dedicated exfoliant guard: exclude peel-off/sheet/clay masks, pads, cleansers, toners, and scalp items.
  if (out.includes('exfoliant') && EXFOLIANT_EXCLUDE_RE.test(productName)) {
    out = out.filter((c) => c !== 'exfoliant');
  }
  // If `exfoliant` was paired with `mask` only because `peeling` matched the mask rule (no actual mask word),
  // strip `mask` regardless of combo tokens (e.g., "Peeling Gel 3in1", "Enzyme Powder Exfoliator & Peeling").
  if (
    out.includes('exfoliant') &&
    out.includes('mask') &&
    !/\b(mask|masque|peel[- ]?off|mascarilla|maschera|maseczka)\b|maske|маск/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'mask');
  }
  // If `exfoliant` was paired with `cleanser` (e.g. from OBF tag) without any wash/cleanser word in the name,
  // strip `cleanser` regardless of combo punctuation (e.g. "Enzyme Powder Exfoliator & Peeling").
  if (
    out.includes('exfoliant') &&
    out.includes('cleanser') &&
    !/\b(cleanser|cleansing|wash|foaming|gel\s+nettoyant|wasch)\b|умыв|пенк/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'cleanser');
  }
  // Legacy `mask` tag on `Peeling Cleanser` / `Peeling Toner` / `Peeling Pads` without any mask word
  // is an artifact of old `peeling -> mask` mapping; strip `mask`.
  if (
    out.includes('mask') &&
    (out.includes('cleanser') || out.includes('toner') || out.includes('pads')) &&
    /\bpeeling\b|пилинг/iu.test(productName) &&
    !/\b(mask|masque|peel[- ]?off|mascarilla|maschera|maseczka)\b|maske|маск/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'mask');
  }
  // German `Wasch-Peeling` without a mask word is a wash-off cleanser, not a mask.
  if (
    out.includes('cleanser') &&
    out.includes('mask') &&
    /\bwasch-?peeling\b/i.test(productName) &&
    !/\b(mask|masque|mascarilla|maschera|maseczka)\b|maske|маск/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'mask');
  }
  // Toner pads / eye patches / spot patches without cleansing/remover words are `pads`, not `cleanser`
  // (even when the title contains descriptive commas like "Balea Tonerpads Pore Refining, korean skincare").
  if (
    out.includes('pads') &&
    out.includes('cleanser') &&
    /\b(toner\s?pads?|peeling\s?pads?|eye\s?patch(?:es)?|spot\s?patch(?:es)?|lifting[- ]?patches|wrinkle\s?patches|patch\s+anti-boutons)\b|пэд|пэды|патчи/iu.test(
      productName,
    ) &&
    !/\b(make\s?up\s+remover|micellar|cleansing|cleanser|wash)\b|сняти|демакияж/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'cleanser');
  }

  if (out.length < 2) return out;
  // Основание снять категорию есть только рядом со смываемым шагом, тоником или
  // маской: cream+serum остаются как есть — это два равноправных leave-on слоя.
  const combo = COMBO_RE.test(productName);
  const stepWins = (step: MatchCategoryId, losers: MatchCategoryId[]) => {
    if (combo || !out.includes(step)) return;
    out = out.filter((c) => !losers.includes(c) || c === step);
  };
  // Выделенные эксфолианты (пилинг-гели, пилинг-скатки, гоммажи, энзимные пудры, кислотные пилинги)
  // без слов умывания/тоника/пэдов/листовой маски занимают собственную полку `exfoliant`.
  if (
    !combo &&
    out.includes('exfoliant') &&
    !/\b(cleanser|cleansing|wash|foaming|gel\s+nettoyant|toner|tonic|tonique|pads?|peel[- ]?off|tuchmaske|sheet\s?mask|clay\s?mask)\b|умыв|пенк|тоник|тонер|пэд|маск/iu.test(
      productName,
    )
  ) {
    out = out.filter((c) => c !== 'mask' && c !== 'cleanser');
  }
  // Пилинг-скатки / пилинг-гели / гоммажи без слова cleanser/wash — это эксфолиант, а не ежедневная умывалка.
  if (
    !combo &&
    (out.includes('mask') || out.includes('exfoliant')) &&
    out.includes('cleanser') &&
    /\b(peeling\s+gel|gommage)\b|пилинг[- ]?скатк|пилинг[- ]?гел/iu.test(productName) &&
    !/\b(cleanser|cleansing|wash|foaming)\b|умыв|пенк/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'cleanser');
  }
  // Тканевые/глиняные/ночные маски без формулы 2-in-1 / mask-to-foam не должны попадать в `cleanser`.
  if (
    !combo &&
    out.includes('mask') &&
    out.includes('cleanser') &&
    /\b(sheet\s?mask|clay\s?mask|tuchmaske|sleeping\s?pack|overnight\s?mask|mask of purity|masque de puret[eé])\b/iu.test(
      productName,
    ) &&
    !/\b(mask[- ]?to[- ]?foam|mask\s+cleanser|wash\s*&\s*mask|2[- ]?in[- ]?1|3[- ]?in[- ]?1)\b/iu.test(
      productName,
    )
  ) {
    out = out.filter((c) => c !== 'cleanser');
  }
  // Тонер-пэды, пилинг-пэды и патчи (без слов снятия макияжа/очищения) остаются в `pads`.
  if (
    !combo &&
    out.includes('pads') &&
    out.includes('cleanser') &&
    /\b(toner\s?pads?|peeling\s?pads?|eye\s?patch(?:es)?|spot\s?patch(?:es)?|lifting[- ]?patches|wrinkle\s?patches|patch\s+anti-boutons)\b|пэд|пэды|патчи/iu.test(
      productName,
    ) &&
    !/\b(make\s?up\s+remover|micellar|cleansing)\b|сняти|демакияж/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'cleanser');
  }
  // Смываемое средство задаёт шаг против любого leave-on слова в названии.
  stepWins('cleanser', LEAVE_ON_CATS);
  // Пэды (в т.ч. peeling pad) — шаг `pads`, не эксфолиант, не маска и не крем.
  stepWins('pads', ['exfoliant', 'mask', 'cream']);
  // Эксфолиант — шаг (если без слов крема в гибридах), убирает случайный `mask`/`cream`,
  // но оставляет `serum` для пилинг-сывороток (Geltek, Haruharu).
  stepWins('exfoliant', ['mask', 'cream']);
  // Тоник и маска — шаг; «увлажняющий/кремовый» в их названии — характеристика.
  // Эксфолиант снимается рядом с тонером только если в названии явно указан формат тоника/тонера.
  if (
    !combo &&
    out.includes('toner') &&
    out.includes('exfoliant') &&
    /\b(toner|tonic|tonique)\b|тоник|тонер/iu.test(productName)
  ) {
    out = out.filter((c) => c !== 'exfoliant');
  }
  stepWins('toner', ['cream']);
  stepWins('mask', ['cream']);
  return out;
}

/**
 * Assign match categories from product name + OBF category tags.
 * Returns priority-ordered categories (spf > mask > serum > toner > cleanser
 * > cream); empty array = out of scope (body/hair/lip) or unrecognized.
 */
export function categorizeProduct(
  productName: string,
  genericName: string,
  obfCategories: string[],
): MatchCategoryId[] {
  const text = `${productName} ${genericName}`.replace(/\s+/g, ' ').trim();
  if (LIP_RE.test(text)) return [];
  const lowerTags = obfCategories.map((c) => c.toLowerCase());
  const faceSignal =
    /\b(face|facial|visage|skin|eye|eyes|rostro|cara|gesicht)\b|yüz|cilt bakım/i.test(text) ||
    lowerTags.some((c) => c.startsWith('face') || c.startsWith('facial') || c === 'sunscreens');
  // Hair is its own category (not out of scope) when there's no face signal.
  if (HAIR_RE.test(text) && !faceSignal) return ['hair'];
  if (BODY_RE.test(text) && !faceSignal) return [];

  const result: MatchCategoryId[] = [];
  for (const { cat, re } of CATEGORY_RULES) {
    if (cat === 'exfoliant' && EXFOLIANT_EXCLUDE_RE.test(text)) continue;
    if (re.test(text)) result.push(cat);
  }
  for (const [obfCat, cat] of OBF_CAT_MAP) {
    if (lowerTags.includes(obfCat) && !result.includes(cat)) result.push(cat);
  }
  return resolveCategoryCollisions(result, text);
}

/**
 * Те же коллизии для уже собранного каталога: `products-compiled.json` —
 * генерируемый артефакт с ручными правками, и пересобирать его ради этой
 * поправки не нужно. Нормализация идемпотентна и вызывает ровно ту же
 * функцию, что и сборщик, поэтому две поверхности не могут разойтись.
 */
export function normalizeProductCategories<T extends { n: string; c: MatchCategoryId[] }>(p: T): T {
  const resolved = resolveCategoryCollisions(p.c, p.n);
  const same = resolved.length === p.c.length && resolved.every((cat, i) => cat === p.c[i]);
  return same ? p : { ...p, c: resolved };
}

/**
 * Текст ограничения из приложения COSING, притворившийся ингредиентом.
 *
 * Найдено аудитом покрытия парсера 16.10.2026: у карточки «Today Soft Cream
 * Moisturizing care for face & body» (OBF 4337256573030) в `ci` лежит не INCI,
 * а целиком выдержка из Annex III:
 *   «furocoumarines (e.g. trioxysalen (INN), 8-methoxypsoralen, 5-methoxypsoralen)
 *    except for normal content in natural essences used.
 *    in sun protection and in bronzing products, furocoumarines shall be below 1 mg/kg»
 * OBF отдаёт условие применения как название вещества; парсер делит эту строку по
 * запятым и получает три «ингредиента», которых ни в одной формуле нет. Честный
 * ответ — не показывать человеку условие ограничения как состав средства.
 *
 * Правила намеренно узкие, чтобы не съесть настоящее имя:
 *  • перенос строки — в INCI-имени его быть не может;
 *  • «mg/kg», «shall be below», «except for normal content» — язык ограничения;
 *  • «(e.g. … (INN)…» — перечисление предельных субстанций, а не компонент.
 */
export function isRestrictionClause(name: string): boolean {
  return (
    /\r?\n/.test(name) ||
    /\bmg\/kg\b|\bshall be below\b|\bexcept for normal content\b|\bin sun protection and in bronzing products\b/i.test(
      name,
    ) ||
    /\(e\.g\.\s+[^)]*\(inn\)/i.test(name)
  );
}

/**
 * То же, что `normalizeProductCategories` для полок: чистка списка ингредиентов
 * при загрузке, потому что `products-compiled.json` — генерируемый артефакт с
 * шумом выгрузки OBF, и пересобирать его ради одной строки не нужно. Идемпотентно
 * и без копии объекта, когда чистить нечего.
 */
const LEGACY_INCI_SYNONYMS: Record<string, string> = {
  'ceramide 3': 'ceramide np',
  'ceramide 6 ii': 'ceramide ap',
  'ceramide 6-ii': 'ceramide ap',
  'ceramide 1': 'ceramide eop',
  '2-hexanediol': '1,2-hexanediol',
  '2- hexanediol': '1,2-hexanediol',
  '2 hexanediol': '1,2-hexanediol',
  '2-phenylbenzimidazole-5-sulphonic acid and its potassium, sodium and triethanolamine salts / ensulizole':
    'phenylbenzimidazole sulfonic acid',
};

export function normalizeIngredientList<T extends { ci?: string[] }>(p: T): T {
  const ci = p.ci;
  if (!Array.isArray(ci) || ci.length === 0) return p;
  let changed = false;
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const name of ci) {
    if (isRestrictionClause(name)) {
      changed = true;
      continue;
    }
    const lower = name.toLowerCase().trim();
    const mapped = LEGACY_INCI_SYNONYMS[lower] ?? name;
    if (mapped !== name) changed = true;
    const dedupKey = mapped.toLowerCase();
    if (seen.has(dedupKey)) {
      changed = true;
      continue;
    }
    seen.add(dedupKey);
    kept.push(mapped);
  }
  return changed ? { ...p, ci: kept } : p;
}

/** Parse SPF value from product name (SPF or German LSF). Undefined when absent/implausible. */
export function parseSpf(text: string): number | undefined {
  const m = /(?:spf|lsf)\s*:?\s*(\d{1,3})/i.exec(text);
  if (!m) return undefined;
  const v = Number(m[1]);
  return v >= 2 && v <= 100 ? v : undefined;
}

// ─── Hair sub-type + hero-actives derivation (offline, pure) ────────────────

/**
 * Ordered hair sub-type classifiers. FIRST match wins, so more specific /
 * dominant formats are listed before generic ones (a "leave-in conditioner" is a
 * leave-in, not a rinse-out conditioner; a "dandruff shampoo" is a shampoo even
 * though it mentions the scalp). Word boundaries on ambiguous tokens
 * (`\bspray\b`) keep "hairspray" (styling) out of leave-in. Returns undefined
 * when the name carries no recognizable hair-step signal — the product then only
 * participates in generic (sub-type-agnostic) hair flows, never mis-filtered.
 */
const HAIR_SUBTYPE_RULES: Array<[HairSubCategory, RegExp]> = [
  ['shampoo', /shamp|sampu|şampuan|шампунь|champ[uú]|szampon|\bwash\b|cleansing wash/i],
  [
    'hair_mask',
    // `maska\b`, а не `maska`: «Saç Maskarası» — это тушь для волос (стайлинг),
    // а не маска. Голый `\bkur\b` убран: по-турецки «kur» — сухой.
    /hair ?mask|masque|\bmask\b|маска|deep condition|intense treatment|repair pack|maschera|mascarilla|maska\b|maskesi|haarmaske|haarkur|bakım kürü|bakim kuru|kürü/i,
  ],
  [
    'leave_in',
    // «Durulanmayan» — по-турецки «не смываемый», обязано читаться раньше
    // кондиционера: иначе «Durulanmayan Bakım Kremi» попадёт в смываемый шаг.
    // «crema para peinar» — испанский «крем для расчёсывания», то есть несмывашка.
    /leave[- ]?in|несмываем|несмываемый|detangl|\bspray\b|термозащит|heat protect|heat defense|liquid crystal|styling cream|daily hair (mist|water)|durulanmayan|durulmayan|crema para peinar|haarmilch/i,
  ],
  [
    'conditioner',
    // `bakım kremi` — турецкий «крем-уход» (кондиционер) с вставшим между
    // словами «bakım»: прежнее `saç kremi` требовало смежности и не видело
    // половину полок. `conditionner` — французское написание (Redken, Shea
    // Moisture записаны именно так).
    /conditioner|conditioning|conditionner|co-?wash|бальзам|кондиционер|rinse[- ]out|\bcreme rinse|odżywka|odzywka|acondicionador|balsamo|haarbalsam|après[- ]shampooing|apres[- ]shampooing|spülung|spulung|saç kremi|sac kremi|bakım kremi|bakim kremi/i,
  ],
  [
    'hair_oil',
    // `bakım yağı` — «масло-уход» с турецким словом между основой и «yağı»
    // (тот же класс пропуска, что и `bakım kremi` ниже).
    /hair oil|масл|\boil\b|argan|replenishing oil|nourishing oil|shimmering|aceite|olejek|haaröl|haarol|huile|\bolio\b|saç yağı|sac yagi|bakım yağı|bakim yagi/i,
  ],
  [
    'hair_serum',
    /serum|сыворотк|ampoule|ампул|elixir|эликсир|concentrate|booster|peptide (?:drop|treatment)|sérum|serumu|siero/i,
  ],
  [
    'styling',
    // `jöle` (желе для волос), `köpüğü` (пенка) и итальянская `spuma per capelli`
    // — укладка под другими названиями; без них карточка оставалась без шага.
    /styling|hairspray|hair spray|lacque|\bgel\b|mousse|\bwax\b|paste|pomade|texture (?:spray|paste|cream)|\bclay\b|saç jölesi|sac jolesi|jöle|jole|köpü|kopugu|kopuk|spuma per capelli|(?<![\p{L}])(фиксац|укладк|гел[ьё]|желе|мусс|пенка|пенки|лака?|воск|паст[аы])/iu,
  ],
  [
    'scalp',
    /scalp|kopfhaut|haarwasser|кожи головы|头皮|peeling|\bscrub\b|\blotion\b|tonic|сыворотка для кожи головы|anti[- ]?dandruff.*(scalp|treatment)/i,
  ],
];

export function classifyHairSubtype(brand: string, name: string): HairSubCategory | undefined {
  const text = `${brand} ${name}`;
  for (const [subtype, re] of HAIR_SUBTYPE_RULES) {
    if (re.test(text)) return subtype;
  }
  return undefined;
}

/** Волосы — свой шаг и своя полка: `hc` отвечает за формат, `hair` — за орган. */
export const FACE_SHELF_CATS: MatchCategoryId[] = [
  'serum',
  'cream',
  'toner',
  'mask',
  'pads',
  'exfoliant',
  'cleanser',
  'spf',
];

/**
 * Назначение «для кожи вокруг глаз» по названию. `\beye(s|lid)?\b` не задевает
 * «eyelash»/«eyebrow» (нет границы слова после «eye»), а lash/brow-средства и так
 * вне каталога. Чистая функция от названия → идемпотентна.
 *
 * Этот же тест использует разбор строки поиска (`parseMatchQuery`), поэтому
 * расширение списка языков обязано оставаться про ЗОНУ, а не про упоминание
 * глаза вообще: «under-eye», «под глазами», «Augenpflege», «contorno occhi» —
 * да; «eyelash serum» — нет (границы слова не пускают).
 */
const EYE_USE_RE =
  /\beye(?:s|lid|lids)?\b|under[- ]?eye|ocular|periocular|around the eyes|contour des yeux|\byeux\b|augen|occh|(?:для )?(?:кожи )?вокруг глаз|для век|под глаз|периорбитальн/i;

export function deriveEyeUse(name: string): boolean {
  return EYE_USE_RE.test(name);
}

/** Substrings that mark a canonical INCI name as a display-worthy "hero" active
 *  (matched case-insensitively against each label-ordered name). Deliberately
 *  broad-but-curated: enough to decorate result cards, not a scientific set. */
const HERO_ACTIVE_TOKENS = [
  'niacinamide',
  'retinol',
  'retinal',
  'ascorbic',
  'ascorbyl',
  'hyaluronic acid',
  'sodium hyaluronate',
  'ceramide',
  'salicylic acid',
  'glycolic acid',
  'lactic acid',
  'azelaic',
  'mandelic',
  'tranexamic',
  'bakuchiol',
  'peptide',
  'caffeine',
  'panthenol',
  'madecassoside',
  'centella',
  'snail secretion',
  'galactomyces',
  'tocopherol',
  'keratin',
  'arginine',
  'biotin',
];

/** Top-positioned hero actives in label order (max 6). Names come straight from
 *  `ci` so result chips stay clickable (canonical, known to the ingredient DB). */
export function deriveHeroActives(canonicalInci: string[], limit = 6): string[] {
  const out: string[] = [];
  for (const name of canonicalInci) {
    const lower = name.toLowerCase();
    if (lower === 'aqua' || lower === 'water' || lower === 'butylene glycol') continue;
    if (HERO_ACTIVE_TOKENS.some((tok) => lower.includes(tok))) {
      out.push(name);
      if (out.length >= limit) break;
    }
  }
  return out;
}

/**
 * Recompute the derived, offline-only fields of a compiled product. Pure and
 * idempotent: running it again over already-enriched entries yields the same
 * result, so the enrichment script and the builder share one definition.
 */
export function enrichProduct(p: CompactProduct): CompactProduct {
  const next: CompactProduct = { ...p };
  if (p.c.includes('hair')) {
    const hc = classifyHairSubtype(p.b, p.n);
    if (hc) next.hc = hc;
    else delete next.hc;
  }
  const hero = deriveHeroActives(p.ci);
  if (hero.length > 0) next.hero = hero;
  else delete next.hero;
  // Intended-use «вокруг глаз»: идемпотентно, чисто от названия.
  if (deriveEyeUse(p.n)) next.eye = 1;
  else delete next.eye;
  return next;
}

// ─── Traits ──────────────────────────────────────────────────────────────────

const FRAGRANCE_TERMS = new Set([
  'parfum',
  'fragrance',
  'aroma',
  'perfume',
  'limonene',
  'linalool',
  'citronellol',
  'geraniol',
  'citral',
  'eugenol',
  'coumarin',
  'hexyl cinnamal',
  'amyl cinnamal',
  'benzyl benzoate',
  'benzyl cinnamate',
  'benzyl salicylate',
  'farnesol',
  'isoeugenol',
  'cinnamal',
  'cinnamyl alcohol',
  'alpha-isomethyl ionone',
  'hydroxycitronellal',
]);

const ALCOHOL_TERMS = new Set([
  'alcohol',
  'alcohol denat.',
  'alcohol denat',
  'sd alcohol',
  'sd alcohol 39-c',
  'sd alcohol 40',
  'sd alcohol 40-b',
  'isopropyl alcohol',
  'ethanol',
  'ethyl alcohol',
  'denatured alcohol',
]);

const SLS_TERMS = new Set([
  'sodium lauryl sulfate',
  'sodium laureth sulfate',
  'ammonium lauryl sulfate',
  'ammonium laureth sulfate',
  'sodium lauryl sulphate',
  'sodium laureth sulphate',
]);

const SILICONE_TERMS = new Set([
  'dimethicone',
  'cyclopentasiloxane',
  'cyclohexasiloxane',
  'cyclomethicone',
  'cyclotetrasiloxane',
  'dimethiconol',
  'amodimethicone',
  'trimethicone',
  'phenyl trimethicone',
  'dimethicone crosspolymer',
  'polydimethylsiloxane',
]);

const ESSENTIAL_OIL_TERMS = new Set([
  'lavandula angustifolia oil',
  'lavender oil',
  'citrus limon peel oil',
  'citrus aurantium dulcis peel oil',
  'citrus aurantium dulcis oil',
  'citrus aurantium amara flower oil',
  'citrus aurantium amara peel oil',
  'citrus aurantium bergamia fruit oil',
  'citrus aurantium bergamia peel oil',
  'citrus paradisi peel oil',
  'citrus nobilis peel oil',
  'citrus reticulata peel oil',
  'citrus sinensis peel oil',
  'eucalyptus globulus leaf oil',
  'melaleuca alternifolia leaf oil',
  'mentha piperita oil',
  'mentha arvensis leaf oil',
  'mentha viridis leaf oil',
  'rosmarinus officinalis leaf oil',
  'pelargonium graveolens oil',
  'pelargonium graveolens flower oil',
  'geranium maculatum oil',
  'cananga odorata flower oil',
  'ocimum basilicum oil',
  'rosa damascena flower oil',
  'anthemis nobilis flower oil',
  'pinus sylvestris leaf oil',
  'abies lasiocarpa branch/leaf oil',
  'pimenta racemosa leaf/fruit oil',
  'cymbopogon winterianus herb oil',
  'cymbopogon schoenanthus oil',
  'santalum spicatum wood oil',
  'santalum album oil',
  'salvia sclarea oil',
  'cinnamomum zeylanicum leaf oil',
  'cinnamomum zeylanicum bark oil',
  'elettaria cardamomum seed oil',
  'cedrus atlantica bark oil',
  'juniperus communis fruit oil',
  'cupressus sempervirens oil',
  'litsea cubeba fruit oil',
  'coriandrum sativum fruit oil',
  'thymus vulgaris oil',
  'origanum majorana leaf oil',
  'pogostemon cablin oil',
  'vetiveria zizanoides root oil',
  'boswellia carterii oil',
  'myristica fragrans kernel oil',
  'eugenia caryophyllus leaf oil',
  'zingiber officinale root oil',
  'menthol',
  'camphor',
]);

/** Normalize an INCI string for trait-term lookup (lowercase, strip parenthetical synonyms). */
function normalizeTraitTerm(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** True if the INCI list contains any fragrance, EU fragrance allergen, or essential oil. */
export function hasFragranceOrEssentialOil(canonicalInci: string[]): boolean {
  return canonicalInci.some((raw) => {
    const clean = normalizeTraitTerm(raw);
    return FRAGRANCE_TERMS.has(clean) || ESSENTIAL_OIL_TERMS.has(clean);
  });
}

/**
 * Honest fragrance-free check for catalog cards (handles both compiled `tr[]`
 * absence flags `'no-fragrance'`/`'no-essential-oils'` AND curated products
 * whose `tr[]` is empty by inspecting `ci[]` directly).
 */
export function isFragranceFreeProduct(product: { ci?: string[]; tr?: string[] }): boolean {
  const tr = product.tr ?? [];
  if (tr.includes('fragrance') || tr.includes('essential_oil')) return false;
  const ci = product.ci ?? [];
  if (ci.length > 0 && hasFragranceOrEssentialOil(ci)) return false;
  if (tr.length > 0) {
    return tr.includes('no-fragrance') && tr.includes('no-essential-oils');
  }
  return true;
}

/** Silicone suffix heuristic: last word ends with -cone/-conol/-xane. */
const SILICONE_SUFFIX_RE = /(cone|conol|xane)$/;

/** Conservative list of Malassezia (fungal acne) feeding ingredients:
 *  C11+ fatty acids/esters, triglycerides, oleic-rich oils, polysorbates
 *  and sorbitan esters. Heuristic, not a medical claim. */
const FUNGAL_ACNE_TERMS = new Set([
  'stearic acid',
  'palmitic acid',
  'myristic acid',
  'lauric acid',
  'oleic acid',
  'linoleic acid',
  'isopropyl myristate',
  'isopropyl palmitate',
  'isopropyl stearate',
  'isopropyl isostearate',
  'ethylhexyl palmitate',
  'ethylhexyl stearate',
  'decyl oleate',
  'glyceryl stearate',
  'glyceryl stearate se',
  'peg-100 stearate',
  'polysorbate 20',
  'polysorbate 40',
  'polysorbate 60',
  'polysorbate 80',
  'sorbitan stearate',
  'sorbitan oleate',
  'sorbitan laurate',
  'sorbitan palmitate',
  'sorbitan sesquioleate',
  'olea europaea (olive) fruit oil',
  'olea europaea fruit oil',
  'cocos nucifera (coconut) oil',
  'cocos nucifera oil',
]);

/** Ester suffix heuristic: *myristate/*palmitate/*stearate/*oleate/*laurate. */
const FUNGAL_ESTER_RE = /(myristate|palmitate|stearate|oleate|laurate)$/;

/** Metal/amine soaps (sodium stearate...) are not fungal acne triggers. */
const FUNGAL_EXCLUDE_RE = /^(sodium|potassium|ammonium|triethanolamine)\b/;

/** Animal-derived markers (incl. bee products) — absence = vegan-friendly.
 *  Ferments (galactomyces, bifida) are microbial and stay vegan. */
const ANIMAL_DERIVED_TERMS = new Set([
  'snail secretion filtrate',
  'honey extract',
  'mel',
  'mel extract',
  'royal jelly',
  'royal jelly extract',
  'propolis extract',
  'propolis wax',
  'beeswax',
  'cera alba',
  'collagen',
  'hydrolyzed collagen',
  'soluble collagen',
  'elastin',
  'hydrolyzed elastin',
  'milk protein',
  'hydrolyzed milk protein',
  'lactose',
  'lanolin',
  'keratin',
  'hydrolyzed keratin',
  'silk powder',
  'hydrolyzed silk',
]);

export interface TraitContext {
  /** Comedogenic index 0-5 for a canonical name, null when unknown. */
  comedogenicOf: (name: string) => number | null;
  /** UV filter type for a canonical name, null when not a UV filter. */
  uvTypeOf: (name: string) => 'mineral' | 'chemical' | null;
}

/**
 * Derive deterministic trait flags from the canonical INCI list.
 * Traits are only asserted when they are checkable facts of the formula.
 */
export function extractTraits(canonicalInci: string[], ctx: TraitContext): string[] {
  const traits: string[] = [];

  const hasAny = (set: Set<string>) => canonicalInci.some((n) => set.has(n));
  const hasAnyNormalized = (set: Set<string>) =>
    canonicalInci.some((n) => set.has(normalizeTraitTerm(n)));
  const hasSilicone =
    hasAny(SILICONE_TERMS) ||
    canonicalInci.some((n) => SILICONE_SUFFIX_RE.test(n.split(' ').pop() ?? ''));

  if (!hasAnyNormalized(FRAGRANCE_TERMS)) traits.push('no-fragrance');
  if (!hasAny(ALCOHOL_TERMS)) traits.push('no-alcohol');
  if (!hasAny(SLS_TERMS)) traits.push('no-sls');
  if (!hasSilicone) traits.push('no-silicones');
  if (!hasAnyNormalized(ESSENTIAL_OIL_TERMS)) traits.push('no-essential-oils');
  if (canonicalInci.some((n) => (ctx.comedogenicOf(n) ?? 0) >= 3)) traits.push('comedo-risk');
  const hasFungalTrigger = canonicalInci.some(
    (n) =>
      FUNGAL_ACNE_TERMS.has(n) ||
      /triglyceride$/.test(n) ||
      (FUNGAL_ESTER_RE.test(n) && !FUNGAL_EXCLUDE_RE.test(n)),
  );
  if (hasFungalTrigger) traits.push('fungal-acne-risk');
  if (!canonicalInci.some((n) => ANIMAL_DERIVED_TERMS.has(n))) traits.push('vegan-friendly');

  const uvTypes = canonicalInci
    .map((n) => ctx.uvTypeOf(n))
    .filter((t): t is 'mineral' | 'chemical' => t !== null);
  if (uvTypes.length > 0) {
    const mineral = uvTypes.filter((t) => t === 'mineral').length;
    if (mineral === uvTypes.length) traits.push('mineral-filters');
    else if (mineral === 0) traits.push('chemical-filters');
    else traits.push('mixed-filters');
  }

  return traits;
}

// ─── Budget tiers ────────────────────────────────────────────────────────────

const escapeRe = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Марка → класс цены по сверенной таблице (`data/brand-tiers.json`).
 *
 * Ключ обязан совпасть целыми словами, а из подошедших берётся самый длинный:
 * раньше хватало любого куска строки, и короткая марка забирала себе все имена,
 * где встречались её буквы. Ключ с «=» требует точного имени: так записаны
 * марки из обычных слов («Simple», «Clear»). Незнакомая марка получает середину.
 */
export function tierForBrand(brand: string, tiers: Record<string, BudgetTier>): BudgetTier {
  const variants = brand
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let best: { length: number; tier: BudgetTier } | null = null;
  for (const v of variants) {
    for (const [key, tier] of Object.entries(tiers)) {
      if (key.startsWith('_')) continue;
      const name = key.startsWith('=') ? key.slice(1) : key;
      if (v === name) return tier;
      if (key.startsWith('=') || !v.includes(name)) continue;
      if (best && best.length >= name.length) continue;
      const whole = new RegExp(`(?<![\\p{L}\\d])${escapeRe(name)}(?![\\p{L}\\d])`, 'u');
      if (whole.test(v)) best = { length: name.length, tier };
    }
  }
  return best?.tier ?? 1;
}

/** Retailer ids where the brand is sold (substring match, plan Step 6). */
export function retailersForBrand(brand: string, retailers: Record<string, string[]>): string[] {
  const lower = brand.toLowerCase();
  const out = new Set<string>();
  for (const [key, ids] of Object.entries(retailers)) {
    if (key.startsWith('_')) continue;
    if (lower.includes(key)) for (const id of ids) out.add(id);
  }
  return [...out];
}

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** Quality score 0..100 from safety traits + INCI richness (plan Step 7).
 *  Recalibrated so the scale actually spreads: a clean, label-complete formula
 *  scores high; red-flag combos (comedogenic + fungal + fragrance) fall below
 *  the gate and are never recommended. */
export function computeQuality(tr: string[], ci: string[]): number {
  let q = 40;
  if (tr.includes('no-fragrance')) q += 12;
  if (tr.includes('no-alcohol')) q += 10;
  if (tr.includes('no-sls')) q += 8;
  if (tr.includes('no-essential-oils')) q += 8;
  if (tr.includes('comedo-risk')) q -= 20;
  if (tr.includes('fungal-acne-risk')) q -= 15;
  q += Math.min(10, ci.length); // richer, label-accurate INCI = more trustworthy
  return clamp(q);
}

/** Popularity proxy 0..100: retail presence + brand tier + curated seed (plan Step 7). */
export function computePopularity(
  rt: string[] | undefined,
  tier: BudgetTier,
  isSeed: boolean,
): number {
  const tierBase = [20, 40, 60, 70][tier] ?? 40;
  let pop = tierBase;
  if (rt && rt.length > 0) pop += 20 + 5 * rt.length;
  if (isSeed) pop += 15; // curated bestsellers
  return clamp(pop);
}

/**
 * Факторы востребованности (`dem`).
 *
 * Прежний `pop` был синтетикой на одном значении у двух третьих каталога, и
 * «сортировка по популярности» честно означала «по id карточки». `dem` строится
 * только на том, что можно назвать: ширина ритейла, флаг бестселлера из сверенной
 * карточки, provenance seed, глубина марки на полке, полнота формулы и — после
 * накопления данных — реальный отклик людей в приложении.
 */
export const DEMAND_FACTOR_KEYS = [
  'retailBreadth',
  'bestseller',
  'seed',
  'brandDepth',
  'formulaEvidence',
  'observed',
] as const;
export type DemandFactorKey = (typeof DEMAND_FACTOR_KEYS)[number];

export type DemandFactors = Partial<Record<DemandFactorKey, number>>;

/**
 * Веса факторов (сумма = 1). `observed` участвует только когда событий уже
 * достаточно (см. `OBSERVED_EVENT_GATE`): до этого его вес отдаётся
 * формуле и ритейлу, а не вымышленному спросу.
 */
export const DEMAND_WEIGHTS: Record<DemandFactorKey, number> = {
  retailBreadth: 0.25,
  bestseller: 0.1,
  seed: 0.1,
  brandDepth: 0.15,
  formulaEvidence: 0.2,
  observed: 0.2,
};

/** Минимум, после которого отклики в приложении имеют право влиять на порядок. */
export const OBSERVED_EVENT_GATE = { events: 50, products: 20 };

/**
 * Порог качества для «глубины марки»: карточки ниже не участвуют. Полка марки,
 * собранная из мусора, спросом быть не может, поэтому один источник правды для
 * сборщика каталога и для рантайма (курастные карточки).
 */
export const DEMAND_QUALITY_FLOOR = 55;

/**
 * Балл востребованности по факторам 0..1 каждого. Фактор, которого нет, не
 * «ноль», а отсутствующий: его вес перераспределяется между теми, что есть,
 * иначе карточка без офферов автоматически падала бы вниз независимо от
 * состава и марки.
 */
export function computeDemand(factors: DemandFactors): { dem: number; demSrc: DemandFactorKey[] } {
  let weight = 0;
  let sum = 0;
  const used: DemandFactorKey[] = [];
  for (const key of DEMAND_FACTOR_KEYS) {
    const value = factors[key];
    if (value === undefined) continue;
    const w = DEMAND_WEIGHTS[key];
    weight += w;
    sum += w * Math.max(0, Math.min(1, value));
    used.push(key);
  }
  return { dem: weight > 0 ? clamp(Math.round((sum / weight) * 100)) : 0, demSrc: used };
}

/**
 * Нормализованный ключ «это то же средство»: бренд + название.
 *
 * Каталог приходит из OBF, где одна и та же банка живёт под двумя штрихкодами и
 * в двух написаниях («Bioderma Atoderm Creme Ultra» и «…Cream Ultra» — обе
 * карточки есть сейчас). Для человека это дубль, и в выдаче он выглядел как
 * «мы больше ничего не нашли»: повтор одного и того же названия на первой
 * странице обесценивает весь список.
 *
 * Правила склейки должны быть осторожными: объединять можно то, что различается
 * орфографией или порядком слов, но НЕ то, что различается числом («Niacinamide
 * 10% + Zinc 1%» и «Niacinamide 15% + Zinc 3%» — разные продукты).
 */
export function dedupKeyOf(brand = '', name = ''): string {
  const unify = (s = ''): string =>
    s
      .toLowerCase()
      // Один и тот же бренд в OBF записан и «Isana», и «Isana (Rossmann)».
      .replace(/\([^)]*\)/g, ' ')
      // crème / cream / creme / kreem — одно и то же слово.
      .replace(/cr[eèe]me|kreem/g, 'cream')
      .replace(/[^a-z0-9а-яё]+/g, ' ')
      .trim();
  const normWord = (w: string): string =>
    // Единицы измерения и проценты остаются частью ключа: «50 мл» ≠ «100 мл».
    w.replace(/(ml|г|g)\b/g, 'ml');
  const words = `${unify(brand)} ${unify(name)}`
    .split(' ')
    .filter(Boolean)
    .sort()
    .map(normWord)
    .join('');
  return words;
}

/**
 * Что предпочесть из двух дублей: полнота доказательств, затем качество, затем id.
 * Карточка со сверенным оверлеем (`curatedIds`) бьёт всё остальное: потерять её —
 * значит лишиться единственной позиции с полной формулой и объяснением.
 */
export function duplicateWorth(p: CompactProduct, curatedIds?: ReadonlySet<string>): number {
  return (
    (curatedIds?.has(p.i) ? 8 : 0) +
    (p.img ? 4 : 0) +
    Math.min(4, (p.ci?.length ?? 0) / 10) +
    (p.q ?? 0) / 25 +
    (p.face?.complete === true ? 2 : 0)
  );
}

export interface DedupResult {
  products: CompactProduct[];
  /** Кем оставленная карточка заместила убранную (для отчёта и для аудита). */
  collapsed: Array<{ kept: string; dropped: string; name: string }>;
}

/**
 * Склейка дублей в каталоге. Детерминированно: сортировка по ключу, внутри
 * группы — по «ценности карточки», при равенстве — по id, поэтому повторный
 * запуск даёт ровно тот же файл.
 */
export function collapseDuplicates(
  products: CompactProduct[],
  curatedIds?: ReadonlySet<string>,
): DedupResult {
  const groups = new Map<string, CompactProduct[]>();
  for (const p of products) {
    const key = dedupKeyOf(p.b, p.n);
    if (!key) continue;
    const bucket = groups.get(key);
    if (bucket) bucket.push(p);
    else groups.set(key, [p]);
  }
  const collapsed: DedupResult['collapsed'] = [];
  const out: CompactProduct[] = [];
  for (const key of [...groups.keys()].sort()) {
    const bucket = groups.get(key)!;
    if (bucket.length === 1) {
      out.push(bucket[0]);
      continue;
    }
    const ranked = [...bucket].sort(
      (a, b) =>
        duplicateWorth(b, curatedIds) - duplicateWorth(a, curatedIds) || a.i.localeCompare(b.i),
    );
    const kept = ranked[0];
    out.push(kept);
    for (const dropped of ranked.slice(1)) {
      collapsed.push({ kept: kept.i, dropped: dropped.i, name: `${dropped.b} ${dropped.n}` });
    }
  }
  out.sort((a, b) => a.i.localeCompare(b.i));
  return { products: out, collapsed };
}

/**
 * Дата попадания карточки в НАШ каталог. Честно: только у того, чего раньше не
 * было. Существующие карточки остаются без метки — поставить им «сегодня»
 * означало бы соврать, что все 1413 средств новые, и сортировка «по новизне»
 * превратилась бы в шум.
 */
export function stampFirstSeen(
  products: CompactProduct[],
  previous: ReadonlySet<string>,
  isoDate: string,
): { products: CompactProduct[]; added: number } {
  let added = 0;
  for (const p of products) {
    if (p.firstSeen || previous.has(p.i)) continue;
    p.firstSeen = isoDate;
    added++;
  }
  return { products, added };
}

/** Сколько карточек марки дают ей максимум «присутствия на полке». */
const BRAND_DEPTH_CAP = 10;

export interface DemandContext {
  /** Бренд (нормализованное имя) → число карточек не ниже порога качества. */
  brandDepth: Map<string, number>;
  /** Итоги откликов в приложении (миграция product_engagement), если они есть. */
  observed?: Record<string, { score: number }>;
  /** Сколько карточек вообще имеют отклик — gate доверия к `observed`. */
  observedCoverage?: number;
}

/**
 * Факторы востребованности одной карточки. Каждый — 0..1 или `undefined`
 * («мы этого не знаем»), и отсутствие НЕ наказывается нулём: `computeDemand`
 * перераспределяет вес между известными факторами.
 *
 * Это не косметика, а главное свойство шкалы. Замер на живом каталоге: 947
 * карточек вообще не имеют данных о ритейле, а 1342 не являются курастными.
 * Поставить им за это ноль — значит собрать две трети каталога в одну корзину
 * низкого балла, и сортировка снова выродилась бы в «по id» (проверено: 44% в
 * одном ведре). Здесь же unknown = отсутствие, и различают карточки те данные,
 * которые про них реально есть.
 *
 * `observed` включается только когда данных накоплено достаточно (шлюз
 * `OBSERVED_EVENT_GATE`): до этого считать его — значит выдавать пустоту за
 * спрос.
 */
export function demandFactorsFor(p: CompactProduct, ctx: DemandContext): DemandFactors {
  const factors: DemandFactors = {};
  const retailers = p.rt?.length ?? 0;
  if (retailers > 0) factors.retailBreadth = Math.min(1, retailers / 3);
  const offers = p.face?.offers ?? [];
  if (offers.length > 0) {
    factors.bestseller = offers.some((o) => o.bestseller) ? 1 : 0;
  }
  // Курастная карточка — подтверждённый бестселлер; для остальных это не «худше»,
  // а «мы про это ничего не знаем».
  if (p.src === 'seed') factors.seed = 1;
  // Глубина марки известна только когда марка вообще названа: карточка без
  // бренда — это «мы про марку ничего не знаем», а не «марка пустая».
  const brandKey = normalizeBrandFold(p.b ?? '');
  if (brandKey) {
    const depth = ctx.brandDepth.get(brandKey) ?? 0;
    factors.brandDepth = Math.min(1, depth / BRAND_DEPTH_CAP);
  }
  const inci = p.ci?.length ?? 0;
  factors.formulaEvidence = Math.min(
    1,
    0.55 * Math.min(1, inci / 40) + (p.img ? 0.25 : 0) + (p.face?.complete === true ? 0.2 : 0),
  );
  const observed = ctx.observed?.[p.i];
  if (
    observed &&
    (ctx.observedCoverage ?? 0) >= OBSERVED_EVENT_GATE.products &&
    observed.score > 0
  ) {
    factors.observed = Math.min(1, observed.score);
  }
  return factors;
}

/** Бренд для группировки глубины: то же семейство, что ищет поиск по марке. */
function normalizeBrandFold(brand: string | undefined): string {
  return (brand ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9а-яё]+/g, '')
    .trim();
}

/**
 * Готовый проход по каталогу: считает глубину марок и проставляет `dem`/`demSrc`.
 * Чистая функция — вызывающий скрипт получает новый массив, ничего не мутируя.
 */
export function applyDemand(
  products: CompactProduct[],
  qualityFloor: number,
  observed?: Record<string, { score: number }>,
): CompactProduct[] {
  const ctx: DemandContext = {
    brandDepth: brandDepthMap(products, qualityFloor),
    observed,
    observedCoverage: observed ? Object.keys(observed).length : 0,
  };
  return products.map((p) => ({ ...p, ...computeDemand(demandFactorsFor(p, ctx)) }));
}

/** Бренд (нормализованное имя) → число карточек не ниже порога качества. */
function brandDepthMap(products: CompactProduct[], qualityFloor: number): Map<string, number> {
  const brandDepth = new Map<string, number>();
  for (const p of products) {
    if ((p.q ?? 0) < qualityFloor) continue;
    const key = normalizeBrandFold(p.b);
    if (!key) continue;
    brandDepth.set(key, (brandDepth.get(key) ?? 0) + 1);
  }
  return brandDepth;
}

/**
 * `dem` для карточек, которые пришли в каталог уже собранными (курастные 14 из
 * 1400+): пересчитывает балл ТОЛЬКО там, где его нет, по тем же факторам и по
 * глубине марок всего каталога.
 *
 * Почему это нужно именно в рантайме: курастные карточки мержатся в `loadProductDb`
 * уже собранным JSON, а сборщик `dem` проставляет только большому каталогу. Без
 * этого шага вручную проверенное средство показывало в выдаче «востребованность
 * 0/100» — то есть соврало про себя ровно в том пункте, ради которого шкалу и
 * делали честной.
 */
export function fillMissingDemand(
  products: CompactProduct[],
  qualityFloor = DEMAND_QUALITY_FLOOR,
): CompactProduct[] {
  if (!products.some((p) => p.dem == null)) return products;
  const ctx: DemandContext = { brandDepth: brandDepthMap(products, qualityFloor) };
  return products.map((p) =>
    p.dem != null ? p : { ...p, ...computeDemand(demandFactorsFor(p, ctx)) },
  );
}

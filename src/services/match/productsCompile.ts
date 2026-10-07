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

export type MatchCategoryId =
  | 'serum'
  | 'cream'
  | 'spf'
  | 'mask'
  | 'toner'
  | 'cleanser'
  | 'pads'
  | 'hair';

/** 0 = budget, 1 = mid, 2 = premium, 3 = luxury */
export type BudgetTier = 0 | 1 | 2 | 3;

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
  /\b(shadow|shadows|blush|concealer|foundation|lipstick|mascara|eyeliner|lip tint|lip gloss|highlighter|bronzer|setting spray|nail)\b|\bbb cream\b|\bcc cream\b|\bface powder\b|\bmineral powder\b|(?<![\p{L}])тени|(?<![\p{L}])помад|(?<![\p{L}])тональн|(?<![\p{L}])кушон|(?<![\p{L}])румян|(?<![\p{L}])пудра|(?<![\p{L}])карандаш для глаз/iu;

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
  if (FRAGRANCE_NEGATION_RE.test(text) || CARE_FORMAT_RE.test(text)) return false;
  return FRAGRANCE_RE.test(text);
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
  /hair ?dye|dye cream|koleston|colorsilk|color silk|tinta per capelli|tinta capelli|saç boyası|sac boyasi|coloration|haarfärb|haarfarb|farba do włosów|permanent colo[u]?r|color kit|окрашива/i;

export function isHairDyeProduct(p: {
  b?: string;
  n?: string;
  face?: { category?: string };
}): boolean {
  if (p.face) return false;
  return HAIR_DYE_RE.test(`${p.b ?? ''} ${p.n ?? ''}`);
}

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
  return isDecorativeCosmetic(p) || isFragranceProduct(p) || isHairDyeProduct(p);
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
  spf?: number; // parsed SPF value when present in name
  p?: 1; // contains >=1 knowledge-overlay ingredient with pregnancySafe=false
  cf?: string[]; // concern-fit tags: union of knowledge `bestFor` across INCI
  rt?: string[]; // retailer ids where the brand is sold (plan Step 6)
  q?: number; // quality score 0..100 (plan Step 7) — gate low-quality out
  pop?: number; // popularity proxy 0..100 (retail+tier+seed) (plan Step 7)
  /** Hair sub-type for `c:['hair']` products (see HairSubCategory). Derived offline. */
  hc?: HairSubCategory;
  /** Top-positioned actives (subset of `ci`) for result-card chips. Derived offline. */
  hero?: string[];
  /**
   * Полнота состава 0..1 = распознанные теги / все теги этикетки (resolvedRaw/total).
   * Заполняется билдером из сырых данных; `ci` — это ТОЛЬКО совпавшее подмножество,
   * поэтому `cmp < 1` (или отсутствует) означает, что часть строки этикетки не
   * распознана и позиции в `ci` не гарантируют полную формулу. Отсутствует, когда
   * полнота неизвестна (напр. собранный каталог без сырых данных).
   */
  cmp?: number;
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
  for (const tag of tags) {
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
const HAIR_RE =
  /\b(shampoo|conditioner|hair mask|hairmask|scalp|hair serum|hair oil)\b|hair|saç|şampuan|sampuan|cabello|capelli|haar\b/i;

/** Face pads (peeling/toner pads) — own category (plan Step 7). */
const PADS_RE = /\b(pads?|peeling pad|toner pads?|cotton pads?)\b|пэд|пэды/i;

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
    re: /\b(spf\s*:?\s*\d+|lsf\s*:?\s*\d+|sunscreen|sunblock|sun\s?(cream|milk|spray|lotion|gel|essence|serum)|solaire|sun protection|sun protect|uv protect)\b|güneş|protector solar|sonnen(creme|milch|schutz)/i,
  },
  {
    cat: 'mask',
    // `maske` as substring catches compounds (Gesichtsmaske) and Turkish
    // inflections (maskesi); maseczka is Polish for face mask.
    re: /\b(mask|masque|peel[- ]off|peeling|clay mask|sheet mask|sleeping pack|overnight mask|mascarilla|maschera|maseczka)\b|maske/i,
  },
  {
    cat: 'serum',
    re: /serum|sérum|ampoule|ampule|\bampul|concentrate|booster|elixir|essence|facial oil|face oil|\bsiero\b/i,
  },
  {
    cat: 'toner',
    re: /\b(toner|tonic|tonique|face mist|facial mist|facial lotion|face lotion|tonico|gesichtswasser)\b|\btonik\b/i,
  },
  {
    cat: 'cleanser',
    // `reinigung` as substring catches German compounds (Reinigungsgel)
    re: /\b(cleanser|cleansing|face wash|facial wash|micellar|micellaire|nettoyant|foaming|limpiador|limpiadora|detergente)\b|reinigung|temizleyici|temizleme|yüz yıkama/i,
  },
  {
    cat: 'cream',
    // cream(?!soap): "Cream Soap" bars are cleansers, not moisturisers.
    // `creme` as substring catches German compounds (Tagescreme, Nachtcreme,
    // Gesichtscreme, Augencreme) which have no word boundary before "creme".
    re: /\b(cream(?!\s+soap)|crème|crema|moisturizer|moisturiser|emulsion|gel[- ]cream|balm\b(?![^)]*lip)|day care|night care|eye (cream|contour|gel|care))\b|creme|\bkremi\b|\bkrem\b|nemlendirici/i,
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
export function resolveCategoryCollisions(
  cats: MatchCategoryId[],
  productName: string,
): MatchCategoryId[] {
  if (cats.length < 2) return cats;
  // Основание снять категорию есть только рядом со смываемым шагом, тоником или
  // маской: cream+serum остаются как есть — это два равноправных leave-on слоя.
  const combo = COMBO_RE.test(productName);
  let out = cats;
  const stepWins = (step: MatchCategoryId, losers: MatchCategoryId[]) => {
    if (combo || !out.includes(step)) return;
    out = out.filter((c) => !losers.includes(c) || c === step);
  };
  // Смываемое средство задаёт шаг против любого leave-on слова в названии.
  stepWins('cleanser', LEAVE_ON_CATS);
  // Тоник и маска — шаг; «увлажняющий/кремовый» в их названии — характеристика.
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
  return resolved.length === p.c.length ? p : { ...p, c: resolved };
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
    /hair ?mask|masque|\bmask\b|маска|deep condition|intense treatment|repair pack|maschera|mascarilla|maska\b|maskesi|haarkur|bakım kürü|bakim kuru|kürü/i,
  ],
  [
    'leave_in',
    /leave[- ]?in|несмываем|несмываемый|detangl|\bspray\b|термозащит|heat protect|heat defense|liquid crystal|styling cream|daily hair (mist|water)/i,
  ],
  [
    'conditioner',
    /conditioner|conditioning|co-?wash|бальзам|кондиционер|rinse[- ]out|\bcreme rinse|odżywka|odzywka|acondicionador|balsamo|après[- ]shampooing|apres[- ]shampooing|spülung|spulung|saç kremi|sac kremi/i,
  ],
  [
    'hair_oil',
    /hair oil|масл|\boil\b|argan|replenishing oil|nourishing oil|shimmering|aceite|olejek|haaröl|haarol|huile|\bolio\b|saç yağı|sac yagi/i,
  ],
  [
    'hair_serum',
    /serum|сыворотк|ampoule|ампул|elixir|эликсир|concentrate|booster|peptide (?:drop|treatment)|sérum|serumu|siero/i,
  ],
  [
    'styling',
    /styling|hairspray|hair spray|lacque|\bgel\b|mousse|\bwax\b|paste|pomade|texture (?:spray|paste|cream)|\bclay\b|(?<![\p{L}])(фиксац|укладк|гел[ьё]|желе|мусс|пенка|пенки|лака?|воск|паст[аы])/iu,
  ],
  [
    'scalp',
    /scalp|кожи головы|头皮|peeling|\bscrub\b|\blotion\b|tonic|сыворотка для кожи головы|anti[- ]?dandruff.*(scalp|treatment)/i,
  ],
];

export function classifyHairSubtype(brand: string, name: string): HairSubCategory | undefined {
  const text = `${brand} ${name}`;
  for (const [subtype, re] of HAIR_SUBTYPE_RULES) {
    if (re.test(text)) return subtype;
  }
  return undefined;
}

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
  'citrus aurantium bergamia fruit oil',
  'citrus paradisi peel oil',
  'eucalyptus globulus leaf oil',
  'melaleuca alternifolia leaf oil',
  'mentha piperita oil',
  'rosmarinus officinalis leaf oil',
  'pelargonium graveolens oil',
  'cananga odorata flower oil',
  'ocimum basilicum oil',
  'menthol',
  'camphor',
]);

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
  const hasSilicone =
    hasAny(SILICONE_TERMS) ||
    canonicalInci.some((n) => SILICONE_SUFFIX_RE.test(n.split(' ').pop() ?? ''));

  if (!hasAny(FRAGRANCE_TERMS)) traits.push('no-fragrance');
  if (!hasAny(ALCOHOL_TERMS)) traits.push('no-alcohol');
  if (!hasAny(SLS_TERMS)) traits.push('no-sls');
  if (!hasSilicone) traits.push('no-silicones');
  if (!hasAny(ESSENTIAL_OIL_TERMS)) traits.push('no-essential-oils');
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

/**
 * Map a brand string (possibly multi-brand "Nivea, Nivea Sun") to a curated
 * budget tier. Unknown brands default to 1 (mid) — the honest middle.
 */
export function tierForBrand(brand: string, tiers: Record<string, BudgetTier>): BudgetTier {
  const variants = brand
    .toLowerCase()
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const v of variants) {
    for (const [key, tier] of Object.entries(tiers)) {
      if (v === key || v.includes(key)) return tier;
    }
  }
  return 1;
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

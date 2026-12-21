/**
 * ingredientClass.ts — общая классификация курируемых записей overlay (Wave D0).
 *
 * Зачем: пункт D закрывается «по классам» — разные классы ингредиентов требуют
 * разного набора полей. Активу нужны рабочие концентрации/механизм/bestFor;
 * вспомогательному компоненту (эмульгатор/загуститель) они бессмысленны;
 * фрагранс-аллерген намеренно без pregnancySafe. Классификатор — единый источник
 * правды для census (scripts/data-completeness.ts) и валидатора
 * (scripts/validate-knowledge.ts --strict-provenance), чтобы цель «100%» означала
 * «100% записей, для которых поле применимо».
 *
 * Детерминированно и консервативно: при неопределённости класс = 'excipient'
 * (минимальные требования — только provenance), чтобы валидатор никогда не
 * требовал лишнего. Сильный сигнал (category из COSING, workingConcentrations,
 * известные active-паттерны) поднимает запись до 'active'.
 */

import type { IngredientDBEntry } from '../../src/data/ingredientsDatabase';

export type IngredientClass =
  | 'active' // performance-relevant: needs workingConcentrations + mechanism + bestFor
  | 'excipient' // functional (emulsifier/surfactant/thickener/preservative/solvent/humectant/wax/silicone/buffer/chelator)
  | 'fragrance_allergen' // EU Annex III allergen / fragrance EO: provenance only; pregnancySafe intentionally omitted
  | 'botanical' // plant extract/oil/butter (non-performance): provenance + comedogenic if face-relevant
  | 'colorant' // CI ##### pigments/dyes: provenance only
  | 'mineral_inert' // salts/oxides/clays/paraffin/polyethylene/talc/mica: provenance + comedogenic if face
  | 'propellant' // butane/propane/isobutane/... : provenance only
  | 'uv_filter' // regulated UV filters: provenance only unless separate evidence provides skin-fit data
  | 'hair_functional'; // hair dye/waving substances: provenance only, not a facial-skin active

/** Минимальный формат overlay-записи, нужный классификатору (без полного типа). */
export interface OverlayRecordLike {
  workingConcentrations?: { min?: number | null; max?: number | null; typical?: string };
  [k: string]: unknown;
}

export interface ClassifyInput {
  /** Ключ overlay (lowercase INCI). */
  key: string;
  /** Запись overlay (для сигнала workingConcentrations). */
  overlay?: OverlayRecordLike | null;
  /** Декодированная запись COSING+overlay (для category/functions/allergenFlag). Опционально — классификатор работает и без неё (name-only). */
  decoded?: IngredientDBEntry | null;
}

/** Официальный список фрагранс-аллергенов EU (Annex III, 26 классических + расширения). */
export const EU_FRAGRANCE_ALLERGENS = new Set([
  'amyl cinnamal', 'amylcinnamyl alcohol', 'anise alcohol', 'benzyl alcohol', 'benzyl benzoate',
  'benzyl cinnamate', 'benzyl salicylate', 'cinnamyl alcohol', 'cinnamal', 'citral', 'citronellol',
  'coumarin', 'eugenol', 'farnesol', 'geraniol', 'hexyl cinnamal', 'hydroxycitronellal',
  'isoeugenol', 'limonene', 'linalool', 'methyl 2-octynoate', 'alpha-isomethyl ionone',
  'evernia prunastri', 'evernia furfuracea', 'butylphenyl methylpropional', 'terpineol',
  'linalyl acetate', 'pinene', 'beta-caryophyllene', 'terpinolene', 'alpha-terpinene',
  'carvone', 'menthol', 'menthone', 'vanillin', 'benzaldehyde', 'camphor',
]);

const PROPELLANTS = new Set([
  'butane', 'propane', 'isobutane', 'isopentane', 'pentane', 'dimethyl ether', 'nitrogen',
]);

/** Паттерны «настоящих» активов (сильный сигнал по имени; срабатывает ДО структурного вето). */
const ACTIVE_NAME_PATTERNS: RegExp[] = [
  /\bretin(ol|al|aldehyde|yl|oic)\b/i, /niacinamide/, /ascorbic acid/, /\bvitamin c\b/i,
  /ascorbyl/, /azelaic acid/, /benzoyl peroxide/, /salicylic acid/, /glycolic acid/, /lactic acid/,
  /mandelic acid/, /tranexamic acid/, /hyaluron/i, /peptide/i,
  /caffeine/, /arbutin/, /adenosine/, /adenoine/, /madecassoside/, /asiaticoside/, /asiatic acid/, /pdrn\b/i,
  /growth factor/i, /ceramide/i, /kojic acid/, /ferulic acid/, /resveratrol/i,
  /alpha arbutin/, /zinc pca/, /panthenol/, /trehalose/, /ectoin/, /bakuchiol/,
  /acetyl glucosamine/, /glucosamine/, /gluconolactone/, /lactobionic acid/,
  /\btocopherol\b|tocopheryl/, /bisabolol/, /allantoin/, /ubiquinone/, /glutathione/,
  /epigallocatechin|\begcg\b/, /galactomyces/, /bifida ferment/, /centella|asiatica/,
  /ergothioneine/, /\bmadecassic acid\b/, /glycyrrhetinic acid/, /\bquercetin\b/,
  /beta-glucan|betaglucan/, /polyglutamic/, /colloidal oatmeal|avena sativa/,
  /green tea|camellia sinensis/, /licorice|glycyrrhiza/, /willow bark/, /\bsnail\b/i,
];

/** Performance-функции (маркёры «настоящего» актива) — для слабого active-правила. */
const PERF_FUNCTION_MARKERS = [
  'anti_aging', 'brightening', 'anti_acne', 'exfoliation', 'cell_renewal', 'firming',
  'wrinkle', 'collagen', 'pigment', 'depigment', 'sebum', 'anti_inflammatory', 'antioxidant',
];

const BOTANICAL_PATTERNS: RegExp[] = [
  /\bextract\b/i, /\b(?:seed|fruit|flower|leaf|root|bark|kernel|peel)\s+oil\b/i,
  /\bbutter\b/i, /\b(?:flower|leaf|root|stem|fruit)\b/i, /\boil\b/i, /\bferment\b/i,
  /\bwater\b(?!$)/i,
];

const MINERAL_PATTERNS: RegExp[] = [
  /\boxide\b/i, /chloride\b/i, /sulfate\b/i, /phosphate\b/i, /carbonate\b/i, /\bsilica\b/i,
  /kaolin|bentonite|hectorite|\bclay\b/i, /paraffin/i, /polyethylene\b/i, /\btalc\b/i,
  /\bmica\b/i, /\bsalt\b/i, /nitrate\b/i,
];

const EXCIPIENT_PATTERNS: RegExp[] = [
  /^peg-|peg-\d/i, /-eth-\d/i, /^ppg-/, /-eth\b/i, /glycol$/i, /\bglycol\b/i, /starch\b/i,
  /\bgum\b/i, /wax\b|cera\b/i, /dimethicone|silicone|siloxane|silsesquioxane/i,
  /-ate$|ester/i, /glucoside|betaine|sulfonate|sarcosinate|taurate|isethionate/i,
  /\bedta\b|gluconate\b|phytate/i, /polyquaternium|polyacrylamide|acrylates?\b/i,
  /carbomer|xanthan|cellulose/i, /\bstearate\b|palmitate\b|oleate\b|laurate\b/i,
];

/**
 * СТРУКТУРНЫЕ вспомогательные/минеральные компоненты. Вето на «слабый актив»:
 * COSING `category` широк и ненадёжен (alumina/amodimethicone могут прийти как
 * 'active'), поэтому структурный компонент НЕ повышается до active, если у него
 * нет СИЛЬНОГО сигнала (workingConcentrations / известный active-паттерн / peptide).
 * Намеренно СПЕЦИФИЧНО (не.generic «-ate»), чтобы не задеть ascorbyl/retinyl palmitate.
 */
const STRUCTURAL_EXCIPIENT_PATTERNS: RegExp[] = [
  /dimethicone|methicone|siloxane|silsesquioxane|\bsilicone\b|siloxy/i,
  /acrylate|crosspolymer|copolymer|polyacrylamide|carbomer|xanthan|cellulose/i,
  /bentonite|kaolin|hectorite|\bclay\b|\balumina\b|\btalc\b|\bmica\b/i,
  /laureth|lauryl|\bsulfate\b|\bsulfonate\b|glucoside|betaine|isethionate|sarcosinate/i,
  /\balcohol denat|denatured alcohol/i,
  /(?:cetyl|stearyl|cetearyl|arachidyl|behenyl|lauryl|myristyl|c12-1[0-9])\s+alcohol/i,
  /\b(?:stearic|palmitic|behenic|arachidic|myristic|capric|caprylic|lauric|oleic|linoleic|palmitoleic)\s+acid\b/i,
  /\bbenzoic acid\b|\bsorbic acid\b|dehydroacetic acid/i,
  /^peg-|peg-\d|^ppg-|-eth-\d/i, /\bstarch\b/i,
  /\bc\d+-\d+\s+alkyl\b/i, /\bc\d+-\d+\s+alcohols?\b/i,
  // воски, гликоли-растворители, камеди-загустители, эфиры-эмульгаторы, сорбитаны, минеральное масло
  /\bcera\b|\bwax\b|candelilla|carnauba/i,
  /glycol$/i, /ethoxydiglycol/i,
  /\bgum\b/i,
  /(?:stearate|palmitate|isostearate|sesquistearate|oleate|behenate|distearate|malate|linoleate)\b/i,
  /sorbitan/i, /polyglyceryl-\d/i, /\bmineral oil\b|paraffinum/i,
  /methiconol/i, /(?:caprylate|caprate|olivate|triglyceride|glycerides)\b/i, /\bether\b/i,
  /cocamidopropyl|cocoyl|sultaine|carrageenan/i,
];

/**
 * Ботанические липиды (растительные масла/баттеры): эмоленты, а не performance-активы.
 * Их «working concentration» — типичный % использования, не порог эффективности,
 * поэтому механизм/bestFor им не обязательны (достаточно provenance + comedogenic).
 * Вето срабатывает ПОСЛЕ сильного active-паттерна и структурного вето (минеральное
 * масло уходит в mineral/excipient), поэтому centella/madecassoside и т.п. остаются активом.
 */
const BOTANICAL_LIPID_PATTERNS: RegExp[] = [
  /\boil\b/i,
  /\bbutter\b/i,
];

/**
 * Роды микроорганизмов, которые в составах стоят «голым» именем (Monascus,
 * Saccharomyces, Candida bombicola...). Это биологические компоненты: у такого
 * имени нет ни рабочей дозы, ни механизма, поэтому валидатор не должен требовать
 * активных полей. Двухсловные виды («candida bombicola») входят сюда же; производные
 * с уточнением («bifida ferment», «galactomyces ferment filtrate») — уже НЕТ, они
 * остаются активами по сильному паттерну/семейному досье.
 */
const MICROBIAL_GENERA = new Set([
  'bacillus', 'lactobacillus', 'saccharomyces', 'monascus', 'aspergillus', 'candida',
  'bifida', 'bifidobacterium', 'galactomyces', 'kluyveromyces', 'pichia', 'leuconostoc',
  'acetobacter', 'pediococcus', 'lactococcus', 'micrococcus', 'streptococcus',
]);

function isBareMicrobialName(key: string): boolean {
  const words = key.trim().split(/\s+/);
  return words.length <= 2 && MICROBIAL_GENERA.has(words[0]);
}

function hasWorkingConcentrations(overlay?: OverlayRecordLike | null): boolean {
  const wc = overlay?.workingConcentrations;
  return !!wc && (wc.min != null || wc.max != null || !!wc.typical);
}

/**
 * Классифицировать запись overlay. Порядок правил важен: сначала однозначные
 * (аллерген/краситель/пропеллент), затем актив (сильный сигнал), затем
 * ботаника/минерал, по умолчанию excipient.
 */
export function classifyIngredient(input: ClassifyInput): IngredientClass {
  const key = input.key.toLowerCase().trim();
  const decoded = input.decoded ?? null;
  const category = decoded?.category;

  // 1. Красители (CI #####) — однозначно.
  if (/^ci\s*\d+/.test(key)) return 'colorant';

  // 2. Пропелленты — инертные газы.
  if (PROPELLANTS.has(key)) return 'propellant';

  // 3. Фрагранс-аллергены / отдушки.
  if (
    EU_FRAGRANCE_ALLERGENS.has(key) ||
    decoded?.allergenFlag === true ||
    key === 'parfum' || key === 'fragrance' || key === 'aroma' ||
    category === 'fragrance'
  ) {
    return 'fragrance_allergen';
  }

  if (category === 'uv_filter') return 'uv_filter';
  if (decoded?.functions.some((fn) => fn === 'hair_dyeing' || fn === 'hair_waving')) return 'hair_functional';

  // 3.5. Водные дистилляты листа/цветка (гидрозоли) — ботаника, а не актив.
  //      Порядок важен: сильный active-паттерн «camellia sinensis» иначе
  //      поднимал бы гидрозоль в активы и требовал от водной фазы рабочих доз
  //      экстракта, которых у неё нет (CIR: заявленные уровни — компонент
  //      водной фазы, функции CosIng — masking/perfuming/tonic).
  if (/\b(?:leaf|flower|fruit|branch)\s+water\b/i.test(key) || /\bhydrosol\b/i.test(key)) {
    return 'botanical';
  }

  // 3.9. Масло из семян/косточек — эмолент, а не актив, даже если род растения
  //      известен активным листом: «camellia sinensis» иначе поднимал бы масло
  //      семян чая в активы и требовал доз экстракта листа. Само масло при этом
  //      остаётся botanical и проходит все обязательные поля.
  if (/\b(?:seed|kernel|nut)\s+oil\b/i.test(key)) {
    return 'botanical';
  }

  // 4. СИЛЬНЫЙ актив по ИМЕНИ (ДО структурного вето): известный active-паттерн или
  //    peptide-категория. Это защищает активные эфиры (ascorbyl palmitate, tocopheryl
  //    linoleate, retinyl palmitate) от вето по «palmitate/stearate».
  if (ACTIVE_NAME_PATTERNS.some((re) => re.test(key)) || category === 'peptide') return 'active';

  // 4.5. «Голое» имя микроорганизма (Monascus, Saccharomyces, Candida bombicola) —
  //      биологический компонент, а не performance-актив. Идёт ПОСЛЕ сильного
  //      паттерна, чтобы производные вроде «bifida ferment» остались активами.
  //      Класс botanical здесь = «натуральный/биологический без порога дозы».
  if (isBareMicrobialName(key)) return 'botanical';

  // 5. СТРУКТУРНОЕ ВЕТО: силиконы/загустители/воски/глины/ПАВ/гликоли/камеди/
  //    эфиры-эмульгаторы/жирные спирты — это excipient/mineral ДАЖЕ если исходный overlay
  //    проставил им workingConcentrations (типичный % использования ≠ рабочий порог).
  if (STRUCTURAL_EXCIPIENT_PATTERNS.some((re) => re.test(key))) {
    return MINERAL_PATTERNS.some((re) => re.test(key)) &&
      !EXCIPIENT_PATTERNS.some((re) => re.test(key))
      ? 'mineral_inert'
      : 'excipient';
  }

  // 6. Ботанические липиды (масла/баттеры) — эмоленты, не performance-активы.
  if (BOTANICAL_LIPID_PATTERNS.some((re) => re.test(key))) return 'botanical';

  // 7. Минералы/инертные (не excipient).
  if (MINERAL_PATTERNS.some((re) => re.test(key)) && !EXCIPIENT_PATTERNS.some((re) => re.test(key))) {
    return 'mineral_inert';
  }

  // 8. Слабый актив: COSING-категория active/antioxidant/peptide ИЛИ реальная performance-функция.
  //    Намеренно НЕ используем minEffectivePct/WC как сигнал: исходный overlay проставил
  //    типичный % использования и эмолентам/эмульгаторам (иначе они ложно становятся активом).
  const perfFunctions = (decoded?.functions ?? []).map((f) => f.toLowerCase());
  if (
    category === 'active' || category === 'antioxidant' ||
    perfFunctions.some((f) => PERF_FUNCTION_MARKERS.some((p) => f.includes(p)))
  ) {
    return 'active';
  }

  // 9. Ботаника (экстракты/ферменты) без performance-сигнала.
  if (category === 'botanical' || BOTANICAL_PATTERNS.some((re) => re.test(key))) {
    return 'botanical';
  }

  // 10. По умолчанию — вспомогательный компонент.
  return 'excipient';
}

/**
 * Какие поля ОБЯЗАТЕЛЬНЫ для класса. `provenance` (source+evidenceGrade+lastReviewed)
 * обязателен для ВСЕХ классов (ядро D7). Остальное — по применимости.
 * 'face_relevant' — отдельный предикат (нужен ли comedogenic), см. isFaceRelevant.
 */
export const REQUIRED_FIELDS_BY_CLASS: Record<IngredientClass, string[]> = {
  active: ['descriptionRu', 'descriptionEn', 'workingConcentrations', 'bestFor', 'comedogenic'],
  excipient: ['descriptionRu', 'descriptionEn', 'comedogenic'],
  fragrance_allergen: ['descriptionRu', 'descriptionEn'],
  botanical: ['descriptionRu', 'descriptionEn', 'comedogenic'],
  colorant: ['descriptionRu', 'descriptionEn'],
  mineral_inert: ['descriptionRu', 'descriptionEn', 'comedogenic'],
  propellant: ['descriptionRu', 'descriptionEn'],
  uv_filter: ['descriptionRu', 'descriptionEn'],
  hair_functional: ['descriptionRu', 'descriptionEn'],
};

/**
 * Нужен ли для записи comedogenic (face-leave-on релевантность). Пропелленты и
 * чистые красители — нет; остальное, что может попасть в несмываемый уход за лицом, — да.
 */
export function isFaceRelevant(cls: IngredientClass): boolean {
  return cls === 'active' || cls === 'excipient' || cls === 'botanical' || cls === 'mineral_inert';
}

/** Нужны ли актив-поля (концентрации/механизм/bestFor). */
export function requiresActiveFields(cls: IngredientClass): boolean {
  return cls === 'active';
}

/**
 * Controlled vocabulary для bestFor/avoidIf — против free-text дрейфа.
 * Собрано из существующих тегов overlay + канонизация дублей (TAG_ALIASES).
 */
export const BEST_FOR_VOCAB = new Set([
  // типы кожи
  'normal', 'dry', 'very dry', 'oily', 'combination', 'sensitive', 'all skin types', 'dehydrated',
  // акне/поры
  'acne-prone', 'blackheads', 'pores',
  // старение
  'aging', 'wrinkles', 'expression lines', 'firming', 'glycation',
  // пигмент/сияние
  'hyperpigmentation', 'dark spots', 'melasma', 'dark circles', 'dull',
  // чувствительность/барьер
  'redness', 'rosacea', 'eczema', 'irritated', 'damaged barrier', 'damaged',
  // текстура
  'texture', 'rough skin', 'scars', 'acne scars', 'keratosis',
  // прочее
  'photodamage', 'sunburn', 'puffiness', 'tired', 'eye area', 'post-procedure', 'winter',
  'pregnancy', 'slugging', 'retinol-intolerant', 'body',
]);

export const AVOID_IF_VOCAB = new Set([
  'pregnancy', 'breastfeeding', 'acne-prone', 'sensitive', 'very sensitive', 'dry', 'dehydrated',
  'eczema', 'rosacea', 'oily', 'face', 'open wounds', 'fragrance allergy', 'bee allergy',
  'shellfish allergy', 'aspirin allergy', 'ragweed allergy', 'cocamidopropyl betaine allergy',
  'allergic to terpenes', 'gluten sensitivity', 'lanolin allergy', 'sun exposure',
]);

/** Legacy-теги → канонические (для мягкой миграции в D5; валидатор предупреждает о неканонических). */
export const TAG_ALIASES: Record<string, string> = {
  'acne': 'acne-prone',
  'dull skin': 'dull',
  'irritation': 'irritated',
  'pigmentation': 'hyperpigmentation',
  'very dry body skin': 'very dry',
  'very dry skin': 'very dry',
};

/** Проверка: тег валиден (в словаре ИЛИ имеет алиас). Возвращает каноническую форму или null. */
export function canonicalTag(tag: string, vocab: Set<string>): string | null {
  const t = tag.trim().toLowerCase();
  if (vocab.has(t)) return t;
  const aliased = TAG_ALIASES[t];
  if (aliased && vocab.has(aliased)) return aliased;
  // Специфичные описания аллергий/условий допускаются как есть (не дрейф, а уточнение).
  if (/(allergy|sensitivity)/i.test(t)) return t;
  return null;
}

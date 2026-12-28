/**
 * cosingDecode.ts
 *
 * Pure transform of the compact COSING 2026 payload into enriched
 * IngredientDBEntry[] plus the lookup indexes. Shared by the Web Worker
 * (cosingWorker.ts, the fast path) and the main-thread fallback in
 * cosingLoader.ts, so both produce identical results.
 *
 * Kept free of DOM / resolver imports so it can run inside a Worker.
 */

import {
  IngredientDBEntry,
  IngredientCategory,
  SkinTypeFit,
  EvidenceTier,
} from '../data/ingredientsDatabase';
import {
  normalizeIngredientFunctions,
  normalizeIngredientName,
  semicolonSynonyms,
} from '../data/ingestRegistry';
import { findUvFilter, isUvFilterIdentity } from '../data/uvRegistry';
import { KNOWLEDGE_OVERLAY_ALIASES } from '../data/knowledgeOverlayAliases';
import { isRetinoidName } from './retinoids';
import {
  hasProhibitedCasNumber,
  isCasCollisionExcludedName,
  isProhibitedExactName,
} from '../data/prohibitedSubstances';
import { classifyIngredientRegulatoryTier } from '../data/regulatoryClassification';
import { getFamilyKnowledgeOverlayEntry } from './ingredientFamilyDossiers';
import {
  getIngredientFamilyCategory as getSignalFamilyCategory,
  getIngredientFamilyFunctions as getSignalFamilyFunctions,
  getIngredientFamilySkinFit as getSignalFamilySkinFit,
  getKnowledgeOverlayFamilyKey as getSignalKnowledgeOverlayFamilyKey,
} from './ingredientSignalFamilies';
import { applyHairEnrichment } from '../data/hairEnrichmentOverlay';
import { findSafetyFlags } from '../data/safetyFlagRegistry';

// ENG-08: DEFAULT_SKIN_FIT удалён. Нулевой объект {oily:0,dry:0,...} для
// каждой из 36k записей confidence-слой считал «данными о совместимости»
// и задирал уверенность до 95–100%. Нет данных — undefined, а не нули.

/**
 * COSING function overrides for known misclassifications.
 * The official COSING 2026 registry assigns incorrect/missing functions
 * to some popular botanical ingredients. These overrides correct them
 * at load time so analysis results are accurate.
 */
const FUNCTION_OVERRIDES: Record<string, string[]> = {
  /**
   * Гидрозоли: функции берутся дословно из CosIng (masking, perfuming, tonic),
   * ничего «полезного» сверху не дописывается — экстрактом чая они не являются.
   */
  'camellia sinensis leaf water': ['tonic', 'masking', 'perfuming'],
  'centella asiatica leaf water': ['tonic', 'masking', 'perfuming'],
  /**
   * Бетаин-салицилат: CosIng относит его к antimicrobial/keratolytic (маппинг давал
   * «консервант»), но в формуле это мягкий BHA-эксфолиант, а не средство консервации.
   * Оставляем только реальную роль — отшелушивание; антимикробный эффект описан
   * в тексте карточки.
   */
  'betaine salicylate': ['exfoliation'],
  /**
   * Глюконолактон — PHA. COSING отдаёт ему только chelating/emollient, из-за
   * чего PHA-тонер (Skin1004 Centella Toning Toner) не показывал отшелушивание
   * ни в осях, ни в обещаниях, хотя PHA — центральное действие формулы.
   * Состав функций — из карточки ингредиента и CIR (Glycolactones, 2022).
   */
  gluconolactone: ['exfoliation', 'hydration', 'antioxidant', 'chelating'],
  /** Лактобионовая кислота — PHA-кислота: мягкое отшелушивание + увлажнение + антиоксидант. */
  'lactobionic acid': ['exfoliation', 'hydration', 'antioxidant', 'buffering'],
  /** Папаин — протеолитический фермент (энзимный эксфолиант). */
  papain: ['exfoliation', 'conditioning'],
  /** 3-O-этиласкорбиновая кислота — стабильная производная витамина C. */
  '3-o-ethyl ascorbic acid': ['brightening', 'antioxidant'],
  /** Транексамовая кислота — антимеланогенный осветляющий актив. */
  'tranexamic acid': ['brightening', 'soothing'],
  /**
   * Сера — классический противовоспалительный/анти-акне агент (Vichy Normaderm
   * S.O.S.). COSING хранит её как `other`, и без явной функции точечное
   * средство не показывало ось «Против акне» вовсе.
   */
  sulfur: ['anti_acne', 'exfoliation'],
  /**
   * Натрия лактат — соль молочной кислоты, а не AHA: в формуле работает как
   * буфер/увлажнитель. COSING отдавал ему exfoliation, и карточка «заявлено
   * отшелушивание» подтверждала кислотный тонер долей лактата, у которого
   * кислоты в свободной форме нет (проклик 24.10.2026, COSRX AHA/BHA).
   * Отшелушивание остаётся за свободными кислотами и PHA.
   */
  'sodium lactate': ['buffering', 'hydration'],
  /**
   * Натрия цитрат — буфер/хелатор. COSING давал ему функцию fragrance и
   * категорию fragrance, из-за чего он попадал в «нюансы чувствительной
   * кожи» и в pregnancy-unknown как ароматизатор (проклик 24.10.2026).
   */
  'sodium citrate': ['buffering', 'chelating'],
  /** LHA (каприлоил салициловая кислота) — липофильный BHA-эксфолиант. */
  'capryloyl salicylic acid': ['exfoliation', 'anti_acne'],
  /**
   * Мицеллярные ПАВ/солюбилизаторы: COSING держит их в emulsifier/solvent, и
   * мицеллярная вода (Bioderma Sensibio H2O, Garnier Micellar) не показывала
   * ось «Очищение» — продукт выглядел как увлажняющий лосьон.
   */
  'peg-6 caprylic/capric glycerides': ['cleansing'],
  'poloxamer 184': ['cleansing'],
  'peg-40 hydrogenated castor oil': ['cleansing'],
  /**
   * Полимеры стайлинга: без функций hold/film_forming мусс и спрей
   * (Living Proof, Bumble) не показывали «Фиксацию»/«Защитную плёнку».
   */
  'vp/va copolymer': ['hold', 'film_forming'],
  pvp: ['hold', 'film_forming'],
  'polyquaternium-11': ['hold', 'film_forming'],
  'polyquaternium-69': ['hold', 'film_forming'],
  'polyurethane-14': ['hold', 'film_forming'],
  'vp/methacrylamide/vinyl imidazole copolymer': ['hold', 'film_forming'],
  'octylacrylamide/acrylates/butylaminoethyl methacrylate copolymer': ['hold', 'film_forming'],
  'melaleuca alternifolia leaf extract': ['anti_acne', 'antimicrobial', 'soothing', 'antioxidant'],
  'melaleuca alternifolia leaf oil': ['anti_acne', 'antimicrobial', 'soothing', 'antioxidant'],
  'melaleuca alternifolia extract': ['anti_acne', 'antimicrobial', 'soothing', 'antioxidant'],
  'melaleuca alternifolia flower/leaf/stem extract': [
    'anti_acne',
    'antimicrobial',
    'soothing',
    'antioxidant',
  ],
  // Green tea extract is an antioxidant — NOT a UV filter
  'camellia sinensis leaf extract': ['antioxidant', 'soothing', 'astringent', 'barrier_repair'],
  // COSING raw export incorrectly marks cholesterol as a UV filter.
  cholesterol: ['barrier_repair', 'emollient', 'emulsifying'],
  /**
   * Жирные спирты и триглицерид: COSING приписывает им surfactant-роли
   * (foaming/cleansing/opacifying/fragrance), и карточка крема утверждала,
   * что цетиловый спирт «пенится и очищает», а эмолент — «ароматизатор»
   * (бета-аудит 11.12.2026). В формуле это эмоленты/со-эмульгаторы/загустители.
   */
  'cetearyl alcohol': ['emollient', 'emulsifying', 'viscosity_controlling'],
  'cetyl alcohol': ['emollient', 'emulsifying', 'viscosity_controlling'],
  'caprylic/capric triglyceride': ['emollient', 'solvent', 'barrier_repair'],
  // Popular extracts and ferments misclassified in raw COSING
  'centella asiatica extract': ['soothing', 'barrier_repair', 'antioxidant'],
  'asiatic acid': ['soothing', 'barrier_repair', 'antioxidant'],
  'madecassic acid': ['soothing', 'barrier_repair', 'antioxidant'],
  asiaticoside: ['soothing', 'barrier_repair', 'antioxidant'],
  madecassoside: ['soothing', 'barrier_repair', 'antioxidant'],
  'rosmarinus officinalis leaf extract': ['antioxidant', 'soothing', 'antimicrobial'],
  'aloe barbadensis leaf juice': ['soothing', 'hydration', 'barrier_repair'],
  'snail secretion filtrate': ['soothing', 'hydration', 'barrier_repair'],
  'bifida ferment lysate': ['barrier_repair', 'soothing', 'anti_aging'],
  'galactomyces ferment filtrate': ['hydration', 'brightening', 'sebum_control'],
  'palmitoyl grapevine shoot extract': ['antioxidant', 'brightening', 'soothing'],
  'microcrystalline cellulose': ['absorbent', 'viscosity_controlling'],
  // Peptides and anti-aging actives
  'tripeptide-1': ['anti_aging'],
  'palmitoyl tripeptide-1': ['anti_aging'],
  'nonapeptide-1': ['anti_aging'],
  'hexapeptide-9': ['anti_aging'],
  'dipeptide-2': ['anti_aging'],
  'copper tripeptide-1': ['anti_aging', 'barrier_repair'],
  'acetyl tetrapeptide-5': ['anti_aging'],
  'acetyl hexapeptide-8': ['anti_aging'],
  'palmitoyl pentapeptide-4': ['anti_aging'],
  adenosine: ['anti_aging'],
  'hydrolyzed sponge': ['anti_aging', 'exfoliation', 'cell_renewal'],
  'hydrolyzed elastin': ['anti_aging', 'hydration'],
  tocopherol: ['antioxidant'],
  // Squalane: COSING only lists 'emollient'+'conditioning', missing key skin functions
  squalane: ['moisturizing', 'barrier_repair', 'emollient'],
};

/**
 * COSING category overrides for entries where the official category is wrong.
 */
const CATEGORY_OVERRIDES: Record<string, IngredientCategory> = {
  'melaleuca alternifolia leaf extract': 'botanical',
  'melaleuca alternifolia extract': 'botanical',
  'melaleuca alternifolia flower/leaf/stem extract': 'botanical',
  'camellia sinensis leaf extract': 'botanical',
  cholesterol: 'emollient',
  'sodium citrate': 'additive',
  'lactobacillus/camellia sinensis catechins/gelidium crinale/laminaria japonica/monostroma nitidum/resveratrol ferment fitrate':
    'active',
  'pseudozyma epicola/camellia sinensis seed oil/glucose/malt extract/soybean flour/yeast extract ferment filtrate':
    'botanical',
  'centella asiatica extract': 'botanical',
  'asiatic acid': 'active',
  'madecassic acid': 'active',
  asiaticoside: 'active',
  madecassoside: 'active',
  'rosmarinus officinalis leaf extract': 'botanical',
  'aloe barbadensis leaf juice': 'botanical',
  'snail secretion filtrate': 'active',
  'bifida ferment lysate': 'active',
  'galactomyces ferment filtrate': 'active',
  carbomer: 'additive',
  'xanthan gum': 'additive',
  hydroxyethylcellulose: 'additive',
  caffeine: 'active',
  // Антисеборейные/противогрибковые активы кожи головы: COSING относит их к
  // other/preservative, из-за чего они не попадали в activeSignals и скальп-dose
  // проверка не срабатывала. Это полноценные активы антиперхотных средств.
  ketoconazole: 'active',
  'zinc pyrithione': 'active',
  'piroctone olamine': 'active',
  'palmitoyl grapevine shoot extract': 'botanical',
  'microcrystalline cellulose': 'other',
  'tripeptide-1': 'peptide',
  'palmitoyl tripeptide-1': 'peptide',
  'nonapeptide-1': 'peptide',
  'hexapeptide-9': 'peptide',
  'dipeptide-2': 'peptide',
  'copper tripeptide-1': 'peptide',
  'acetyl tetrapeptide-5': 'peptide',
  'acetyl hexapeptide-8': 'peptide',
  'palmitoyl pentapeptide-4': 'peptide',
  adenosine: 'active',
  'hydrolyzed sponge': 'active',
  'hydrolyzed elastin': 'active',
  tocopherol: 'antioxidant',
  bakuchiol: 'active',
  'glycyrrhetinic acid': 'active',
  'zinc gluconate': 'active',
  tromethamine: 'additive',
  'dipropylene glycol': 'other',
  // Четыре имени, которых НЕТ в реестре COSING 2026 (сверка по бандлу из
  // 36 492 записей и по выгрузке cosing-ingredients.csv на 30 395 строк, 16.10.2026),
  // но которые реальны как позиции этикетки. Без явной категории синтетическая
  // запись из overlay падала бы в `active` (дефолт inferCategory) — то есть
  // растворитель или растительная фракция называлась бы активом. Категории
  // взяты по аналогии с соседями того же реестра, а не наугад: силиконы у COSING
  // идут как emollient/solvent, растительные части — как botanical.
  hexamethyldisiloxane: 'emollient',
  methylsulfonylmethane: 'other',
  'aralia mandshurica leaf': 'botanical',
  'lophanthus anisatus extract': 'botanical',
  'peg-6 caprylic/capric glycerides': 'surfactant',
  'mineral water': 'other',
  /**
   * Водные дистилляты листа/цветка (гидрозоли). По CosIng это тонизирующий
   * и ароматический компонент водной фазы, а не концентрированный
   * растительный актив: полифенолов в гидрозоле на порядки меньше,
   * чем в экстракте. Без явной категории такая запись падала бы в
   * 'active' (дефолт inferCategory) — то есть пару «чай» приписали бы
   * рабочие дозы экстракта.
   */
  'camellia sinensis leaf water': 'botanical',
  'centella asiatica leaf water': 'botanical',
  /**
   * Категории COSING описывают технологическую роль в производстве, а не
   * косметологическую. Проверено на позициях очереди верификации 21-22.10.2026:
   * полимер-загуститель лежит в реестре как «ПАВ», аминокислоты риса — как
   * «эмолент». Оставлять это как есть значит рисовать в разборе несуществующую
   * роль (и, наоборот, прятать реальную).
   */
  'poly c10-30 alkyl acrylate': 'additive',
  'polyglyceryl-3 distearate': 'emulsifier',
  'rice amino acids': 'amino_acid',
  /**
   * Тот же класс ошибок, что и выше, только найден при верификации очереди
   * 23.10.2026: агар лежит как «отдушка», порошок ирландского мха — как
   * «абразив» (это лишь одно из применений), катионный полимер — как
   * «растительное», а НАД+ — как «эмолент».
   */
  agar: 'additive',
  'chondrus crispus powder': 'botanical',
  'polyquaternium-67': 'additive',
  'nicotinamide adenine dinucleotide': 'active',
  /**
   * «Голые» имена микроорганизмов из составов. CosIng знает такие записи напрямую
   * (BACILLUS, LACTOBACILLUS, SACCHAROMYCES), а у Monascus и Candida bombicola
   * записи с таким именем нет вовсе — в реестре только производные
   * (BACILLUS/MONASCUS/… FERMENT FILTRATE и т.п.). Для синтетической записи
   * inferCategory по умолчанию давал 'active', то есть род дрожжей назывался
   * «активным компонентом» без единой дозы и механизма. 'other' — честнее.
   */
  lactobacillus: 'other',
  monascus: 'other',
  'candida bombicola': 'other',
  'vaccinium myrtillus fruit extract': 'botanical',
  'moringa oleifera seed extract': 'botanical',
  /**
   * Коптис и бетаин-салицилат — та же ошибка маппинга функций, что выше.
   * Экстракт корня с берберином стоит в реестре как «эмолент» (skin conditioning),
   * а бетаин-салицилат — как «консервант» (из antimicrobial). Обе категории
   * описывают не то, чем ингредиент является в формуле.
   */
  'coptis japonica root extract': 'botanical',
  'betaine salicylate': 'active',
  /**
   * Растительные экстракты, которые CosIng относит к «skin conditioning» и тем
   * самым ставит в emollient. В разборе это подпись «эмолент» у полыни, хиноки,
   * эклипты и кокцинии — то есть у компонентов, которые эмолентами не являются.
   * Сукрозопальмитат в реестре — «ПАВ», в креме — эмульгатор. Масло семян
   * чая числится humectant, хотя это растительное масло (эмолент).
   */
  'artemisia princeps leaf extract': 'botanical',
  'chamaecyparis obtusa leaf extract': 'botanical',
  'eclipta prostrata extract': 'botanical',
  'coccinia indica fruit extract': 'botanical',
  'sucrose palmitate': 'emulsifier',
  'camellia sinensis seed oil': 'emollient',
  ectoin: 'soothing',
  inulin: 'humectant',
  'alpha-glucan oligosaccharide': 'humectant',
  'sodium hyaluronate crosspolymer': 'humectant',
  astaxanthin: 'antioxidant',
  carnosine: 'antioxidant',
  melatonin: 'antioxidant',
  quercetin: 'antioxidant',
  idebenone: 'antioxidant',
};

// ── Knowledge overlay types (ingredient-knowledge.json) ──────────────────────

export interface KnowledgeOverlayEntry {
  workingConcentrations?: { min: number | null; max: number | null; typical: string };
  comedogenic?: number;
  pregnancySafe?: boolean;
  pregnancyCaution?: boolean;
  /** Для различения «актив vs технологический компонент» (см. auxiliaryIngredients). */
  bestFor?: string[];
  conflicts?: Array<{ with: string; reason: string; reasonEn?: string; severity?: string }>;
  synergies?: Array<{ with: string; reason: string; reasonEn?: string }>;
  // Волна 1 (схема v2): provenance курируемой записи (для честного бейджа и аудита).
  source?: string;
  evidenceGrade?: 'A' | 'B' | 'C';
  lastReviewed?: string;
  classInferred?: boolean;
}

const GENERIC_OVERLAY_ONLY_KEYS = new Set([
  'peptides',
  'copper peptide',
  'growth factors',
  'postbiotic ferments',
]);

function resolveKnowledgeOverlayKey(
  nameLower: string,
  overlay: Record<string, KnowledgeOverlayEntry>,
): string | undefined {
  const exactAlias = KNOWLEDGE_OVERLAY_ALIASES[nameLower];
  if (exactAlias && overlay[exactAlias]) return exactAlias;
  const familyKey = getSignalKnowledgeOverlayFamilyKey(nameLower);
  if (familyKey && overlay[familyKey]) return familyKey;
  return undefined;
}

function sanitizeFunctions(nameLower: string, functions: string[]): string[] {
  const normalized = normalizeIngredientFunctions(functions);
  if (!normalized.includes('uv_protection')) return normalized;
  return isUvFilterIdentity(nameLower)
    ? normalized
    : normalized.filter((fn) => fn !== 'uv_protection');
}

/**
 * Ретиноиды: CosIng описывает функцию, заявленную в рецептуре (emollient, skin
 * conditioning), а не действие вещества. Анти-эйдж ось исчезала у средств на
 * ретинале и эфирных формах, хотя стоп-лист беременности на тот же компонент
 * срабатывал (дефект D-38). Класс берётся из того же реестра, что и pregnancy-
 * проверка, чтобы два слоя не разъезжались: FUNCTION_OVERRIDES выше остаётся
 * источником для перечисленных в нём имён.
 */
const RETINOID_FUNCTIONS = ['anti_aging', 'cell_renewal'];
const RETINOID_WEAK_CATEGORIES: IngredientCategory[] = ['emollient', 'other'];

function resolveFunctions(nameLower: string, fallback: string[]): string[] {
  if (FUNCTION_OVERRIDES[nameLower]) {
    return sanitizeFunctions(nameLower, FUNCTION_OVERRIDES[nameLower]);
  }
  const familyFunctions = getSignalFamilyFunctions(nameLower);
  if (familyFunctions.length > 0) {
    return sanitizeFunctions(nameLower, [...familyFunctions, ...fallback]);
  }
  if (isRetinoidName(nameLower) && !fallback.includes('anti_aging')) {
    return sanitizeFunctions(nameLower, [...RETINOID_FUNCTIONS, ...fallback]);
  }
  return sanitizeFunctions(nameLower, fallback);
}

function resolveCategory(nameLower: string, fallback: IngredientCategory): IngredientCategory {
  const known = CATEGORY_OVERRIDES[nameLower] ?? getSignalFamilyCategory(nameLower);
  if (known) return known;
  // Ретиноид — актив, а не эмолент, даже если CosIng занёс его как текстурный
  // компонент; спорить с COSING там, где у записи уже есть своя категория, не будем.
  if (isRetinoidName(nameLower) && RETINOID_WEAK_CATEGORIES.includes(fallback)) {
    return 'active';
  }
  return fallback;
}

/** Hardcoded overrides for popular ingredients so skin-type fit is not neutral. */
const SKIN_FIT_OVERRIDES: Record<string, SkinTypeFit> = {
  niacinamide: { oily: 1, dry: 1, sensitive: 1, acne: 1 },
  'hyaluronic acid': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'sodium hyaluronate': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  retinol: { oily: 1, dry: 1, sensitive: -1, acne: 1 },
  glycerin: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  squalane: { oily: 1, dry: 1, sensitive: 1, acne: 1 },
  'ceramide np': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'ceramide ap': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'ceramide eop': { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  panthenol: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'centella asiatica extract': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'asiatic acid': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'madecassic acid': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  asiaticoside: { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  madecassoside: { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'salicylic acid': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  'benzoyl peroxide': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  'alcohol denat.': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  alcohol: { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  fragrance: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  parfum: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  'mineral oil': { oily: -1, dry: 1, sensitive: 1, acne: -1 },
  'coconut oil': { oily: -1, dry: 1, sensitive: -1, acne: -1 },
  'melaleuca alternifolia leaf oil': { oily: 1, dry: 0, sensitive: 0, acne: 1 },
  'melaleuca alternifolia leaf extract': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'melaleuca alternifolia extract': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'tea tree oil': { oily: 1, dry: 0, sensitive: 0, acne: 1 },
  'tea tree extract': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'ascorbic acid': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'l-ascorbic acid': { oily: 1, dry: 0, sensitive: -1, acne: 1 },
  'glycolic acid': { oily: 1, dry: -1, sensitive: -1, acne: 1 },
  'lactic acid': { oily: 1, dry: 1, sensitive: 1, acne: 1 },
  allantoin: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
  bisabolol: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'zinc oxide': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'zinc pca': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  urea: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  collagen: { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  peptide: { oily: 0, dry: 1, sensitive: 1, acne: 0 },
  'titanium dioxide': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  avobenzone: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  octinoxate: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  bht: { oily: 0, dry: 0, sensitive: -1, acne: 0 },
  dimethicone: { oily: -1, dry: 1, sensitive: 0, acne: 0 },
  'cetearyl alcohol': { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  'cetyl alcohol': { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  'stearyl alcohol': { oily: 0, dry: 1, sensitive: 0, acne: 0 },
  cholesterol: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
  phytosphingosine: { oily: 0, dry: 1, sensitive: 1, acne: 1 },
  'camellia sinensis leaf extract': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'green tea extract': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  'epigallocatechin gallate': { oily: 1, dry: 0, sensitive: 1, acne: 1 },
  adenosine: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
  'dipotassium glycyrrhizate': { oily: 0, dry: 0, sensitive: 1, acne: 1 },
};

function resolveSkinFit(nameLower: string): SkinTypeFit | undefined {
  return SKIN_FIT_OVERRIDES[nameLower] ?? getSignalFamilySkinFit(nameLower) ?? undefined;
}

function mergeKnowledgeIntoEntry(entry: IngredientDBEntry, knowledge: KnowledgeOverlayEntry): void {
  if (knowledge.workingConcentrations?.min != null && entry.minEffectivePct == null) {
    entry.minEffectivePct = knowledge.workingConcentrations.min;
  }
  if (knowledge.workingConcentrations?.max != null && entry.maxSafePct == null) {
    entry.maxSafePct = knowledge.workingConcentrations.max;
  }
  if (knowledge.workingConcentrations?.typical && !entry.typicalConcentration) {
    entry.typicalConcentration = knowledge.workingConcentrations.typical;
  }
  if (knowledge.pregnancySafe != null && entry.pregnancySafe == null) {
    entry.pregnancySafe = knowledge.pregnancySafe;
  }
  if (knowledge.pregnancyCaution === true && entry.pregnancySafe !== false) {
    entry.pregnancyCaution = true;
    entry.pregnancySafe = null;
  }
  if (knowledge.comedogenic != null && entry.comedogenic == null) {
    entry.comedogenic = knowledge.comedogenic;
  }
  // Заявленная польза переносится из курируемой базы: без неё не отличить
  // актив от технологического компонента (у соли функции только
  // вспомогательные, а в «Активы и их дозы» её поднимает категория COSING).
  if (knowledge.bestFor?.length && !entry.bestFor?.length) {
    entry.bestFor = [...new Set(knowledge.bestFor)];
  }
  if (knowledge.conflicts?.length) {
    entry.conflicts = [...new Set([...entry.conflicts, ...knowledge.conflicts.map((c) => c.with)])];
    entry.interactions = entry.interactions ?? { conflicts: [], synergies: [] };
    for (const c of knowledge.conflicts) {
      if (
        !entry.interactions.conflicts.some((x) => x.with.toLowerCase() === c.with.toLowerCase())
      ) {
        entry.interactions.conflicts.push({
          with: c.with,
          reason: c.reason,
          reasonEn: c.reasonEn,
          severity: normalizeSeverity(c.severity),
        });
      }
    }
  }
  if (knowledge.synergies?.length) {
    entry.synergies = [...new Set([...entry.synergies, ...knowledge.synergies.map((s) => s.with)])];
    entry.interactions = entry.interactions ?? { conflicts: [], synergies: [] };
    for (const s of knowledge.synergies) {
      if (
        !entry.interactions.synergies.some((x) => x.with.toLowerCase() === s.with.toLowerCase())
      ) {
        entry.interactions.synergies.push({ with: s.with, reason: s.reason, reasonEn: s.reasonEn });
      }
    }
  }
}

const TIER_RANK: Record<EvidenceTier, number> = {
  registry_only: 0,
  class_inferred: 1,
  expert: 2,
};

/** Повысить уровень достоверности записи (expert > class_inferred > registry_only). */
function applyTier(entry: IngredientDBEntry, tier: EvidenceTier): void {
  const current = entry.evidenceTier ?? 'registry_only';
  if (TIER_RANK[tier] > TIER_RANK[current]) entry.evidenceTier = tier;
  entry.verified = entry.evidenceTier === 'expert';
}

function normalizeSeverity(sev?: string): 'low' | 'medium' | 'high' | undefined {
  return sev === 'low' || sev === 'medium' || sev === 'high' ? sev : undefined;
}

/**
 * Определить источник знания и его уровень достоверности (Волна 0).
 * Точное имя/синоним в overlay → expert; родовое семейство/класс (пептиды, ферменты)
 * → class_inferred. Это не даёт regex-наследованию выглядеть как экспертный факт.
 */
function classifyKnowledgeSource(
  nameLower: string,
  overlay: Record<string, KnowledgeOverlayEntry>,
): { knowledge?: KnowledgeOverlayEntry; tier: EvidenceTier; matchedKey?: string } {
  if (overlay[nameLower])
    return { knowledge: overlay[nameLower], tier: 'expert', matchedKey: nameLower };
  // COSING хранит часть имён с trailing-точкой («Alcohol Denat.»), а overlay-ключи —
  // без неё («alcohol denat»). Без нормализации такие курируемые записи молча не применялись.
  const stripped = nameLower.replace(/\.+$/, '');
  if (stripped !== nameLower && overlay[stripped])
    return { knowledge: overlay[stripped], tier: 'expert', matchedKey: stripped };
  const exactAlias = KNOWLEDGE_OVERLAY_ALIASES[nameLower];
  if (exactAlias && overlay[exactAlias])
    return { knowledge: overlay[exactAlias], tier: 'expert', matchedKey: exactAlias };
  const familyKey = getSignalKnowledgeOverlayFamilyKey(nameLower);
  if (familyKey && overlay[familyKey])
    return { knowledge: overlay[familyKey], tier: 'class_inferred', matchedKey: familyKey };
  const family = getFamilyKnowledgeOverlayEntry(nameLower);
  if (family) return { knowledge: family, tier: 'class_inferred' };
  return { tier: 'registry_only' };
}

function applyKnowledgeOverlay(
  entries: IngredientDBEntry[],
  overlay: Record<string, KnowledgeOverlayEntry>,
): IngredientDBEntry[] {
  const processed = new Set<string>();

  for (const entry of entries) {
    const nameLower = entry.name.toLowerCase();
    const familyKnowledge = getFamilyKnowledgeOverlayEntry(nameLower);
    const { knowledge, tier, matchedKey } = classifyKnowledgeSource(nameLower, overlay);

    if (!knowledge) continue;

    processed.add(nameLower);
    if (matchedKey) processed.add(matchedKey.toLowerCase());
    const aliasKey = resolveKnowledgeOverlayKey(nameLower, overlay);
    if (aliasKey) processed.add(aliasKey.toLowerCase());
    mergeKnowledgeIntoEntry(entry, knowledge);
    if (familyKnowledge && familyKnowledge !== knowledge) {
      mergeKnowledgeIntoEntry(entry, familyKnowledge);
    }
    applyTier(entry, tier);
  }

  for (const [alias, canonicalKey] of Object.entries(KNOWLEDGE_OVERLAY_ALIASES)) {
    const entry = entries.find((item) => item.name.toLowerCase() === alias.toLowerCase());
    const knowledge = overlay[canonicalKey];
    if (!entry || !knowledge) continue;
    mergeKnowledgeIntoEntry(entry, knowledge);
    applyTier(entry, 'expert');
    processed.add(canonicalKey.toLowerCase());
  }

  const synthetic: IngredientDBEntry[] = [];
  for (const [key, knowledge] of Object.entries(overlay)) {
    if (GENERIC_OVERLAY_ONLY_KEYS.has(key.toLowerCase())) continue;
    if (processed.has(key.toLowerCase())) continue;
    synthetic.push(buildSyntheticEntry(key, knowledge));
  }

  return [...entries, ...synthetic];
}

/** Infer category from ingredient name for synthetic entries. */
function inferCategory(name: string): IngredientCategory {
  const n = name.toLowerCase();
  if (/oil|butter|squalane|lanolin/.test(n)) return 'emollient';
  if (/extract|mucin|propolis|mugwort|willow bark|licorice|rice|aloe/.test(n)) return 'botanical';
  if (/peptide|copper/.test(n)) return 'peptide';
  if (/fragrance|parfum/.test(n)) return 'fragrance';
  if (/zinc oxide|titanium/.test(n)) return 'uv_filter';
  if (/alcohol denat/.test(n)) return 'other';
  return 'active';
}

function buildSyntheticEntry(name: string, k: KnowledgeOverlayEntry): IngredientDBEntry {
  const prettyName = name
    .split(' ')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
  const nameLower = name.toLowerCase();
  return {
    name: prettyName,
    aliases: [name],
    category: resolveCategory(nameLower, inferCategory(name)),
    rating: 'good',
    pregnancySafe: k.pregnancyCaution ? null : (k.pregnancySafe ?? null),
    pregnancyCaution: k.pregnancyCaution ?? null,
    comedogenic: k.comedogenic ?? null,
    functions: resolveFunctions(nameLower, []),
    bestFor: k.bestFor ? [...new Set(k.bestFor)] : [],
    conflicts: k.conflicts?.map((c) => c.with) ?? [],
    synergies: k.synergies?.map((s) => s.with) ?? [],
    interactions: {
      conflicts: (k.conflicts ?? []).map((c) => ({
        with: c.with,
        reason: c.reason,
        reasonEn: c.reasonEn,
        severity: normalizeSeverity(c.severity),
      })),
      synergies: (k.synergies ?? []).map((s) => ({
        with: s.with,
        reason: s.reason,
        reasonEn: s.reasonEn,
      })),
    },
    skinTypeFit: resolveSkinFit(nameLower),
    uvFilterGeneration: null,
    minEffectivePct: k.workingConcentrations?.min ?? null,
    maxSafePct: k.workingConcentrations?.max ?? null,
    typicalConcentration: k.workingConcentrations?.typical ?? '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    description: '',
    notes: 'synthetic entry from knowledge overlay',
    source: 'knowledge',
    tier: 3,
    verified: true,
    evidenceTier: 'expert',
  };
}

/** Compact entry as stored in cosing-compiled.json */
export interface CompactEntry {
  n: string;
  a?: string[];
  c: string;
  r: string;
  p?: boolean | 'c' | null;
  d?: number | null;
  f?: string[];
  x?: string[];
  s?: string[];
  u?: number | null;
  g?: boolean | null;
  t?: string;
  ca?: string[];
  ec?: string[];
  v?: Array<{
    a: 'II' | 'III' | 'V' | 'VI';
    r: string;
    ca?: string[];
    ec?: string[];
    m?: string;
    p?: string;
    c?: string;
  }>;
}

function decodeCompact(e: CompactEntry): IngredientDBEntry {
  const rawAliases = e.a || [];
  // COSING в `name` иногда хранит химический синоним (IUPAC/CAS) вместо
  // канонического INCI: «2-Phenoxyethanol», «Benzoic acid, 2-hydroxy-». Такое
  // имя ломает и отображение, и все матчинги по имени (маркеры кислот/активов в
  // universalScore, оверлеи знаний, реестры UV/безопасности, словари переопреде-
  // лений функций/категорий/скин-фита, которые ключеваны чистым INCI). Берём
  // чистое INCI из алиасов; если его нет — оставляем как есть (безопасный откат).
  // Исходное «блобовое» имя переносим в алиасы, чтобы матчинг по нему не пропал.
  const looksLikeChemicalBlob = (n: string): boolean =>
    /[;,()\n\r]/.test(n) || /\s\/\s/.test(n) || /^\d/.test(n) || n.length > 45;
  let name = e.n;
  let aliases = rawAliases;
  if (looksLikeChemicalBlob(name)) {
    const clean = rawAliases.find((a) => a.trim().length > 2 && !looksLikeChemicalBlob(a));
    if (clean) {
      name = clean;
      aliases = Array.from(new Set([e.n, ...rawAliases]));
    }
  }
  const nameLower = name.toLowerCase();
  const functions = resolveFunctions(nameLower, e.f || []);
  const category = e.c as IngredientDBEntry['category'];

  return {
    name,
    aliases,
    category: resolveCategory(nameLower, category),
    rating: e.r as IngredientDBEntry['rating'],
    pregnancySafe: e.p === true ? true : e.p === false ? false : null,
    pregnancyCaution: e.p === 'c' ? true : null,
    comedogenic: e.d ?? null,
    functions,
    conflicts: e.x || [],
    synergies: e.s || [],
    skinTypeFit: resolveSkinFit(nameLower),
    uvFilterGeneration: resolveCategory(nameLower, category) !== category ? null : (e.u ?? null),
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: e.t || '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: e.g ?? null,
    casNumbers: e.ca ?? [],
    ecNumbers: e.ec ?? [],
    regulatoryRestrictions: (e.v ?? []).map((r) => ({
      annex: r.a,
      referenceNumber: r.r,
      casNumbers: r.ca ?? [],
      ecNumbers: r.ec ?? [],
      maximumConcentration: r.m ?? '',
      productTypes: r.p ?? '',
      conditions: r.c ?? '',
    })),
    formaldehydeReleaser: null,
    description: '',
    notes: '',
    source: 'cosing',
    tier: 2,
    verified: false,
    evidenceTier: 'registry_only',
  };
}

/** Strip diacritical marks for accent-insensitive matching (é→e, ö→o). */
export function deaccent(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Fill the precomputed lowercase lookups used by the search hot path. */
export function precomputeLower(e: IngredientDBEntry): void {
  e.nameLower = e.name.toLowerCase();
  e.descLower = (e.description || '').toLowerCase();
  e.aliasesLower = (e.aliases || []).map((a) => a.toLowerCase());
}

/**
 * Ступень 4: применить курируемые safety-флаги (endocrine/carcinogen/fungal) из
 * safetyFlagRegistry. Только если поле ещё null — курируемая запись overlay имеет
 * приоритет. Провенанс пишется в entry.provenance.
 */
function applySafetyFlags(entries: IngredientDBEntry[]): void {
  for (const entry of entries) {
    const flag = findSafetyFlags(entry.name, entry.casNumbers);
    if (!flag) continue;
    if (flag.endocrineDisruptor !== undefined && entry.endocrineDisruptor == null) {
      entry.endocrineDisruptor = flag.endocrineDisruptor;
    }
    if (flag.carcinogenFlag !== undefined && entry.carcinogenFlag == null) {
      entry.carcinogenFlag = flag.carcinogenFlag;
    }
    if (flag.formaldehydeReleaser !== undefined && entry.formaldehydeReleaser == null) {
      entry.formaldehydeReleaser = flag.formaldehydeReleaser;
    }
    if (flag.fungalAcneSafe !== undefined && entry.fungalAcneSafe == null) {
      entry.fungalAcneSafe = flag.fungalAcneSafe;
    }
    entry.provenance = {
      ...(entry.provenance ?? {}),
      source: flag.source,
      evidenceGrade: flag.evidenceGrade,
    };
  }
}

/**
 * Ступень 5: подключить УЖЕ курируемые данные uvRegistry (21 UV-фильтр) к записям.
 * Раньше safety-данные UV-фильтров (endocrineRisk/pregnancyRisk/generation) жили только
 * в uvRegistry и не попадали в IngredientDBEntry, из-за чего фильтры оставались
 * registry_only. Данные сверены с реальными источниками (EWG/SCCS по эндокринным
 * рискам oxybenzone/octinoxate/homosalate; минеральные фильтры безопасны при беременности).
 */
function applyUvRegistryData(entries: IngredientDBEntry[]): void {
  for (const entry of entries) {
    // Имя может остаться «блобом» (COSING хранит IUPAC-синоним, а канонический
    // INCI лежит в алиасах, и не всякий алиас проходит фильтр `looksLikeChemicalBlob`),
    // поэтому реестр спрашиваем и по имени, и по алиасам — ровно как в
    // detectUvFilterProfile.
    const uv = findUvFilter(entry.name) ?? entry.aliases?.map(findUvFilter).find(Boolean);
    if (!uv) continue;
    if (uv.safety.endocrineRisk && entry.endocrineDisruptor == null) {
      entry.endocrineDisruptor = true;
    }
    if (entry.pregnancySafe == null) {
      entry.pregnancySafe = !uv.safety.pregnancyRisk;
    }
    if (entry.uvFilterGeneration == null) {
      entry.uvFilterGeneration = uv.generation;
    }
    /**
     * Функция и категория фильтра. Реестр уже решает «что такое UV-фильтр»
     * там, где COSING что-то наговорил: `sanitizeFunctions` вычёркивает
     * `uv_protection` у записи, которой нет в реестре. Обратное зерно того же
     * правила не было достроено: у 15 записей COSING не дал НИ одной функции и
     * поставил категорию `other` (имя — химический синоним, а канонический INCI
     * стоит после «/»: «2,2'-Methylene bis(6-(2H-benzotriazol-2-yl)…) /
     * Bisoctrizole»), из-за чего фильтр молчал в полном списке ингредиентов,
     * хотя блок «Защита от солнца» его показывал — два экрана спорили об одном
     * составе.
     *
     * Условие «COSING молчит» — не косметика, а защита от ложных срабатываний
     * подстрочного поиска: пигменты и смеси (ALUMINUM ZINC OXIDE,
     * TITANIUM/TITANIUM DIOXIDE, SILICON/TITANIUM/CERIUM/ZINC OXIDES, хлор
     * серебра на TiO2) реестр тоже находит по подстроке, но их собственные
     * функции (colorant, opacifying, deodorant, film_forming) прямо говорят,
     * что это такое — навязывать им UV-статус нельзя. Туда же сознательно
     * относим гибриды (BUTYLOCTYL SALICYLATE — и поглотитель, и эмолент): они
     * остаются на стороне COSING, потому что начать показывать «защиту» там,
     * где её никто не обещал, дороже, чем одна ненадёжная плашка.
     */
    if (
      !(entry.functions ?? []).includes('uv_protection') &&
      (entry.functions?.length ?? 0) === 0 &&
      (entry.category ?? 'other') === 'other'
    ) {
      entry.functions = ['uv_protection'];
      entry.category = 'uv_filter';
    }
    // UV-реестр — курируемые данные → повышаем до expert (честный бейдж + покрытие).
    applyTier(entry, 'expert');
    entry.provenance = {
      ...(entry.provenance ?? {}),
      source: 'uvRegistry (курируемые UV-фильтры)',
      evidenceGrade: 'B',
    };

    /**
     * Алиасы реестра — это то, что напечатано на упаковке. FDA требует USAN-имя
     * («Octisalate 5%»), COSING индексирует вещество под INCI («Ethylhexyl
     * Salicylate»), и без моста фильтр оставался «неизвестным компонентом» ровно
     * там, где бренд раскрыл его долю (дефект D-40). Прикрепляем только когда
     * имя записи совпадает с алиасом реестра целиком: подстрочное совпадение
     * (ALUMINUM ZINC OXIDE → «zinc oxide») aliases чужому веществу не даёт.
     *
     * ENG-04: nano-квалификатор священен. normalizeIngredientName срезает
     * скобки, поэтому «Zinc Oxide (Nano)」 совпадал с алиасом «Zinc Oxide» и
     * забирал его себе — обычный (не-нано) оксид цинка подменялся нано-записью.
     * Алиас прикрепляется только при совпадающем nano-статусе.
     */
    const isNanoName = (s: string) => /\(\s*nano\s*\)/i.test(s);
    const sameToken = (a: string, b: string) =>
      normalizeIngredientName(a) === normalizeIngredientName(b) && isNanoName(a) === isNanoName(b);
    const matchesRegistry =
      sameToken(entry.name, uv.canonicalName) ||
      (uv.aliases ?? []).some((alias) => sameToken(entry.name, alias));
    if (matchesRegistry) {
      const known = new Set((entry.aliases ?? []).map((alias) => normalizeIngredientName(alias)));
      const additions = [uv.canonicalName, ...(uv.aliases ?? [])].filter(
        (alias) =>
          alias &&
          !known.has(normalizeIngredientName(alias)) &&
          isNanoName(alias) === isNanoName(entry.name),
      );
      if (additions.length > 0) entry.aliases = [...(entry.aliases ?? []), ...additions];
    }
  }
}

/**
 * Курируемые алиасы общих имён масел (common → канонический INCI). Навешиваются на
 * каноническую запись COSING, чтобы анализаторы, матчаящие ing.name+aliases, и поиск
 * ловили масло по INCI-имени («Helianthus Annuus Seed Oil» → sunflower) и по общему.
 */
const COMMON_NAME_ALIASES: Record<string, string[]> = {
  'cocos nucifera oil': ['coconut oil'],
  'argania spinosa kernel oil': ['argan oil', 'moroccan argan oil'],
  'helianthus annuus seed oil': ['sunflower oil'],
  'prunus armeniaca kernel oil': ['apricot kernel oil'],
  'simmondsia chinensis seed oil': ['jojoba oil'],
};

/** Attach curated common-name aliases to their canonical entries (before indexing). */
function applyCommonNameAliases(entries: IngredientDBEntry[]): void {
  for (const e of entries) {
    const common = COMMON_NAME_ALIASES[e.name.toLowerCase()];
    if (!common) continue;
    const merged = new Set(e.aliases ?? []);
    for (const c of common) merged.add(c);
    e.aliases = [...merged];
  }
}

/**
 * Ступень 6: запрет по COSING Annex II.
 *
 * Рейтинг в реестре выводится из присутствия вещества в COSING, а COSING — это
 * ПОЛНЫЙ инвентарь, куда входят и запрещённые списки. Поэтому запрещённые
 * вещества (гидрохинон, ртуть, бензол, производные human-origin пептидов…) тоже
 * приезжали с `rating: 'good'` — 2 094 записи реестра из 2 374 попавших в
 * запрет (замер 18.10.2026). Флаг ставится по точному совпадению имени
 * (`src/data/prohibitedSubstances`), а `good` понижается до `warning`: «плохо»
 * регуляторно не честнее, чем «запрещено», а зелёная плашка о запретном
 * ингредиенте — это ложь о безопасности.
 */
export function applyAnnexIIProhibition(entries: IngredientDBEntry[]): number {
  let hits = 0;
  for (const e of entries) {
    // Tier 3 (eco_restricted: Cyclomethicone, D5, D6): EU REACH environmental
    // persistence restriction only — NOT prohibited for dermal use.
    const preTier = classifyIngredientRegulatoryTier(e);
    if (preTier?.tier === 'eco_restricted') {
      e.prohibitedFlag = false;
      e.rating = 'good';
      e.regulatoryTier = 'eco_restricted';
      continue;
    }

    const excludedByName = isCasCollisionExcludedName(e.name);
    const hasAnnexII = e.regulatoryRestrictions?.some((r) => r.annex === 'II') ?? false;
    const candidates = [e.name, ...(e.aliases ?? [])];
    const matchedByExactName =
      !excludedByName && candidates.some((name) => isProhibitedExactName(name));
    // CAS-only prohibition MUST require an Annex II restriction on the entry
    // itself so Annex III-only entries (e.g. 18 PEG copolymers with trace DEG
    // CAS 111-46-6, or Laurus Nobilis Leaf Oil) are never falsely banned.
    const matchedByAnnexIICas =
      !excludedByName && hasAnnexII && hasProhibitedCasNumber(e.casNumbers);

    if (matchedByExactName || matchedByAnnexIICas) {
      e.prohibitedFlag = true;
      if (e.rating === 'good') e.rating = 'warning';
      e.regulatoryTier = classifyIngredientRegulatoryTier(e)?.tier ?? 'banned_health';
      hits += 1;
      continue;
    }

    // Self-heal stale caches if a CAS-collision-excluded botanical was flagged earlier.
    if (excludedByName && e.prohibitedFlag) {
      e.prohibitedFlag = false;
      if (e.rating === 'bad') e.rating = 'good';
    }

    // Annex II rows can explicitly defer to a narrowly scoped Annex III
    // exception (Hydroquinone is allowed only in professional artificial nail
    // systems at 0.02% after mixing). Keep that exception out of the blanket
    // prohibition set, but avoid presenting the substance as unqualified good.
    if (
      !excludedByName &&
      e.rating === 'good' &&
      hasAnnexII &&
      e.regulatoryRestrictions?.some((restriction) => restriction.annex === 'III')
    ) {
      e.rating = 'warning';
    }

    const postTier = classifyIngredientRegulatoryTier(e);
    if (postTier) {
      e.regulatoryTier = postTier.tier;
    }
  }
  return hits;
}

/** Насколько запись «содержательна» — по функциям и непустой категории. */
function entryRichness(e: IngredientDBEntry): number {
  return (
    e.functions.length * 4 +
    (e.category !== 'other' ? 2 : 0) +
    (e.description ? 1 : 0) +
    (e.prohibitedFlag ? 1 : 0)
  );
}

/** Объединение списков без дублей (по строковому ключу, без учёта регистра). */
function unionList<T>(a: T[] | undefined, b: T[] | undefined, keyOf: (v: T) => string): T[] {
  const out: T[] = [];
  const seen = new Set<string>();
  for (const item of [...(a ?? []), ...(b ?? [])]) {
    const key = keyOf(item).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Ступень 0: склейка дублей по имени.
 *
 * COSING хранит часть веществ дважды: строкой реестра (с функциями и
 * категорией) и строкой приложения Annex/ограничения — часто с тем же именем,
 * но без функций. Индекс резолвера строится «последний победил», поэтому
 * пустая копия затирала настоящую: 2-Phenoxyethanol (Annex V) отбирал у
 * Phenoxyethanol категорию «консервант», octocrylene — функции UV-фильтра
 * (замер 23.10.2026: 269 имён задвоены). Здесь дубли склеиваются ДО оверлея:
 * побеждает запись с функциями, алиасы объединяются, поэтому запрос по
 * любому синониму находит один полный профиль.
 */
export function mergeDuplicateEntries(entries: IngredientDBEntry[]): IngredientDBEntry[] {
  const groups = new Map<string, IngredientDBEntry[]>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    const list = groups.get(key);
    if (list) list.push(e);
    else groups.set(key, [e]);
  }
  if (![...groups.values()].some((g) => g.length > 1)) return entries;

  const out: IngredientDBEntry[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push(group[0]);
      continue;
    }
    const sorted = [...group].sort((a, b) => entryRichness(b) - entryRichness(a));
    const base = { ...sorted[0] };
    for (const other of sorted.slice(1)) {
      base.aliases = unionList(base.aliases, [...other.aliases, other.name], (v) => v).filter(
        (a) => a.toLowerCase() !== base.name.toLowerCase(),
      );
      base.functions = unionList(base.functions, other.functions, (v) => v);
      base.conflicts = unionList(base.conflicts, other.conflicts, (v) => v);
      base.synergies = unionList(base.synergies, other.synergies, (v) => v);
      base.bestFor = unionList(base.bestFor, other.bestFor, (v) => v);
      base.hairFunctions = unionList(base.hairFunctions, other.hairFunctions, (v) => v);

      base.pregnancySafe ??= other.pregnancySafe;
      base.pregnancyCaution ??= other.pregnancyCaution;
      base.comedogenic ??= other.comedogenic;
      base.uvFilterGeneration ??= other.uvFilterGeneration;
      base.minEffectivePct ??= other.minEffectivePct;
      base.maxSafePct ??= other.maxSafePct;
      if (!base.typicalConcentration) base.typicalConcentration = other.typicalConcentration;
      base.fungalAcneSafe ??= other.fungalAcneSafe;
      base.endocrineDisruptor ??= other.endocrineDisruptor;
      base.carcinogenFlag ??= other.carcinogenFlag;
      base.formaldehydeReleaser ??= other.formaldehydeReleaser;
      base.allergenFlag ??= other.allergenFlag;
      base.casNumbers = unionList(base.casNumbers, other.casNumbers, (value) => value);
      base.ecNumbers = unionList(base.ecNumbers, other.ecNumbers, (value) => value);
      const regulatoryById = new Map(
        [...(base.regulatoryRestrictions ?? []), ...(other.regulatoryRestrictions ?? [])].map(
          (r) => [`${r.annex}:${r.referenceNumber}`, r],
        ),
      );
      base.regulatoryRestrictions = [...regulatoryById.values()];
      if (!base.description) base.description = other.description;
      if (!base.notes) base.notes = other.notes;
      base.prohibitedFlag = base.prohibitedFlag || other.prohibitedFlag;

      if (other.interactions) {
        base.interactions = {
          conflicts: unionList(
            base.interactions?.conflicts,
            other.interactions.conflicts,
            (c) => c.with,
          ),
          synergies: unionList(
            base.interactions?.synergies,
            other.interactions.synergies,
            (s) => s.with,
          ),
        };
      }
    }
    out.push(base);
  }
  return out;
}

/** Decode the compact payload (+ optional knowledge overlay) and precompute lookups. */
export function decodeAll(
  compact: CompactEntry[],
  overlay: Record<string, KnowledgeOverlayEntry> | null,
): IngredientDBEntry[] {
  let entries = mergeDuplicateEntries(compact.map(decodeCompact));
  if (overlay) entries = applyKnowledgeOverlay(entries, overlay);
  // Общие имена масел → алиасы канонических записей ДО hair-enrichment/индексации,
  // чтобы applyHairEnrichment (смотрит name+aliases) и alias-inclusive анализаторы
  // ловили масло по INCI-имени («Cocos Nucifera Oil» → coconut).
  applyCommonNameAliases(entries);
  // Apply hair-specific enrichment (hairFunctions, sulfateFree, etc.)
  applyHairEnrichment(entries);
  // Ступень 4: курируемые safety-флаги (endocrine/carcinogen/fungal) + провенанс.
  applySafetyFlags(entries);
  // Ступень 5: курируемые данные UV-фильтров из uvRegistry (endocrine/pregnancy/generation).
  applyUvRegistryData(entries);
  // Ступень 6: запрещённые по Annex II — поверх курируемых слоёв, потому что
  // регуляторный запрет важнее чьей-то оценки полезности.
  applyAnnexIIProhibition(entries);
  for (const e of entries) precomputeLower(e);
  return entries;
}

/**
 * Build the resolver lookup Maps (name+alias+deaccented → entry). Runs in the
 * Worker on the fast path so the main thread never pays for it.
 */
export function buildIndexes(entries: IngredientDBEntry[]): {
  cache: Map<string, IngredientDBEntry>;
  index: Map<string, IngredientDBEntry>;
} {
  const cache = new Map<string, IngredientDBEntry>();
  const index = new Map<string, IngredientDBEntry>();
  // Проход 1: ТОЛЬКО точные имена записей (и их нормализованные/deaccented
  // формы). Проход 2: алиасы. Двухпроходность обязательна — алиас более поздней
  // записи не имеет права перетереть точное имя более ранней (ENG-04/D-35:
  // «Zinc Oxide (Nano)» с алиасом «zinc oxide» подменял обычный оксид цинка;
  // замер аудита — 81 такая перезапись).
  for (const entry of entries) {
    const lower = entry.nameLower ?? entry.name.toLowerCase();
    cache.set(lower, entry);
    index.set(lower, entry);
  }
  for (const entry of entries) {
    const lower = entry.nameLower ?? entry.name.toLowerCase();
    // Волна 3: индексируем и нормализованную форму имени (strip trailing dot /
    // скобок / процентов / slash-синонимов), чтобы запросы после
    // normalizeIngredientName матчили записи вроде «Alcohol Denat.» (с точкой).
    // Нормализация срезает (nano)-квалификатор, поэтому нормализованный ключ НЕ
    // должен перетирать точное имя другой записи: «zinc oxide» обязан остаться
    // за не-нано записью, а не доставаться нано-форме.
    const norm = normalizeIngredientName(entry.name);
    if (norm && !index.has(norm)) index.set(norm, entry);
    const deacc = deaccent(lower);
    if (deacc !== lower && !index.has(deacc)) index.set(deacc, entry);
  }
  for (const entry of entries) {
    const aliasesLower = entry.aliasesLower ?? (entry.aliases || []).map((a) => a.toLowerCase());
    for (const aliasLower of aliasesLower) {
      // Алиас никогда не перетирает существующий ключ (точное имя или алиас
      // более ранней записи): слабый ключ не вытесняет сильный.
      if (!index.has(aliasLower)) index.set(aliasLower, entry);
      const aliasDeacc = deaccent(aliasLower);
      if (aliasDeacc !== aliasLower && !index.has(aliasDeacc)) index.set(aliasDeacc, entry);
      const aliasNorm = normalizeIngredientName(aliasLower);
      if (aliasNorm && !index.has(aliasNorm)) index.set(aliasNorm, entry);
    }
    // COSING склеивает синонимы одной строки через «;» («2-Aminopyridin-3-ol;
    // 2-Amino-3-Hydroxypyridine»), а этикетка печатает одну половину: без этой
    // ступени такое имя считается неразознанным, хотя запись в реестре есть
    // (аудит покрытия парсера 16.10.2026). Существующие ключи не перезаписываются
    // — слабый алиас не может вытеснить настоящее имя вещества.
    for (const syn of [
      ...semicolonSynonyms(entry.name),
      ...aliasesLower.flatMap(semicolonSynonyms),
    ]) {
      if (!index.has(syn)) index.set(syn, entry);
    }
  }
  // Pass 4 (9.6): Index CAS & EC registry numbers without overwriting any INCI name.
  for (const entry of entries) {
    for (const cas of entry.casNumbers ?? []) {
      const key = cas.trim().toLowerCase();
      if (key && !index.has(key)) index.set(key, entry);
    }
    for (const ec of entry.ecNumbers ?? []) {
      const key = ec.trim().toLowerCase();
      if (key && !index.has(key)) index.set(key, entry);
    }
  }
  return { cache, index };
}

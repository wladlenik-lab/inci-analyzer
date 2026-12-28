/**
 * Унифицированный (типонезависимый) overallScore — Блок 2 «один INCI → один балл».
 *
 * WHY: раньше один и тот же состав получал разные баллы в зависимости от типа
 * продукта (toner=10, serum=7), потому что каждый специализированный анализатор
 * считал overallScore по своему набору осей/весов манифеста, а evidence-калибровка
 * применяла тип-зависимые капы. Медицинская оценка состава не должна зависеть от
 * маркетинговой категории.
 *
 * HOW: балл считается ТОЛЬКО по фактам формулы (позиции, категории/рейтинги БД,
 * жёсткие ПАВ, UV-фильтры и их стабильность, комедогенность, спирт, отдушки,
 * аллергены) — без какого-либо входа типа продукта. Поэтому toner/serum/cream
 * гарантированно дают идентичный overallScore на идентичном INCI.
 *
 * Типоспецифичные dimension-баллы специализированных анализаторов остаются как
 * ИНФОРМАЦИОННЫЕ (scoreBreakdown / scales / warnings / keyFindings не трогаются).
 */

import type { Ingredient } from '../../types';
import type { ActiveEvidenceSignal } from '../../types';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientName as cleanName } from '../../data/ingestRegistry';
import {
  classifyIngredientRegulatoryTier,
  isHardHealthBanned,
  isRegionalEuBanned,
} from '../../data/regulatoryClassification';
import { buildUVAnalysis } from '../uvAnalysis';
import { findUvFilter } from '../../data/uvRegistry';
import { isPregnancyCautionIngredient } from '../retinoids';
import {
  detectHairConditioningSystem,
  detectLipidOilSystem,
  detectStylingSystem,
} from './functionalGroups';

// ═══════════════════════════════════════════════════════════════
//  Справочники фактов формулы (тип-независимые)
// ═══════════════════════════════════════════════════════════════

/** Жёсткие анионные ПАВ (консенсус дерматологии: SLS — высокий риск, SLES — средний). */
const HARSH_SURFACTANTS: Record<string, 'high' | 'medium'> = {
  'sodium lauryl sulfate': 'high',
  sls: 'high',
  'ammonium lauryl sulfate': 'high',
  'sodium laureth sulfate': 'medium',
  sles: 'medium',
  'ammonium laureth sulfate': 'medium',
  'tea-lauryl sulfate': 'medium',
  'sodium coco sulfate': 'medium',
};

/** Мягкие/амфотерные ПАВ — признак щадящей моющей системы. */
const MILD_SURFACTANT_MARKERS = [
  'sodium cocoyl isethionate',
  'sodium lauroyl sarcosinate',
  'sodium cocoyl glutamate',
  'sodium lauroyl methyl isethionate',
  'sodium methyl cocoyl taurate',
  'sodium cocoyl taurate',
  'sodium lauroyl oat amino acids',
  'potassium cocoate',
  'sodium olivate',
  'cocamidopropyl betaine',
  'cocamidopropyl hydroxysultaine',
  'cocobetaine',
  'coco-betaine',
  'lauryl betaine',
  'decyl glucoside',
  'coco-glucoside',
  'lauryl glucoside',
  'caprylyl/capryl glucoside',
  'behentrimonium methosulfate',
  'peg-6 caprylic/capric glycerides',
];

/** Катионные кондиционирующие ПАВ — функциональное ядро rinse-off кондиционеров/масок. */
const CATIONIC_CONDITIONER_MARKERS = [
  'behentrimonium chloride',
  'behentrimonium methosulfate',
  'cetrimonium chloride',
  'steartrimonium chloride',
];

/**
 * «Hero»-активы с сильной доказательной базой: ретинол, ниацинамид, витамин C,
 * AHA/BHA-кислоты. Их высокая позиция в списке — сильный сигнал рабочей формулы.
 */
const HERO_ACTIVE_MARKERS = [
  'retinol',
  'retinal',
  'niacinamide',
  'ascorbic acid',
  'glycolic acid',
  'lactic acid',
  'salicylic acid',
  'mandelic acid',
  'azelaic acid',
  'tranexamic acid',
];
const HERO_ACTIVE_PREFIXES = ['ascorbyl', 'retinyl'];

/**
 * Hair «hero»-активы: протеины, церамиды, проникающие масла, скальп-активы.
 * Для волос наличие этих ингредиентов в верхней части INCI — сильный сигнал
 * рабочей формулы, аналогичный hero-активам для кожи.
 */
const HAIR_HERO_MARKERS = [
  'hydrolyzed keratin',
  'hydrolyzed collagen',
  'hydrolyzed wheat protein',
  'hydrolyzed soy protein',
  'hydrolyzed silk',
  'hydrolyzed rice protein',
  'hydrolyzed oat protein',
  'hydrolyzed vegetable protein',
  'ceramide np',
  'ceramide ap',
  'ceramide eop',
  'bis-aminopropyl diglycol dimaleate', // Olaplex bond-builder
  'caffeine', // скальп-актив (стимуляция роста)
  'niacinamide', // скальп-актив (микроциркуляция)
  'rosemary oil',
  'rosmarinus officinalis leaf oil',
  'saw palmetto',
  'serenoa serrulata',
  'panthenol', // для волос — сильный увлажнитель/кондиционер
  'zinc pyrithione', // анти-перхотный актив (hero для scalp)
  'ketoconazole', // лекарственный анти-перхотный
  'piroctone olamine', // мягкий анти-перхотный
  'climbazole', // анти-перхотный
  'acetyl tetrapeptide-3', // Redensyl (рост волос)
];
const HAIR_HERO_PREFIXES = ['hydrolyzed', 'acetyl tetrapeptide', 'biotinoyl tripeptide'];

/**
 * Проникающие масла — бонус в hair-скоринге за питание кортекса.
 */
const HAIR_PENETRATING_OIL_MARKERS = [
  'coconut oil',
  'cocos nucifera oil',
  'babassu oil',
  'sunflower seed oil',
  'helianthus annuus seed oil',
];

/**
 * Гиалуроновая кислота/гидролизаты и пантенол — гидрататоры/успокаивающие, а не
 * «активы концентрации»: поддержка базы, но не повод давать бонус активов.
 * (Sodium Hyaluronate намеренно НЕ в списке: в эталонах это рабочий актив/
 * увлажнитель, и его отрицание занижало балл реальных HA-формул.) Вода никогда
 * не оценивается. Эти имена пропускают бонус активов, но считаются поддержкой базы.
 */
const ACTIVE_DENY_NAMES = [
  'water',
  'aqua',
  'panthenol',
  'hyaluronic acid',
  'hydrolyzed hyaluronic acid',
];

/** AHA/BHA-кислоты для правила «кислота без буфера/успокаивающих». */
const ACID_MARKERS = ['glycolic acid', 'salicylic acid', 'lactic acid', 'mandelic acid'];

/**
 * Бонус «чистой мягкой формулы»: ни одного штрафного сигнала (раздражители,
 * спирт, отдушки, аллергены, комедогенность, неизвестные) при богатой
 * поддерживающей базе. Так добротные минималистичные формулы для чувствительной
 * кожи (мицеллярки, аптечные эмульсии) не застревают внизу шкалы только из-за
 * отсутствия «hero»-активов.
 */
const GENTLE_FORMULA_BONUS = 8;
const GENTLE_MIN_SUPPORT = 10;

const SOOTHER_MARKERS = ['panthenol', 'allantoin', 'bisabolol', 'madecassoside'];

/** Ограниченные/запрещённые ингредиенты (ZPT запрещён в ЕС с 2022, репротоксичен). */
const RESTRICTED_MARKERS = ['zinc pyrithione', 'piritione zinc'];

const ALCOHOL_DENAT_NAMES = [
  'alcohol denat',
  'denatured alcohol',
  'isopropyl alcohol',
  'sd alcohol',
];
const FRAGRANCE_NAMES = ['fragrance', 'parfum', 'perfume', 'aroma'];

/**
 * Аэрозольные пропелленты — функциональный формат доставки (dry shampoo,
 * hairspray), не активный ингредиент. Warning-пенальти снижается на 50%.
 */
const AEROSOL_PROPELLANT_NAMES = [
  'isobutane',
  'propane',
  'butane',
  'isopentane',
  'hydrofluorocarbon 152a',
  'dimethyl ether',
];

const SUPPORT_CATEGORIES = new Set([
  'humectant',
  'emollient',
  'soothing',
  'botanical',
  'antioxidant',
]);
const ACTIVE_CATEGORIES = new Set(['active', 'peptide', 'vitamin']);
/**
 * v2: bulk-категории (база формулы) не дают актив-бонус в скоринге — они уже
 * вознаграждаются в support/barrier. Иначе глицерин/триглицериды в каждой
 * формуле надувают «активную» часть до потолка.
 */
const BULK_SCORE_CATEGORIES = new Set([
  'humectant',
  'emollient',
  'surfactant',
  'emulsifier',
  'preservative',
  'fragrance',
  'silicone',
  'additive',
  'other',
]);

// ═══════════════════════════════════════════════════════════════
//  Константы скоринга
// ═══════════════════════════════════════════════════════════════

const BASE_SCORE = 50;

/**
 * Ф11: позиция ≤ 3 (0-based, т.е. первая ЧЕТВЁРКА INCI-листа) считается
 * «высокой» для бонуса активов. Осознанно шире, чем «первая тройка»
 * (position ≤ 2) в штрафах за спирт/кислоты/ретинол ниже: актив чуть
 * дальше от начала всё ещё сильный сигнал, а раздражитель в четвёртой
 * позиции уже не считается агрессивной связкой.
 */
const ACTIVE_EARLY_POS = 3;
const ACTIVE_EARLY_BONUS = 12;
const ACTIVE_LATE_BONUS = 6;
const ACTIVE_BONUS_CAP = 24;
const ACTIVE_DIVERSITY_BONUS = 6; // ≥3 добротных активов
const HERO_ACTIVE_BONUS = 8; // раз на формулу
/** Штраф за «разбавление» убран (v2): богатые формулы не наказываются,
 *  вместо этого — убывающая отдача через tanh в расчёте бонуса. */
const ACTIVE_DILUTION_REMOVED = true;

const SUPPORT_BONUS_BY_TIER = [6, 6, 4]; // pos≤2 / pos≤6 / остальные
const SUPPORT_BONUS_CAP = 14;

const CERAMIDE_BONUS = 5;
const CERAMIDE_BONUS_CAP = 12;
const CHOLESTEROL_BONUS = 3;
const PROTEIN_BONUS = 6; // гидролизованные протеины (раз на формулу)
const PROTEIN_OVERLOAD_PENALTY = 8; // ≥3 протеинов без липидной фазы — несбалансированно

/**
 * Маркеры настоящей липидной фазы (масла/баттеры/эмоленты-эфиры/сквалан).
 * Категория «emollient» в COSING слишком широка (гидролизованные протеины тоже
 * бывают emollient), поэтому «есть ли в формуле жировая фаза» определяется по
 * явным маркерам, а не по категории.
 */
const OIL_PHASE_MARKERS = [
  'triglyceride',
  'seed oil',
  'fruit oil',
  'kernel oil',
  'nut oil',
  'butter',
  'squalane',
  'argania spinosa',
  'simmondsia chinensis',
  'persea gratissima',
  'olea europaea',
  'helianthus annuus',
  'cocos nucifera',
  'macadamia',
];
const CATIONIC_BONUS = 6; // раз на формулу
const MILD_SYSTEM_BONUS = 8; // моющая система без жёстких ПАВ

const UV_MIN_FILTERS_FOR_BONUS = 2; // одиночный ZnO в не-SPF — не солнцезащита
const UV_BROAD_BONUS = 20;
const UV_PARTIAL_BONUS = 12;
const UV_STABLE_BONUS = 5;
/** Бонус за ≥3 UV-фильтров (премиальная многофильтровая формула). */
const UV_MULTI_FILTER_BONUS = 8;
/** Бонус за ≥4 UV-фильтров (элитная формула: Anthelios, BoJ и т.д.). */
const UV_ELITE_FILTER_BONUS = 6;
const USTABILIZED_AVOBENZONE_PENALTY = 30;
/** Скидка на спирт-пенальти когда присутствуют UV-фильтры (спирт функционален в санскринах). */
const ALCOHOL_SPF_DISCOUNT = 0.5;

const HARSH_HIGH_PENALTY = 25;
const HARSH_MEDIUM_PENALTY = 14;
const ALCOHOL_BEFORE_ACTIVE_PENALTY = 10;
/** Богатая активная база (≥3) частично компенсирует спирт перед активами. */
const ALCOHOL_BEFORE_ACTIVE_WITH_ACTIVES_PENALTY = 8;
const ALCOHOL_EARLY_PENALTY = 10;
const ALCOHOL_EARLY_WITH_ACTIVES_PENALTY = 8; // ≥3 активов частично компенсируют
const ALCOHOL_POS3_PENALTY = 8;
const ALCOHOL_LATE_PENALTY = 5;
/** Спирт + кислота оба в первой тройке без успокаивающих — агрессивная формула. */
const ACID_ALCOHOL_COMBO_PENALTY = 18;
/** Ретинол в первой тройке без успокаивающих/барьерной поддержки. */
const RETINOL_NO_SOOTHER_PENALTY = 12;
const FRAGRANCE_PENALTY = 5;
const ALLERGEN_PENALTY = 2;
const ALLERGEN_PENALTY_CAP = 6;
const WARNING_PENALTY = 6;
const WARNING_PENALTY_CAP = 18;
const COMEDOGENIC_PENALTY = 10; // comedogenic ≥4 в первой шестёрке
const COMEDOGENIC_PENALTY_CAP = 20;
/**
 * Потолок для формулы без hero-актива и без UV-фильтров: 94 из 95 даёт 9/10,
 * то есть «действительно хороший», но не «почти эталонный».
 */
const ELITE_REQUIRES_ACTIVE_CAP = 94;
const UNKNOWN_PENALTY = 1;
const UNKNOWN_PENALTY_CAP = 6;
/** Общий кап на «сырьевые» раздражители; структурные связки (combo) идут сверх капа. */
const IRRITANT_POOL_CAP = 23;
/** Жёсткий потолок при наличии ограниченных/запрещённых ингредиентов. */
const RESTRICTED_SCORE_CAP = 65;
/**
 * Ослабленный потолок когда ограниченный ингредиент является hair-hero
 * (напр. zinc pyrithione в anti-dandruff шампуне). Терапевтический контекст
 * смягчает кап: ZPT запрещён в EU как CMR, но в шампуне это основной актив.
 */
const RESTRICTED_HAIR_HERO_CAP = 78;
/** Жёсткий потолок при наличии курируемого канцерогена (IARC Group 1 / формальдегид-релизер). */
const CARCINOGEN_SCORE_CAP = 55;
/** Жёсткий потолок при запрещённом по COSING Annex II веществе — ниже канцерогенного.
 * ENG-01: 35 округлялось до 4/10 → жёлтый бенд 'mixed' и похвала hero. Запрет —
 * это стоп-сигнал: 20 → 2/10 → красный бенд 'poor', согласованный с вердиктом
 * «не используйте средство». */
const PROHIBITED_SCORE_CAP = 20;

/** Порог суммарных бонусов, выше которого включается сжатие (бонус-stacking penalty). */
const BONUS_COMPRESSION_THRESHOLD = 22;
/** Коэффициент сжатия избыточных бонусов (0.6 = 40% cut). */
const BONUS_COMPRESSION_FACTOR = 0.6;
/** Штраф за кислотную перегрузку: ≥3 кислот без ≥2 успокаивающих. */
const ACID_OVERLOAD_PENALTY = 10;

export interface UniversalScoreOptions {
  /** Заявленные концентрации из исходного текста (напр. "30000ppm", "2%") по позициям. */
  declaredConcentrations?: (string | null | undefined)[];
  /**
   * v2 (evidence-first): вердикты доз из concentrationService. Когда переданы,
   * актив-бонус считается по вердикту, а не по голой позиции/категории.
   */
  activeSignals?: ActiveEvidenceSignal[];
  /**
   * Семейство продукта: 'face' (кожа) или 'hair' (волосы).
   * Когда 'hair': комедогенность не штрафуется (не релевантна для волос),
   * hero-активы заменяются на hair-relevant (протеины, масла, скальп-активы),
   * бонус за мягкую формулу учитывает волос-специфичные паттерны.
   */
  productFamily?: 'face' | 'hair';
  /** Конкретная категория анализатора (spf, cleanser, eye_cream, face_oil и т.д.). */
  productType?: string;
}

export interface UniversalScoreBreakdown {
  score: number;
  parts: Record<string, number>;
  notes: string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function parseDeclaredPct(raw?: string | null): number | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  const ppm = value.match(/^([\d.]+)\s*ppm$/);
  if (ppm) return parseFloat(ppm[1]) / 10000;
  const pct = value.match(/^([\d.]+)\s*%$/);
  if (pct) return parseFloat(pct[1]);
  return null;
}

function isMarketingEntry(entry: IngredientDBEntry | null | undefined): boolean {
  return Boolean(entry?.rating === 'warning' && entry?.notes?.includes('Маркетинг'));
}

function matchesAny(name: string, markers: string[]): boolean {
  return markers.some((marker) => name.includes(marker));
}

function isHeroActive(name: string): boolean {
  return (
    HERO_ACTIVE_MARKERS.includes(name) ||
    HERO_ACTIVE_PREFIXES.some((prefix) => name.startsWith(prefix))
  );
}

function isHairHeroActive(name: string): boolean {
  return (
    HAIR_HERO_MARKERS.includes(name) || HAIR_HERO_PREFIXES.some((prefix) => name.startsWith(prefix))
  );
}

function isPenetratingHairOil(name: string): boolean {
  return HAIR_PENETRATING_OIL_MARKERS.some((marker) => name.includes(marker));
}

/**
 * «Hydrolyzed» — не всегда протеин. Гидролизованная гиалуроновая кислота —
 * увлажнитель, гидролизованная губка — эксфолиант, кукурузный крахмал —
 * полимер. Раньше любое имя, начинающееся с hydrolyzed, давало PROTEIN_BONUS
 * +6: гидратирующий пэд получал «барьерную» надбавку как протеиновая маска.
 */
const PROTEIN_MARKERS = [
  'keratin',
  'collagen',
  'elastin',
  'wheat protein',
  'soy protein',
  'rice protein',
  'silk',
  'oat protein',
  'vegetable protein',
  'pea protein',
  'milk protein',
  'quinoa protein',
  'yeast polypeptide',
];

function isHydrolyzedProtein(name: string): boolean {
  return name.startsWith('hydrolyzed') && PROTEIN_MARKERS.some((marker) => name.includes(marker));
}

/**
 * Считает типонезависимый overallScore (0-100) по фактам формулы.
 * Детерминированная функция от (ingredients, dbMap) — тип продукта не участвует.
 */
export function computeUniversalOverallScoreBreakdown(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
  options?: UniversalScoreOptions,
): UniversalScoreBreakdown {
  const parts: Record<string, number> = { base: BASE_SCORE };
  const notes: string[] = [];
  const isHair = options?.productFamily === 'hair';
  const productType = options?.productType?.toLowerCase();

  if (!dbMap || ingredients.length === 0) {
    return { score: BASE_SCORE, parts, notes: ['no-db-or-empty'] };
  }

  const resolved = ingredients.map((ing) => {
    const key = cleanName(ing.name);
    const entry = dbMap.get(key) ?? null;
    return { ing, entry, name: key, position: ing.position };
  });

  // ── Активы (v2: evidence-first) ─────────────────────────────
  let rawActiveBonus = 0;
  let activeCount = 0;
  let heroBonus = 0;
  let firstActivePosition: number | null = null;
  /**
   * Разные hero-активы в начале списка. Один ниацинамид — сильная формула,
   * но не «почти эталон»: 10/10 требует широты доказательств (два независимых
   * hero-актива) или полноценной UV-системы. Раньше хватало одного, и 10/10
   * получали простые монo-активные сыворотки (аудит 24.10.2026).
   */
  const earlyHeroNames = new Set<string>();
  const positionByName = new Map(resolved.map((r) => [r.name, r.position]));
  const entryByName = new Map(resolved.map((r) => [r.name, r.entry]));
  const signals = options?.activeSignals;

  if (signals && signals.length > 0) {
    // Бонус по вердикту дозы: позиция — только tie-breaker для hero.
    for (const s of signals) {
      const key = cleanName(s.name);
      const entry = entryByName.get(key) ?? null;
      // v2: bulk-ингредиенты дают бонус только при явно заявленной рабочей
      // дозе; спекулятивные сигналы без DB-опоры — никогда.
      const declaredWorking =
        s.source === 'declared_by_brand' &&
        (s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range');
      const eligible =
        declaredWorking || (entry != null && !BULK_SCORE_CATEGORIES.has(entry.category));
      const bonus = !eligible
        ? 0
        : s.verdict === 'above_effective_threshold'
          ? 12
          : s.verdict === 'possible_working_range'
            ? 7
            : s.verdict === 'insufficient_data' && s.lowDoseActive
              ? 4
              : s.verdict === 'below_likely_threshold'
                ? 1
                : 0;
      if (bonus > 0) {
        rawActiveBonus += bonus;
        activeCount += 1;
      }
      const pos = positionByName.get(key);
      if (firstActivePosition === null && pos != null) firstActivePosition = pos;
      if (
        (isHair ? isHairHeroActive(key) : isHeroActive(key)) &&
        pos != null &&
        pos <= 2 &&
        (s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range')
      ) {
        earlyHeroNames.add(key);
      }
      if (
        heroBonus === 0 &&
        (isHair ? isHairHeroActive(key) : isHeroActive(key)) &&
        pos != null &&
        pos <= 2 &&
        (s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range')
      ) {
        heroBonus = HERO_ACTIVE_BONUS;
        notes.push(`hero-active: ${key}`);
      }
    }
  } else {
    // Legacy-fallback для вызовов без signals.
    for (const { entry, name, position, ing } of resolved) {
      if (!entry || ing.isMarketing || isMarketingEntry(entry)) continue;
      if (name === 'water' || name === 'aqua' || name === 'mineral water') continue;
      // For hair: panthenol is a legitimate hero active, not a deny-list ingredient.
      // ACTIVE_DENY_NAMES was designed for face scoring where panthenol is just a
      // base humectant, but for hair it's a key conditioning/strengthening agent.
      if (!isHair && ACTIVE_DENY_NAMES.includes(name)) continue;
      if (isHair && (name === 'hyaluronic acid' || name === 'hydrolyzed hyaluronic acid')) continue;

      // Hair: check if this is a hair hero active BEFORE the category gate.
      // Many hair heroes (hydrolyzed proteins, ceramides, botanical oils) have
      // categories like 'protein', 'emollient', 'botanical' that are NOT in
      // ACTIVE_CATEGORIES. Without this bypass they'd never reach the hero check.
      if (isHair && isHairHeroActive(name) && position <= 2 && heroBonus === 0) {
        heroBonus = HERO_ACTIVE_BONUS;
        earlyHeroNames.add(name);
        notes.push(`hair-hero-active: ${name}`);
        // Still count as active for diversity/position bonuses
        rawActiveBonus += ACTIVE_EARLY_BONUS;
        activeCount += 1;
        if (firstActivePosition === null) firstActivePosition = position;
        continue;
      }

      const isActive =
        ACTIVE_CATEGORIES.has(entry.category) &&
        entry.rating !== 'bad' &&
        entry.rating !== 'warning';
      if (isActive) {
        rawActiveBonus += position <= ACTIVE_EARLY_POS ? ACTIVE_EARLY_BONUS : ACTIVE_LATE_BONUS;
        activeCount += 1;
        if (firstActivePosition === null) firstActivePosition = position;
        const heroCheck = isHair ? isHairHeroActive(name) : isHeroActive(name);
        if (heroCheck && position <= 2) earlyHeroNames.add(name);
        if (heroBonus === 0 && heroCheck && position <= 2) {
          heroBonus = HERO_ACTIVE_BONUS;
          notes.push(`hero-active: ${name}`);
        }
        continue;
      }

      const declaredPct = parseDeclaredPct(options?.declaredConcentrations?.[position]);
      if (
        declaredPct != null &&
        entry.minEffectivePct != null &&
        declaredPct >= entry.minEffectivePct
      ) {
        rawActiveBonus += ACTIVE_EARLY_BONUS;
        activeCount += 1;
        if (firstActivePosition === null) firstActivePosition = position;
        notes.push(`declared-active: ${name} ${declaredPct}%`);
      }
    }
  }

  // Diminishing returns вместо штрафа разбавления: богатые формулы выходят
  // на потолок мягко, без наказания за количество активов.
  void ACTIVE_DILUTION_REMOVED;
  const activeBonus = ACTIVE_BONUS_CAP * Math.tanh(rawActiveBonus / ACTIVE_BONUS_CAP);
  const diversityBonus = activeCount >= 3 ? ACTIVE_DIVERSITY_BONUS : 0;
  parts.actives = Math.max(0, Math.round(activeBonus + diversityBonus + heroBonus));

  // ── Поддержка базы (увлажнители/эмоленты/успокаивающие/ботаника/антиоксиданты/мягкие ПАВ) ──
  let supportBonus = 0;
  for (const { entry, name, position, ing } of resolved) {
    if (!entry || ing.isMarketing || isMarketingEntry(entry)) continue;
    if (name === 'water' || name === 'aqua' || name === 'mineral water') continue;
    // ENG-09: силиконы на коже — инертная окклюзивная база, а не «поддержка,
    // дающая бонус мягкой формулы» (силиконовый праймер получал gentle +0.8).
    // На волосах силиконы — рабочий кондиционер (isHairSupport ниже).
    // BHT — технологический консервант-антиоксидант, не уход.
    const isSilicone = /(?:methicone|siloxane|silsesquioxane|silanol|dimethiconol)/i.test(name);
    if (!isHair && (isSilicone || name === 'bht' || name === 'bha')) continue;
    const isSupport =
      (SUPPORT_CATEGORIES.has(entry.category) && entry.rating !== 'bad') ||
      ACTIVE_DENY_NAMES.includes(name) ||
      MILD_SURFACTANT_MARKERS.includes(name);
    // Hair: silicones and proteins are functional support (conditioning, sealing)
    const isHairSupport =
      isHair &&
      (entry.category === 'silicone' ||
        entry.category === 'protein' ||
        name.startsWith('hydrolyzed')) &&
      entry.rating !== 'bad';
    if (!isSupport && !isHairSupport) continue;
    const tier = position <= 2 ? 0 : position <= 6 ? 1 : 2;
    supportBonus += SUPPORT_BONUS_BY_TIER[tier];
  }
  parts.support = Math.min(supportBonus, SUPPORT_BONUS_CAP);

  // ── Барьерные липиды / протеины / катионные кондиционеры ─────
  let barrierBonus = 0;
  let proteinCount = 0;
  let hasCationic = false;
  let hasOilPhase = false;
  let penetratingOilCount = 0;
  for (const { name } of resolved) {
    if (name.startsWith('ceramide')) barrierBonus += CERAMIDE_BONUS;
    if (name === 'cholesterol') barrierBonus += CHOLESTEROL_BONUS;
    if (isHydrolyzedProtein(name)) proteinCount += 1;
    if (CATIONIC_CONDITIONER_MARKERS.includes(name)) hasCationic = true;
    if (matchesAny(name, OIL_PHASE_MARKERS)) hasOilPhase = true;
    if (isHair && isPenetratingHairOil(name)) penetratingOilCount += 1;
  }
  // Композитный барьерный бонус: 3+ церамида + холестерин = полноценный
  // барьерный комплекс (CeraVe-формула). Значительно сильнее суммы отдельных.
  const ceramideCount = resolved.filter(({ name }) => name.startsWith('ceramide')).length;
  const hasCholesterol = resolved.some(({ name }) => name === 'cholesterol');
  const hasPhytosphingosine = resolved.some(({ name }) => name === 'phytosphingosine');
  if (ceramideCount >= 3 && (hasCholesterol || hasPhytosphingosine)) {
    barrierBonus += 10;
    notes.push('triple-ceramide-barrier-complex');
  }
  const proteinOverload = proteinCount >= 3 && !hasOilPhase ? PROTEIN_OVERLOAD_PENALTY : 0;
  // Hair: penetrating oils bonus (nourishing the cortex is a core hair benefit)
  const penetratingOilBonus =
    isHair && penetratingOilCount > 0 ? Math.min(penetratingOilCount * 4, 8) : 0;
  parts.barrier =
    Math.min(barrierBonus, CERAMIDE_BONUS_CAP) +
    (proteinCount > 0 ? PROTEIN_BONUS : 0) +
    (hasCationic ? CATIONIC_BONUS : 0) +
    penetratingOilBonus;

  // ── Моющая система: мягкая без жёстких ПАВ ───────────────────
  let harshPenalty = 0;
  const harshPenalizedNames = new Set<string>();
  let hasSurfactant = false;
  let hasMild = false;
  let firstMildSurfactantPos: number | null = null;
  for (const { entry, name, position } of resolved) {
    const isSurfactant = entry?.category === 'surfactant' || MILD_SURFACTANT_MARKERS.includes(name);
    if (isSurfactant) hasSurfactant = true;
    if (MILD_SURFACTANT_MARKERS.includes(name)) {
      hasMild = true;
      if (firstMildSurfactantPos === null) firstMildSurfactantPos = position;
    }
    const harshness = HARSH_SURFACTANTS[name];
    if (harshness === 'high') {
      harshPenalty += HARSH_HIGH_PENALTY;
      harshPenalizedNames.add(name);
    } else if (harshness === 'medium') {
      harshPenalty += HARSH_MEDIUM_PENALTY;
      harshPenalizedNames.add(name);
    }
  }

  // v2 (WP5): контактно-осознанный harsh-штраф. Наличие ПАВ-системы выводится
  // из самой формулы (rinse-off сигнал), поэтому SLS в шампуне наказывается
  // мягче, чем тот же SLS в leave-on-подобной архитектуре. Тип продукта не входит.
  const rinseOffLikelihood = hasSurfactant ? (hasMild ? 0.9 : 0.7) : 0;
  harshPenalty = Math.round(harshPenalty * (1 - 0.5 * rinseOffLikelihood));

  // ── UV-фильтры: покрытие и стабильность ──────────────────────
  let uvBonus = 0;
  let uvPenalty = 0;
  const uv = buildUVAnalysis(ingredients, dbMap);
  // ENG-10: моно-ZnO — широкий спектр (UVA+UVB) по физике фильтра, а не
  // «ноль бонуса»: минеральный моно-фильтр получает частичный UV-бонус.
  // Многофильтровые системы по-прежнему ценнее (полный бонус от 2 фильтров).
  const monoMineralBroad =
    uv?.filters.length === 1 &&
    uv.filters[0].type === 'mineral' &&
    uv.filters[0].uva &&
    uv.filters[0].uvb;
  if (uv?.hasUVFilters && (uv.filters.length >= UV_MIN_FILTERS_FOR_BONUS || monoMineralBroad)) {
    const hasUvb = uv.filters.some((f) => f.uvb);
    const hasUva = uv.filters.some((f) => f.uva);
    uvBonus +=
      uv.filters.length >= UV_MIN_FILTERS_FOR_BONUS && hasUvb && hasUva
        ? UV_BROAD_BONUS
        : UV_PARTIAL_BONUS;
    const allStableOrMineral = uv.filters.every((f) => f.stable || f.type === 'mineral');
    if (allStableOrMineral) uvBonus += UV_STABLE_BONUS;

    const hasAvobenzone = uv.filters.some(
      (f) => f.name.toLowerCase() === 'avobenzone' && !f.stable,
    );
    // Проверяем стабилизаторы авобензона через UV-реестр (не только октокрилен)
    const hasStabilizer = resolved.some(({ name }) => {
      const reg = findUvFilter(name);
      return reg?.stability?.stabilizesAvobenzone === true;
    });
    if (hasAvobenzone && !hasStabilizer) {
      uvPenalty = USTABILIZED_AVOBENZONE_PENALTY;
      notes.push('unstabilized avobenzone');
    }

    // Бонус за многофильтровую формулу (3+ и 4+ фильтров)
    const filterCount = uv.filters.length;
    if (filterCount >= 3) uvBonus += UV_MULTI_FILTER_BONUS;
    if (filterCount >= 4) uvBonus += UV_ELITE_FILTER_BONUS;
  }
  parts.uv = uvBonus;
  parts.mildSystem =
    hasSurfactant &&
    hasMild &&
    harshPenalty === 0 &&
    parts.uv === 0 &&
    productType !== 'spf' &&
    productType !== 'hair_spf' &&
    (productType === 'cleanser' ||
      productType === 'shampoo' ||
      (firstMildSurfactantPos !== null && firstMildSurfactantPos <= 5))
      ? MILD_SYSTEM_BONUS
      : 0;

  /**
   * Без доказанного активного ядра (лечебный актив в первых 12 позициях)
   * вклад гумектантов и успокаивающих в «активы» ограничен 12 из 24.
   * Иначе гидратирующий пэд/эссенция из воды, глицерина и пантенола упиралась
   * в 9–10 в одном балле с кислотным тонером и церамидным кремом: тот же класс,
   * что O-01 из аудита 24.10.2026. UV-система считается активным ядром
   * санскрина и под кап не попадает.
   */
  const TREATMENT_ACTIVE_RE =
    /niacinamide|retinol|retinal|ascorbic|glycolic|lactic|salicylic|salicylate|mandelic|azelaic|tranexamic|peptide|bakuchiol|centella|madecassoside/i;
  const hasTreatmentActive = resolved.some(
    ({ name, position }) => position < 12 && TREATMENT_ACTIVE_RE.test(name),
  );
  if (!isHair && parts.uv < UV_BROAD_BONUS && !hasTreatmentActive) {
    parts.actives = Math.min(parts.actives, 12);
  }

  // ── Бонус-сжатие: когда формула набирает слишком много бонусов из разных категорий ──
  const rawBonusTotal = parts.actives + parts.support + parts.barrier + parts.mildSystem + parts.uv;
  const bonusExcess = Math.max(0, rawBonusTotal - BONUS_COMPRESSION_THRESHOLD);
  const bonusCompression = Math.round(bonusExcess * (1 - BONUS_COMPRESSION_FACTOR));

  // ── Штрафы за раздражители ───────────────────────────────────
  let alcoholPenalty = 0;
  let fragrancePenalty = 0;
  let allergenPenalty = 0;
  let warningPenalty = 0;
  let comedogenicPenalty = 0;
  let unknownPenalty = 0;
  let comboPenalty = 0;

  const hasSoother = resolved.some(({ name }) => SOOTHER_MARKERS.includes(name));
  const hasCeramide = resolved.some(({ name }) => name.startsWith('ceramide'));
  const earlyAcid = resolved.some(
    ({ name, position }) => ACID_MARKERS.includes(name) && position <= 2,
  );
  const earlyAlcohol = resolved.some(
    ({ name, position }) => ALCOHOL_DENAT_NAMES.includes(name) && position <= 2,
  );
  // Спирт + кислота в первой тройке без успокаивающих — агрессивная связка.
  if (earlyAcid && earlyAlcohol && !hasSoother) {
    comboPenalty = ACID_ALCOHOL_COMBO_PENALTY;
    notes.push('acid + early alcohol without soothers');
  }
  // Ретинол в первых позициях без успокаивающей/барьерной поддержки И без
  // спиртового растворителя — «чистый ретинол в масле», самый агрессивный кейс.
  // ENG-10: окно расширено до топ-5 (позиция <= 4): ретинол на 3-й позиции
  // раньше ускользал от штрафа и получал бонус «мягкой формулы».
  const hasAlcoholDenat = resolved.some(({ name }) => ALCOHOL_DENAT_NAMES.includes(name));
  const RETINOID_NAMES = [
    'retinol',
    'retinal',
    'retinyl palmitate',
    'retinyl acetate',
    'tretinoin',
    'adapalene',
    'hydroxypinacolone retinoate',
  ];
  const hasRetinoid = resolved.some(({ name }) => RETINOID_NAMES.includes(name));
  const hasEarlyRetinol = resolved.some(
    ({ name, position }) => (name === 'retinol' || name === 'retinal') && position <= 4,
  );
  if (hasEarlyRetinol && !hasSoother && !hasCeramide && !hasAlcoholDenat) {
    comboPenalty += RETINOL_NO_SOOTHER_PENALTY;
    notes.push('early retinol without soothers');
  }
  // Кислотная перегрузка: ≥3 кислот без ≥2 успокаивающих — агрессивная формула.
  const acidCount = resolved.filter(
    ({ name }) => ACID_MARKERS.includes(name) || name === 'gluconolactone',
  ).length;
  const sootherCount = resolved.filter(({ name }) => SOOTHER_MARKERS.includes(name)).length;
  if (acidCount >= 3 && sootherCount < 3) {
    comboPenalty += ACID_OVERLOAD_PENALTY;
    notes.push(`acid overload: ${acidCount} acids, ${sootherCount} soothers`);
  }

  for (const { entry, name, position, ing } of resolved) {
    // Спирт
    if (ALCOHOL_DENAT_NAMES.includes(name)) {
      // Спирт функционален в санскринах (текстура/распределяемость) —
      // снижаем пенальти когда присутствуют UV-фильтры.
      const hasUvFilters = (parts.uv ?? 0) > 0;
      const spfDiscount = hasUvFilters ? ALCOHOL_SPF_DISCOUNT : 1;
      if (firstActivePosition !== null && position < firstActivePosition) {
        alcoholPenalty =
          activeCount >= 3
            ? ALCOHOL_BEFORE_ACTIVE_WITH_ACTIVES_PENALTY
            : ALCOHOL_BEFORE_ACTIVE_PENALTY;
        alcoholPenalty = Math.round(alcoholPenalty * spfDiscount);
      } else if (position <= 2) {
        // Спирт после hero-актива — частично оправдан как растворитель.
        if (heroBonus > 0 && firstActivePosition !== null) {
          alcoholPenalty = ALCOHOL_EARLY_WITH_ACTIVES_PENALTY;
        } else {
          alcoholPenalty =
            activeCount >= 3 ? ALCOHOL_EARLY_WITH_ACTIVES_PENALTY : ALCOHOL_EARLY_PENALTY;
        }
        alcoholPenalty = Math.round(alcoholPenalty * spfDiscount);
      } else if (position === 3) {
        alcoholPenalty = Math.round(ALCOHOL_POS3_PENALTY * spfDiscount);
      } else {
        alcoholPenalty = Math.round(ALCOHOL_LATE_PENALTY * spfDiscount);
      }
      continue;
    }

    if (FRAGRANCE_NAMES.includes(name)) {
      fragrancePenalty = FRAGRANCE_PENALTY;
      continue;
    }

    if (!entry) {
      unknownPenalty += UNKNOWN_PENALTY;
      continue;
    }

    if (entry.allergenFlag === true && !FRAGRANCE_NAMES.includes(name)) {
      allergenPenalty += ALLERGEN_PENALTY;
    }

    // Комедогенность в верхней части списка (только для face — для волос не релевантна)
    if (!isHair && (entry.comedogenic ?? 0) >= 4 && position <= 5) {
      comedogenicPenalty += COMEDOGENIC_PENALTY;
    }

    // Warning-рейтинг (консерванты типа феноксиэтанола не штрафуем — они стандарт;
    // жёсткие ПАВ уже наказаны по списку harsh — без двойного счёта;
    // экологические REACH-компоненты и не-раздражающие региональные баны не
    // штрафуем как кожные раздражители).
    // Аэрозольные пропелленты — функциональный формат доставки: пенальти × 0.5.
    const isPropellant = AEROSOL_PROPELLANT_NAMES.includes(name);
    const regCls = classifyIngredientRegulatoryTier(entry, name);
    const skipWarningForRegTier =
      regCls?.tier === 'eco_restricted' ||
      (regCls?.tier === 'regional_eu_ban' && !regCls.triggersSensitiveSkin);
    if (
      entry.rating === 'warning' &&
      entry.category !== 'preservative' &&
      !ing.isMarketing &&
      !harshPenalizedNames.has(name) &&
      !skipWarningForRegTier
    ) {
      warningPenalty += isPropellant ? Math.round(WARNING_PENALTY * 0.5) : WARNING_PENALTY;
    }
  }

  allergenPenalty = Math.min(allergenPenalty, ALLERGEN_PENALTY_CAP);
  warningPenalty = Math.min(warningPenalty, WARNING_PENALTY_CAP);
  comedogenicPenalty = Math.min(comedogenicPenalty, COMEDOGENIC_PENALTY_CAP);
  unknownPenalty = Math.min(unknownPenalty, UNKNOWN_PENALTY_CAP);

  // Категорийная чувствительность зоны вокруг глаз: спирт, отдушки и аллергены
  // штрафуются строже, т.к. периорбитальная кожа тоньше и реактивнее.
  if (productType === 'eye_cream') {
    alcoholPenalty = Math.round(alcoholPenalty * 1.4);
    fragrancePenalty = Math.round(fragrancePenalty * 1.4);
    allergenPenalty = Math.min(Math.round(allergenPenalty * 1.3), ALLERGEN_PENALTY_CAP + 2);
  }

  // ── Hair-specific: silicone buildup penalty ──────────────────
  // Non-soluble silicones without clarifying agents = buildup risk for hair.
  // This is a hair-specific concern not captured by face scoring.
  let siliconeBuildupPenalty = 0;
  if (isHair) {
    const NON_SOLUBLE_SILICONE_MARKERS = [
      'dimethicone',
      'dimethiconol',
      'cyclopentasiloxane',
      'cyclohexasiloxane',
      'phenyl trimethicone',
    ];
    const CLARIFYING_MARKERS = ['tetrasodium edta', 'trisodium edta', 'citric acid', 'acetic acid'];
    let nonSolubleSiliconeCount = 0;
    let hasClarifying = false;
    for (const { name, entry } of resolved) {
      if (
        NON_SOLUBLE_SILICONE_MARKERS.some((m) => name.includes(m)) ||
        (entry?.category === 'silicone' && entry?.waterSoluble === false)
      ) {
        nonSolubleSiliconeCount += 1;
      }
      if (CLARIFYING_MARKERS.includes(name)) hasClarifying = true;
    }
    // Penalty only when multiple non-soluble silicones AND no clarifying agents
    if (nonSolubleSiliconeCount >= 2 && !hasClarifying) {
      siliconeBuildupPenalty = Math.min(nonSolubleSiliconeCount * 3, 9);
      notes.push(`silicone buildup: ${nonSolubleSiliconeCount} non-soluble without clarifying`);
    }
  }
  const rawIrritant =
    harshPenalty +
    alcoholPenalty +
    fragrancePenalty +
    allergenPenalty +
    warningPenalty +
    comedogenicPenalty +
    proteinOverload +
    siliconeBuildupPenalty;
  // Структурные связки (combo) учитываются сверх капа: это не «набор» раздражителей,
  // а целостный признак агрессивной архитектуры формулы.
  parts.irritants = -(Math.min(rawIrritant, IRRITANT_POOL_CAP) + comboPenalty);
  parts.unknown = -unknownPenalty;
  parts.uvPenalty = -uvPenalty;
  parts.bonusCompression = -bonusCompression;

  // «Чистая мягкая формула»: ноль штрафных сигналов + богатая поддержка базы.
  // ENG-10: ретиноиды не бывают «мягкой формулой» — чистый ретинол в сквалане
  // получал gentle-бонус, потому что не попадал в окно раннего ретинола.
  const isGentleFormula =
    rawIrritant === 0 &&
    comboPenalty === 0 &&
    unknownPenalty === 0 &&
    !hasRetinoid &&
    parts.support >= GENTLE_MIN_SUPPORT;
  parts.gentle = isGentleFormula ? GENTLE_FORMULA_BONUS : 0;

  let score =
    parts.base +
    parts.actives +
    parts.support +
    parts.barrier +
    parts.mildSystem +
    parts.uv +
    parts.irritants +
    parts.unknown +
    parts.uvPenalty +
    parts.bonusCompression +
    parts.gentle;

  // 4-уровневая регуляторная модель:
  //   Tier 1 (`banned_health`): острые запреты Annex II (ртуть, гидрохинон,
  //     бензол, бораты, чистый D4…) -> жёсткий потолок 20/100 (2/10).
  //   Tier 2 (`regional_eu_ban`): региональные / недавние запреты ЕС (Lilial,
  //     Lyral, 4-MBC, Pentasodium Pentetate, OTC-активы ZPT/Ketoconazole) ->
  //     умеренный потолок 60/100 (5–6/10) или 75/100 для OTC hair-hero.
  //   Tier 3 (`eco_restricted`): REACH экология (Cyclomethicone, D5, D6) ->
  //     0 штрафа к кожной безопасности.
  const regionalEntries = resolved
    .map(({ entry, name, position }) => ({
      name,
      position,
      cls: isRegionalEuBanned(entry, name) ? classifyIngredientRegulatoryTier(entry, name) : null,
    }))
    .filter(
      (
        item,
      ): item is {
        name: string;
        position: number;
        cls: NonNullable<ReturnType<typeof classifyIngredientRegulatoryTier>>;
      } => item.cls !== null,
    );

  if (regionalEntries.length > 0) {
    let regionalCap = 100;
    for (const { name, position, cls } of regionalEntries) {
      const isHairHeroOtc =
        isHair && cls.hairHeroCap != null && isHairHeroActive(name) && position <= 4;
      const cap = isHairHeroOtc ? cls.hairHeroCap! : (cls.scoreCap ?? RESTRICTED_SCORE_CAP);
      regionalCap = Math.min(regionalCap, cap);
    }
    if (score > regionalCap) {
      score = regionalCap;
      notes.push('regional eu ban cap');
    }
  } else {
    // Legacy fallback for any explicit RESTRICTED_MARKERS not classified above
    const hasRestricted = resolved.some(({ name }) => matchesAny(name, RESTRICTED_MARKERS));
    if (hasRestricted) {
      const restrictedIsHairHero =
        isHair &&
        resolved.some(
          ({ name, position }) =>
            matchesAny(name, RESTRICTED_MARKERS) && isHairHeroActive(name) && position <= 4,
        );
      const cap = restrictedIsHairHero ? RESTRICTED_HAIR_HERO_CAP : RESTRICTED_SCORE_CAP;
      score = Math.min(score, cap);
      notes.push(restrictedIsHairHero ? 'restricted hair-hero cap' : 'restricted ingredient cap');
    }
  }

  if (resolved.some(({ entry, name }) => isHardHealthBanned(entry, name))) {
    score = Math.min(score, PROHIBITED_SCORE_CAP);
    notes.push('prohibited ingredient cap');
  }

  // A1: курируемый канцероген (IARC Group 1 / формальдегид-релизер) — серьёзный
  // safety-сигнал, который регуляторный rating COSING не отражает (Active→good, из-за
  // чего ветки `rating === 'bad'` никогда не срабатывали). Ставим жёсткий потолок
  // по образцу ограниченных ингредиентов. endocrineDisruptor НАМЕРЕННО не штрафуем:
  // это «под наблюдением», а штраф обрушил бы балл SPF-средств (см. goldenDataset).
  if (resolved.some(({ entry }) => entry?.carcinogenFlag === true)) {
    score = Math.min(score, CARCINOGEN_SCORE_CAP);
    notes.push('carcinogen cap');
  }

  /**
   * «Почти эталон» (95 → 10/10) требует хотя бы одного hero-актива у начала
   * списка (или UV-фильтров — для санскрина активы и есть фильтры).
   *
   * Без этого потолка на 95 забераются формулы, у которых максимум МЯГКОСТИ, а
   * не качества: простейший несмываемый уход «вода + алоэ + жирный спирт +
   * бегентримония + глицерин + масло ши» не содержит ни одного доказанного
   * актива и не может стоить 10/10 в категории, где ждут защиту от жара и
   * протеины (кейс goldenDataset «Silicone-Free Curly Leave-in»). Всплыло
   * 15.10.2026 после исправления нормализации имён со скобками: с ложного
   * «неизвестного ингредиента» снялся штраф −1, и без активов формула
   * запрыгнула на потолок.
   *
   * UV-бонус засчитывается как «актив»: для санскрина фильтры и есть работающая
   * часть формулы, и его нельзя резать этим правилом.
   */
  const hasCategoryCoreHero =
    productType === 'cleanser' || productType === 'shampoo'
      ? parts.mildSystem > 0
      : productType === 'face_oil' || productType === 'hair_oil'
        ? detectLipidOilSystem(ingredients, dbMap).isOilBasedTop5
        : productType === 'conditioner' || productType === 'hair_mask'
          ? detectHairConditioningSystem(ingredients, dbMap).hasConditioningCore
          : productType === 'styling'
            ? detectStylingSystem(ingredients, dbMap).hasStylingAgents
            : false;

  const hasHeroEvidence = heroBonus > 0 || parts.uv > 0 || hasCategoryCoreHero;
  if (!hasHeroEvidence && score > ELITE_REQUIRES_ACTIVE_CAP) {
    score = ELITE_REQUIRES_ACTIVE_CAP;
    notes.push('no hero active: elite cap');
  }

  /**
   * 10/10 — «редкий почти эталонный»: требуем ШИРОТУ доказательств и хотя бы
   * одно явное доказательство дозы/UV. Два ранних hero без раскрытых
   * концентраций — сильная формула (9/10), но не «почти эталон»: Nioxin
   * из 9 компонентов упирался в 10 в одном балле с 6-фильтровым санскрином.
   */
  const hasDeclaredWorkingSignal =
    signals?.some(
      (s) =>
        s.source === 'declared_by_brand' &&
        (s.verdict === 'above_effective_threshold' || s.verdict === 'possible_working_range'),
    ) ?? false;
  const eliteBreadth = parts.uv >= UV_BROAD_BONUS || earlyHeroNames.size >= 2;
  const eliteEvidence = parts.uv >= UV_BROAD_BONUS || hasDeclaredWorkingSignal;
  if (score > ELITE_REQUIRES_ACTIVE_CAP && !(eliteBreadth && eliteEvidence)) {
    score = ELITE_REQUIRES_ACTIVE_CAP;
    notes.push('elite needs breadth + declared evidence: cap');
  }

  // R3 Rule A: формулы с ранним Alcohol Denat. (топ-3), pregnancy-caution
  // компонентами (салицилаты, парабены, спорные хим. УФ-фильтры) или
  // высококонцентрированной несмываемой кислотой не получают 10/10 (кап ≤ 94).
  const PARABEN_CAUTION_RE = /\b(?:methyl|ethyl|propyl|butyl|isobutyl|isopropyl)paraben\b/i;
  const isLeaveOnFormula =
    !isHair &&
    !['cleanser', 'shampoo', 'conditioner', 'hair_mask', 'scalp_scrub', 'mask'].includes(
      productType ?? '',
    );
  const hasTop3AlcoholDenat = resolved.some(
    ({ name, position }) => ALCOHOL_DENAT_NAMES.includes(name) && position <= 2,
  );
  const hasPregnancyCautionInFormula = resolved.some(
    ({ ing, entry, name }) =>
      isPregnancyCautionIngredient(ing.name, entry ?? undefined) || PARABEN_CAUTION_RE.test(name),
  );
  const hasHighPotencyLeaveOnAcid =
    isLeaveOnFormula &&
    resolved.some(({ name, position, ing }) => {
      if (ACID_MARKERS.includes(name) && position <= 4) return true;
      if (name === 'salicylic acid') {
        const declared = parseDeclaredPct(
          options?.declaredConcentrations?.[position] ?? ing.concentration,
        );
        const sig = signals?.find((s) => cleanName(s.name) === 'salicylic acid');
        const pct = declared ?? sig?.estimatedPctValue ?? null;
        if (pct !== null && pct >= 2) return true;
      }
      return false;
    });
  if (
    score > ELITE_REQUIRES_ACTIVE_CAP &&
    (hasTop3AlcoholDenat || hasPregnancyCautionInFormula || hasHighPotencyLeaveOnAcid)
  ) {
    score = ELITE_REQUIRES_ACTIVE_CAP;
    notes.push('formula caution/potency: elite cap');
  }

  score = clamp(Math.round(score), 0, 95); // 95 = near-perfect; 100 reserved for impossible perfection
  return { score, parts, notes };
}

/**
 * Типонезависимый overallScore (0-100). ЕДИНСТВЕННЫЙ источник общего балла
 * для всех типов продукта: один и тот же INCI всегда даёт один и тот же балл.
 */
export function computeUniversalOverallScore(
  ingredients: Ingredient[],
  dbMap?: Map<string, IngredientDBEntry>,
  options?: UniversalScoreOptions,
): number {
  return computeUniversalOverallScoreBreakdown(ingredients, dbMap, options).score;
}

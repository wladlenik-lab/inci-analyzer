/**
 * QA-матрица брендов: реальные средства с проверенным составом.
 *
 * Назначение — не «ещё один набор фикстур», а доказательная база аудита:
 * по каждому средству здесь лежит то, что можно проверить снаружи приложения
 * (состав с сайта бренда/ритейлера, заявленная цель, раскрытые концентрации,
 * ограничения по беременности), и то, что анализатор обязан показать
 * (оси, архетип, коридор балла). Харнесс `scripts/qa-brand-matrix.ts`
 * прогоняет матрицу и падает на расхождении, а не «печатает красиво».
 *
 * Правила наполнения:
 *  - INCI копируется дословно из источника; при расхождении бренда и
 *    ритейлера приоритет у бренда, расхождение фиксируется в notes;
 *  - `declaredPct` заполняется ТОЛЬКО когда концентрацию публикует бренд
 *    или официальный ритейлер. `null` — «не раскрыта», и тогда проверяется
 *    вердикт («достаточно/недостаточно»), а не выдуманное число;
 *  - минимум два независимых источника на средство;
 *  - `verifiedAt` — дата, когда состав реально сверяли (не дата создания файла).
 *
 * Матрица наполняется волнами по типам средств: пока в ней не 90 записей,
 * `validateMatrix()` сообщает прогресс, а не притворяется, что покрытие полное.
 */

import type { ProductType } from '../types';
import { ALL_PRODUCT_TYPES } from '../constants/categories';
import { QA_MATRIX_DATA, QA_MATRIX_FORCED_IDS } from './qaBrandMatrixData';

export type BrandGroup = 'mass' | 'kbeauty' | 'pharmacy' | 'ru' | 'gap';

export interface MatrixBrand {
  id: string;
  name: string;
  group: BrandGroup;
}

/** 20 брендов кампании: 5 масс-маркет + 5 K-beauty + 5 аптечных + 5 РФ. */
export const QA_BRANDS: MatrixBrand[] = [
  { id: 'loreal', name: "L'Oréal Paris", group: 'mass' },
  { id: 'garnier', name: 'Garnier', group: 'mass' },
  { id: 'nivea', name: 'Nivea', group: 'mass' },
  { id: 'cerave', name: 'CeraVe', group: 'mass' },
  { id: 'neutrogena', name: 'Neutrogena', group: 'mass' },

  { id: 'roundlab', name: 'Round Lab', group: 'kbeauty' },
  { id: 'skin1004', name: 'Skin1004', group: 'kbeauty' },
  { id: 'celimax', name: 'Celimax', group: 'kbeauty' },
  { id: 'cosrx', name: 'COSRX', group: 'kbeauty' },
  { id: 'boj', name: 'Beauty of Joseon', group: 'kbeauty' },

  { id: 'lrp', name: 'La Roche-Posay', group: 'pharmacy' },
  { id: 'vichy', name: 'Vichy', group: 'pharmacy' },
  { id: 'bioderma', name: 'Bioderma', group: 'pharmacy' },
  { id: 'avene', name: 'Avène', group: 'pharmacy' },
  { id: 'uriage', name: 'Uriage', group: 'pharmacy' },

  { id: 'librederm', name: 'Librederm', group: 'ru' },
  { id: 'natura-siberica', name: 'Natura Siberica', group: 'ru' },
  { id: 'art-fact', name: 'Art&Fact', group: 'ru' },
  { id: 'mixit', name: 'Mixit', group: 'ru' },
  { id: 'vitex', name: 'Vitex', group: 'ru' },
];

export type MatrixSourceKind = 'brand' | 'retailer' | 'database' | 'regulatory' | 'project';

export interface MatrixSource {
  url: string;
  kind: MatrixSourceKind;
  accessedAt: string;
  note?: string;
}

/**
 * Ссылка на авторитетный источник по конкретному опасному/ограниченному
 * компоненту (запрещённый Annex II, канцероген, эндокринный дизраптор,
 * аллерген, UV-фильтр). Вердикт «это опасно» без такой ссылки — это
 * непроверяемое утверждение приложения, а не факт аудита.
 */
export type MatrixSafetyRefKind = 'CIR' | 'SCCS' | 'regulatory';

export interface MatrixSafetyRef {
  /** Имя ингредиента так, как оно стоит в составе. */
  name: string;
  url: string;
  kind: MatrixSafetyRefKind;
  accessedAt: string;
  note?: string;
}

export interface MatrixActive {
  /** INCI-имя так, как оно звучит в составе. */
  inci: string;
  /** Раскрытая концентрация в процентах; null — бренд её не публикует. */
  declaredPct: number | null;
  /** Зачем компонент в формуле: роль, а не маркетинговое обещание. */
  role: string;
  sourceUrl?: string;
  /**
   * False — число напечатано только в описании средства и его нет ни в списке
   * ингредиентов, ни в названии. Разбор видит список и название, поэтому для
   * таких доз требование «покажи то же число» не ставится: проверяется обратное —
   * что движок не выдаёт за бренд-дозу другое число. undefined/true — число
   * доступно разбору из входного текста.
   */
  declaredInInci?: boolean;
}

export interface MatrixProduct {
  id: string;
  brand: string;
  brandGroup: BrandGroup;
  name: string;
  categoryId: ProductType;
  /** Дословный INCI из источника. */
  inci: string;
  /** Что средство обещает на упаковке/странице бренда. */
  declaredClaims: string[];
  keyActives: MatrixActive[];
  ph: string | null;
  /**
   * UV-фильтры, распознанные по реестру: имя + раскрытый процент, если бренд
   * напечатал его в списке ингредиентов, и страница, где этот процент напечатан.
   */
  uvFilters?: { name: string; declaredPct: number | null; sourceUrl?: string }[];
  /**
   * Ссылки на CIR/SCCS/регуляторный источник по конкретным опасным компонентам
   * средства. Харнесс требует их наличия там, где анализатор вынес запрет,
   * канцероген, ЭД или аллерген-флаг.
   */
  safetyRefs?: MatrixSafetyRef[];
  /**
   * Расхождение публикации состава между доменами: что не нашлось в одном
   * источнике и что добавил другой. decision — чьё чтение стало корпусным.
   * Структурное поле нужно затем, чтобы «расхождение» нельзя было спрятать
   * в свободном тексте notes.
   */
  sourceDisagreement?: {
    missing: string[];
    extra: string[];
    decision: 'brand-wins' | 'database-wins';
    agreementPct?: number;
  };
  /** Факты, которые нужно проверить на экране (беременность, ограничения). */
  pregnancyFacts: string;
  safetyNotes: string;
  /**
   * Оси, которые обязана показать карточка средства. Элемент вида
   * `"soothing|scalp_soothing"` — альтернатива: достаточно любой из перечисленных
   * осей (у скальп-ухода успокоение живёт в двух разных осях в зависимости от
   * того, какие активы в формуле).
   */
  expectedAxes: string[];
  /**
   * Допустимые оси для блока «заявлено vs фактически». Он собирается из
   * названия/категории, поэтому допускаем несколько честных вариантов;
   * выход за список — это подмена назначения, а не вариативность.
   */
  expectedClaimAxes?: string[];
  /** Ожидаемая форма/назначение по словарю архетипов. */
  expectedArchetype: string;
  /** Честный коридор итогового балла 0–10 с обоснованием. */
  scoreCorridor: [number, number];
  corridorRationale: string;
  sources: MatrixSource[];
  verifiedAt: string;
  /** Продукт, на котором уже чинили дефект: гоняем в быстром vitest-наборе. */
  regression?: boolean;
  /** Средство добавлено только ради покрытия типа (редкая категория). */
  gapFiller?: boolean;
  notes?: string;
}

export interface MatrixValidation {
  errors: string[];
  warnings: string[];
  coverage: Record<string, number>;
  missingTypes: string[];
  brandCounts: Record<string, number>;
  total: number;
}

export const MATRIX_TARGET_TOTAL = 90;
export const MATRIX_MIN_PER_TYPE = 3;

export const QA_MATRIX_WAVE1: MatrixProduct[] = [
  // ─── ТОНЕРЫ (волна 1) ────────────────────────────────────────────────────
  {
    id: 'roundlab-1025-dokdo-toner',
    brand: 'Round Lab',
    brandGroup: 'kbeauty',
    name: '1025 Dokdo Toner',
    categoryId: 'toner',
    inci: 'Water, Butylene Glycol, Glycerin, Pentylene Glycol, Propanediol, Chondrus Crispus Extract, Saccharum Officinarum (Sugarcane) Extract, Sea Water, 1,2-Hexanediol, Protease, Betaine, Panthenol, Ethylhexylglycerin, Allantoin, Xanthan Gum, Disodium EDTA',
    declaredClaims: ['увлажнение', 'мягкое отшелушивание', 'успокоение'],
    keyActives: [
      {
        inci: 'Panthenol',
        declaredPct: null,
        role: 'успокоение, восстановление барьера',
        sourceUrl: 'https://www.ulta.com/p/1025-dokdo-toner-pimprod2052236?sku=2643237',
      },
      {
        inci: 'Allantoin',
        declaredPct: null,
        role: 'успокоение',
        sourceUrl: 'https://www.ulta.com/p/1025-dokdo-toner-pimprod2052236?sku=2643237',
      },
      {
        inci: 'Protease',
        declaredPct: null,
        role: 'ферментативное отшелушивание',
        sourceUrl: 'https://roundlab.com/products/1025-dokdo-toner',
      },
      {
        inci: 'Betaine',
        declaredPct: null,
        role: 'увлажнение',
        sourceUrl: 'https://roundlab.com/products/1025-dokdo-toner',
      },
    ],
    ph: null,
    pregnancyFacts:
      'Без ретиноидов, салициловой кислоты и эфирных масел; ограничений для беременности нет.',
    safetyNotes:
      'Без спирта и отдушки. Консервант — этилгексилглицерин. Фермент protease в конце списка: мягкое отшелушивание, не кислотный пилинг.',
    expectedAxes: ['hydration', 'soothing'],
    expectedClaimAxes: ['hydration', 'soothing'],
    expectedArchetype: 'тонер',
    scoreCorridor: [6, 8],
    corridorRationale:
      'Простая увлажняющая формула без кислот в рабочих концентрациях и без раздражителей: гликоли + пантенол/аллантоин/бетаин. Верхняя граница ниже 9, потому что «активного ядра» кроме успокоения нет.',
    sources: [
      {
        url: 'https://roundlab.com/products/1025-dokdo-toner',
        kind: 'brand',
        accessedAt: '2026-10-24',
        note: 'Full Ingredients на странице бренда',
      },
      {
        url: 'https://www.ulta.com/p/1025-dokdo-toner-pimprod2052236?sku=2643237',
        kind: 'retailer',
        accessedAt: '2026-10-24',
        note: 'INCI совпадает с брендом',
      },
    ],
    verifiedAt: '2026-10-24',
    regression: true,
  },
  {
    id: 'skin1004-centella-toning-toner',
    brand: 'Skin1004',
    brandGroup: 'kbeauty',
    name: 'Madagascar Centella Toning Toner',
    categoryId: 'toner',
    inci: 'Water, Dipropylene Glycol, Centella Asiatica Extract, 1,2-Hexanediol, Niacinamide, Sodium Citrate, Gluconolactone, Ethylhexylglycerin, Adenosine, Disodium EDTA, Dipotassium Glycyrrhizate, Betaine, Hyaluronic Acid, Carbomer, Tromethamine',
    declaredClaims: ['мягкое PHA-отшелушивание', 'успокоение', 'осветление'],
    keyActives: [
      {
        inci: 'Centella Asiatica Extract',
        declaredPct: null,
        role: 'успокоение, антиоксидант',
        sourceUrl: 'https://www.skin1004.com/products/skin1004-madagascar-centella-toning-toner',
      },
      {
        inci: 'Gluconolactone',
        declaredPct: null,
        role: 'PHA-отшелушивание',
        sourceUrl: 'https://www.skin1004.com/products/skin1004-madagascar-centella-toning-toner',
      },
      {
        inci: 'Niacinamide',
        declaredPct: null,
        role: 'осветление, контроль себума',
        sourceUrl: 'https://www.skin1004.com/products/skin1004-madagascar-centella-toning-toner',
      },
      {
        inci: 'Adenosine',
        declaredPct: null,
        role: 'анти-эйдж (сигнальная молекула)',
        sourceUrl: 'https://www.skin1004.com/products/skin1004-madagascar-centella-toning-toner',
      },
    ],
    ph: null,
    pregnancyFacts:
      'PHA и ниацинамид безопасны при беременности; ретиноидов и салициловой кислоты в составе нет.',
    safetyNotes:
      'Без отдушки и спирта. Глюконолактон — мягкий PHA, но концентрация не раскрыта: вердикт должен опираться на позицию в списке, а не на число.',
    expectedAxes: ['soothing', 'brightening', 'hydration'],
    expectedClaimAxes: ['soothing', 'exfoliation', 'brightening'],
    expectedArchetype: 'тонер',
    scoreCorridor: [6, 9],
    corridorRationale:
      'Центральный актив с успокаивающей репутацией + PHA + ниацинамид + аденозин, без спирта и отдушки. Потолок 9, но не 10: концентрации не раскрыты, а PHA в конце списка.',
    sources: [
      {
        url: 'https://www.skin1004.com/products/skin1004-madagascar-centella-toning-toner',
        kind: 'brand',
        accessedAt: '2026-10-24',
        note: 'Full Ingredients; официальный порядок начинается с Water',
      },
      {
        url: 'https://incidecoder.com/products/skin1004-madagascar-centella-toning-toner',
        kind: 'database',
        accessedAt: '2026-10-24',
        note: 'Вторичный источник: ставит Centella (84%) первым и указывает 84%, официальная страница процент не подтверждает',
      },
    ],
    verifiedAt: '2026-10-24',
    regression: true,
    sourceDisagreement: {
      missing: ['Centella Asiatica Extract 84% (так стоит в базе)'],
      extra: [],
      decision: 'brand-wins',
    },
    notes:
      'Расхождение источников: база заявляет 84% центеллы, официальный INCI — вода первой. Взяли официальный порядок; процент в данных не фиксируем.',
  },
  {
    id: 'cosrx-aha-bha-toner',
    brand: 'COSRX',
    brandGroup: 'kbeauty',
    name: 'AHA/BHA Clarifying Treatment Toner',
    categoryId: 'toner',
    inci: 'Water, Salix Alba (Willow) Bark Water, Pyrus Malus (Apple) Fruit Water, Butylene Glycol, 1,2-Hexanediol, Sodium Lactate, Glycolic Acid, Betaine Salicylate, Allantoin, Panthenol, Ethyl Hexanediol',
    declaredClaims: ['мягкое отшелушивание', 'выравнивание текстуры', 'контроль пор'],
    keyActives: [
      {
        inci: 'Glycolic Acid',
        declaredPct: null,
        role: 'AHA-отшелушивание',
        sourceUrl:
          'https://www.ulta.com/p/ahabha-clarifying-treatment-toner-xlsImpprod15641050?sku=2504908',
      },
      {
        inci: 'Betaine Salicylate',
        declaredPct: null,
        role: 'BHA-отшелушивание, поры',
        sourceUrl:
          'https://www.ulta.com/p/ahabha-clarifying-treatment-toner-xlsImpprod15641050?sku=2504908',
      },
      {
        inci: 'Allantoin',
        declaredPct: null,
        role: 'успокоение',
        sourceUrl:
          'https://www.ulta.com/p/ahabha-clarifying-treatment-toner-xlsImpprod15641050?sku=2504908',
      },
    ],
    ph: null,
    pregnancyFacts:
      'Бетаин салицилат — производное салициловой кислоты; концентрация не раскрыта. При беременности не запрещён, но требует врачебной консультации. Ретиноидов нет.',
    safetyNotes:
      'Кислотный тонер без раскрытых процентов и pH. Для ежедневного использования нужен SPF (прямое указание ритейлера).',
    expectedAxes: ['exfoliation'],
    expectedClaimAxes: ['exfoliation', 'sebum_control'],
    expectedArchetype: 'тонер',
    scoreCorridor: [5, 8],
    corridorRationale:
      'Рабочие AHA/BHA — плюс, но концентрации и pH не раскрыты, поэтому верхняя граница ниже, чем у увлажняющих тонеров без кислот; успокаивающие аллантоин/пантенол не дают провалиться ниже 5.',
    sources: [
      {
        url: 'https://www.ulta.com/p/ahabha-clarifying-treatment-toner-xlsImpprod15641050?sku=2504908',
        kind: 'retailer',
        accessedAt: '2026-10-24',
        note: 'INCI и заявление о 10% willow/10% apple water',
      },
      {
        url: 'https://incidecoder.com/products/cosrx-aha-bha-clarifying-treatment-toner',
        kind: 'database',
        accessedAt: '2026-10-24',
        note: 'Состав совпадает по компонентам, вода в списке названа Mineral Water',
      },
    ],
    verifiedAt: '2026-10-24',
    regression: true,
    notes:
      'В составе ритейлера вода первая; база называет её Mineral Water. Для резолвера это разные токены — проверяем оба.',
  },
];

/** Волна 1 (ручная, с двумя источниками) + сгенерированное расширение корпуса. */
export const QA_MATRIX: MatrixProduct[] = [...QA_MATRIX_WAVE1, ...QA_MATRIX_DATA];

/**
 * Реестр закрепления: карточки, которые что-то доказывают — регрессия по типу,
 * тонкий класс формулы, вручную починенный INCI. Генератор выписывает их в
 * сгенерированные данные, ручные карточки добавляются здесь. Выпадение любой из
 * них красный и в `validateMatrix`, и в тесте: иначе зелёный прогон означает
 * «проверки больше нет», а не «проверка проходит» (дефект D-37).
 */
export const MATRIX_FORCED_IDS: string[] = [
  ...new Set([
    ...QA_MATRIX_FORCED_IDS,
    ...QA_MATRIX_WAVE1.filter((p) => p.regression).map((p) => p.id),
  ]),
].sort();

export function matrixCoverage(): Record<string, number> {
  const coverage: Record<string, number> = {};
  for (const type of ALL_PRODUCT_TYPES) coverage[type.id] = 0;
  for (const product of QA_MATRIX)
    coverage[product.categoryId] = (coverage[product.categoryId] ?? 0) + 1;
  return coverage;
}

export function matrixBrandCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const product of QA_MATRIX) counts[product.brand] = (counts[product.brand] ?? 0) + 1;
  return counts;
}

export function matrixProductById(id: string): MatrixProduct | undefined {
  return QA_MATRIX.find((p) => p.id === id);
}

/**
 * Упомянут ли компонент в составе: сверяем нормализованные токены, потому что
 * дефисы, скобочные уточнения и регистр в INCI гуляют («Alpha-Isomethyl Ionone»
 * против реестрового «alpha isomethyl ionone»).
 */
export function inciMentions(inci: string, name: string): boolean {
  const key = (value: string): string =>
    value
      .toLowerCase()
      .replace(/\([^)]*\)/g, ' ')
      .replace(/ё/g, 'е')
      .replace(/[^a-zа-я0-9]+/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const target = key(name);
  if (!target) return false;
  return inci.split(/[,;]/).some((token) => key(token) === target || key(token).includes(target));
}

/**
 * Заявление бренда о pH («3.5–3.8», «pH 5.5», «менее 3.5») → числовая зона для
 * сверки с кураторским `PH_MAP`. Ничего не додумываем: строка, из которой нельзя
 * вытащить число, даёт null, и харнесс для этой карточки pH не проверяет.
 * Одиночное значение трактуем как ±0.5 — ровно на величину погрешности печати.
 */
export function expectedPhRange(product: MatrixProduct): [number, number] | null {
  const raw = product.ph;
  if (!raw) return null;
  const nums = [...raw.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) =>
    Number.parseFloat(m[0].replace(',', '.')),
  );
  if (nums.length === 0) return null;
  const below = /(?:<|менее|до)\s*[\d.,]/i.test(raw);
  const above = /(?:>|более|свыше|от)\s*[\d.,]/i.test(raw);
  if (nums.length === 1) {
    const value = nums[0]!;
    if (below) return [0, value];
    if (above) return [value, 14];
    return [Math.max(0, value - 0.5), Math.min(14, value + 0.5)];
  }
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  return hi >= lo ? [lo, hi] : null;
}

/**
 * Проверка провенанса. `kind: 'project'` — это заглушка «данные из нашего
 * набора», внешним подтверждением она не считается: запись без внешнего
 * источника не может называться подтверждённой, даже если формально sources[]
 * непустой.
 */
export function externalSourceDomains(product: MatrixProduct): string[] {
  const hosts = new Set<string>();
  for (const source of product.sources) {
    if (source.kind === 'project') continue;
    try {
      hosts.add(new URL(source.url).hostname.replace(/^www\./, '').toLowerCase());
    } catch {
      // Битая ссылка ловится отдельной проверкой ниже.
    }
  }
  return [...hosts];
}

export type ProvenanceTier = 'confirmed' | 'single-source' | 'unverified';

export function provenanceTierOf(product: MatrixProduct): ProvenanceTier {
  const domains = externalSourceDomains(product);
  if (domains.length >= 2) return 'confirmed';
  return domains.length === 1 ? 'single-source' : 'unverified';
}

export function provenanceSummary(): Record<ProvenanceTier, number> {
  const summary: Record<ProvenanceTier, number> = {
    confirmed: 0,
    'single-source': 0,
    unverified: 0,
  };
  for (const product of QA_MATRIX) summary[provenanceTierOf(product)] += 1;
  return summary;
}

/**
 * Роль источника: страница бренда/официального ритейлера говорит про этикетку,
 * база данных — про то, как этикетку переписали. Два домена одного класса
 * («paired-database») слабее, чем бренд + база: обе базы могли скопировать одну
 * и ту же публикацию.
 */
export type SourceRole = 'publisher' | 'database' | 'internal';

export function externalSourceRoles(product: MatrixProduct): Record<SourceRole, string[]> {
  const roles: Record<SourceRole, string[]> = { publisher: [], database: [], internal: [] };
  for (const source of product.sources) {
    let host: string;
    try {
      host = new URL(source.url).hostname.replace(/^www\./, '').toLowerCase();
    } catch {
      continue;
    }
    const role: SourceRole =
      source.kind === 'database'
        ? 'database'
        : source.kind === 'project'
          ? 'internal'
          : 'publisher';
    if (!roles[role].includes(host)) roles[role].push(host);
  }
  return roles;
}

export type EvidenceStrength = 'strong' | 'paired-database' | 'single' | 'none';

/**
 * Сила доказательства по средству. `strong` — публикация бренда или ритейлера
 * плюс независимое подтверждение (база или второй ритейлер). `paired-database` —
 * только базы: они подтверждают друг друга, но могут иметь общий первоисточник.
 */
export function evidenceStrength(product: MatrixProduct): EvidenceStrength {
  const roles = externalSourceRoles(product);
  if (roles.publisher.length > 0 && roles.database.length + roles.publisher.length >= 2) {
    return 'strong';
  }
  if (roles.publisher.length >= 1 && roles.database.length >= 1) return 'strong';
  if (roles.publisher.length >= 1 && roles.database.length === 0) {
    return roles.publisher.length >= 2 ? 'strong' : 'single';
  }
  if (roles.database.length >= 2) return 'paired-database';
  if (roles.database.length === 1) return 'single';
  return 'none';
}

export function evidenceSummary(): Record<EvidenceStrength, number> {
  const summary: Record<EvidenceStrength, number> = {
    strong: 0,
    'paired-database': 0,
    single: 0,
    none: 0,
  };
  for (const product of QA_MATRIX) summary[evidenceStrength(product)] += 1;
  return summary;
}

/**
 * Цель P3: не «ещё домены», а доля средств, где этикетку подтверждает кто-то
 * кроме баз. Блокировать CI не мешает — это ориентир на квартал.
 */
export const EVIDENCE_STRONG_TARGET = 45;

/**
 * Проверяет то, что можно проверить без запуска анализатора. Ошибки — это
 * поломка данных (дубль id, неизвестный тип, битая ссылка), предупреждения —
 * незавершённое покрытие кампании.
 */
export function validateMatrix(options: { requireComplete?: boolean } = {}): MatrixValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenIds = new Set<string>();
  const seenInci = new Map<string, string>();
  const knownBrands = new Set(QA_BRANDS.map((b) => b.name));
  const knownTypes = new Set(ALL_PRODUCT_TYPES.map((t) => t.id));

  for (const product of QA_MATRIX) {
    if (seenIds.has(product.id)) errors.push(`дубль id: ${product.id}`);
    seenIds.add(product.id);

    if (!knownBrands.has(product.brand) && !(product.gapFiller && product.brandGroup === 'gap'))
      errors.push(`${product.id}: бренд «${product.brand}» вне списка 20`);

    if (!knownTypes.has(product.categoryId)) {
      errors.push(`${product.id}: неизвестный тип «${product.categoryId}»`);
    }

    const inciKey = product.inci.toLowerCase().replace(/\s+/g, ' ').trim();
    const twin = seenInci.get(inciKey);
    if (twin) errors.push(`${product.id}: состав совпадает с ${twin}`);
    seenInci.set(inciKey, product.id);

    // Пустой sources[] — это не «битые данные», а незакрытый пункт провенанса:
    // его видно ниже как tier `unverified` (дефект D-25), а не как ошибка корпуса.
    const tier = provenanceTierOf(product);
    if (tier === 'unverified') {
      warnings.push(`${product.id}: нет внешнего источника (provenance tier unverified)`);
    } else if (tier === 'single-source') {
      warnings.push(`${product.id}: один независимый источник (provenance tier single-source)`);
    }
    for (const source of product.sources) {
      try {
        new URL(source.url);
      } catch {
        errors.push(`${product.id}: битая ссылка ${source.url}`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(source.accessedAt)) {
        errors.push(`${product.id}: дата источника «${source.accessedAt}» не в формате YYYY-MM-DD`);
      }
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(product.verifiedAt)) {
      errors.push(`${product.id}: verifiedAt не в формате YYYY-MM-DD`);
    }

    const [min, max] = product.scoreCorridor;
    if (!(min >= 0 && max <= 10 && min < max)) {
      errors.push(`${product.id}: коридор ${min}–${max} выходит за 0–10`);
    }
    if (!product.corridorRationale.trim()) errors.push(`${product.id}: нет обоснования коридора`);

    for (const active of product.keyActives) {
      if (!product.inci.toLowerCase().includes(active.inci.toLowerCase())) {
        errors.push(`${product.id}: актив «${active.inci}» отсутствует в составе`);
      }
      if (active.declaredPct !== null && !(active.declaredPct > 0 && active.declaredPct <= 100)) {
        errors.push(`${product.id}: у «${active.inci}» некорректная концентрация`);
      }
    }

    if (!product.pregnancyFacts.trim()) errors.push(`${product.id}: пустые pregnancyFacts`);
    if (!product.safetyNotes.trim()) errors.push(`${product.id}: пустые safetyNotes`);

    // UV-фильтры — отдельное поле: санскрин без них нельзя проверить на
    // «спектр/потолок», а выдуманные проценты — тем более.
    for (const filter of product.uvFilters ?? []) {
      if (filter.declaredPct !== null && !(filter.declaredPct > 0 && filter.declaredPct <= 100)) {
        errors.push(`${product.id}: у UV-фильтра «${filter.name}» некорректная концентрация`);
      }
    }
    if (product.categoryId === 'spf' && (product.uvFilters?.length ?? 0) === 0) {
      errors.push(`${product.id}: SPF без распознанных UV-фильтров`);
    }
    if (product.categoryId === 'hair_spf' && (product.uvFilters?.length ?? 0) === 0) {
      warnings.push(
        `${product.id}: hair_spf без UV-фильтра (солнцезащита заявлена, состав её не подтверждает)`,
      );
    }

    // Безопасность — единственная область, где карточка обязана иметь ссылку на
    // авторитетный источник: без неё «запрещено/канцероген/ЭД» остаётся мнением
    // приложения, а не проверяемым фактом аудита.
    for (const ref of product.safetyRefs ?? []) {
      try {
        new URL(ref.url);
      } catch {
        errors.push(`${product.id}: safetyRef «${ref.name}» — не-URL ${ref.url}`);
      }
      if (!/^(?:CIR|SCCS|regulatory)$/.test(ref.kind)) {
        errors.push(`${product.id}: safetyRef «${ref.name}» — неизвестный kind «${ref.kind}»`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ref.accessedAt)) {
        errors.push(`${product.id}: safetyRef «${ref.name}» — дата не в формате YYYY-MM-DD`);
      }
      if (!inciMentions(product.inci, ref.name)) {
        errors.push(`${product.id}: safetyRef «${ref.name}» — такого компонента нет в составе`);
      }
    }

    if (product.ph !== null && expectedPhRange(product) === null) {
      warnings.push(
        `${product.id}: pH «${product.ph}» не сворачивается в зону — сверка pH пропущена`,
      );
    }

    // Расхождение источников обязано быть структурированным: текст в notes
    // нельзя ни посчитать, ни перепроверить. Маркер — явное утверждение о споре
    // публикаций («расхождение источников» в notes или поле sourceDisagreement);
    // смена редакции (formula-refresh) сама по себе спором не считается.
    const notesSayDrift =
      /source-disagreement|расхождени[ея]\s+источник|источник[и]? расходятся/i.test(
        product.notes ?? '',
      );
    if (notesSayDrift && !product.sourceDisagreement) {
      warnings.push(
        `${product.id}: notes упоминают расхождение состава, но sourceDisagreement пуст`,
      );
    }
    if (product.sourceDisagreement) {
      const { missing, extra, decision } = product.sourceDisagreement;
      if (!Array.isArray(missing) || !Array.isArray(extra)) {
        errors.push(`${product.id}: sourceDisagreement.missing/extra — не массивы`);
      }
      if (decision !== 'brand-wins' && decision !== 'database-wins') {
        errors.push(`${product.id}: sourceDisagreement.decision неизвестен: ${decision}`);
      }
      if (missing.length === 0 && extra.length === 0) {
        warnings.push(`${product.id}: sourceDisagreement заполнен при пустых списках`);
      }
    }
  }

  // Реестр закрепления (D-37): карточка, помеченная как закрепляющая поведение,
  // не имеет права молча выпасть из корпуса при перестановке квот. Иначе зелёный
  // прогон означает не «проверка проходит», а «проверки больше нет».
  const forcedIds = new Set(MATRIX_FORCED_IDS);
  const matrixIds = new Set(QA_MATRIX.map((p) => p.id));
  for (const id of forcedIds) {
    if (!matrixIds.has(id)) errors.push(`${id}: закреплена регрессией, но её нет в корпусе`);
  }
  for (const product of QA_MATRIX) {
    if (product.regression && !forcedIds.has(product.id)) {
      errors.push(
        `${product.id}: regression: true вне реестра закрепления — генератор и данные разошлись`,
      );
    }
  }

  const coverage = matrixCoverage();
  const missingTypes = Object.entries(coverage)
    .filter(([, count]) => count < MATRIX_MIN_PER_TYPE)
    .map(([id]) => id);

  const brandCounts = matrixBrandCounts();
  for (const brand of QA_BRANDS) {
    const count = brandCounts[brand.name] ?? 0;
    if (count < 3) warnings.push(`бренд ${brand.name}: ${count}/3 средства`);
  }

  for (const [type, count] of Object.entries(coverage)) {
    if (count < MATRIX_MIN_PER_TYPE)
      warnings.push(`тип ${type}: ${count}/${MATRIX_MIN_PER_TYPE} средства`);
  }

  if (QA_MATRIX.length < MATRIX_TARGET_TOTAL) {
    warnings.push(`корпус ${QA_MATRIX.length}/${MATRIX_TARGET_TOTAL}: волны ещё не закрыты`);
  }

  if (options.requireComplete) {
    if (missingTypes.length > 0) errors.push(`не покрыты типы: ${missingTypes.join(', ')}`);
    if (QA_MATRIX.length < MATRIX_TARGET_TOTAL) {
      errors.push(`корпус неполный: ${QA_MATRIX.length}/${MATRIX_TARGET_TOTAL}`);
    }
    for (const brand of QA_BRANDS) {
      if ((brandCounts[brand.name] ?? 0) < 3) errors.push(`бренд ${brand.name}: меньше 3 средств`);
    }
  }

  return { errors, warnings, coverage, missingTypes, brandCounts, total: QA_MATRIX.length };
}

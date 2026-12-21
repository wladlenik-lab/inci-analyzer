/**
 * Сборка данных матрицы из проверенных кандидатов.
 *
 * Источники:
 *  - qa/corpus/verified-bulk.json — карточки каталога, сверенные с OBF/INCIDecoder;
 *  - qa/corpus/verified-qa.json   — реальные средства из qaProducts, найденные в INCIDecoder;
 *  - qa/corpus/manual.json        — ручные записи (RU-бренды, редкие формы).
 *
 * Скрипт НЕ выдумывает INCI: берёт только то, что пришло из источников или из
 * курируемого qaProducts. Ожидания (оси, коридор, беременность) выводятся из
 * состава по прозрачным правилам, чтобы харнесс проверял факты, а не подгонку.
 *
 * Запуск: npx tsx scripts/qa-build-corpus.ts
 */

import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { format, resolveConfig } from 'prettier';
import type { ProductType } from '../src/types';
import { findUvFilter } from '../src/data/uvRegistry';
import { isProhibitedName } from '../src/data/prohibitedSubstances';
import { isPlausibleInci, normalizeInci } from './lib/inciText';

interface SourceEntry {
  id: string;
  brand: string;
  brandGroup: string;
  name: string;
  categoryId: string;
  inci: string;
  sources: Array<{ url: string; kind: string; accessedAt: string; note?: string }>;
  status: string;
  idUrl?: string;
  allowShort?: boolean;
  /**
   * Зачем запись в корпусе, если квоты типов и брендов её не требуют (этап P2):
   * тонкий класс формул, который закрепляет регрессию.
   */
  thinClass?: string;
}

const ACCESSED = '2026-10-24';
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/ё/g, 'е')
    .replace(/[^a-z0-9а-я]+/gi, ' ')
    .trim();

const WAVE1 = new Set(['round lab 1025 dokdo toner', 'skin1004 madagascar centella toning toner', 'cosrx aha bha clarifying treatment toner']);

/** Явные исправления типа: классификатор по имени ошибается на составных названиях. */
const TYPE_OVERRIDES: Record<string, ProductType> = {
  'l-or-al-paris-revitalift-1-5-pure-hyaluronic-acid-serum-for-fa': 'serum',
  'l-or-al-paris-lor-al-paris-revitalift-5-saf-glikolik-asit-peel': 'exfoliant',
  'neutrogena-neutrogena-visibly-clear-oil-free-moisturiser': 'cream',
  'garnier-leche-solar-uv-sensitive-50': 'spf',
  'bioderma-protector-solar': 'spf',
  'l-or-al-paris-lor-al-paris-revitalift-lazer-x3-yo-un-ya-lanma-': 'cream',
  'neutrogena-neutrogena-norve-form-l-h-zl-emilen-bak-m-kremi': 'cream',
  'nivea-nivea-creme-dark-spot-reduction': 'cream',
  'neutrogena-anti-boutons-masque-nettoyant-2-en-1': 'mask',
  'nivea-3in1-shower-shampoo-conditioner': 'shampoo',
  'celimax-the-vita-a-retinol-shot-serum': 'retinol',
  // Деркос — шампунь против перхоти, а не «уход за кожей головы»: тип задаёт
  // форму, иначе баннер на вводе предлагает shampoo, а разбор идёт scalp_care.
  'vichy-dercos-antidandruff-shampoo': 'shampoo',
  // Frizz-Ease — сыворотка для волос, а не масло: INCI на силиконах и маслах,
  // но форма и назначение — несмываемый серум.
  'john-frieda-frizz-ease-extra-strength-serum': 'hair_serum',
};

/**
 * Ремонт INCI, который реально видел пользователь.
 *
 * Каталог/ритейлер отдают OCR-мусор: переносы через дефис («CAPRY-LIC»),
 * склеенные соседние токены («CAPRYLYL GLYCOL GLYCERYL BEHENATE»), лишние
 * префиксы и потерянные пробелы («HELIANTHUSANNUUS»). Такой состав нельзя
 * ни честно распознать, ни показать человеку. Здесь — точные строки,
 * сверенные с карточкой INCIDecoder/бренда; источник остаётся прежним.
 *
 * Правим не отдельный токен, а строку целиком: частичная замена в полуслова
 * создаёт новые несуществующие ингредиенты.
 */
const INCI_OVERRIDES: Record<string, { inci: string; reason: string }> = {
  'avene-cicalfate-cream': {
    reason: 'OCR-переносы (CAPRY-LIC, GLY-CERIN) и обрыв хвоста «R FR [c»',
    inci: 'AVENE THERMAL SPRING WATER (AVENE AQUA), CAPRYLIC/CAPRIC TRIGLYCERIDE, MINERAL OIL (PARAFFINUM LIQUIDUM), GLYCERIN, HYDROGENATED VEGETABLE OIL, ZINC OXIDE, PROPYLENE GLYCOL, POLYGLYCERYL-2 SESQUIISOSTEARATE, PEG-22/DODECYL GLYCOL COPOLYMER, ALUMINUM STEARATE, AQUAPHILUS DOLOMIAE FERMENT FILTRATE, ARGININE, BEESWAX (CERA ALBA), COPPER SULFATE, MAGNESIUM STEARATE, MAGNESIUM SULFATE, MICROCRYSTALLINE WAX (CERA MICROCRISTALLINA), TROMETHAMINE, ZINC SULFATE',
  },
  'avene-intense-protect-spf50': {
    reason: 'склеенные пары ингредиентов без запятых (CAPRYLYL GLYCOL GLYCERYL BEHENATE и др.)',
    inci: 'AVENE THERMAL SPRING WATER (AVENE AQUA), C12-15 ALKYL BENZOATE, CAPRYLIC/CAPRIC TRIGLYCERIDE, DICAPRYLYL CARBONATE, DIETHYLAMINO HYDROXYBENZOYL HEXYL BENZOATE, GLYCERIN, ETHYLHEXYL TRIAZONE, PHENYLENE BIS-DIPHENYLTRIAZINE, WATER (AQUA), BIS-ETHYLHEXYLOXYPHENOL METHOXYPHENYL TRIAZINE, POTASSIUM CETYL PHOSPHATE, STEARYL ALCOHOL, VP/EICOSENE COPOLYMER, BENZOIC ACID, CAPRYLYL GLYCOL, GLYCERYL BEHENATE, GLYCERYL DIBEHENATE, GLYCERYL STEARATE, PEG-100 STEARATE, POLYACRYLATE-13, POLYISOBUTENE, POLYSORBATE 20, PPG-1-PEG-9 LAURYL GLYCOL ETHER, RED 33 (CI 17200), SORBITAN ISOSTEARATE, TOCOPHEROL, TOCOPHERYL GLUCOSIDE, TRIBEHENIN, XANTHAN GUM',
  },
  'garnier-garnier-bio-facial-oil-lavanding-30ml': {
    reason: 'лишний префикс «16:» и потерянные пробелы в латинских названиях масел',
    inci: 'CAPRYLIC/CAPRIC TRIGLYCERIDE, OLEA EUROPAEA FRUIT OIL / OLIVE FRUIT OIL, SIMMONDSIA CHINENSIS SEED OIL / JOJOBA SEED OIL, ARGANIA SPINOSA KERNEL OIL, LAVANDULA HYBRIDA OIL, CAMELINA SATIVA SEED OIL, HELIANTHUS ANNUUS SEED OIL / SUNFLOWER SEED OIL, CITRIC ACID, TOCOPHEROL, LINALOOL, GERANIOL, LIMONENE, CITRONELLOL, PARFUM / FRAGRANCE',
  },
  'celimax-the-vita-a-retinol-shot-serum': {
    reason: 'опечатки каталога (Trigllyceride, Helianthuss, Toccopherol, Bu utylene)',
    inci: 'Water, Methylpropanediol, Glycerin, 1,2-Hexanediol, Caprylic/Capric Triglyceride, Panthenol, Polypropylsilsesquioxane, C14-22 Alcohols, Glyceryl Stearate, Ammonium Acryloyldimethyltaurate/VP Copolymer, Hydrolyzed Sponge, Helianthus Annuus (Sunflower) Seed Oil, Acrylates/C10-30 Alkyl Acrylate Crosspolymer, Tocopherol, Retinol (0.1%), Allantoin, Arginine, Undecane, Xanthan Gum, Ethylhexylglycerin, C12-20 Alkyl Glucoside, Lauryl Glucoside, Polyglyceryl-6 Laurate, Adenosine, Tridecane, Disodium EDTA, Daucus Carota Sativa (Carrot) Root Extract, Myristyl Glucoside, Glyceryl Acrylate/Acrylic Acid Copolymer, PVM/MA Copolymer, Butylene Glycol, Beta-Carotene, Glucose, Tripeptide-1, Palmitoyl Tripeptide-1, Nonapeptide-1, Hexapeptide-9, Dipeptide-2, Copper Tripeptide-1, Acetyl Tetrapeptide-5, Acetyl Hexapeptide-8, Palmitoyl Pentapeptide-4',
  },
  's-bium-sensitive': {
    reason: 'опечатки каталога (Behhenyl, Si ilsesquioxane) и разорванные слова',
    inci: 'Aqua/Water/Eau, Glycerin, Methyl Methacrylate Crosspolymer, Dipropylene Glycol, Zinc Gluconate, Coco-Caprylate/Caprate, Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer, Caprylic/Capric Triglyceride, Arachidyl Alcohol, Behenyl Alcohol, Polyacrylate Crosspolymer-6, Sodium Polyacrylate, Glycyrrhetinic Acid, Propylene Glycol, Arachidyl Glucoside, Bakuchiol, Laminaria Ochroleuca Extract, Mannitol, Xylitol, Sodium Metabisulfite, Rhamnose, Ginkgo Biloba Leaf Extract, Tocopherol, Fructooligosaccharides, Fragrance (Parfum)',
  },
  'sensibio-h2o': {
    reason: 'опечатки копипаста (Watter, Xy ylitol, Sativu s, «Fructooligosaccharide  es»)',
    inci: 'Aqua/Water/Eau, PEG-6 Caprylic/Capric Glycerides, Fructooligosaccharides, Mannitol, Xylitol, Rhamnose, Cucumis Sativus (Cucumber) Fruit Extract, Propylene Glycol, Cetrimonium Bromide, Disodium EDTA',
  },
  'living-proof-full-thickening-mousse': {
    reason: 'опечатки каталога (Acaacia, «P Polyalkylaminoester-1», лишние пробелы)',
    inci: 'Water, Butane, VP/Methacrylamide/Vinyl Imidazole Copolymer, Isobutane, Polyalkylaminoester-1 (PBAE), Decyl Glucoside, PPG-2 Myristyl Ether Propionate, Oleth-10, Oleth-5, Panthenol, Phenoxyethanol, Fragrance/Parfum, Xanthan Gum, Acacia Senegal Gum, Propanediol, Methylisothiazolinone, Limonene, Hexyl Cinnamal, Linalool, Citronellol, Butylphenyl Methylpropional, Citral',
  },
  'natura-siberica-oblepikha-shampoo': {
    reason: 'OCR-опечатки (Biottin, Achilles Asiatics) и органические маркеры (*)',
    inci: 'Aqua, Sodium Coco-Sulfate, Lauryl Glucoside, Cocamidopropyl Betaine, Sodium Chloride, Panthenol, Glyceryl Oleate, Hippophae Rhamnoidesamidopropyl Betaine, Pineamidopropyl Betaine, Hippophae Rhamnoides Fruit Oil, Linum Usitatissimum Seed Oil, Argania Spinosa Kernel Oil, Panax Ginseng Root Extract, Larix Sibirica Needle Extract, Polyquaternium-44, Guar Hydroxypropyltrimonium Chloride, Hydrolyzed Wheat Protein, Achillea Asiatica Extract, Pinus Sylvestris Bark Extract, Styrene/Acrylates Copolymer, Coco-Glucoside, Biotin, Folic Acid, Cyanocobalamin, Niacinamide, Pantothenic Acid, Pyridoxine, Riboflavin, Thiamine, Yeast Polypeptides, Glycerin, Sodium PCA, Sodium Lactate, Arginine, Aspartic Acid, PCA, Alanine, Serine, Valine, Proline, Threonine, Isoleucine, Histidine, Phenylalanine, Citric Acid, Benzyl Alcohol, Dehydroacetic Acid, Sodium Benzoate, Potassium Sorbate, Parfum, CI 15985, CI 19140, Limonene',
  },
  'cerave-moisturising-cream': {
    reason: 'лишний процент перед водой (Dimethicone 1.2%) и опечатка Triglyceeride',
    inci: 'Aqua/Water, Glycerin, Cetearyl Alcohol, Caprylic/Capric Triglyceride, Cetyl Alcohol, Ceteareth-20, Petrolatum, Dimethicone, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Dipotassium Phosphate, Disodium EDTA, Phytosphingosine, Xanthan Gum, Ethylhexylglycerin',
  },
  'cerave-hydrating-cleanser': {
    reason: 'опечатка Potasssium',
    inci: 'Aqua/Water, Glycerin, Cetearyl Alcohol, PEG-40 Stearate, Stearyl Alcohol, Potassium Phosphate, Ceramide NP, Ceramide AP, Ceramide EOP, Carbomer, Glyceryl Stearate, Behentrimonium Methosulfate, Sodium Lauroyl Lactylate, Sodium Hyaluronate, Cholesterol, Phenoxyethanol, Disodium EDTA, Dipotassium Phosphate, Tocopherol, Phytosphingosine, Xanthan Gum, Cetyl Alcohol, Polysorbate 20, Ethylhexylglycerin',
  },
};

/**
 * Ожидаемые оси, которые нельзя вывести из категории: у средства редкая
 * поверхность (кожа головы) или честная роль уже, чем «уход вообще».
 */
const AXES_OVERRIDES: Record<string, string[]> = {
  // Пэд без кислот: увлажнение и успокоение, а не отшелушивание.
  'roundlab-birch-pad': ['hydration', 'soothing'],
  // Салициловая кислота на 19-й позиции — след, а не рабочая доза: оси честно
  // увлажняющие, а «отшелушивание» остаётся заявлением для claim-сверки.
  'some-by-mi-aha-bha-pha-30-days-miracle-toner': ['hydration', 'brightening'],
  // Волосяная поверхность говорит «scalp_soothing», а не лицевым «soothing».
  'nioxin-scalp-hair-treatment-system': ['scalp_soothing', 'growth'],
  // Пептидно-никель-тонер не центр формулы для осветления: ниацинамид в хвосте.
  'cicative-boosting-toner': ['hydration', 'soothing'],
  // Салициловый скальп-тритмент — отшелушивание, а не «успокоение» категории.
  'the-inkey-list-salicylic-acid-scalp-treatment': ['exfoliation'],
  // Масло-смесь не увлажняет (нет воды/гумектантов) — его вклад антиоксидантный;
  // отсутствие «питательной» оси у масел зафиксировано отдельным OPEN-пунктом.
  'garnier-garnier-bio-facial-oil-lavanding-30ml': ['antioxidant'],
};

/**
 * Быстрый регрессионный набор: по одному средству на каждый из 23 типов.
 * Эти продукты гоняются в vitest на каждый PR — ошибка в парсере/осях/балле
 * возвращается как красный тест, а не «нашли руками на 90-м средстве».
 */
const REGRESSION_IDS = new Set([
  'roundlab-1025-dokdo-toner',
  'roundlab-birch-pad',
  'skin1004-madagascar-centella-ampoule',
  'cerave-moisturising-cream',
  'la-roche-posay-cicaplast-baume-b5-spf50',
  'sensibio-h2o',
  'mixit-eye-care-peptide-cream',
  'l-or-al-paris-loreal-pure-claly-mask-clear-comfort',
  'cosrx-bha-blackhead',
  'the-ordinary-rose-hip-seed-oil',
  'cosrx-galactomyces-95-essence',
  'the-ordinary-retinol-05-squalane',
  'vichy-normaderm-sos-spot-corrector',
  'natura-siberica-oblepikha-shampoo',
  'olaplex-no-5-bond-maintenance-conditioner',
  'natura-siberica-oblepikha-hair-mask',
  'john-frieda-frizz-ease-extra-strength-serum',
  'ogx-argan-penetrating-oil',
  'k18-leave-in-molecular-repair-hair-mask',
  'nioxin-scalp-hair-treatment-system',
  'moroccanoil-protect-prevent-spray',
  'living-proof-full-thickening-mousse',
  'christophe-robin-cleansing-purifying-scrub-with-sea-salt',
]);

/** Исключения: другой продукт, чужая категория или дубль wave 1. */
const EXCLUDE_IDS = new Set([
  'cerave-herbal-essences',
  'nivea-natural-oil-for-dry-skin',
  'neutrogena-acne-stress-control-power-cream-wash',
  'cerave-cerave-gentle-hydrating-shampoo',
  'cerave-hydrating-mineral-sunscreen-spf50',
  'la-roche-posay-toleriane-hydrating-gentle-face-cleanser',
  'bioderma-purifying-cleansing-micellar-water',
  'la-roche-posay-lipkar-ap-max-triple-repair-moisturizing-cream',
  'nivea-moisturizing-post-shave-balm',
  'nivea-nivea-verzachtende-tonic',
  'nivea-sun',
]);

interface MatrixOut {
  id: string;
  brand: string;
  brandGroup: string;
  name: string;
  categoryId: ProductType;
  inci: string;
  declaredClaims: string[];
  keyActives: Array<{
    inci: string;
    declaredPct: number | null;
    role: string;
    sourceUrl?: string;
    declaredInInci?: boolean;
  }>;
  /** Заявление бренда о pH («4.0–5.0», «pH 5.5»), подтверждённое двумя доменами. */
  ph: string | null;
  /** UV-фильтры, распознанные по реестру: имя + раскрытый процент (если есть). */
  uvFilters?: Array<{ name: string; declaredPct: number | null; sourceUrl?: string }>;
  /** Ссылки на акт/оценку по опасным компонентам средства (этап P1). */
  safetyRefs?: Array<{ name: string; url: string; kind: string; accessedAt: string; note?: string }>;
  /** Чем публикации источников расходятся с выбранной редакцией состава. */
  sourceDisagreement?: {
    missing: string[];
    extra: string[];
    decision: 'brand-wins' | 'database-wins';
    agreementPct?: number;
  };
  pregnancyFacts: string;
  safetyNotes: string;
  expectedAxes: string[];
  expectedClaimAxes?: string[];
  expectedArchetype: string;
  scoreCorridor: [number, number];
  corridorRationale: string;
  sources: Array<{ url: string; kind: string; accessedAt: string; note?: string }>;
  verifiedAt: string;
  gapFiller?: boolean;
  regression?: boolean;
  notes?: string;
}

const ACTIVES: Array<{ re: RegExp; inci: string; role: string; axis: string; hero?: boolean }> = [
  { re: /niacinamide/i, inci: 'Niacinamide', role: 'осветление, контроль себума', axis: 'brightening', hero: true },
  { re: /retinol|retinal|retinyl/i, inci: 'Retinol', role: 'анти-эйдж', axis: 'anti_aging', hero: true },
  { re: /salicylic acid|betaine salicylate/i, inci: 'Salicylic Acid', role: 'BHA-отшелушивание', axis: 'exfoliation', hero: true },
  { re: /glycolic acid/i, inci: 'Glycolic Acid', role: 'AHA-отшелушивание', axis: 'exfoliation', hero: true },
  { re: /lactic acid/i, inci: 'Lactic Acid', role: 'AHA-отшелушивание', axis: 'exfoliation', hero: true },
  { re: /mandelic acid/i, inci: 'Mandelic Acid', role: 'AHA-отшелушивание', axis: 'exfoliation', hero: true },
  { re: /gluconolactone/i, inci: 'Gluconolactone', role: 'PHA-отшелушивание', axis: 'exfoliation' },
  { re: /azelaic acid/i, inci: 'Azelaic Acid', role: 'акне, тон', axis: 'anti_acne', hero: true },
  { re: /ascorbic acid|ascorbyl/i, inci: 'Ascorbic Acid', role: 'антиоксидант, осветление', axis: 'brightening', hero: true },
  { re: /ceramide/i, inci: 'Ceramide', role: 'восстановление барьера', axis: 'barrier', hero: true },
  { re: /panthenol/i, inci: 'Panthenol', role: 'успокоение', axis: 'soothing' },
  { re: /allantoin/i, inci: 'Allantoin', role: 'успокоение', axis: 'soothing' },
  { re: /centella|madecassoside|asiaticoside/i, inci: 'Centella Asiatica Extract', role: 'успокоение', axis: 'soothing' },
  { re: /hyaluronic acid|sodium hyaluronate/i, inci: 'Sodium Hyaluronate', role: 'увлажнение', axis: 'hydration' },
  { re: /peptide/i, inci: 'Peptide', role: 'анти-эйдж', axis: 'anti_aging', hero: true },
  { re: /caffeine/i, inci: 'Caffeine', role: 'антиоксидант, микроциркуляция', axis: 'antioxidant' },
  { re: /zinc pca/i, inci: 'Zinc PCA', role: 'контроль себума', axis: 'sebum_control' },
  { re: /tranexamic acid/i, inci: 'Tranexamic Acid', role: 'осветление', axis: 'brightening' },
  { re: /arbutin/i, inci: 'Arbutin', role: 'осветление', axis: 'brightening' },
  { re: /tocopherol|tocopheryl/i, inci: 'Tocopherol', role: 'антиоксидант', axis: 'antioxidant' },
  { re: /squalane/i, inci: 'Squalane', role: 'восстановление барьера', axis: 'barrier' },
  { re: /urea/i, inci: 'Urea', role: 'увлажнение, кератолитик', axis: 'hydration' },
];

const UV_FILTER_RE =
  /avobenzone|homosalate|octisalate|octocrylene|oxybenzone|benzophenone-[34]|tinosorb|uvinul|bemotrizinol|drometrizole|zinc oxide|titanium dioxide|ethylhexyl triazone|diethylamino hydroxybenzoyl|bis-ethylhexyloxyphenol|methoxydibenzoylmethane|padimate|isoamyl p-methoxycinnamate/i;

/**
 * Класс, которым бренд называет актив в НАЗВАНИИ средства: «AHA 30% + BHA 2%»,
 * «1.5% Pure Hyaluronic Acid», «Vitamin C 15%». Само число опубликовано брендом,
 * но привязка к INCI-имени — уже наша: принимаем только когда класс в этом
 * составе представлен одним активом, иначе это догадка, а не цитата.
 */
const NAME_CLASS_ALIASES: Array<{ printed: string; targets: RegExp; label: string }> = [
  {
    printed: 'bha',
    targets: /salicylic acid|betaine salicylate/i,
    label: 'BHA',
  },
  { printed: 'aha', targets: /glycolic acid|lactic acid|mandelic acid|tartaric acid/i, label: 'AHA' },
  { printed: 'pha', targets: /gluconolactone|lactobionic acid/i, label: 'PHA' },
  { printed: 'vitamin c', targets: /ascorbic acid|ascorbyl/i, label: 'Vitamin C' },
  { printed: 'vitamin e', targets: /tocopherol|tocopheryl/i, label: 'Vitamin E' },
  {
    printed: 'hyaluronic acid',
    targets: /sodium hyaluronate|^hyaluronic acid$/i,
    label: 'гиалуроновая кислота',
  },
  { printed: 'niacin', targets: /niacinamide/i, label: 'ниацин' },
];

/**
 * Дозы, названные классом: возвращает найденные числа и текст для notes
 * («заявлено классом: „AHA 30%“ → Glycolic Acid»). Число стоит в названии, а
 * движок читает название только вместе с INCI-именем актива, поэтому такие дозы
 * помечаются declaredInInci: false — от приложения не требуют того, чего оно не
 * видит, но карточка цифру теряет не должна.
 */
function classNamedDoses(
  productName: string,
  actives: Array<{ inci: string; declaredPct: number | null }>,
): { applied: Array<{ inci: string; pct: number; printed: string }>; notes: string[] } {
  const applied: Array<{ inci: string; pct: number; printed: string }> = [];
  const notes: string[] = [];
  for (const alias of NAME_CLASS_ALIASES) {
    const escaped = alias.printed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pct = String.raw`\d{1,3}(?:[.,]\d{1,2})?`;
    const patterns = [
      new RegExp(`\\b${escaped}\\b[^,.;+]{0,14}?(${pct})\\s*%`, 'i'),
      new RegExp(`(${pct})\\s*%[^,.;+]{0,14}?\\b${escaped}\\b`, 'i'),
    ];
    let value: number | null = null;
    for (const re of patterns) {
      const found = re.exec(productName)?.[1];
      const parsed = toPct(found);
      if (parsed !== null) {
        value = parsed;
        break;
      }
    }
    if (value === null) continue;
    const candidates = actives.filter(
      (active) => active.declaredPct === null && alias.targets.test(active.inci),
    );
    if (candidates.length !== 1) {
      if (candidates.length > 1) {
        notes.push(
          `класс «${alias.label} ${value}» в названии не привязан: в составе несколько активов этого класса (${candidates.map((c) => c.inci).join(', ')})`,
        );
      }
      continue;
    }
    const target = candidates[0]!;
    applied.push({ inci: target.inci, pct: value, printed: `${alias.label} ${value}%` });
    notes.push(`заявлено классом: «${alias.label} ${value}%» → ${target.inci}`);
  }
  return { applied, notes };
}

/**
 * «100% X» в названии при списке из одного ингредиента — это опубликованная
 * доля, а не только маркетинг чистоты: The Ordinary Squalane / Argan Oil /
 * Rose Hip Seed Oil печатают в составе ровно тот же единственный компонент.
 * Правило закрывает именно этот случай: один токен в списке, то же имя в
 * названии, и число = 100.
 */
function singleIngredientFullDose(
  productName: string,
  tokens: string[],
): { inci: string; pct: number } | null {
  if (tokens.length !== 1) return null;
  const claim = /(?:^|[^%\d])100\s*%\s+([a-zа-я][a-zа-я\s()/-]{3,40})/i.exec(productName);
  const named = claim?.[1];
  if (!named) return null;
  const only = tokens[0]!
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const claimed = named
    .replace(/[^a-zа-я0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!only || !claimed) return null;
  const same = only.includes(claimed) || claimed.includes(only);
  return same ? { inci: tokens[0]!.trim(), pct: 100 } : null;
}

const CATEGORY_AXES: Record<string, string[]> = {
  spf: ['sun_protection'],
  cleanser: ['cleansing'],
  shampoo: ['cleansing'],
  conditioner: ['conditioning'],
  hair_mask: ['conditioning'],
  hair_oil: ['conditioning'],
  hair_serum: ['strengthening'],
  leave_in: ['conditioning'],
  // Скальп-уход: движок различает «успокоение кожи» (soothing) и
  // «успокоение кожи головы» (scalp_soothing, COSING-функция scalp_care). Какое
  // из них покажет карточка — зависит от того, какие успокаивающие активы в
  // формуле (Nioxin — scalp_care-функции, Inkey Caffeine — пантенол/кофеин),
  // поэтому ожидаем любую из двух осей (замер 25.10.2026).
  scalp_care: ['soothing|scalp_soothing'],
  scalp_scrub: ['cleansing'],
  hair_spf: ['sun_protection'],
  styling: ['hold'],
  exfoliant: ['exfoliation'],
  retinol: ['anti_aging'],
  spot_treatment: ['anti_acne'],
  pads: ['exfoliation'],
  mask: ['hydration'],
  eye_cream: ['hydration'],
  face_oil: ['barrier'],
  essence: ['hydration'],
  toner: ['hydration'],
  serum: ['hydration'],
  cream: ['barrier'],
};

const NOUN: Record<string, string> = {
  toner: 'тонер', pads: 'пэды', serum: 'сыворотка', cream: 'крем', spf: 'санскрин',
  cleanser: 'очищение', eye_cream: 'крем для глаз', mask: 'маска', exfoliant: 'эксфолиант',
  face_oil: 'масло для лица', essence: 'эссенция', retinol: 'ретинол', spot_treatment: 'точечное средство',
  shampoo: 'шампунь', conditioner: 'кондиционер', hair_mask: 'маска для волос', hair_serum: 'сыворотка для волос',
  hair_oil: 'масло для волос', leave_in: 'несмываемый уход', scalp_care: 'уход за кожей головы',
  hair_spf: 'SPF для волос', styling: 'стайлинг', scalp_scrub: 'скраб для кожи головы',
};

function activeList(inci: string, productName: string) {
  const items = inci
    .split(/[,;•·]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: Array<{
    inci: string;
    declaredPct: number | null;
    role: string;
    sourceUrl?: string;
    declaredInInci?: boolean;
  }> = [];
  const seen = new Set<string>();
  for (const a of ACTIVES) {
    const item = items.find((i) => a.re.test(i));
    if (!item) continue;
    const matched = item.match(a.re)?.[0];
    if (!matched) continue;
    // В keyActives попадает ЦЕЛОЕ имя токена, а не только сработавшая часть
    // регулярки: иначе из «Yeast Polypeptides» рождался актив «peptide»,
    // которого нет в составе, а из «Ascorbyl Tetra-2-Hexyldecanoate» —
    // невразумительное «ascorbyl».
    const cleanedItem = item
      .replace(/\([^)]*\)/g, ' ')
      // Процент — это заявленная доля, а не часть имени: без среза «Retinol
      // 1.0%» кочевало бы в keyActives как имя ингредиента (и плодило дубль
      // рядом с «Retinol 1%» из названия).
      .replace(/\s*\d+(?:[.,]\d+)?\s*%/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const name =
      cleanedItem.length >= matched.length &&
      cleanedItem.toLowerCase().includes(matched.toLowerCase())
        ? cleanedItem
        : matched.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    // Порядок важнее регэкспа: токен INCI («Zinc Pca 1.0%») точечно про этот
    // актив, название («Niacinamide 5%») — второй источник числа. раньше
    // название пробовалось первым, и из «Niacinamide 10% + Zinc PCA» для цинка
    // рождалась чужая доза 10%.
    const fromInci = pctInText(item, name);
    const declaredPct = fromInci ?? pctInText(productName, name);
    // Ни флага, ни sourceUrl здесь не ставим: число из токена INCI или из
    // названия средства разбор видит сам, а источник и «видно/не видно» решает
    // реестр doses.json (он ниже перекрывает значения).
    out.push({ inci: name, declaredPct, role: a.role });
  }

  // Проценты, напечатанные прямо в опубликованном списке против ингредиента,
  // которого нет в кураторском перечне активов: «Morinda Citrifolia Fruit
  // Extract (71.77%)», «Colloidal Oatmeal (1%)». Число опубликовано брендом,
  // значит карточка обязана его нести, даже если мы не считаем компонент
  // активом.
  for (const item of items) {
    const value = toPct(item.match(/[(\s](\d{1,3}(?:[.,]\d{1,2})?)\s*%/)?.[1]);
    if (value === null) continue;
    const name = item
      .replace(/\(?\s*\d{1,3}(?:[.,]\d{1,2})?\s*%\s*\)?/i, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (name.length < 5) continue;
    if (!/^[A-Za-zА-Яа-я][A-Za-zА-Яа-я0-9/\s.,'+-]+$/.test(name)) continue;
    if (UV_FILTER_RE.test(name)) continue; // фильтры живут в uvFilters
    const key = norm(name);
    if (out.some((o) => norm(o.inci).startsWith(key) || key.startsWith(norm(o.inci)))) continue;
    out.push({
      inci: name,
      declaredPct: value,
      role: 'раскрытая брендом доля в составе',
      declaredInInci: true,
    });
  }

  return out;
}

function toPct(raw: string | undefined): number | null {
  if (!raw) return null;
  const value = Number.parseFloat(raw.replace(',', '.'));
  return Number.isFinite(value) && value > 0 && value <= 100 ? value : null;
}

/**
 * Раскрытая брендом концентрация. «Niacinamide 5%» → 5; «10% Niacinamide» → 10;
 * а «Niacinamide 10% + Zinc PCA» для цинка — null, потому что 10% принадлежит
 * предыдущему активу. Если числа в тексте нет — возвращаем null, и харнесс
 * требует от приложения не выдумывать дозу.
 */
function pctInText(text: string, activeName: string): number | null {
  const first = activeName.toLowerCase().split(/[\s(,;/]+/)[0];
  if (!first || first.length < 4) return null;
  const escaped = first.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const after = new RegExp(`${escaped}[^,;.]{0,24}?(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*%`, 'i').exec(text);
  if (after) return toPct(after[1]);

  const before = new RegExp(
    `(\\d{1,3}(?:[.,]\\d{1,2})?)\\s*%\\s*[({[+&-]*\\s*${escaped}`,
    'i',
  ).exec(text);
  if (!before || before.index === undefined) return null;
  const prevChar = text.slice(Math.max(0, before.index - 1), before.index);
  if (/[a-z0-9а-я]/i.test(prevChar)) return null; // число — хвост предыдущего актива
  return toPct(before[1]);
}

function pregnancyFacts(inci: string): string {
  if (/retinol|retinal|retinyl|tretinoin|adapalene/i.test(inci)) {
    return 'Содержит ретиноид: при беременности не рекомендуется, требуется консультация врача.';
  }
  if (/salicylic acid|betaine salicylate/i.test(inci)) {
    return 'Салицилаты в составе: при беременности допустимы в низких концентрациях, но требуется консультация врача.';
  }
  if (/butylphenyl methylpropional|lilial/i.test(inci)) {
    return 'Содержит запрещённый в ЕС ароматизатор Lilial (CMR-класс): при беременности не рекомендуется.';
  }
  if (
    /homosalate|oxybenzone|benzophenone-3|octocrylene|benzyl salicylate|methylisothiazolinone/i.test(
      inci,
    )
  ) {
    return 'Есть UV-фильтры/ароматические аллергены, которые приложение помечает «осторожно» при беременности: обсудите с врачом, это не противопоказание.';
  }
  return 'Без ретиноидов и салициловой кислоты в значимой концентрации; ограничений для беременности не выявлено.';
}

function safetyNotes(inci: string, category: string): string {
  const flags: string[] = [];
  if (/alcohol denat|denatured alcohol|isopropyl alcohol|sd alcohol/i.test(inci)) flags.push('содержит спирт');
  if (/fragrance|parfum|perfume/i.test(inci)) flags.push('содержит отдушку');
  if (/sodium lauryl sulfate|\bsls\b/i.test(inci)) flags.push('жёсткий сульфат SLS');
  if (/sodium laureth sulfate|\bsles\b/i.test(inci)) flags.push('сульфат SLES');
  if (/phenoxyethanol/i.test(inci)) flags.push('консервант феноксиэтанол');
  if (/methylisothiazolinone|methylchloroisothiazolinone/i.test(inci)) flags.push('консервант MIT/CMIT');
  if (category === 'spf') flags.push('SPF подтверждается тестами готового продукта, не составом');
  return flags.length > 0 ? flags.join('; ') : 'Без спирта, отдушки и жёстких сульфатов.';
}

function scoreRule(
  inci: string,
  category: string,
  name: string,
): { corridor: [number, number]; rationale: string } {
  const tokens = inci
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const has = (re: RegExp) => re.test(inci);
  const pos = (re: RegExp) => tokens.findIndex((t) => re.test(t));
  const count = (re: RegExp) => tokens.filter((t) => re.test(t)).length;

  let score = 5;
  const notes: string[] = [];

  /**
   * 1. Рабочий актив и его позиция. Позиция — грубая, но честная замена
   * концентрации: первых три позиции гарантируют заметную долю, 4–12 —
   * рабочую для многих активов, хвост списка — след.
   */
  const heroRe =
    /niacinamide|retinol|retinal|ascorbic acid|ascorbyl|glycolic acid|lactic acid|salicylic acid|salicylate|mandelic acid|azelaic acid|tranexamic acid|peptide|centella|madecassoside|bakuchiol|caffeine|larix europaea|acetyl tetrapeptide|biotinoyl tripeptide|aminexil|redensyl/i;
  const heroPos = pos(heroRe);
  if (heroPos >= 0 && heroPos <= 2) {
    score += 2;
    notes.push(`рабочий актив в начале списка (поз. ${heroPos + 1})`);
  } else if (heroPos > 2 && heroPos <= 11) {
    score += 1;
    notes.push(`актив в середине списка (поз. ${heroPos + 1})`);
  } else if (heroPos > 11) {
    score += 0.5;
    notes.push(`актив в хвосте списка (поз. ${heroPos + 1})`);
  }
  // Раскрытая концентрация считается только у активного ингредиента из
  // ACTIVES, а не у любого процента в строке (Dimethicone 1.2% — не актив).
  if (activeList(inci, name).some((active) => active.declaredPct !== null)) {
    score += 1;
    notes.push('концентрация актива раскрыта брендом');
  }

  // 2. Барьерная и липидная фаза.
  const ceramides = count(/ceramide/i);
  if (ceramides >= 3 && has(/cholesterol|phytosphingosine/i)) {
    score += 1.5;
    notes.push('полный церамидный комплекс');
  } else if (ceramides > 0 || has(/cholesterol|phytosphingosine/i)) {
    score += 0.75;
    notes.push('барьерные липиды');
  }
  const oils = count(/seed oil|fruit oil|kernel oil|butter|squalane|paraffinum|mineral oil|triglyceride/i);
  if (oils >= 3) {
    score += 0.5;
    notes.push('богатая липидная фаза');
  } else if (oils >= 1) {
    score += 0.25;
    notes.push('есть липидная фаза');
  }

  // 3. Увлажняющая/успокаивающая поддержка.
  if (
    has(/glycerin|sodium hyaluronate|hyaluronic acid|betaine|panthenol|allantoin|centella|madecassoside|bisabolol/i)
  ) {
    score += 0.5;
    notes.push('увлажняющая/успокаивающая поддержка');
  }
  const humectants = count(
    /glycerin|sodium hyaluronate|hyaluronic acid|betaine|panthenol|allantoin|xylitol|trehalose|urea|sodium pca|glyceryl glucoside/i,
  );
  if (humectants >= 4) {
    score += 0.5;
    notes.push('богатая гумектантная база');
  }

  // 4. UV-система: считаем фильтры, а не обещание SPF.
  const filters = count(UV_FILTER_RE);
  if (category === 'spf' || filters >= 2) {
    if (filters >= 4) {
      score += 3.5;
      notes.push(`${filters} UV-фильтра (широкий спектр)`);
    } else if (filters === 3) {
      score += 3;
      notes.push('3 UV-фильтра');
    } else if (filters === 2) {
      score += 2;
      notes.push('2 UV-фильтра');
    } else {
      score -= 2;
      notes.push('меньше двух UV-фильтров при заявленном SPF');
    }
    if (has(/avobenzone/i) && !has(/octocrylene|bis-ethylhexyloxyphenol|methoxycinnamate/i)) {
      score -= 0.5;
      notes.push('авобензон без стабилизатора');
    }
    // Ограниченная форма и ограниченный фильтр. Движок снимает за них балл
    // законно (оговорка формы в приложении, предел Annex III, статус подозреваемого
    // в ЭД), значит и независимая оценка обязана это видеть: без этого шага
    // санскрин с октокриленом + TiO2 (Nano) + benzophenone-3 ждал 8–10 там, где
    // честный разбор даёт 7 (дефект D-34, Nivea Sun Protect & Moisture SPF30).
    if (has(/\(nano\)|\[nano\]/i)) {
      score -= 0.75;
      notes.push('nano-форма минерального фильтра — ограничение формы, а не состав');
    }
    if (has(/benzophenone-?3|oxybenzone|homosalate|4-methylbenzylidene/i)) {
      score -= 0.75;
      notes.push('фильтр с ограничением Annex III (подозреваемый в ЭД)');
    }
    if (category === 'spf' && pos(/alcohol denat|denatured alcohol/i) >= 0 && pos(/alcohol denat|denatured alcohol/i) < 6) {
      score -= 0.5;
      notes.push('спирт в начале списка солнцезащиты');
    }
    if (category === 'spf' && count(/linalool|limonene|geraniol|citronellol|coumarin|benzyl alcohol|alpha-isomethyl ionone|hexyl cinnamal/i) >= 4) {
      score -= 0.5;
      notes.push('четыре и более маркируемых аромато-аллергенов');
    }
    if (category === 'spf' || category === 'hair_spf') {
      score += 1;
      notes.push('целевая UV-защита');
    }
  }

  // 5. Моющая система: жёсткий сульфат или мягкая база.
  const rinseOff = ['cleanser', 'shampoo', 'scalp_scrub'].includes(category);
  if (has(/sodium lauryl sulfate|\bsls\b/i)) {
    score -= 2.5;
    notes.push('жёсткий сульфат SLS');
  } else if (has(/sodium laureth sulfate|\bsles\b/i)) {
    score -= 1.5;
    notes.push('сульфат SLES');
  } else if (
    rinseOff &&
    has(/cocamidopropyl betaine|coco-glucoside|decyl glucoside|sodium cocoyl|sodium lauroyl|poloxamer|peg-6 caprylic\/capric glycerides|cetrimonium bromide/i)
  ) {
    score += 1;
    notes.push('мягкая моющая система');
  }

  // 6. Волосяное кондиционирование и протеины.
  const hairCategory = ['conditioner', 'hair_mask', 'leave_in', 'hair_serum', 'shampoo'].includes(category);
  if (hairCategory && has(/behentrimonium|cetrimonium chloride|steartrimonium/i)) {
    score += 1;
    notes.push('катионное кондиционирование');
  }
  if (has(/hydrolyzed (wheat|soy|rice|silk|keratin|collagen|oat|vegetable)/i)) {
    score += 0.5;
    notes.push('гидролизованные протеины');
  }
  if (
    (category === 'scalp_care' || category === 'hair_serum') &&
    has(/caffeine|niacinamide|zinc pca|biotin|pyridoxine|aminexil/i)
  ) {
    score += 0.5;
    notes.push('скальп-активы');
  }

  // 7. Раздражители и сенсибилизаторы.
  const alcoholPos = pos(/alcohol denat|denatured alcohol|isopropyl alcohol|sd alcohol/i);
  // В санскринах спирт функционален (распределяемость, быстрая плёнка):
  // тот же пенальти, что в креме, делал бы 6-фильтровый SPF хуже базового тонера.
  const alcoholScale = filters >= 2 ? 0.5 : 1;
  if (alcoholPos === 0) {
    score -= 2 * alcoholScale;
    notes.push('спирт первым ингредиентом');
  } else if (alcoholPos > 0 && alcoholPos <= 3) {
    score -= 1.5 * alcoholScale;
    notes.push('спирт в начале списка');
  } else if (alcoholPos > 3) {
    score -= 0.5 * alcoholScale;
    notes.push('спирт в составе');
  }
  if (has(/fragrance|parfum|perfume/i)) {
    score -= 0.5;
    notes.push('отдушка');
  }
  const fragranceAllergens = count(
    /linalool|limonene|citronellol|geraniol|citral|hexyl cinnamal|benzyl salicylate|alpha-isomethyl ionone|eugenol|isoeugenol/i,
  );
  if (fragranceAllergens >= 2) {
    score -= 1;
    notes.push('несколько ароматических аллергенов');
  }
  if (has(/methylisothiazolinone|butylphenyl methylpropional|lilial/i)) {
    score -= 1;
    notes.push('сильный аллерген/CMR-ароматизатор');
  }
  const cleanFormula =
    !has(/fragrance|parfum|perfume/i) &&
    !has(/methylisothiazolinone|butylphenyl methylpropional|lilial/i) &&
    alcoholPos === -1 &&
    !has(/sodium lauryl sulfate|\bsls\b/i);
  if (cleanFormula) {
    score += 0.5;
    notes.push('без спирта/отдушки/сильных аллергенов');
  }

  // 8. Кислоты без раскрытой концентрации.
  const acids = count(/glycolic acid|salicylic acid|lactic acid|mandelic acid|gluconolactone|betaine salicylate|lactobionic acid/i);
  if (acids > 0 && !/\d+\s*%/.test(inci) && acids < 2) {
    score -= 0.5;
    notes.push('кислота без раскрытой концентрации/pH');
  }

  // 9. Запрещённое по Annex II — точный официальный реестр, а не локальный
  // список-подстрока. Hydroquinone сохраняет Annex III exception; D4 and
  // Annex II-only ingredients still cap the product score.
  const prohibited = tokens.filter((token) => isProhibitedName(token));
  if (prohibited.length > 0) {
    notes.push(`запрещённое по Annex II: ${prohibited.join(', ')} — потолок 2/10`);
    return {
      corridor: [0, 2],
      rationale: `Официальная проверка INCI по Annex II: ${notes.join('; ')}. Балл не выше 2/10.`,
    };
  }

  score = Math.max(2, Math.min(10, score));
  // Смываемые и «сервисные» формы не бывают почти эталонными: их вклад в кожу
  // ограничен временем контакта или функцией фиксации.
  if (['cleanser', 'shampoo', 'scalp_scrub'].includes(category)) score = Math.min(score, 8);
  if (['mask', 'hair_mask', 'conditioner'].includes(category)) score = Math.min(score, 9);
  if (category === 'styling') score = Math.min(score, 7);

  // Коридор ±1.5 — честная неопределённость позиционной оценки без раскрытых
  // концентраций; границы берём наружу (floor/ceil), чтобы 4.0 не превращалось
  // в 4.5 из-за округления к половине.
  const homosalateLimit = findUvFilter('homosalate')?.euMaximumConcentration;
  const undisclosedHomosalateLimit = category === 'spf' && tokens.some(
    (token) => /homosalate/i.test(token) && !/\d/.test(token),
  ) && !!homosalateLimit;
  const min = Math.max(0, Math.floor(score - 1.5 - (undisclosedHomosalateLimit ? 2 : 0)));
  const hairUvUncertainty = category === 'hair_spf' && filters >= 2 ? 1 : 0;
  const max = Math.min(10, Math.ceil(score + 1.5) + hairUvUncertainty);
  if (undisclosedHomosalateLimit) {
    notes.push(`Homosalate: Annex VI limit ${homosalateLimit}; concentration is not disclosed`);
  }
  if (hairUvUncertainty) {
    notes.push('два Annex VI фильтра в несмываемом продукте; эффективность готовой формулы требует отдельного теста');
  }
  return {
    corridor: [min, max],
    rationale: `Независимая оценка по фактам формулы (v2): ${
      notes.join('; ') || 'сбалансированная база без сильных плюсов и минусов'
    }. Оценка ${score.toFixed(1)}/10, коридор ±1.5${hairUvUncertainty ? ' + неопределённость эффективности готовой UV-формулы' : ''}.`,
  };
}

function claimsFor(name: string, category: string): string[] {
  const n = name.toLowerCase();
  const out: string[] = [];
  if (/anti[-\s]?age|revitalift|retinol|peptide|collagen|wrinkle|лифтинг|антивозр/.test(n)) out.push('антивозрастной уход');
  if (/bright|glow|vitamin c|niacinamide|spot|pigment|осветл/.test(n)) out.push('осветление');
  if (/hydra|hyalur|moist|увлажн/.test(n)) out.push('увлажнение');
  if (/acne|blemish|clear|salicylic|акне/.test(n)) out.push('против несовершенств');
  if (/repair|barrier|ceramide|cica| soothing|успока/.test(n)) out.push('восстановление');
  if (/spf|sunscreen|sun/.test(n)) out.push('солнцезащита');
  if (/shampoo|шампун/.test(n)) out.push('очищение волос');
  if (/conditioner|кондиционер/.test(n)) out.push('кондиционирование');
  if (out.length === 0) out.push(category === 'spf' ? 'солнцезащита' : 'ежедневный уход');
  return out;
}

function axesFor(
  inci: string,
  category: string,
  actives: ReturnType<typeof activeList>,
  name: string,
): string[] {
  if (category === 'hair_serum') {
    // Сыворотка для волос по умолчанию кондиционирует; рост — только если
    // бренд/название прямо заявляет growth-линию.
    return /growth|density|aminexil|neogenic|redensyl/i.test(name) ? ['growth'] : ['conditioning'];
  }
  if (category === 'hair_spf') {
    // Без распознанного UV-фильтра «солнцезащита» в топе была бы ложью:
    // Aveda Sun Care строится на салицилатах/циннамате без первичного фильтра.
    return UV_FILTER_RE.test(inci) ? ['sun_protection'] : ['hydration'];
  }
  const base = CATEGORY_AXES[category] ?? ['hydration'];
  if (['serum', 'toner', 'essence', 'pads'].includes(category)) {
    const fromActives = [...new Set(actives.map((a) => ACTIVES.find((x) => x.inci === a.inci)?.axis))]
      .filter((x): x is string => !!x);
    return [...new Set([...base, ...fromActives])].slice(0, 3);
  }
  return base.slice(0, 2);
}

function archetypeFor(category: string): string {
  return NOUN[category] ?? 'средство';
}

function loadJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(path.resolve(file), 'utf8')) as T;
  } catch {
    return null;
  }
}

/**
 * Нормализация и проверка пригодности строки INCI вынесены в `lib/inciText.ts`:
 * их же использует qa-refresh-formulas.ts, чтобы кандидат в корпус проходил тот
 * же фильтр, что и запись при сборке.
 */

function uvFiltersFor(inci: string, sourceUrl?: string): MatrixOut['uvFilters'] {
  const out: Array<{ name: string; declaredPct: number | null; sourceUrl?: string }> = [];
  const seen = new Set<string>();
  for (const token of inci.split(',')) {
    // «Titanium Dioxide [Nano]» и пояснения в скобках — это тот же фильтр.
    const clean = token.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ').trim();
    const filter = findUvFilter(clean);
    if (!filter || seen.has(filter.canonicalName)) continue;
    seen.add(filter.canonicalName);
    const pct = token.match(/(\d+(?:[.,]\d+)?)\s*%/);
    const declaredPct = pct ? parseFloat(pct[1].replace(',', '.')) : null;
    out.push({
      name: filter.canonicalName,
      declaredPct,
      // Процент напечатан в самом списке ингредиентов страницы-источника —
      // это и есть доказательство, поэтому ссылка на источник у числа есть.
      ...(declaredPct !== null && sourceUrl ? { sourceUrl } : {}),
    });
  }
  return out.length > 0 ? out : undefined;
}

function toEntry(
  e: SourceEntry,
  options: {
    gapFiller?: boolean;
    forceInci?: string;
    refreshNote?: string;
    /**
     * Структурное расхождение публикаций (P3): текст в notes нельзя ни посчитать,
     * ни перепроверить, поэтому спор «что добавила/убрала новая редакция» живёт
     * отдельным полем карточки.
     */
    disagreement?: MatrixOut['sourceDisagreement'];
  } = {},
): MatrixOut | null {
  const repair = options.forceInci ? undefined : INCI_OVERRIDES[e.id];
  const normalized = normalizeInci(options.forceInci ?? repair?.inci ?? e.inci);
  if (!isPlausibleInci(normalized, e.allowShort)) return null;
  const category = (TYPE_OVERRIDES[e.id] ?? e.categoryId) as ProductType;
  const actives = activeList(normalized, e.name);
  const { corridor, rationale } = scoreRule(normalized, category, e.name);
  const sources = [...e.sources];
  if (sources.length === 0 && e.idUrl) {
    sources.push({ url: e.idUrl, kind: 'database', accessedAt: ACCESSED, note: 'INCIDecoder' });
  }
  const primarySource = primarySourceUrl(sources);

  // Реестр раскрытых чисел поверх автоматически найденных: у числа появляется
  // ссылка-доказательство, а доза из описания помечается как недоступная
  // разбору (движок видит список и название, но не текст витрины).
  const doseRows = declaredDoses[e.id] ?? [];
  const doseNotes: string[] = [];
  const keyActives = actives.map((active) => {
    const hit = doseRows.find((row) => safetyKey(row.inci) === safetyKey(active.inci));
    if (hit) {
      if (active.declaredPct !== null && active.declaredPct !== hit.pct) {
        doseNotes.push(
          `${active.inci}: в тексте ${active.declaredPct}%, на странице ${hit.pct}% — оставляем текст`,
        );
        return active;
      }
      return {
        ...active,
        declaredPct: hit.pct,
        sourceUrl: hit.url,
        ...(hit.inInci ? {} : { declaredInInci: false }),
      };
    }
    // Число напечатано в самом списке ингредиентов: источник — страница, с
    // которой скопирован состав (её живость проверяет qa-add-source --verify).
    if (active.declaredPct !== null && !active.sourceUrl && primarySource) {
      return { ...active, sourceUrl: primarySource };
    }
    return active;
  });

  // Класс в названии вместо INCI-имени: «The Ordinary AHA 30% + BHA 2%»,
  // «L'Oréal Revitalift 1.5% Pure Hyaluronic Acid». Без этого шага опубликованная
  // брендом цифра просто терялась (в corpus-журнале она видна как
  // dose-class: …).
  const classPass = classNamedDoses(e.name, keyActives);
  const dosedActives = classPass.applied.length
    ? keyActives.map((active) => {
        const hit = classPass.applied.find((entry) => entry.inci === active.inci);
        return hit
          ? { ...active, declaredPct: hit.pct, declaredInInci: false, sourceUrl: primarySource }
          : active;
      })
    : keyActives;

  // Однокомпонентный состав с «100% X» в названии: доля опубликована прямо.
  const soloTokens = normalized
    .split(/[,;]/)
    .map((token) => token.trim())
    .filter(Boolean);
  const solo = singleIngredientFullDose(e.name, soloTokens);
  if (solo) {
    const existing = dosedActives.find(
      (active) => norm(active.inci) === norm(solo.inci) || norm(solo.inci).startsWith(norm(active.inci)),
    );
    if (existing) {
      existing.declaredPct = solo.pct;
      existing.declaredInInci = false;
      if (!existing.sourceUrl && primarySource) existing.sourceUrl = primarySource;
    } else {
      dosedActives.push({
        inci: solo.inci,
        declaredPct: solo.pct,
        role: 'раскрытая брендом доля: единственный компонент списка',
        declaredInInci: false,
        ...(primarySource ? { sourceUrl: primarySource } : {}),
      });
    }
    classPass.notes.push(`«100% ${solo.inci}» в названии при однокомпонентном списке`);
  }

  const phRow = (declaredPh[e.id] ?? [])[0];

  const safetyRefs: NonNullable<MatrixOut['safetyRefs']> = [];
  for (const token of normalized.split(/[,;]/)) {
    const row = safetyByKey.get(safetyKey(token));
    if (!row || safetyRefs.some((ref) => ref.name === row.name)) continue;
    safetyRefs.push({
      name: row.name,
      url: row.url,
      kind: row.kind,
      accessedAt: row.accessedAt,
      note: row.note,
    });
  }
  // Ссылка на собственный репозиторий вместо внешнего источника больше не
  // подставляется: запись без источника должна быть видна как `unverified`
  // (дефект D-25), а не замаскирована заглушкой kind: "project".
  // Чем расходится публикация: обновление редакции — это всегда спор
  // «старая запись корпуса против действующей страницы». Решает бренд: если
  // среди источников есть страница производителя, побеждает она (decision
  // brand-wins), иначе — согласованная парой база (database-wins). Сам спор
  // приходит из `addToPool` структурированным полем.
  const disagreement = options.disagreement;

  return {
    id: e.id,
    brand: e.brand,
    brandGroup: e.brandGroup,
    name: e.name,
    categoryId: category,
    inci: normalized,
    declaredClaims: claimsFor(e.name, category),
    keyActives: dosedActives,
    ph: phRow?.ph ?? null,
    uvFilters: uvFiltersFor(normalized, primarySource),
    pregnancyFacts: pregnancyFacts(normalized),
    safetyNotes: safetyNotes(normalized, category),
    expectedAxes: options.forceInci
      ? axesFor(normalized, category, actives, e.name)
      : (AXES_OVERRIDES[e.id] ?? axesFor(normalized, category, actives, e.name)),
    expectedArchetype: archetypeFor(category),
    scoreCorridor: corridor,
    corridorRationale: rationale,
    safetyRefs: safetyRefs.length > 0 ? safetyRefs : undefined,
    sourceDisagreement: disagreement,
    sources,
    verifiedAt: ACCESSED,
    gapFiller: options.gapFiller,
    regression: REGRESSION_IDS.has(e.id) || undefined,
    notes: `provenance: ${e.status}${
      sources.length === 0 ? '; unverified: нет внешнего источника (D-25)' : ''
    }${repair ? `; inci-repair: ${repair.reason}` : ''}${options.refreshNote ?? ''}${
      phRow
        ? `; ph-source: «${phRow.ph}» опубликовано на ${phRow.domains.join(' + ')} (${phRow.url})`
        : ''
    }${doseNotes.length > 0 ? `; dose-disagreement: ${doseNotes.join('; ')}` : ''}${
      classPass.notes.length > 0 ? `; dose-class: ${classPass.notes.join('; ')}` : ''
    }${
      safetyRefs.length > 0 ? `; safety-refs: ${safetyRefs.length}` : ''
    }`,
  };
}

const bulk = loadJson<{ entries: SourceEntry[] }>('qa/corpus/verified-bulk.json')?.entries ?? [];
const qa = loadJson<{ entries: SourceEntry[] }>('qa/corpus/verified-qa-all.json')?.entries ?? [];
const extra = loadJson<{ entries: SourceEntry[] }>('qa/corpus/extra.json')?.entries ?? [];
const secondSources =
  loadJson<{
    sources: Record<
      string,
      { url: string; kind: string; accessedAt: string; note?: string }
    >;
  }>('qa/corpus/second-sources.json')?.sources ?? {};
const manual = loadJson<{ entries: SourceEntry[] }>('qa/corpus/manual.json')?.entries ?? [];

/**
 * Раскрытые брендом числа (scripts/qa-harvest-doses.ts): концентрации и pH.
 * В карточку попадает только то, что подтверждено вторым независимым доменом
 * либо напечатано в самом списке ингредиентов; всё остальное остаётся null.
 */
interface DoseRecord {
  inci: string;
  pct: number;
  url: string;
  domain: string;
  fragment: string;
  inInci: boolean;
  crossDomain: boolean;
}
interface PhRecord {
  ph: string;
  url: string;
  domain: string;
  fragment: string;
  domains: string[];
}
const declarations =
  loadJson<{ doses?: Record<string, DoseRecord[]>; ph?: Record<string, PhRecord[]> }>(
    'qa/corpus/doses.json',
  ) ?? {};
const declaredDoses = declarations.doses ?? {};
const declaredPh = declarations.ph ?? {};

/**
 * Ссылки на регуляторный акт по опасному компоненту (scripts/qa-safety-refs.ts):
 * реестр содержит только те строки, где страница живая и имя вещества реально
 * встречается в тексте акта.
 */
interface SafetyRow {
  name: string;
  kind: string;
  url: string;
  note?: string;
  accessedAt: string;
}
const safetyRegistry = loadJson<{ refs?: SafetyRow[] }>('qa/corpus/safety-refs.json')?.refs ?? [];
const safetyKey = (value: string): string =>
  value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const safetyByKey = new Map(safetyRegistry.map((row) => [safetyKey(row.name), row]));

/** Источники карточки, где пишет сам продавец товара (не база ингредиентов). */
function primarySourceUrl(sources: MatrixOut['sources']): string | undefined {
  return (
    sources.find((s) => s.kind === 'brand' || s.kind === 'regulatory')?.url ?? sources[0]?.url
  );
}

/**
 * Актуальные публикации состава (см. scripts/qa-refresh-formulas.ts): там, где
 * старая редакция INCI больше нигде не опубликована, корпус переводится на
 * действующую формулу, которую подтверждают ≥2 независимых домена.
 */
interface RefreshRecord {
  inci: string;
  sources: SourceEntry['sources'];
  /** Если актуальная публикация — другой продукт/редакция бренда. */
  name?: string;
  agreement?: number;
  drift?: number;
  /** Что появилось и что пропало относительно прежней редакции состава. */
  added?: string[];
  removed?: string[];
}
const refreshes =
  loadJson<{ records: Record<string, RefreshRecord> }>('qa/corpus/refreshed.json')?.records ?? {};

const ANCHOR_BRANDS = new Set([
  "L'Oréal Paris", 'Garnier', 'Nivea', 'CeraVe', 'Neutrogena',
  'Round Lab', 'Skin1004', 'Celimax', 'COSRX', 'Beauty of Joseon',
  'La Roche-Posay', 'Vichy', 'Bioderma', 'Avène', 'Uriage',
  'Librederm', 'Natura Siberica', 'Art&Fact', 'Mixit', 'Vitex',
]);

const ALL_TYPES: ProductType[] = [
  'toner', 'pads', 'serum', 'cream', 'spf', 'cleanser', 'eye_cream', 'mask',
  'exfoliant', 'face_oil', 'essence', 'retinol', 'spot_treatment',
  'shampoo', 'conditioner', 'hair_mask', 'hair_serum', 'hair_oil', 'leave_in',
  'scalp_care', 'hair_spf', 'styling', 'scalp_scrub',
];

type PoolItem = { entry: MatrixOut; rank: number };

const pool: PoolItem[] = [];
const seenNames = new Set<string>();
const seenInci = new Set<string>();
/** Записи с тонким классом формулы — добавляются в корпус сверх квот (P2). */
const thinClassIds = new Set<string>();
/** Все заявленные тонкие классы — включая те, что не дошли до пула (D-44). */
const declaredThin = new Set<string>();
/**
 * Реестр закрепления: карточки, которые что-то доказывают (регрессия по типу,
 * тонкий класс, вручную починенный INCI). Квоты не имеют права вытеснить их из
 * корпуса молча — за это отвечает QA_MATRIX_FORCED_IDS и проверка валидации
 * (дефект D-37: cerave-moisturising-cream выпала из выборки при перестановке).
 */
const forcedIds = new Set<string>();

/**
 * Единственный случай, когда карточка без внешнего источника имеет право быть
 * в корпусе: ручная курация (rank 0) и шесть записей, явно разобранных в D-25
 * как честный остаток O-09. Кандидат из автоматического подборщика
 * (`status: not-found`, `sources: []`) в корпус не попадает: иначе он молча
 * занимает квоту типа и увеличивает остаток провенанса (дефект D-45 — так в
 * корпус прошёл Kérastase Nutritive Lait Vital без единого источника).
 */
const UNVERIFIED_ALLOWLIST = new Set([
  'vichy-dercos-neogenic-scalp-serum',
  'art-fact-peptide-cream',
  'mixit-hydrating-sheet-mask',
  'mixit-eye-care-peptide-cream',
  'mixit-hyaluronic-acid-serum',
  'cosrx-ac-collection-blemish-spot-cream',
]);

function addToPool(record: SourceEntry, rank: number): void {
  // Обновлённая формула принимается только если она сама проходит фильтр
  // пригодности INCI: страница-источник может отдать хвост с маркетинговым
  // текстом, и тогда запись молча исчезла бы из корпуса (проверено на
  // Beauty of Joseon Dynasty Cream — карточка Costco дописала «www.» в список).
  const candidate = refreshes[record.id];
  const refresh =
    candidate && isPlausibleInci(normalizeInci(candidate.inci)) ? candidate : undefined;
  if (candidate && !refresh) {
    console.warn(`⚠ ${record.id}: обновлённый состав непригоден как INCI — оставляю исходную запись`);
  }
  const e: SourceEntry = refresh
    ? {
        ...record,
        name: refresh.name ?? record.name,
        inci: refresh.inci,
        sources: refresh.sources,
        status: 'refreshed',
      }
    : record;
  const external = (e.sources ?? []).filter((source) => source.kind !== 'project');
  if (external.length === 0 && rank > 0 && !UNVERIFIED_ALLOWLIST.has(e.id)) {
    console.warn(`⚠ ${e.id}: ни одного внешнего источника и это не ручная курация — в корпус не идёт (D-45)`);
    return;
  }
  const nameKey = `${e.brand}|${norm(e.name)}`;
  // Ключ дубля — список целиком. Префикс в 160 символов склеивал разные
  // редакции: две публикации CeraVe mineral SPF50 (с активным перечнем и без)
  // совпадали по началу строки на 30 токенов, и вторая молча исчезала из
  // корпуса вместе со своим тонким классом (дефект D-44). Ровно то же
  // определение дубля, что и в `validateMatrix`: генератор и проверка не
  // должны расходиться.
  const inciKey = norm(e.inci);
  if (e.thinClass) declaredThin.add(e.id);
  if (WAVE1.has(norm(e.name)) || EXCLUDE_IDS.has(e.id)) return;
  if (seenNames.has(nameKey) || seenInci.has(inciKey)) return;
  const isAnchor = ANCHOR_BRANDS.has(e.brand);
  // Для обновлённой формулы старые вторые источники не действуют: они описывают
  // прошлую редакцию состава.
  const extraSource = refresh ? undefined : secondSources[e.id];
  const withSources =
    extraSource && !e.sources.some((s) => s.url === extraSource.url)
      ? { ...e, sources: [...e.sources, extraSource] }
      : e;
  const entry = toEntry(withSources, {
    gapFiller: !isAnchor,
    forceInci: refresh?.inci,
    disagreement:
      refresh && ((refresh.added?.length ?? 0) > 0 || (refresh.removed?.length ?? 0) > 0)
        ? {
            missing: refresh.removed ?? [],
            extra: refresh.added ?? [],
            // Побеждает то чтение, которое стало корпусным: страница бренда —
            // первоисточник этикетки, база — её пересказ.
            decision: withSources.sources.some((source) => source.kind === 'brand')
              ? 'brand-wins'
              : 'database-wins',
            agreementPct: refresh.agreement,
          }
        : undefined,
    refreshNote: refresh
      ? `; formula-refresh: 2026-10-25 — актуальная публикация вместо недоступной старой редакции (источники согласуются на ${refresh.agreement ?? 0}%)`
      : undefined,
  });
  if (!entry) return;
  seenNames.add(nameKey);
  seenInci.add(inciKey);
  if (e.thinClass) {
    entry.notes = `${entry.notes ?? ''}; thin-class: ${e.thinClass}`;
    // Тонкий класс — это всегда закрепление поведения: карточка обязана попасть
    // в регрессионный набор, иначе «класс» существует только в комментариях.
    entry.regression = true;
    thinClassIds.add(entry.id);
  }
  // Всё, что закрепляет поведение — регрессия по типу, тонкий класс или
  // вручную починенный INCI, — попадает в реестр принудительного покрытия.
  if (entry.regression || entry.notes?.includes('inci-repair')) forcedIds.add(entry.id);
  pool.push({ entry, rank });
}

for (const e of manual) addToPool(e, 0);
for (const e of extra) addToPool(e, 1);
for (const e of qa) addToPool(e, 2);
for (const e of bulk.filter((x) => x.status === 'verified')) addToPool(e, 3);
for (const e of bulk.filter((x) => x.status === 'one-source')) addToPool(e, 4);

const selected: MatrixOut[] = [];
const selectedIds = new Set<string>();
const brandCount = new Map<string, number>();
const typeCount = new Map<string, number>();

/**
 * Потолок выборки: 90 записей кампании (MATRIX_TARGET_TOTAL) плюс волна тонких
 * классов P2. Квоты (23 типа ≥3, 20 брендов ≥3, РФ ≥15) от этого не меняются —
 * тонкие классы добавляются поверх, а не вместо.
 */
const SELECT_CAP = 105;

/** Записей кампании обязано быть в корпусе минимум столько (цель аудита). */
const CAMPAIGN_TOTAL = 90;

/** Потолки выборки, в которые упёрся отбор: молча их терять нельзя (D-43). */
const refused = new Map<string, number>();
let beyondCapCount = 0;

/**
 * `beyondCap: true` — карточка, которой требует инвариант: реестр закрепления
 * (тонкий класс, регрессия, ремонт INCI) либо квота типа/бренда. Потолок
 * выборки ограничивает только произвольный добор, иначе он незаметно съедает
 * квоты. Так и случилось, когда волна P2 упёрлась в 105: вытесненная карточка
 * оказалась третьим представителем своего типа, и «23/23 типа ≥3» превратилось
 * в 22/23 без единой красной строки (дефект D-43).
 */
function add(item: { entry: MatrixOut }, options: { beyondCap?: boolean } = {}): boolean {
  if (selectedIds.has(item.entry.id)) return false;
  if (selected.length >= SELECT_CAP && !options.beyondCap) {
    refused.set('потолок выборки', (refused.get('потолок выборки') ?? 0) + 1);
    return false;
  }
  if (selected.length >= SELECT_CAP) beyondCapCount += 1;
  selected.push(item.entry);
  selectedIds.add(item.entry.id);
  brandCount.set(item.entry.brand, (brandCount.get(item.entry.brand) ?? 0) + 1);
  typeCount.set(item.entry.categoryId, (typeCount.get(item.entry.categoryId) ?? 0) + 1);
  return true;
}

function pick(filter: (item: PoolItem) => boolean, score: (item: PoolItem) => number): PoolItem | undefined {
  return pool
    .filter((item) => !selectedIds.has(item.entry.id) && filter(item))
    .sort((a, b) => score(b) - score(a) || a.rank - b.rank)[0];
}

// 1. Ручные RU-записи всегда в корпусе.
for (const item of pool.filter((p) => p.rank === 0)) add(item);

// 1.5. Реестр закрепления идёт ДО квот: карточка, которая что-то доказывает
// (тип, тонкий класс, починенный INCI), не имеет права уступить место случайному
// добору. Без этого шага перестановка приоритетов молча выбрасывала закреплённую
// формулу из корпуса — её тесты продолжали зелёными, потому что исчезала сама
// карточка, а не проверка (дефект D-37).
for (const item of pool.filter((p) => forcedIds.has(p.entry.id))) add(item, { beyondCap: true });

// 2. Каждый из 20 якорных брендов — минимум 3 средства.
for (const brand of ANCHOR_BRANDS) {
  while ((brandCount.get(brand) ?? 0) < 3) {
    const item = pick(
      (p) => p.entry.brand === brand,
      (p) =>
        (3 - p.rank) * 10 +
        ((typeCount.get(p.entry.categoryId) ?? 0) < 3 ? 6 : 0) +
        (ANCHOR_BRANDS.has(p.entry.brand) ? 2 : 0),
    );
    // `add` обязан вернуть, попал ли кандидат: пока квота считалась выполненной,
    // а добавление молча отклонялось потолком выборки, этот цикл крутился вечно
    // (дефект D-43: корпус упирался в SELECT_CAP, и генератор зависал намертво).
    // Квота бренда — инвариант, её потолок не держит.
    if (!item || !add(item, { beyondCap: true })) break;
  }
}

// 3. Каждый тип — минимум 3 средства, приоритет якорным брендам.
for (const type of ALL_TYPES) {
  while ((typeCount.get(type) ?? 0) < 3) {
    const item = pick(
      (p) => p.entry.categoryId === type,
      (p) =>
        (ANCHOR_BRANDS.has(p.entry.brand) ? 8 : 0) +
        (3 - p.rank) * 5 +
        (3 - Math.min(3, brandCount.get(p.entry.brand) ?? 0)) * 2,
    );
    // Квота типа — инвариант корпуса, потолок выборки её не держит (D-43).
    if (!item || !add(item, { beyondCap: true })) break;
  }
}

// 4. Добор до цели кампании с разнообразием по типам и брендам.
while (selected.length < CAMPAIGN_TOTAL) {
  const item = pick(
    () => true,
    (p) =>
      (3 - p.rank) * 8 +
      (ANCHOR_BRANDS.has(p.entry.brand) ? 5 : 0) +
      ((typeCount.get(p.entry.categoryId) ?? 0) < 5 ? 4 : 0) +
      ((brandCount.get(p.entry.brand) ?? 0) < 5 ? 3 : 0),
  );
  if (!item || !add(item)) break;
}

// 5. Тонкие классы формул (P2): добавляются сверх квот, потому что закрепляют
// регрессию, а не расширяют покрытие. Отсутствие записи в пуле — не тишина, а
// предупреждение: класс заявлен в реестре, но подтвердить его нечем.
for (const id of thinClassIds) {
  if (selectedIds.has(id)) continue;
  const item = pool.find((p) => p.entry.id === id);
  if (!item) {
    console.warn(`⚠ тонкий класс ${id} не дошёл до пула (непригодный INCI или дубль)`);
    continue;
  }
  if (!add(item, { beyondCap: true })) console.warn(`⚠ тонкий класс ${id} уже в корпусе (повтор)`);
}

if (refused.size > 0) {
  console.warn(
    `⚠ отборов, не попавших в корпус: ${[...refused].map(([reason, n]) => `${reason} — ${n}`).join('; ')}`,
  );
}
if (beyondCapCount > 0) {
  console.log(`сверх потолка выборки (реестр закрепления): ${beyondCapCount}`);
}

// Заявленный тонкий класс обязан быть виден в корпусе: без этой строки дубль
// публикации съедал карточку вместе с её регрессией молча (D-44).
for (const id of [...declaredThin].filter((x) => !selectedIds.has(x) && !EXCLUDE_IDS.has(x))) {
  console.warn(`⚠ тонкий класс ${id} не дошёл до корпуса (дубль публикации или непригодный INCI)`);
}

/**
 * Карточки ручной волны 1 живут в `src/data/qaBrandMatrix.ts` (QA_MATRIX_WAVE1)
 * и в этот файл не пишутся, но в корпус входят: инвариант бренда считается по
 * QA_MATRIX = волна 1 + данные, иначе генератор краснеет на
 * Skin1004 (2 данных + 1 ручной тонер = 3 в корпусе).
 */
const WAVE1_BRANDS = new Set(['Round Lab', 'Skin1004', 'COSRX']);

/**
 * Инварианты покрытия проверяются здесь же, где и собирались: генератор обязан
 * покраснеть, если квота типов/брендов/РФ не сошлась, а не отдать файл, который
 * потом молча пройдёт `--validate` (там это предупреждение, а не ошибка).
 */
const invariantBreaches: string[] = [];
for (const type of ALL_TYPES) {
  const n = typeCount.get(type) ?? 0;
  if (n < 3) invariantBreaches.push(`тип ${type}: ${n}/3`);
}
for (const brand of ANCHOR_BRANDS) {
  const n = (brandCount.get(brand) ?? 0) + (WAVE1_BRANDS.has(brand) ? 1 : 0);
  if (n < 3) invariantBreaches.push(`бренд ${brand}: ${n}/3`);
}
const ruSelected = selected.filter((e) => e.brandGroup === 'ru').length;
if (ruSelected < 15) invariantBreaches.push(`РФ: ${ruSelected}/15`);
if (selected.length < CAMPAIGN_TOTAL) {
  invariantBreaches.push(`корпус: ${selected.length}/${CAMPAIGN_TOTAL}`);
}
for (const breach of invariantBreaches) console.error(`✗ инвариант покрытия: ${breach}`);
if (invariantBreaches.length > 0) process.exitCode = 1;

const entries = selected;

const forced = [...forcedIds].sort();
const droppedForced = forced.filter((id) => !selectedIds.has(id));
for (const id of droppedForced) {
  console.warn(`⚠ закреплённая карточка ${id} не дошла до корпуса (потолок выборки)`);
}

const header = `/**
 * Сгенерировано scripts/qa-build-corpus.ts из qa/corpus/*.json.
 * Не редактировать вручную: правки — в исходных JSON и повторная сборка.
 */

import type { MatrixProduct } from './qaBrandMatrix';

export const QA_MATRIX_DATA: MatrixProduct[] = ${JSON.stringify(entries, null, 2)} as MatrixProduct[];

/**
 * Реестр закрепления: id, которые обязаны быть в корпусе, потому что что-то
 * доказывают (регрессия по типу, тонкий класс формулы, вручную починенный INCI).
 * Выпадение такой карточки — не оптимизация покрытия, а молчаливая потеря
 * проверки, поэтому оно красное в \`validateMatrix\` (D-37).
 */
export const QA_MATRIX_FORCED_IDS: string[] = ${JSON.stringify(forced, null, 2)};
`;

const OUT_FILE = path.resolve('src/data/qaBrandMatrixData.ts');
// Сгенерированный файл живёт под тем же гейтом `prettier --check`, что и весь
// src/: если писатель выдаёт свой формат, первая же пересборка корпуса краснеет
// в CI, а «руками причесанный» файл перестаёт совпадать с выводом генератора
// (дефект D-41). Прогон через prettier делает вывод генератора каноническим.
const prettierOptions = await resolveConfig(OUT_FILE, { useCache: false });
writeFileSync(OUT_FILE, await format(header, { ...prettierOptions, filepath: OUT_FILE }), 'utf8');
console.log('entries', entries.length);
console.log('закреплённых id (регрессия/тонкий класс/ремонт INCI):', forced.length);
const byType = new Map<string, number>();
const byBrand = new Map<string, number>();
for (const e of entries) {
  byType.set(e.categoryId, (byType.get(e.categoryId) ?? 0) + 1);
  byBrand.set(e.brand, (byBrand.get(e.brand) ?? 0) + 1);
}
console.log('types', Object.fromEntries(byType));
console.log('brands', Object.fromEntries(byBrand));

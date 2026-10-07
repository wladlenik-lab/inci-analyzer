import { ProductType } from '../types';
import { findUvFilter } from '../data/uvRegistry';
import { splitInci, stripInciHeader } from '../utils/inciParser';

/**
 * Автоопределение ФОРМЫ средства.
 *
 * Прежняя версия суммировала ключевые слова и решала формой по наличию активов:
 * список «сыворотка» весил 2, список «крем» — 1. Актив есть почти в любом
 * средстве, поэтому на корпусе из 78 курированных средств с человеческой
 * разметкой категории детектор угадывал тип в 27 случаях (35%), а 19 чужих
 * средств назывались «сывороткой» — включая все четыре крема и два шампуня
 * (Vichy Dercos Shampoo → «сыворотка»). Ниацинамид не отличает тоник от крема.
 *
 * Теперь три раздельных слоя, и ПОРЯДОК принципиален:
 *  1. этикетка («тоник», «пэды», «шампунь») — единственный прямой признак формы;
 *     слой работает, только если экран передал название средства;
 *  2. структура формулы — ПАВы, глины, эмольентно-окклюзивная фаза, лёгкая
 *     водная гелевая база, гидролаты, ферменты;
 *  3. активы — разрешают ничью между «сыворотка» и «эссенция», вес 1, сами
 *     форму не назначают.
 * Если ни один слой не дал перевеса — возвращаем `other`. Экран ввода не обязан
 * показывать «похоже, это сыворотка» в двух случаях из трёх.
 *
 * `exfoliant`, `retinol`, `spot_treatment` и `face_oil` раньше нельзя было
 * выразить вовсе: они есть как выбираемые категории (src/constants/categories.ts),
 * но отсутствовали в union `ProductType`, которым живёт косметичка, — и кислота
 * или масло честно подменялись «сывороткой» или «кремом», уводя разбор в чужой
 * анализатор. Union расширен, поэтому теперь это полноценные ответы.
 */

/** Токенизация без `\b`: для кириллицы `\b` без флага `u` не работает. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9а-яё]+/)
    .filter(Boolean);
}

/** Есть ли токен, начинающийся с любого из стеблей (ловит падежи: «сухого»). */
function hasStem(hay: string[], stems: string[]): boolean {
  return hay.some((w) => stems.some((s) => w.startsWith(s)));
}

/** Сколько различных INCI-позиций содержат хотя бы один из маркеров. */
function countHits(items: string[], markers: string[]): number {
  let n = 0;
  for (const marker of markers) {
    if (items.some((i) => i.includes(marker))) n++;
  }
  return n;
}

// ─── Слой 1: этикетка ──────────────────────────────────────────────────────────

/** Есть ли токен, совпадающий точно (для коротких слов, где префикс врёт). */
function hasExact(hay: string[], tokens: string[]): boolean {
  return hay.some((w) => tokens.includes(w));
}

/**
 * Проверять строго в этом порядке: от самого конкретного признака к общему.
 * «Очищающий крем» — это умывалка, а «солнцезащитный крем» — санскрин, и оба
 * содержат «крем».
 *
 * Короткие признаки (`sun`, `uv`, `spa`) заносятся в `exact`, а не в `stems`:
 * префикс «spa» превращал «Rice Overnight Spa Mask» в солнцезащитное средство,
 * а «sun» — «sunflower seed oil».
 */
interface LabelLayer {
  type: ProductType;
  stems: string[];
  exact?: string[];
}

/** Волосяные шаги: орган важнее лицевой лестницы, иначе шампунь уезжал в «сыворотку». */
const HAIR_LABEL_LAYERS: LabelLayer[] = [
  { type: 'scalp_scrub', stems: ['скраб', 'scrub', 'пилинг', 'peeling', 'gommage'] },
  { type: 'hair_mask', stems: ['маска', 'mask', 'pack', 'упаковка'] },
  { type: 'shampoo', stems: ['шампун', 'shampoo', 'cowash'] },
  {
    type: 'hair_serum',
    stems: ['сыворотк', 'serum', 'ампул', 'ampoule', 'концентрат', 'concentrate'],
  },
  { type: 'hair_oil', stems: ['масло', 'oil', 'эликсир', 'elixir'] },
  {
    type: 'leave_in',
    stems: ['несмываем', 'leave', 'спрей', 'spray', 'флюид', 'fluid', 'термозащ', 'heat'],
  },
  {
    type: 'conditioner',
    stems: ['кондиционер', 'conditioner', 'conditioning', 'бальзам', 'balm', 'крем', 'cream'],
  },
  { type: 'scalp_care', stems: ['лосьон', 'lotion', 'тоник', 'tonic', 'scalp'] },
];

const FACE_LABEL_LAYERS: LabelLayer[] = [
  {
    type: 'eye_cream',
    stems: ['глаз', 'окологлазн', 'eye', 'contour', 'periocular', 'regard'],
  },
  {
    type: 'pads',
    stems: ['пэд', 'пэды', 'патч', 'патчи', 'patch', 'patches', 'pad'],
  },
  {
    type: 'spf',
    stems: ['солнцезащ', 'санскрин', 'soleil', 'sunscreen', 'broad', 'anthelios', 'uv'],
    exact: ['sun', 'uv', 'spf', 'solaire'],
  },
  {
    type: 'cleanser',
    stems: [
      'cleanser',
      'cleansing',
      'wash',
      'умывалк',
      'умывающ',
      'пенк',
      'foam',
      'мицелляр',
      'micell',
      'demaqu',
      'сняти',
      'смывк',
      'гидрофильн',
      'мыло',
      'soap',
      'purifying',
      'clarifying',
    ],
  },
  { type: 'mask', stems: ['маска', 'mask', 'pack', 'sheet', 'плёнк'] },
  {
    // Эксфолиант после маски: «AHA peeling mask» остаётся маской, а
    // «peeling solution», «scrub» и «гоммаж» — это отдельная форма, у которой
    // теперь есть свой тип и свой анализатор.
    type: 'exfoliant',
    stems: [
      'эксфолиант',
      'exfoliat',
      'пилинг',
      'peeling',
      'scrub',
      'скраб',
      'гоммаж',
      'gommage',
      'отшелуш',
    ],
  },
  {
    type: 'toner',
    // RU «лосьон» — водичный тоник, EN «lotion» — лёгкая эмульсия. Развод по
    // рынку, а не по слову: поэтому они в разных слоях.
    // «liquid» (Paula's Choice BHA Liquid) — водянистый отшелушивающий тоник;
    // очищающие «liquid» перехватывает слой cleanser, он стоит выше.
    stems: ['тоник', 'toner', 'tonic', 'лотьон', 'лосьон', 'liquid', 'balancing', 'astringent'],
  },
  { type: 'essence', stems: ['эссенц', 'essence', 'essential'] },
  { type: 'ampoule', stems: ['ампул', 'ampoule', 'booster'] },
  // Ретиноид и точечное средство стоят ВЫШЕ сыворотки: «Retinol Serum» —
  // это средство с активом, у которого есть свой разбор, и терять его ради
  // слова «serum» в названии значит выдать анализ сыворотки за ретиноидный.
  {
    type: 'retinol',
    stems: [
      'ретинол',
      'ретиноев',
      'retinol',
      'retinal',
      'tretinoin',
      'адапален',
      'adapalene',
      'bakuchiol',
    ],
  },
  {
    type: 'spot_treatment',
    // «patch» здесь намеренно нет: патчи — слой `pads`, он стоит выше.
    stems: ['точечн', 'spot', 'blemish', 'breakout', 'cover'],
  },
  { type: 'serum', stems: ['сыворотк', 'syvorotka', 'serum', 'fluid', 'флюид'] },
  {
    type: 'cream',
    // EN «lotion» — лёгкая эмульсия; RU «лосьон» остаётся в тонере (см. выше).
    stems: ['крем', 'cream', 'emulsion', 'молочко', 'lotion', 'butter', 'barrier'],
  },
  {
    // голое «oil» здесь не используется: «Oil Control» — матирующий уход, а не
    // масло. Русское «масло» безопасно: волосяные масла перехватывает слой
    // органа, он выбирается раньше.
    type: 'face_oil',
    stems: ['facial', 'масло', 'эликсир', 'elixir'],
  },
];

const HAIR_ORGAN_STEMS = [
  'волос',
  'волосы',
  'hair',
  'scalp',
  'головы',
  'голове',
  'head',
  // «Anti-Dandruff Shampoo» не содержит слова «hair», но перхоть — признак
  // кожи головы; без этого шампунь Vichy Dercos уезжал в «сыворотку».
  'dandruff',
  'перхот',
  'sebo',
  'dercos',
];

function matchLayer(hay: string[], layer: LabelLayer): boolean {
  return hasStem(hay, layer.stems) || (layer.exact ? hasExact(hay, layer.exact) : false);
}

function detectByLabel(productName: string): ProductType | null {
  const hay = words(productName);
  if (hay.length === 0) return null;
  // «Vichy Dercos … для кожи головы» называется без слова «волосы» — орган всё
  // равно волосяной, поэтому «головы/голове» тоже открывают волосяной слой.
  const hairOrgan = hasStem(hay, HAIR_ORGAN_STEMS);
  const layers = hairOrgan ? HAIR_LABEL_LAYERS : FACE_LABEL_LAYERS;
  for (const layer of layers) {
    if (matchLayer(hay, layer)) return layer.type;
  }
  return null;
}

// ─── Слой 2: структура формулы ────────────────────────────────────────────────

/** Моющие основы: самый надёжный признак очищения по одному только INCI. */
const SURFACTANTS = [
  'sodium lauryl sulfate',
  'sodium laureth sulfate',
  'ammonium lauryl sulfate',
  'cocamidopropyl betaine',
  'cocamidopropyl hydroxysultaine',
  'coco-glucoside',
  'decyl glucoside',
  'lauryl glucoside',
  'disodium cocoamphodiacetate',
  'sodium cocoyl isethionate',
  'sodium methyl cocoyl taurate',
  'sodium cocoyl',
  'disodium cocoyl',
  'sodium lauroyl',
  'potassium cocoyl',
];

/** Эмольенты/окклюзивы/жиры — чем их больше, тем плотнее форма (крем, не сыворотка). */
const EMOLLIENTS = [
  'butyrospermum',
  'shea',
  'squalane',
  'squalene',
  'dimethicone',
  'methicone',
  'siloxane',
  'petrolatum',
  'paraffinum',
  'mineral oil',
  'ceramide',
  'phytosphingosine',
  'cholesterol',
  'stearic acid',
  'stearyl',
  'cetyl alcohol',
  'cetearyl',
  'glyceryl stearate',
  'glyceryl behenate',
  'beeswax',
  'cera alba',
  'hydrogenated polydecene',
  'octyldodecanol',
  'isopropyl myristate',
  'isopropyl palmitate',
  'caprylic/capric triglyceride',
  'coco-caprylate',
  'dicaprylyl',
  'myristyl',
  'jojoba',
  'simmondsia',
  'kernel oil',
  'seed butter',
];

/** Лёгкие гелевые загустители: «вода + актив + carbomer» — классическая сыворотка. */
const GEL_THICKENERS = [
  'carbomer',
  'xanthan gum',
  'sclerotium',
  'hydroxyethylcellulose',
  'cellulose gum',
  'acrylates',
  'acryloyldimethyltaurate',
  'polyacrylate',
  'gellan gum',
];

/** Гидролаты и растительные воды — форма «тоник/лотьон», а не «сыворотка». */
const FLORAL_WATERS = [
  'flower water',
  'leaf water',
  'hydrosol',
  'distillate',
  'hamamelis',
  'centaurea cyanus',
  'rosa damascena',
  'melissa officinalis',
  'chamomilla recutita flower water',
  'aloe barbadensis leaf juice',
  'betula alba',
  'cucumis sativus water',
];

/** Глины и абсорбенты — смываемая маска, другим средством они быть не могут. */
const CLAYS = [
  'kaolin',
  'bentonite',
  'illite',
  'montmorillonite',
  'diatomaceous',
  'charcoal',
  'clay',
  'attapulgite',
];

/** Ферменты и муцины — эссенции/ампулы корейской школы. */
const FERMENTS = [
  'ferment',
  'galactomyces',
  'saccharomyces',
  'bifida',
  'rice ferment',
  'yeast extract',
  'snail secretion',
];

// ─── Слой 3: активы (только разрешают ничью) ─────────────────────────────────

/**
 * Вес 1 и кап 2: актив говорит «это оставляющий уход», но не говорит, тоник это,
 * сыворотка или крем. Именно перекос весов (2 против 1) рождал вечную сыворотку.
 */
const ACTIVES = [
  'niacinamide',
  'retinol',
  'retinal',
  'bakuchiol',
  'ascorbic acid',
  'vitamin c',
  'vitamin e',
  'tocopherol',
  'peptide',
  'palmitoyl',
  'azelaic acid',
  'salicylic acid',
  'glycolic acid',
  'lactic acid',
  'mandelic acid',
  'tranexamic acid',
  'arbutin',
  'adapalene',
  'hyaluronic acid',
  'sodium hyaluronate',
  'panthenol',
  'centella asiatica',
  'madecassoside',
  'caffeine',
  'urea',
];

interface FormScore {
  type: ProductType;
  score: number;
}

/**
 * Кислоты как признак ФОРМЫ, а не актива. Одна кислота в составе — это
 * сыворотка с салицилкой; две и больше — отшелушивающее средство. Порог 2
 * держит границу между «актив» и «форма».
 */
const EXFOLIATING_ACIDS = [
  'glycolic acid',
  'lactic acid',
  'mandelic acid',
  'salicylic acid',
  'citric acid',
  'tartaric acid',
  'malic acid',
  'succinic acid',
  'gluconolactone',
  'lactobionic acid',
];

/** Растительные масла — плотная безводная фаза (масло для лица, не крем). */
const PLANT_OILS = [
  'seed oil',
  'kernel oil',
  'fruit oil',
  'olea europaea',
  'prunus amygdalus',
  'simmondsia chinolia',
  'argania spinosa',
  'vitis vinifera',
  'camellia',
  'cocos nucifera',
  'ricinus communis',
  'helianthus annuus',
  'cannabis sativa',
  'rosa canina',
];

/** Подсчёт структурных сигналов формы по списку INCI. */
function scoreComposition(items: string[]): FormScore[] {
  const surfactants = countHits(items, SURFACTANTS);
  const emollients = countHits(items, EMOLLIENTS);
  const gels = countHits(items, GEL_THICKENERS);
  const florals = countHits(items, FLORAL_WATERS);
  const clays = countHits(items, CLAYS);
  const ferments = countHits(items, FERMENTS);
  const acids = countHits(items, EXFOLIATING_ACIDS);
  const oils = countHits(items, PLANT_OILS);
  const actives = Math.min(2, countHits(items, ACTIVES));
  const first = items[0] ?? '';
  const aqueous = /water|aqua/.test(first);
  // Масло без воды — это масло, а не «очень жирный крем»: крем здесь
  // выключается совсем, иначе побеждал бы счётчик эмолентов.
  const oilDominant = !aqueous && oils >= 3;

  const out: FormScore[] = [];
  if (surfactants > 0) out.push({ type: 'cleanser', score: 3 + (surfactants - 1) * 0.5 });
  if (clays > 0) out.push({ type: 'mask', score: 3 + (clays - 1) * 0.5 });
  // Кислоты: с ростом числа кислот сигнал крепнет, как у ПАВ и глин. Плоский
  // вес 2.5 не проходил порог уверенности против «сыворотки» на реальном
  // AHA/BHA-растворе (4 кислоты) — форма оставалась неотвеченной.
  if (acids >= 2) out.push({ type: 'exfoliant', score: 2.5 + (acids - 2) * 0.75 });
  if (oilDominant) out.push({ type: 'face_oil', score: 3.5 });
  if (!oilDominant) {
    if (emollients >= 3) out.push({ type: 'cream', score: emollients >= 5 ? 4 : 3 });
    else if (emollients > 0) out.push({ type: 'cream', score: emollients * 0.6 });
  }
  if (florals > 0 && emollients <= 1) out.push({ type: 'toner', score: 3 });
  if (ferments > 0) out.push({ type: 'essence', score: 2.5 });
  // «вода + загуститель + актив, эмольентов нет» — гелевая сыворотка.
  if (aqueous && gels > 0 && emollients <= 1 && actives > 0) {
    out.push({ type: 'serum', score: 3 });
  }
  if (actives > 0 && emollients <= 1) out.push({ type: 'serum', score: actives });
  return out;
}

/**
 * Порог уверенности. Разница меньше MARGIN означает, что форма не различима —
 * честнее `other`, чем banner с угадыванием: пользователь не должен видеть
 * «похоже, это сыворотка» в случаях, где сигналы противоречат друг другу.
 */
const MARGIN = 0.75;

function pickWinner(scores: FormScore[]): ProductType {
  if (scores.length === 0) return 'other';
  const sorted = [...scores].sort((a, b) => b.score - a.score || a.type.localeCompare(b.type));
  const [top, second] = sorted;
  if (!second || top.score - second.score >= MARGIN) return top.type;
  // Ничья: активная форма («сыворотка»/«эссенция») проигрывает общей честности.
  return 'other';
}

/**
 * Какие UV-фильтры узнаются в составе — по ЕДИНОМУ курированному реестру
 * (`src/data/uvRegistry.ts`), а не по ключевым словам.
 *
 * Причина, по которой нельзя полагаться на ключевые слова: список сигналов SPF
 * знал минеральные фильтры и старые американские органические (zinc oxide,
 * octinoxate, avobenzone). Современные азиатские/европейские фильтры — Uvinul A
 * Plus, Uvinul T 150, Tinosorb M, Iscotrizinol — не совпадали ни с одним
 * ключевым словом, поэтому реальное солнцезащитное средство (фидбек-кейс
 * Beauty of Joseon Relief Sun) уезжало в «сыворотку».
 */
export function detectedUvFilters(rawComposition: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const token of splitInci(stripInciHeader(rawComposition))) {
    const filter = findUvFilter(token);
    if (!filter || seen.has(filter.id)) continue;
    seen.add(filter.id);
    out.push(filter.canonicalName);
  }
  return out;
}

/** Смываемое средство не становится солнцезащитным из-за фильтра в составе. */
const RINSE_OFF_TYPES: ProductType[] = ['cleanser', 'mask', 'scalp_scrub'];

export function autoDetectProductType(rawComposition: string, productName = ''): ProductType {
  const labelType = detectByLabel(productName);
  const items = splitInci(stripInciHeader(rawComposition)).map((i) => i.toLowerCase());

  // Этикетка — прямой признак формы, но реестр фильтров сильнее слов маркетолога:
  // «серум» на санскрине с четырьмя фильтрами не делает его сывороткой.
  const filters = detectedUvFilters(rawComposition);
  if (filters.length >= 2) {
    const fromLabel = labelType;
    return fromLabel && RINSE_OFF_TYPES.includes(fromLabel) ? fromLabel : 'spf';
  }

  if (labelType) return labelType;

  const structural = pickWinner(scoreComposition(items));
  // Одиночный фильтр перебивает только ОТСУТСТВИЕ формы. Прежняя версия
  // переписывала им и `cream`: дневные кремы и BB-базы с одним фильтром
  // (их сотни в каталоге) массово становились «солнцезащитными средствами»,
  // то есть ошибка вида «вечно сыворотка» заменялась ошибкой вида «вечно SPF».
  if (structural === 'other' && filters.length === 1) return 'spf';
  return structural;
}

import { ProductType } from '../types';
import { findUvFilter, isUvFilterIdentity } from '../data/uvRegistry';
import { splitInci, stripInciHeader } from '../utils/inciParser';
import { classifyHairSubtype, type HairSubCategory } from './match/productsCompile';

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
 * Ошибка вида «вечно сыворотка» лечится не добавлением новых ключевых слов, а
 * двумя запретами (аудит на каталоге из 1411 средств, 15.10.2026):
 *  • форма обязана быть НАЗВАНА — активы сами по себе форму не назначают;
 *  • одиночный слабый сигнал не побеждает: нет перевеса хотя бы в 2.5 — `other`.
 * До этого «вода + любой актив, эмолентов нет» автоматически становился
 * сывороткой (безымянный тоник Neutrogena → «сыворотка»), а волосяное средство
 * без русского/английского слова «hair» уезжало в лицевой разбор (шампунь →
 * «очищение», кондиционер → «крем»): 315 средств каталога, 0% верных ответов
 * по одному INCI и 11% даже с названием.
 *
 * `exfoliant`, `retinol`, `spot_treatment` и `face_oil` раньше нельзя было
 * выразить вовсе: они есть как выбираемые категории (src/constants/categories.ts),
 * но отсутствовали в union `ProductType`, которым живёт косметичка, — и кислота
 * или масло честно подменялись «сывороткой» или «кремом», уводя разбор в чужой
 * анализатор. Union расширен, поэтому теперь это полноценные ответы.
 */

/**
 * Токенизация без `\b`: для кириллицы `\b` без флага `u` не работает.
 *
 * Диакритика снимается (NFD → удаление combining-знаков): прошлая версия
 * разбивала «Şampuan» на «ampuan», а «Sérum» — на «srum», потому что ç, ş, ı, é
 * не входят ни в латиницу, ни в кириллицу и вырезались как разделитель. Из-за
 * этого весь многоязычный рынок (Турция, Польша, Франция, Испания) не читался,
 * а шампунь без английского «hair» в названии уезжал в лицевое «очищение».
 */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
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
  // Стайлинг обязан стоять ВЫШЕ leave-in: «Surf Spray» и «Thickening Mousse» —
  // формы фиксации, а слово «spray» в leave-in-слое делало из них несмываемый уход.
  {
    type: 'styling',
    stems: [
      'мусс',
      'mousse',
      'лак',
      'hairspray',
      'styling',
      'стайлинг',
      'помада',
      'pomade',
      'wax',
      'воск',
      'surf',
      'textur',
      'текстурир',
    ],
    exact: ['gel', 'гель'],
  },
  // Leave-in выше маски и кондиционера: "K18 Leave-In … Hair Mask" и
  // "It's A 10 Miracle Leave-In" — несмываемые средства, а не маска/бальзам.
  {
    type: 'leave_in',
    stems: [
      'несмываем',
      'leave',
      'спрей',
      'spray',
      'флюид',
      'fluid',
      'термозащ',
      'heat',
      'smoother',
    ],
  },
  { type: 'hair_mask', stems: ['маска', 'mask', 'masqu', 'pack', 'упаковка'] },
  { type: 'shampoo', stems: ['шампун', 'shampoo', 'cowash'] },
  {
    type: 'conditioner',
    stems: ['кондиционер', 'conditioner', 'conditioning', 'бальзам', 'balm', 'крем', 'cream'],
  },
  {
    type: 'hair_serum',
    stems: ['сыворотк', 'serum', 'ампул', 'ampoule', 'концентрат', 'concentrate'],
  },
  { type: 'hair_oil', stems: ['масло', 'oil', 'эликсир', 'elixir'] },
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
      'умыван',
      'умывающ',
      'очищающ',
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
      // «purifying»/«clarifying» — обещание, а не форма: с ними любой кислотный
      // тонер (COSRX AHA/BHA Clarifying Treatment Toner) объявлялся умывалкой
      // раньше, чем доходило дело до слова «toner». Очищение по-прежнему
      // распознаётся по «cleanser/wash/foam/мыло» и по структуре формулы.
    ],
  },
  { type: 'mask', stems: ['маска', 'mask', 'masqu', 'pack', 'sheet', 'плёнк'] },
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
    stems: ['тоник', 'toner', 'tonic', 'лотьон', 'лосьон', 'liquid', 'astringent'],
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
      // «bakuchiol» здесь сознательно нет: это РАСТИТЕЛЬНАЯ альтернатива
      // ретинолу, а не ретиноид. «Bakuchiol Firming Daily Moisturizer» — крем с
      // активом, и прежний stem превращал его в «ретинол» со своим разбором и со
      // стоп-листом беременности (дефект D-33).
    ],
  },
  {
    type: 'spot_treatment',
    // «patch» здесь намеренно нет: патчи — слой `pads`, он стоит выше.
    stems: ['точечн', 'spot', 'blemish', 'breakout', 'cover'],
  },
  { type: 'serum', stems: ['сыворотк', 'syvorotka', 'serum'] },
  {
    type: 'cream',
    // EN «lotion» — лёгкая эмульсия; RU «лосьон» остаётся в тонере (см. выше).
    // «moisturizer/moisturiser» — англоязычное имя формы («Daily Moisturizer»),
    // без него крем без слова «cream» оставался без типа. Стем именно полный:
    // «Moisture Renewal 2 в 1» — шампунь, и «moistur*» как подстрока крадёт его
    // у слоя волос (проверено тестом).
    // «флюид/fluid» и «бальзам/balm» (когда нет «сыворотка/cleansing/eye» выше)
    // — лёгкие эмульсии и кремы-бальзамы, а не сыворотки и не масла.
    stems: [
      'крем',
      'cream',
      'emulsion',
      'молочко',
      'lotion',
      'moisturizer',
      'moisturiser',
      'butter',
      'barrier',
      'balm',
      'бальзам',
      'fluid',
      'флюид',
    ],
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
  // 'sebo' намеренно НЕ здесь: «Sébo-régulateur» — лицевая маска Effaclar,
  // и стем открывал волосяной слой, превращая маску в hair_mask.
  'dercos',
  // Марки/линейки, которые всегда про волосы: без них Elseve-маска и
  // Olaplex-смусер уезжали в лицевые «маску» и «кондиционер».
  'elseve',
  'fructis',
  'olaplex',
  // Слово «шампунь»/«кондиционер» само по себе уже про волосы — ни один
  // лицевой продукт так не называется. Раньше орган искался только по слову
  // «hair», поэтому Ogx «Biotin & Collagen Shampoo» (117 средств каталога)
  // признавался лицевым «очищением», а «Conditioner» — «кремом».
  // Стебли проверяются по ОДНОМУ токену (words() режет по пробелам), поэтому
  // многословные обороты вроде «saç kremi» ловит не этот список, а
  // classifyHairSubtype ниже — он работает по всей строке сразу.
  'шампун',
  'кондиционер',
  'shamp', // shampoo, shampoing, shampooing
  'sampu', // şampuan → sampuan (диакритика уже снята)
  'szampon',
  'champ', // champú, champô
  'conditioner',
  'conditionner',
  'odzywka', // odżywka
  'acondicionador',
  'capelli',
  'cabello',
  'cheveux',
  'haar',
  'morfose',
  'keratin',
  'durulanmayan', // турецкое «несмываемый»
  'styling',
  'стайлинг',
];

/**
 * Короткие органные маркеры, где префикс даёт ложные срабатывания:
 * турецкое «saç» (sac) должно совпадать целиком, иначе «Sachet» уезжает в волосы.
 */
const HAIR_ORGAN_EXACT = ['sac'];

/**
 * ProductType по многоязычному шагу ухода за волосами. Ключи — HairSubCategory,
 * словарь и порядок правил живёт в каталоге (`classifyHairSubtype`); второй
 * версии правды о языке этикетки в приложении быть не должно — иначе детектор
 * и выдача «Мэтча» начнут называть одно средство по-разному.
 */
const HAIR_SUB_TO_PRODUCT_TYPE: Record<HairSubCategory, ProductType> = {
  shampoo: 'shampoo',
  conditioner: 'conditioner',
  hair_mask: 'hair_mask',
  hair_oil: 'hair_oil',
  hair_serum: 'hair_serum',
  leave_in: 'leave_in',
  scalp: 'scalp_care',
  styling: 'styling',
};

function matchLayer(hay: string[], layer: LabelLayer): boolean {
  return hasStem(hay, layer.stems) || (layer.exact ? hasExact(hay, layer.exact) : false);
}

/**
 * Бренды, которые выпускают только уход за волосами. Название такого средства
 * может не содержать ни «hair», ни «scalp» (Kérastase Résistance Masquintense,
 * Christophe Robin Cleansing Purifying Scrub), и без этой таблицы орган
 * открывался лицевой: маска уезжала в лицевую «маску», скраб — в «очищение».
 * Это курируемое знание каталога, а не эвристика по слову.
 */
const HAIR_ONLY_BRANDS = [
  'kerastase',
  'christophe robin',
  'john frieda',
  'living proof',
  'bumble and bumble',
  'moroccanoil',
  'redken',
  'nioxin',
  'aveda',
  'briogeo',
  'k18',
  'ogx',
  'ouai',
  'shea moisture',
  'it s a 10',
  'its a 10',
];

function detectByLabel(productName: string): ProductType | null {
  const hay = words(productName);
  if (hay.length === 0) return null;
  const labelText = hay.join(' ');
  // «Vichy Dercos … для кожи головы» называется без слова «волосы» — орган всё
  // равно волосяной, поэтому «головы/голове» тоже открывают волосяной слой.
  const hairOrgan =
    hasStem(hay, HAIR_ORGAN_STEMS) ||
    hasExact(hay, HAIR_ORGAN_EXACT) ||
    /leave[\s-]?in/i.test(productName) ||
    HAIR_ONLY_BRANDS.some((brand) => labelText.includes(brand));

  if (hairOrgan) {
    // Внутри волосяного органа лицевая лестница недоступна вовсе: «масло»,
    // «крем» и «спрей» в названии шампуня не имеют права вернуть лицо.
    for (const layer of HAIR_LABEL_LAYERS) {
      if (matchLayer(hay, layer)) return layer.type;
    }
    // Шаг не назван ни по-русски, ни по-английски — спрашиваем многоязычный
    // классификатор каталога («Şampuan», «odżywka», «Durulanmayan Bakım Kremi»).
    const sub = classifyHairSubtype('', productName);
    if (sub) return HAIR_SUB_TO_PRODUCT_TYPE[sub];
    // Орган ясен, шаг нет. Честнее `other`, чем лицевой анализатор: без
    // названия структура формулы различить шампунь и гель для душа не может.
    return 'other';
  }

  for (const layer of FACE_LABEL_LAYERS) {
    if (matchLayer(hay, layer)) {
      if (
        layer.type === 'spot_treatment' &&
        /\bdark\s+spots?\b/.test(labelText) &&
        !hasStem(hay, ['точечн', 'blemish', 'breakout', 'cover'])
      ) {
        continue;
      }
      // В каталоге типов нет отдельного экрана «ампула»: предлагать его в
      // баннере бессмысленно (кнопка «исправить» не сработает). Сыворотка —
      // ближайший доступный тип.
      let type: ProductType = layer.type === 'ampoule' ? 'serum' : layer.type;
      // «BHA Blackhead Power Liquid» — водянистый эксфолиант с BHA, а не тоник.
      // Слово «liquid» в слое тонера слишком широкое, но связка BHA/blackhead
      // без слова «toner» однозначно говорит об отшелушивающей форме.
      if (
        type === 'toner' &&
        /\bbha\b|blackhead/.test(labelText) &&
        !/toner|тоник/.test(labelText)
      ) {
        type = 'exfoliant';
      }
      return type;
    }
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
  'sodium lauroyl sarcosinate',
  'potassium cocoyl',
];

/**
 * Плотная фаза — воски, жирные спирты, баттеры, минеральное масло, церамиды.
 * Именно она делает форму кремом: её надо наносить, она ощутима на коже.
 */
const HEAVY_EMOLLIENTS = [
  'behenyl alcohol',
  'arachidyl alcohol',
  'butyrospermum',
  'shea',
  'cocoa butter',
  'mango butter',
  'seed butter',
  'petrolatum',
  'paraffinum',
  'mineral oil',
  'beeswax',
  'cera alba',
  'cera bellina',
  'candelilla',
  'ozokerite',
  'microcrystalline',
  'stearic acid',
  'stearyl',
  'cetyl alcohol',
  'cetearyl',
  'myristyl',
  'glyceryl stearate',
  'glyceryl behenate',
  'glycol distearate',
  'peg-100 stearate',
  'palmitic acid',
  'ceramide',
  'phytosphingosine',
  'cholesterol',
  'lanolin',
  'jojoba',
  'simmondsia',
  'kernel oil',
  'olive oil',
  'olea europaea oil',
];

/**
 * Лёгкие эмоленты: летучие силиконы, изоалканы и тонкие эфиры. Их десятки
 * в сыворотках и флюидах (Ole Henriksen Banana Bright, Vichy Liftactiv
 * Serum 10), и прежний один общий счётчик превращал такую сыворотку в «крем»
 * уже на трёх позициях. Лёгкий эмолент не назначает форму — только плотная
 * фаза различает крем и сыворотку.
 */
const LIGHT_EMOLLIENTS = [
  'squalane',
  'squalene',
  'dimethicone',
  'methicone',
  'siloxane',
  'siloxanediol',
  'isododecane',
  'isohexadecane',
  'tridecane',
  'heptane',
  'hydrogenated polydecene',
  'polydecene',
  'octyldodecanol',
  'isopropyl myristate',
  'isopropyl palmitate',
  'caprylic/capric triglyceride',
  'coco-caprylate',
  'dicaprylyl',
  'propylheptyl',
  'tetraethylhexanoate',
  'ethylhexyl palmitate',
  'isononyl isononanoate',
];

/** Лёгкие гелевые загустители: «вода + актив + carbomer» — классическая сыворотка. */
const GEL_THICKENERS = [
  'carbomer',
  'karbomer',
  'xanthan gum',
  'sclerotium',
  'hydroxyethylcellulose',
  'hydroxypropyl methylcellulose',
  'cellulose gum',
  'acrylates',
  'acryloyldimethyltaurate',
  // В INCI это имя пишется в два слова («Hydroxyethyl Acrylate/Sodium
  // Acryloyldimethyl Taurate Copolymer»), поэтому стебель без пробела его
  // не видел — и настоящая гелевая сыворотка оставалась без признака формы.
  'acryloyldimethyl taurate',
  'polyacrylate',
  'polyacryloyldimethyl taurate',
  'gellan gum',
  'tamarindus indica seed gum',
  'acacia senegal',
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

/**
 * Сильные катионные кондиционирующие агенты, практически специфичные для
 * ухода за волосами: хлориды/бромиды четвертичных аммониев, amodimethicone,
 * «bond builder» Olaplex.
 *
 * `Behentrimonium METHOSULFATE` в список намеренно НЕ включён: его кладут в
 * эмульсии кремов для лица (CeraVe Moisturizing Cream).
 * `Hydroxypropyltrimonium Hyaluronate` — это катионизированная гиалуроновая
 * кислота (хумектант в лицевых умывалках и кремах), НЕ волосяной кондиционер.
 */
const HAIR_STRONG_CATIONS = [
  'behentrimonium chloride',
  'cetrimonium chloride',
  'cetrimonium bromide',
  'beethonium chloride',
  'tridimonium chloride',
  'coco-trimonium chloride',
  'stearamidopropyl dimethylamine',
  'hydroxyethyl dimonium chloride',
  'distearoylethyl dimonium chloride',
  'dicetyldimonium chloride',
  'amodimethicone',
  'quaternium-80',
  'bis-aminopropyl diglycol dimaleate',
];

/**
 * Слабые/универсальные полимерные кондиционеры и загустители: часто стоят в
 * азиатских и дерматологических пенках для умывания (COSRX Hydrium, Hada Labo,
 * Clinique Face Wash, Tula) как стабилизаторы пены и скольжения. Сами по себе
 * (или в паре с гиалуроновой кислотой / экстрактами) они НЕ отличают шампунь
 * от лицевой умывалки — засчитываются только как усилитель к сильному
 * волосяному катиону.
 */
const HAIR_SOFT_POLYMERS = [
  'polyquaternium-37',
  'polyquaternium-10',
  'polyquaternium-11',
  'polyquaternium-7',
  'guar hydroxypropyltrimonium',
];

/**
 * Противоперхотные и себорегулирующие активы — волосяные маркеры, которых нет
 * в лицевом уходе: Head & Shoulders строится на цинка пиритионе и не содержит
 * кондиционирующих катионов из списка выше, поэтому без него шампунь снова
 * становился «очищением».
 */
const HAIR_EXCLUSIVE_ACTIVES = ['pyrithione', 'selenium sulfide', 'climbazole', 'ketoconazole'];

/**
 * Плёнкообразующие силиконы и волосяные гидролизаты протеинов — второй,
 * независимый признак волосяного ухода.
 *
 * Голое `'hydrolyzed'` сюда НЕ включается: оно ложно срабатывало на лицевые
 * хумектанты и экстракты (`Hydrolyzed Hyaluronic Acid`, `Hydrolyzed Sodium
 * Hyaluronate`, `Hydrolyzed Glycosaminoglycans`) и превращало пенки для лица с
 * `Polyquaternium-7` в «Шампунь».
 */
const HAIR_FILM_FORMERS = [
  'dimethicone',
  'dimethiconol',
  'cyclomethicone',
  'phenyl trimethicone',
  'cetearyl methicone',
  'keratin',
  'hydrolyzed keratin',
  'hydrolyzed silk',
  'hydrolyzed wheat protein',
  'hydrolyzed soy protein',
  'hydrolyzed corn protein',
  'hydrolyzed oat protein',
  'hydrolyzed milk protein',
  'hydrolyzed pea protein',
  'hydrolyzed vegetable protein',
  'hydrolyzed elastin',
];

/**
 * Первичные анионные ПАВ «жёсткой мойки»: они и в средстве для волос, и в
 * геле для душа, и в умывалке. Соло они орган не определяют — но в паре с
 * кондиционирующим катионом означают, что это смываемое мытьё (шампунь),
 * а не оставляющий кондиционер.
 */
const PRIMARY_ANIONICS = [
  'sodium lauryl sulfate',
  'sodium laureth sulfate',
  'ammonium lauryl sulfate',
  'sodium c14-16 olefin sulfonate',
  'sodium c14-18 olefin sulfonate',
  'tea-coconut oil alkanolamide sulfate',
  'sodium cocoyl isethionate',
  'sodium lauroyl methyl isethionate',
];

/**
 * Мицеллярные эмульгаторы и гидрофильные масла — очищение, которое обходится
 * без «классических» ПАВ и потому не распознавалось вовсе (45% на каталоге).
 */
const MICELLAR_AGENTS = [
  'poloxamer',
  'peg-6 caprylic/capric glycerides',
  'peg-10 oleate',
  'peg-8 isostearate',
  'peg-20 glyceryl',
  'peg-6 isostearate',
  'polyglyceryl-10 laurate',
  'polyglyceryl-4 caprate',
  'sodium methyl cocoyl taurate',
  'sodium olivamido propyl',
];

/**
 * Эмульсионная система. Вода с маслом держится только на эмульгаторе, и его
 * присутствие — признак крема/лосьона, а не сыворотки: сыворотка либо водно-
 * гелевая (загуститель без эмульгатора), либо на растворителях. Пара «жирный
 * эмульгатор + его со-эмульгатор» (cetearyl olivate + sorbitan olivate,
 * glyceryl stearate + PEG-100 stearate, cetearyl alcohol + ceteareth-20) —
 * самый устойчивый след: по одному имени судить нельзя.
 *
 * До D-39 классификатор видел «вода + загуститель + актив» и звал сывороткой
 * Neutrogena Hydro Boost Water Gel — эмульсию на оливатной паре без плотных
 * восков, где ветка крема набирала 0,6 против 3 у сыворотки.
 */
const EMULSIFIER_SYSTEMS = [
  'cetearyl olivate',
  'sorbitan olivate',
  'methyl glucose sesquistearate',
  'sodium stearoyl glutamate',
  'polyglyceryl-',
  'ceteareth-',
  'glyceryl stearate',
  'peg-100 stearate',
  'sorbitan tristearate',
  'sorbitan isostearate',
  'arachidyl glucoside',
];

const TRUE_OCCLUSIVE_WAX_BUTTER_MARKERS = [
  'petrolatum',
  'paraffinum',
  'mineral oil',
  'beeswax',
  'cera alba',
  'cera bellina',
  'candelilla',
  'ozokerite',
  'microcrystalline',
  'butyrospermum',
  'shea',
  'cocoa butter',
  'mango butter',
  'seed butter',
  'lanolin',
];

const BARRIER_LIPID_MARKERS = ['ceramide', 'cholesterol', 'phytosphingosine'];

/** Подсчёт структурных сигналов формы по списку INCI. */
function scoreComposition(items: string[]): FormScore[] {
  const surfactants = countHits(items, SURFACTANTS);
  const micellar = countHits(items, MICELLAR_AGENTS);
  const heavy = countHits(items, HEAVY_EMOLLIENTS);
  const light = countHits(items, LIGHT_EMOLLIENTS);
  const gels = countHits(items, GEL_THICKENERS);
  const florals = countHits(items, FLORAL_WATERS);
  const clays = countHits(items, CLAYS);
  const ferments = countHits(items, FERMENTS);
  const acids = countHits(items, EXFOLIATING_ACIDS);
  const oils = countHits(items, PLANT_OILS);
  const strongHairCations = countHits(items, HAIR_STRONG_CATIONS);
  const hairPolymers = countHits(items, HAIR_SOFT_POLYMERS);
  const hairFilm = countHits(items, HAIR_FILM_FORMERS);
  const hairActives = countHits(items, HAIR_EXCLUSIVE_ACTIVES);
  const anionics = countHits(items, PRIMARY_ANIONICS);
  const emulsifiers = countHits(items, EMULSIFIER_SYSTEMS);
  const actives = Math.min(2, countHits(items, ACTIVES));
  const first = items[0] ?? '';
  const aqueous = /water|aqua/.test(first);
  const hasTrueHeavyWaxes = countHits(items, TRUE_OCCLUSIVE_WAX_BUTTER_MARKERS) > 0;
  const isCeraveHydratingPattern =
    items.some((i) => i.includes('behentrimonium methosulfate')) &&
    items.some((i) => i.includes('polysorbate 20')) &&
    surfactants >= 1 &&
    !hasTrueHeavyWaxes;
  const isSurfactantCleanser =
    (surfactants >= 2 || (surfactants >= 1 && micellar >= 1) || isCeraveHydratingPattern) &&
    !hasTrueHeavyWaxes;
  // В очищающих средствах с барьерными липидами (CeraVe Foaming/Hydrating Cleanser)
  // ceramide/cholesterol/phytosphingosine не делают смывалку кремом.
  const effectiveHeavy = isSurfactantCleanser
    ? Math.max(0, heavy - countHits(items, BARRIER_LIPID_MARKERS))
    : heavy;
  // Масло без воды — это масло, а не «очень жирный крем»: крем здесь
  // выключается совсем, иначе побеждал бы счётчик эмолентов.
  const oilDominant = !aqueous && oils >= 3;

  // В мицеллярной воде без тяжёлых эмолентов и силиконовых плёнок (Bioderma Sensibio H2O)
  // хвостовой консервант cetrimonium bromide не означает волосяной кондиционер.
  const tailStart = Math.floor(items.length / 2);
  const effectiveStrongHairCations =
    micellar > 0 && heavy === 0 && hairFilm === 0
      ? countHits(
          items.filter((item, idx) => !(idx >= tailStart && item.includes('cetrimonium bromide'))),
          HAIR_STRONG_CATIONS,
        )
      : strongHairCations;

  // ── Волосы по одной формуле. Для безымянной ПАВ-формулы отличить шампунь от
  // лицевой умывалки можно ТОЛЬКО при наличии сильных волосяных маркеров
  // (сильные катионные соли, amodimethicone, bond-builder, противоперхотные
  // активы). Одинокий Polyquaternium-7/10 + гиалуронка/экстракты (розмарин,
  // ромашка) — обычная азиатская пенка для лица, а не шампунь.
  //
  // `Zinc PCA` в список волосяных активов НЕ входит: это себорегулятор
  // сывороток для лица (The Ordinary Niacinamide + Zinc).
  // `Piroctone Olamine` сам по себе встречается и в лицевых кремах против
  // акне (La Roche-Posay Effaclar Duo+M), поэтому без ПАВ или волосяных
  // катионов он НЕ уводит формулу в `scalp_care`.
  const piroctoneShampoo =
    countHits(items, ['piroctone']) > 0 &&
    (anionics > 0 || surfactants >= 2 || effectiveStrongHairCations >= 1);
  if (
    effectiveStrongHairCations >= 2 ||
    (effectiveStrongHairCations >= 1 && (hairFilm >= 1 || hairPolymers >= 1)) ||
    hairActives >= 1 ||
    piroctoneShampoo
  ) {
    if (anionics > 0 || surfactants >= 2) {
      return [
        {
          type: 'shampoo',
          score:
            3.5 + (effectiveStrongHairCations + hairActives + (piroctoneShampoo ? 1 : 0)) * 0.5,
        },
      ];
    }
    // Противоперхотный актив без моющей базы — это лечение кожи головы
    // (лосьон, сыворотка), а не смываемый шампунь.
    if (hairActives >= 1 && effectiveStrongHairCations === 0) {
      return [{ type: 'scalp_care', score: 3.5 + hairActives * 0.5 }];
    }
    return [{ type: 'conditioner', score: 3.5 + effectiveStrongHairCations * 0.5 }];
  }

  const out: FormScore[] = [];

  let cleanserScore = 0;
  if (surfactants > 0) {
    cleanserScore = Math.max(cleanserScore, 3 + (surfactants - 1) * 0.5);
  }
  // Гидрофильное масло/мицеллярка: эмульгатор + масляная фаза без плотных
  // восков — это смывка, а не «масло для лица» и не «крем». Без воды такой
  // состав бывает только очищением: крем без водной фазы не эмульгируется.
  if (micellar > 0) {
    const micellarScore = aqueous ? 2.5 + (micellar - 1) * 0.5 : 3.5;
    cleanserScore =
      surfactants > 0
        ? Math.max(cleanserScore, micellarScore) + 0.5
        : Math.max(cleanserScore, micellarScore);
  }
  if (isCeraveHydratingPattern || isSurfactantCleanser) {
    cleanserScore = Math.max(cleanserScore, 5);
  }
  if (cleanserScore > 0) out.push({ type: 'cleanser', score: cleanserScore });
  if (clays > 0) out.push({ type: 'mask', score: 3 + (clays - 1) * 0.5 });
  // Кислоты: с ростом числа кислот сигнал крепнет, как у ПАВ и глин. Плоский
  // вес 2.5 не проходил порог уверенности против «сыворотки» на реальном
  // AHA/BHA-растворе (4 кислоты) — форма оставалась неотвеченной.
  if (acids >= 2) out.push({ type: 'exfoliant', score: 2.5 + (acids - 2) * 0.75 });
  if (oilDominant) out.push({ type: 'face_oil', score: 3.5 });
  if (!oilDominant) {
    // Форму задаёт ПЛОТНАЯ фаза. Лёгкие силиконы и эфиры есть в сыворотках,
    // и считать их наравне с восками означало возвращать «крем» вместо
    // сыворотки (Ole Henriksen Banana Bright, Vichy Liftactiv Serum 10).
    if (effectiveHeavy >= 3) {
      out.push({
        type: 'cream',
        score: effectiveHeavy >= 5 ? 4 : emulsifiers >= 2 ? 3.5 : 3,
      });
    }
    // Два плотных эмолента + водная фаза — это уже лосьон/крем (Jergens,
    // Garnier Body), а не сыворотка: порог 3 терял половину категории «крем»
    // (70% → 54% на каталоге), когда в формуле нет восков и церамидов.
    else if (effectiveHeavy === 2 && aqueous) out.push({ type: 'cream', score: 2.5 });
    else if (effectiveHeavy > 0 && light >= 3) out.push({ type: 'cream', score: 2.5 });
    // Эмульсионная ПАРА без плотной фазы — всё равно эмульсия, а не сыворотка
    // (D-39): Neutrogena Hydro Boost Water Gel на cetearyl olivate + sorbitan
    // olivate имел один «cetearyl»-эмолент, слабая ветка крема давала 0,6 и
    // проигрывала водно-гелевой сыворотке с весом 3.
    else if (aqueous && emulsifiers >= 2) out.push({ type: 'cream', score: 2.75 });
    else if (effectiveHeavy > 0) out.push({ type: 'cream', score: effectiveHeavy * 0.6 });
  }
  if (florals > 0 && effectiveHeavy <= 1) out.push({ type: 'toner', score: 3 });
  if (ferments > 0) out.push({ type: 'essence', score: 2.5 });
  // «вода + загуститель + актив, плотной фазы нет» — гелевая сыворотка. Эмульсионная
  // пара этот вывод отменяет: загуститель в креме-геле ничего не меняет в форме.
  if (aqueous && gels > 0 && effectiveHeavy <= 1 && actives > 0 && emulsifiers < 2) {
    out.push({ type: 'serum', score: 3 });
  }
  // Водичный состав с активами, но без загустителя — это НЕ «сыворотка по
  // умолчанию»: тоник, эссенция и сыворотка без этикетки неразличимы. Специально
  // выводим два равных кандидата, чтобы ничья разрешилась честным `other`,
  // а не молчаливым «вечно сыворотка» (прежний fallback с весом 1–2).
  if (aqueous && gels === 0 && effectiveHeavy <= 1 && florals === 0 && actives > 0) {
    out.push({ type: 'serum', score: 2.5 });
    out.push({ type: 'toner', score: 2.5 });
  }
  return out;
}

/**
 * Порог уверенности. Разница меньше MARGIN означает, что форма не различима —
 * честнее `other`, чем banner с угадыванием: пользователь не должен видеть
 * «похоже, это сыворотка» в случаях, где сигналы противоречат друг другу.
 */
const MARGIN = 0.75;

/**
 * Минимальная сила сигнала, чтобы вообще что-то утверждать по одной структуре.
 * 2.5 — это глина, ПАВ, мицеллярка, безводное масло, гелевая сыворотка или
 * кондиционирующий катион; один-два эмолента или «вода + активы» форму не
 * назначают. Без этого порога одиночный слабый кандидат побеждал автоматически
 * (в списке был только он — и сравнить было не с чем).
 */
const MIN_ASSERT = 2.5;

function pickWinner(scores: FormScore[]): ProductType {
  if (scores.length === 0) return 'other';
  const sorted = [...scores].sort((a, b) => b.score - a.score || a.type.localeCompare(b.type));
  const [top, second] = sorted;
  if (!top || top.score < MIN_ASSERT) return 'other';
  if (!second || top.score - second.score >= MARGIN) return top.type;
  // Ничья: активная форма («сыворотка»/«эссенция») проигрывает общей честности.
  return 'other';
}

type CachedUvLookup =
  | { kind: 'filter'; id: string; canonicalName: string }
  | { kind: 'identity' }
  | null;

const UV_LOOKUP_CACHE = new Map<string, CachedUvLookup>();

function lookupUvToken(token: string): CachedUvLookup {
  const normKey = token.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  if (!normKey) return null;
  const cached = UV_LOOKUP_CACHE.get(normKey);
  if (cached !== undefined) return cached;

  const filter = findUvFilter(token);
  let entry: CachedUvLookup = null;
  if (filter) {
    entry = { kind: 'filter', id: filter.id, canonicalName: filter.canonicalName };
  } else if (isUvFilterIdentity(token)) {
    entry = { kind: 'identity' };
  }
  UV_LOOKUP_CACHE.set(normKey, entry);
  return entry;
}

function detectedUvFiltersFromTokens(tokens: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const token of tokens) {
    const entry = lookupUvToken(token);
    if (!entry) continue;
    if (entry.kind === 'filter') {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push(entry.canonicalName);
    } else {
      const key = token.toLowerCase().trim();
      if (key && !seen.has(key)) {
        seen.add(key);
        out.push(token.trim());
      }
    }
  }
  return out;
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
  return detectedUvFiltersFromTokens(splitInci(stripInciHeader(rawComposition)));
}

/** Смываемое средство не становится солнцезащитным из-за фильтра в составе. */
const RINSE_OFF_TYPES: ProductType[] = [
  'cleanser',
  'mask',
  'scalp_scrub',
  // Смываются и волосяные шаги: шампунь с фильтром в составе остаётся
  // шампунем, а не превращается в санскрин.
  'shampoo',
  'conditioner',
  'hair_mask',
];

/** Оставляющий волосяной уход с фильтрами — это SPF для волос, а не для лица. */
const HAIR_LEAVE_ON_TYPES: ProductType[] = ['hair_serum', 'hair_oil', 'leave_in', 'styling'];

/** Все волосяные формы — то, что каталог и косметичка понимают как «уход за волосами». */
const HAIR_TYPES: ProductType[] = [
  ...Object.values(HAIR_SUB_TO_PRODUCT_TYPE),
  'hair_spf',
  'scalp_scrub',
];

/**
 * Есть ли явная этикетка типа средства в названии продукта или в заголовке
 * перед `Ingredients:` / `Состав:` (сам список INCI не сканируется, чтобы
 * случайные слова вроде `oil` или `butter` не считались этикеткой).
 */
export function detectExplicitLabel(rawComposition: string, productName = ''): ProductType | null {
  const fromName = detectByLabel(productName);
  if (fromName) return fromName;

  const headerMatch = rawComposition.match(
    /^([\s\S]{1,180}?)(?:^|[\s\n(])(?:ingredients|inci|composition|formula|состав|ingredientes)\s*[:-]/i,
  );
  if (headerMatch?.[1]?.trim()) {
    return detectByLabel(headerMatch[1]);
  }
  return null;
}

export function autoDetectProductType(rawComposition: string, productName = ''): ProductType {
  const labelType = detectByLabel(productName);
  const tokens = splitInci(stripInciHeader(rawComposition));

  // Этикетка — прямой признак формы, но реестр фильтров сильнее слов маркетолога:
  // «серум» на санскрине с четырьмя фильтрами не делает его сывороткой.
  // Исключение: ночные подсушивающие болтушки («Overnight Drying Lotion») с ZnO + TiO2.
  const filters = detectedUvFiltersFromTokens(tokens);
  const isOvernightDrying =
    labelType !== 'spf' && /\bovernight\b|\bdrying lotion\b|ночн/i.test(productName);
  if (filters.length >= 2 && !isOvernightDrying) {
    const fromLabel = labelType;
    if (fromLabel && RINSE_OFF_TYPES.includes(fromLabel)) return fromLabel;
    if (fromLabel === 'hair_spf' || (fromLabel && HAIR_LEAVE_ON_TYPES.includes(fromLabel))) {
      return 'hair_spf';
    }
    // Волосяной орган с двумя фильтрами, но не «несмываемый», — оставляем как есть
    // (например, unknown-step по этикетке), а не переименовываем в лицевой SPF.
    if (fromLabel && HAIR_TYPES.includes(fromLabel)) return fromLabel;
    return 'spf';
  }

  if (labelType && labelType !== 'other') return labelType;

  const items = tokens.map((i) => i.toLowerCase());
  const structural = pickWinner(scoreComposition(items));

  if (labelType === 'other') {
    if (HAIR_TYPES.includes(structural)) return structural;
    if (structural === 'cleanser') return 'shampoo';
    return 'other';
  }

  // Одиночный фильтр перебивает только ОТСУТСТВИЕ формы. Прежняя версия
  // переписывала им и `cream`: дневные кремы и BB-базы с одним фильтром
  // (их сотни в каталоге) массово становились «солнцезащитными средствами»,
  // то есть ошибка вида «вечно сыворотка» заменялась ошибкой вида «вечно SPF».
  if (structural === 'other' && filters.length === 1 && !isOvernightDrying) return 'spf';
  return structural;
}

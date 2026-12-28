/**
 * lexicon.ts — словарь текстового поиска «Мэтча»: что понимает строка ввода.
 *
 * Всё здесь — основы слов без окончаний, потому что русский в запросе склоняется:
 * «сыворотк» ловит «сыворотка/сыворотки/сыворотку». Правило совпадения одно на
 * весь словарь (см. stemMatches в parseMatchQuery): короткая основа (< 5 букв)
 * обязана совпасть с токеном целиком, длинная — быть его началом. Так «тон» не
 * превращается в «тонзиллярный», а «крем» остаётся «крема».
 *
 * Никакого ML и сетевых вызовов: разбор детерминирован и покрыт тестами.
 * Неизвестные слова не выбрасываются молча — они уходят в textTerms, а то, что не
 * помогло найти ни одного товара, показывается в UI отдельным блоком.
 */
import type { MatchCategoryId, HairSubCategory } from '../productsCompile';
import type { SkinComfort, FaceGoal, HairGoal } from '../faceTypes';

/** Основа слова → категория каталога. */
export const CATEGORY_STEMS: Array<[string, MatchCategoryId]> = [
  // Умывание и снятие макияжа — один шаг каталога (cleanser).
  ['умывал', 'cleanser'],
  ['умыван', 'cleanser'],
  ['умыва', 'cleanser'],
  ['пенк', 'cleanser'],
  ['пенящ', 'cleanser'],
  ['мицел', 'cleanser'],
  ['молочк', 'cleanser'],
  ['очищ', 'cleanser'],
  ['демакия', 'cleanser'],
  ['гидрофильн', 'cleanser'],
  ['cleanser', 'cleanser'],
  ['cleansing', 'cleanser'],
  ['сыворот', 'serum'],
  ['serum', 'serum'],
  ['эссенц', 'serum'],
  ['essence', 'serum'],
  ['ампул', 'serum'],
  ['ampoule', 'serum'],
  ['концентрат', 'serum'],
  ['флюид', 'serum'],
  ['крем', 'cream'],
  ['cream', 'cream'],
  ['ночной', 'cream'],
  ['дневной', 'cream'],
  ['баттер', 'cream'],
  ['тоник', 'toner'],
  ['тонер', 'toner'],
  ['toner', 'toner'],
  ['tonic', 'toner'],
  ['лосьон', 'toner'],
  ['маск', 'mask'],
  ['mask', 'mask'],
  ['патч', 'pads'],
  ['патчи', 'pads'],
  ['пэд', 'pads'],
  ['пэды', 'pads'],
  ['диски', 'pads'],
  ['patch', 'pads'],
  ['pads', 'pads'],
  ['спф', 'spf'],
  ['spf', 'spf'],
  ['sunblock', 'spf'],
  ['санскрин', 'spf'],
  ['sunscreen', 'spf'],
  ['солнцезащит', 'spf'],
  ['солнц', 'spf'],
  ['шампун', 'hair'],
  ['shampoo', 'hair'],
  ['conditioner', 'hair'],
  ['кондиционер', 'hair'],
  ['несмыва', 'hair'],
  // «всё для ухода за кудрями» не имело ни полки, ни цели и отвечало пустотой,
  // хотя в каталоге 7 карточек с curl/кудри в названии (замер 15.10.2026).
  ['кудр', 'hair'],
  ['локон', 'hair'],
  ['букле', 'hair'],
  ['curl', 'hair'],
  ['curly', 'hair'],
  ['волос', 'hair'],
  ['hair', 'hair'],
];

/**
 * Категорийные основы, которые одновременно ОПИСЫВАЮТ товар. «Кудри» называют
 * полку (hair) и не должны на этом исчезать из запроса: «Curl Shampoo» про
 * кудри, а не про любой шампунь. Без повтора в textTerms запрос «всё для ухода
 * за кудрями» ранжировался бы как голое «для волос» (замер 15.10.2026: в топ-5
 * не было ни одной curl-карточки, хотя их в каталоге семь).
 */
export const DESCRIPTIVE_CATEGORY_STEMS = ['кудр', 'локон', 'букле', 'curl', 'curly'];

/**
 * Двухсловные категории: проверяются по соседним токенам, потому что одно слово
 * тут либо слишком общее («бальзам»), либо сталкивается с другим facet'ом.
 */
export const CATEGORY_PHRASES: Array<[string, MatchCategoryId]> = [
  ['для волос', 'hair'],
  ['уход за волосами', 'hair'],
  ['средство для снятия', 'cleanser'],
  ['снятие макияжа', 'cleanser'],
  ['снятия макияжа', 'cleanser'],
  ['для умывания', 'cleanser'],
  ['face wash', 'cleanser'],
  ['makeup remover', 'cleanser'],
  ['make up remover', 'cleanser'],
  ['бальзам для волос', 'hair'],
  ['маска для волос', 'hair'],
  ['oil cleansing', 'cleanser'],
];

/** Основа → цель (FaceGoal). Приоритет — порядок списка. */
export const GOAL_STEMS: Array<[string, FaceGoal]> = [
  // Восстановление барьера — базовый уход на каждый день по нашей шкале целей
  // (`basic` ↔ cf 'barrier'/'daily'): отдельной цели «барьер» в закрытом
  // справочнике нет, а запрос про него в каталоге есть. Без этих основ
  // «восстановление барьера» не находило ничего и уезжало в текст.
  ['барьер', 'basic'],
  ['восстановлен', 'basic'],
  ['восстанов', 'basic'],
  ['регенер', 'basic'],
  ['repair', 'basic'],
  ['barrier', 'basic'],
  ['церамид', 'basic'],
  ['липид', 'basic'],
  ['антивозраст', 'lines'],
  ['антиэйдж', 'lines'],
  ['antiaging', 'lines'],
  ['antiage', 'lines'],
  ['возрастн', 'lines'],
  ['зрел', 'lines'],
  ['mature', 'lines'],
  ['морщ', 'lines'],
  ['wrinkle', 'lines'],
  ['залом', 'lines'],
  ['лифтинг', 'lines'],
  ['упруг', 'lines'],
  ['firming', 'lines'],
  ['прыщ', 'breakouts'],
  ['акне', 'breakouts'],
  ['acne', 'breakouts'],
  ['воспал', 'breakouts'],
  ['высып', 'breakouts'],
  ['угр', 'breakouts'],
  ['breakout', 'breakouts'],
  ['комедон', 'blackheads'],
  ['черн', 'blackheads'],
  ['точк', 'blackheads'],
  ['пор', 'blackheads'],
  ['pore', 'blackheads'],
  ['blackhead', 'blackheads'],
  ['exfoli', 'blackheads'],
  ['красн', 'redness'],
  ['розацеа', 'redness'],
  ['rosacea', 'redness'],
  ['купероз', 'redness'],
  ['раздраж', 'redness'],
  ['успокаив', 'redness'],
  ['soothing', 'redness'],
  ['calming', 'redness'],
  ['пятн', 'marks'],
  ['пигмент', 'marks'],
  ['postacne', 'marks'],
  ['постакн', 'marks'],
  ['тускл', 'marks'],
  ['сиян', 'marks'],
  ['glow', 'marks'],
  ['bright', 'marks'],
  ['осветл', 'marks'],
  // Жирный блеск — своя цель, а не «сияние»: до 15.10.2026 запрос «крем от
  // жирного блеска» терял цель целиком (в тексте оставалось слово «блеска»), и
  // каталог отвечал тем же списком, что и на голое «крем».
  ['блеск', 'shine'],
  ['жирн', 'shine'],
  ['матир', 'shine'],
  ['sebum', 'shine'],
  ['mattif', 'shine'],
  ['oil control', 'shine'],
  ['увлажн', 'dryness'],
  ['hydrat', 'dryness'],
  ['сухост', 'dryness'],
  // «крем для сухой кожи», «средство от сухого лица» — цель терялась, потому что
  // в словаре была только существительная форма «сухост». Замер: 10 из 20
  // бытовых формулировок приходили без цели вообще.
  ['сухо', 'dryness'],
  ['шелуш', 'dryness'],
  ['обветрен', 'dryness'],
  ['обезвож', 'dryness'],
  ['стянут', 'dryness'],
  ['питательн', 'dryness'],
  ['nourishing', 'dryness'],
  ['атопич', 'dryness'],
  ['базов', 'basic'],
  ['everyday', 'basic'],
  // Солнцезащита как ЦЕЛЬ, а не только как полка: «солнцезащитный крем»
  // разбирается в cat=cream (слово формы важнее), и без этих основ запрос
  // терял задачу полностью, отвечая кремами без фильтров.
  ['солнцезащит', 'sun'],
  ['солнц', 'sun'],
  ['солнца', 'sun'],
  ['санскрин', 'sun'],
  ['sunscreen', 'sun'],
  ['sun', 'sun'],
  ['spf', 'sun'],
  ['uv', 'sun'],
];

export const GOAL_PHRASES: Array<[string, FaceGoal]> = [
  ['anti age', 'lines'],
  ['против старения', 'lines'],
  ['черные точки', 'blackheads'],
  ['сальные нити', 'blackheads'],
  ['расширенные поры', 'blackheads'],
  ['ровный тон', 'marks'],
  ['тон лица', 'marks'],
  ['темные пятна', 'marks'],
  ['после акне', 'marks'],
  ['каждый день', 'basic'],
  ['защита от солнца', 'sun'],
  ['от солнца', 'sun'],
];

/** Основа → ключ региона/страны (сверяется с brandOrigin). */
export const ORIGIN_STEMS: Array<[string, string]> = [
  ['южнокорей', 'korean'],
  ['корей', 'korean'],
  ['korea', 'korean'],
  ['kbeauty', 'korean'],
  ['korean', 'korean'],
  ['япон', 'japanese'],
  ['japan', 'japanese'],
  ['jbeauty', 'japanese'],
  ['китай', 'chinese'],
  ['china', 'chinese'],
  ['тайск', 'thai'],
  ['индий', 'indian'],
  ['india', 'indian'],
  ['азиат', 'asian'],
  ['asia', 'asian'],
  ['франц', 'french'],
  ['france', 'french'],
  ['french', 'french'],
  ['итальян', 'italian'],
  ['italian', 'italian'],
  ['italy', 'italian'],
  ['испан', 'spanish'],
  ['spanish', 'spanish'],
  ['spain', 'spanish'],
  ['немец', 'german'],
  ['german', 'german'],
  ['британ', 'british'],
  ['англий', 'british'],
  ['british', 'british'],
  ['britain', 'british'],
  ['england', 'british'],
  ['ирланд', 'irish'],
  ['польск', 'polish'],
  ['polish', 'polish'],
  ['чешск', 'czech'],
  ['грец', 'greek'],
  ['greek', 'greek'],
  ['скандинав', 'nordic'],
  ['nordic', 'nordic'],
  ['швед', 'swedish'],
  ['норвеж', 'norwegian'],
  ['датск', 'danish'],
  ['финск', 'finnish'],
  ['австри', 'austrian'],
  ['швейцар', 'swiss'],
  ['belgian', 'belgian'],
  ['бельг', 'belgian'],
  ['нидерланд', 'dutch'],
  ['dutch', 'dutch'],
  ['европ', 'european'],
  ['europe', 'european'],
  ['european', 'european'],
  ['россий', 'russian'],
  ['росси', 'russian'],
  ['russian', 'russian'],
  ['отечественн', 'russian'],
  ['украин', 'ukrainian'],
  ['белорус', 'belarusian'],
  ['турец', 'turkish'],
  ['turkish', 'turkish'],
  ['израильск', 'israeli'],
  ['американ', 'american'],
  ['american', 'american'],
  ['канад', 'canadian'],
  ['canadian', 'canadian'],
  ['бразильск', 'brazilian'],
  ['австрали', 'australian'],
  ['australian', 'australian'],
  ['новозеланд', 'new-zealand'],
];

/** Совпадение только целым токеном — короткие/опасные формы стран. */
export const ORIGIN_EXACT: Array<[string, string]> = [
  ['сша', 'american'],
  ['usa', 'american'],
  ['us', 'american'],
  ['uk', 'british'],
];

/** Основа → трейт, который обязан быть у товара (в связке с «без …»). */
export const TRAIT_STEMS: Array<[string, string]> = [
  ['отдуш', 'no-fragrance'],
  ['аромат', 'no-fragrance'],
  ['parfum', 'no-fragrance'],
  ['fragrance', 'no-fragrance'],
  ['спирт', 'no-alcohol'],
  ['alcohol', 'no-alcohol'],
  ['sulfate', 'no-sls'],
  ['sulphate', 'no-sls'],
  ['сульфат', 'no-sls'],
  // Аббревиатуры, которыми это чаще всего и пишут: «шампунь без sls».
  ['sls', 'no-sls'],
  ['sles', 'no-sls'],
  ['силикон', 'no-silicones'],
  ['silicone', 'no-silicones'],
  ['эфирн', 'no-essential-oils'],
  ['vegan', 'vegan-friendly'],
  ['веган', 'vegan-friendly'],
  ['минеральн', 'mineral-filters'],
];

/** Отрицание: «без X» / «no X» / «X free» = требование наличия трейта X. */
export const NEGATION_STEMS = ['без'];
export const NEGATION_PRE_EN = ['no', 'not', 'without', 'non'];
export const NEGATION_POST_EN = ['free'];

export const COMFORT_STEMS: Array<[string, SkinComfort]> = [
  ['жирн', 'oily'],
  ['oily', 'oily'],
  ['sebum', 'oily'],
  ['комби', 'combination'],
  ['combination', 'combination'],
  ['dry', 'dry'],
  ['нормальн', 'comfortable'],
];

/** Реактивность кожи — включает осторожный уровень активов в faceRanking. */
export const REACTIVE_STEMS = ['чувствительн', 'sensitive', 'реактивн', 'склонн', 'раздражительн'];

/**
 * Подтип волос — уточняет `hc`, когда категория уже 'hair'.
 *
 * Порядок = приоритет, и он обязан совпадать с классификатором каталога
 * (`HAIR_SUBTYPE_RULES` в productsCompile): «несмываемый кондиционер» — это
 * leave-in, а не смываемый кондиционер. Если бы запрос понимал их по-разному,
 * пользователь просил бы одно, получал другое, и ни одна проверка не увидела бы
 * расхождения — они видны только рядом двух одинаковых выдач.
 */
export const HAIR_SUB_STEMS: Array<[string, HairSubCategory]> = [
  ['шампун', 'shampoo'],
  ['shampoo', 'shampoo'],
  ['несмыва', 'leave_in'],
  ['leave', 'leave_in'],
  ['detangl', 'leave_in'],
  ['спрей', 'leave_in'],
  ['кондиционер', 'conditioner'],
  ['conditioner', 'conditioner'],
  ['бальзам', 'conditioner'],
  ['ополаскиват', 'conditioner'],
  ['термозащит', 'styling'],
  ['укладк', 'styling'],
  ['styling', 'styling'],
  // «Перхоть» и «выпадение» здесь БОЛЬШЕ не живут: это проблема (цель), а не
  // формат средства. Пока они стояли в шагах, запрос «средство от перхоти»
  // получал hairSub=scalp и выдавал одну карточку скраба вместо 73 средств от
  // перхоти, а слово съедалось раньше разбора целей — цель терялась вовсе.
  ['scalp', 'scalp'],
];

export const HAIR_SUB_PHRASES: Array<[string, HairSubCategory]> = [
  ['масло для волос', 'hair_oil'],
  ['маска для волос', 'hair_mask'],
  ['кожа головы', 'scalp'],
  ['кожи головы', 'scalp'],
  ['leave in', 'leave_in'],
];

/**
 * Прямое упоминание волос: орган или однозначная проблема волос. Нужно, чтобы
 * орган побеждал формат: «сыворотка для роста волос» — это средство для волос,
 * а не сыворотка для лица. Проблемы («перхоть», «выпадение») тоже дают контекст
 * волос: без них «средство от перхоти» не получало категорию и намерение
 * уходило в текст. Латинские шаблоны ограничены границами слова, иначе `hair`
 * находился бы внутри случайных токенов.
 */
export const HAIR_CONTEXT_PATTERNS: RegExp[] = [
  /волос/,
  /кож[аи] головы/,
  /перхот/,
  /выпадени/,
  /облыс/,
  /(^|[^a-z])hair([^a-z]|$)/i,
  /(^|[^a-z])scalp([^a-z]|$)/i,
  /(^|[^a-z])dandruff([^a-z]|$)/i,
  /(^|[^a-z])alopecia([^a-z]|$)/i,
];

/**
 * Основа/фраза → цель ухода за волосами (id из GOALS в match-goals.ts).
 *
 * Применяется ТОЛЬКО когда запрос уже про волосы: иначе «сухость» для лица
 * превратилась бы в hair-dry, а «цвет» — в защиту цвета волос. По той же
 * причине в волосном запросе не разбираются лицевые цели: «шампунь для
 * увлажнения» — это hair-dry, а не face dryness, который карточка волос
 * подтвердить не может в принципе.
 *
 * Соответствие цели и товара считается по курированным маркерам GOALS — тем же
 * самым, по которым живёт анкета, поэтому две поверхности не могут разойтись.
 */
export const HAIR_GOAL_PHRASES: Array<[string, HairGoal]> = [
  ['для роста волос', 'hair-loss'],
  ['рост волос', 'hair-loss'],
  ['от выпадения', 'hair-loss'],
  ['против выпадения', 'hair-loss'],
  ['от перхоти', 'hair-dandruff'],
  ['против перхоти', 'hair-dandruff'],
  ['защита цвета', 'hair-color'],
  ['защит цвета', 'hair-color'],
  ['сохран цвета', 'hair-color'],
  ['для цвета', 'hair-color'],
  ['сохранение цвета', 'hair-color'],
  ['hair growth', 'hair-loss'],
  ['hair loss', 'hair-loss'],
  ['heat protect', 'hair-heat'],
  ['color protect', 'hair-color'],
  ['colour protect', 'hair-color'],
  ['anti dandruff', 'hair-dandruff'],
];

export const HAIR_GOAL_STEMS: Array<[string, HairGoal]> = [
  ['перхот', 'hair-dandruff'],
  ['dandruff', 'hair-dandruff'],
  ['зуд', 'hair-dandruff'],
  ['выпадени', 'hair-loss'],
  ['alopecia', 'hair-loss'],
  ['восстановлен', 'hair-damage'],
  ['поврежд', 'hair-damage'],
  ['repair', 'hair-damage'],
  ['damage', 'hair-damage'],
  ['секущ', 'hair-damage'],
  ['ломк', 'hair-damage'],
  ['пушист', 'hair-frizz'],
  ['frizz', 'hair-frizz'],
  ['окраш', 'hair-color'],
  ['color', 'hair-color'],
  ['colour', 'hair-color'],
  ['объем', 'hair-volume'],
  ['объём', 'hair-volume'],
  ['volume', 'hair-volume'],
  ['питани', 'hair-dry'],
  ['питательн', 'hair-dry'],
  ['nutrition', 'hair-dry'],
  ['moistur', 'hair-dry'],
  ['увлажн', 'hair-dry'],
  ['гладкост', 'hair-dry'],
  ['smooth', 'hair-dry'],
  ['термозащит', 'hair-heat'],
];

/**
 * Основы шага, которые имеют смысл ТОЛЬКО когда категория уже названа «волосы».
 * «Маска», «сыворотка», «тоник» и «гель» — это и категории лица тоже, поэтому
 * в общий HAIR_SUB_STEMS они не входят: «маска для лица» обязана остаться
 * маской для лица. Зато без них запрос терял шаг, когда слова разнесены:
 * «маска Timotei для волос» давало category=hair и ни одного подтипа — и выдача
 * молча приносила шампуни вместо маски.
 */
export const HAIR_SUB_CONTEXT_STEMS: Array<[string, HairSubCategory]> = [
  ['маск', 'hair_mask'],
  ['mask', 'hair_mask'],
  ['masque', 'hair_mask'],
  ['масл', 'hair_oil'],
  ['oil', 'hair_oil'],
  ['сыворотк', 'hair_serum'],
  ['serum', 'hair_serum'],
  ['ампул', 'hair_serum'],
  ['ampoule', 'hair_serum'],
  ['эликсир', 'hair_serum'],
  ['elixir', 'hair_serum'],
  ['тоник', 'scalp'],
  ['tonic', 'scalp'],
  ['гель', 'styling'],
  ['gel', 'styling'],
  ['мусс', 'styling'],
  ['mousse', 'styling'],
  ['лак', 'styling'],
  ['воск', 'styling'],
  ['wax', 'styling'],
  ['паст', 'styling'],
  ['pomade', 'styling'],
];

/**
 * Токены, которые «съедаются», когда запрос уже признан глазным. Решение ставит
 * `deriveEyeUse` (тот же тест, что вешает флаг `eye` на карточку каталога), а
 * список нужен лишь для того, чтобы слова не уезжали в textTerms с подписью
 * «не учли». Инвариант проверяет parseMatchQuery.test.ts: для каждой живой
 * формулировки eyeOnly включён И ни одно глазное слово не осталось в остатке.
 * (Отдельная основа здесь не обязана проходить deriveEyeUse сама по себе —
 * «глаз» или «век» решают только внутри фразы.)
 */
export const EYE_QUERY_STEMS = [
  // Длинные фразы первыми: eatFirst идёт по порядку, и «кожи вокруг глаз» должно
  // съестся целиком, иначе «кожи» осталось бы в остатке с подписью «не учли».
  'кожи вокруг глаз',
  'вокруг глаз',
  'под глазами',
  'под глаз',
  'глазами',
  'глаза',
  'глаз',
  'век',
  'under eye',
  'undereye',
  'eye',
  'eyes',
  // Французская фраза целиком: `deriveEyeUse` узнаёт её как зону, и слова не
  // должны светиться в «не учли», когда мы всё поняли.
  'contour des yeux',
  'yeux',
  'ocular',
  'augen',
  'occh',
];

/** Снятие макияжа: отдельный подтип запроса, ищем признак в названии/составе. */
export const MAKEUP_REMOVER_STEMS = [
  'сняти',
  'снятия',
  'макияж',
  'макияжа',
  'водостойк',
  'makeup',
  'maquill',
  'demaqu',
  'мицелляр',
  'гидрофильн',
];

/** «Безопасно при беременности» — усиливает жёсткий фильтр независимо от профиля. */
export const PREGNANCY_STEMS = ['беременн', 'лактац', 'грудн', 'pregnan', 'breastfeed'];

/**
 * Слова-шум: вежливость, служебные части речи и общие слова («мне нужна…»,
 * «подбери средство для лица»). Они не становятся текстовыми term'ами, иначе
 * любой запрос требовал бы наличия слова «средство» в названии товара.
 */
export const FILLER_WORDS = new Set([
  // русские конструкции запроса
  'мне',
  'нужен',
  'нужна',
  'нужно',
  'нужны',
  'надо',
  'хочу',
  'хочется',
  'хотелось',
  'посоветуйте',
  'подбери',
  'посоветуй',
  'порекомендуй',
  'найди',
  'найти',
  'ищу',
  'покажи',
  'показать',
  'есть',
  'есть-ли',
  'имеется',
  'каталог',
  'каталоге',
  'магазин',
  'приложения',
  'средство',
  'средства',
  'средств',
  'продукт',
  'продукта',
  'продукты',
  'косметика',
  'косметики',
  'косметическое',
  'уход',
  'уходовая',
  'что',
  'чтобы',
  'какое',
  'какой',
  'какая',
  'какие',
  'какого',
  'какому',
  'какой-нибудь',
  'любой',
  'любая',
  'любое',
  'любого',
  'хорошего',
  'нужное',
  'нужный',
  'подойдёт',
  'чем',
  'то',
  'тоже',
  'или',
  'и',
  'в',
  'у',
  'к',
  'от',
  'до',
  'на',
  'для',
  'из',
  'с',
  'со',
  'по',
  'под',
  'над',
  'при',
  'нас',
  'вас',
  'нее',
  'него',
  'них',
  'это',
  'этот',
  'эта',
  'эти',
  'мой',
  'моя',
  'мое',
  'моей',
  'твой',
  'сам',
  'сама',
  'самое',
  'очень',
  'просто',
  'пожалуйста',
  'плюс',
  'еще',
  'также',
  'хорошее',
  'хороший',
  'хорошая',
  'хорошие',
  'лучшее',
  'лучший',
  'лучшая',
  'лучшие',
  'подходящее',
  'подходит',
  'идеально',
  'помоги',
  'помогите',
  'нравится',
  'нравиться',
  'кожи',
  'кожа',
  'кожу',
  'кожей',
  'лице',
  'лицо',
  'лица',
  'лицу',
  'лицом',
  'лиц',
  'голова',
  'головы',
  'голове',
  'тело',
  'тела',
  'глаза',
  'глаз',
  'any',
  'some',
  // английские конструкции запроса
  'need',
  'needed',
  'want',
  'wanted',
  'looking',
  'look',
  'find',
  'search',
  'show',
  'please',
  'recommend',
  'suggestion',
  'something',
  'anything',
  'best',
  'good',
  'great',
  'new',
  'product',
  'products',
  'item',
  'skincare',
  'cosmetics',
  'routine',
  'the',
  'a',
  'an',
  'for',
  'from',
  'with',
  'without',
  'that',
  'which',
  'me',
  'my',
  'of',
  'to',
  'and',
  'or',
  'is',
  'are',
  'be',
  'can',
  'you',
  'do',
  'does',
  'would',
  'like',
  // служебные слова живой строки: бренд/цена/эффект не несут фильтров каталога
  'бренд',
  'бренда',
  'бренду',
  'брендом',
  'бренды',
  'брендов',
  'марка',
  'марки',
  'марку',
  'производитель',
  'производителя',
  'фирма',
  'фирмы',
  'цена',
  'цене',
  'цену',
  'стоимость',
  'рублей',
  'рубля',
  'руб',
  'эффект',
  'эффекта',
  'эффективное',
  'результат',
  'результата',
  'состав',
  'состава',
  'которая',
  'который',
  'которое',
  'нибудь',
  'хоть',
  'такая',
  'такой',
  'такое',
  'такую',
  'нуждаюсь',
  'помогает',
]);

/** «Дёшево/дорого» — про ценовой уровень, а не про конкретный бюджет. */
export const TIER_HINT_STEMS: Array<[string, 'low' | 'high']> = [
  ['бюджетн', 'low'],
  ['дешевл', 'low'],
  ['недорог', 'low'],
  ['копеечн', 'low'],
  ['эконом', 'low'],
  ['cheap', 'low'],
  ['affordable', 'low'],
  ['budget', 'low'],
  ['премиум', 'high'],
  ['люкс', 'high'],
  ['элитн', 'high'],
  ['prestige', 'high'],
  ['luxury', 'high'],
  ['premium', 'high'],
];

/** «Дешевле/дороже N», «до N рублей» — числовой бюджет. */
export const BUDGET_PATTERNS: RegExp[] = [
  /до\s*(\d{3,6})\s*(?:руб|₽|rub|rubles?)?/i,
  /(?:бюджет|цена|стоимость)\s*(?:до|max|макс)?\s*(\d{3,6})/i,
  /(\d{3,6})\s*(?:руб|₽|rub)\b/i,
  /(?:under|below|less than|max|up to|upto)\s*(\d{2,6})/i,
];

/**
 * Формы средства и сырьё, которыми человек описывает ТОВАР, а не марку.
 *
 * Нужны ровно для одного: не дать обычному слову стать «брендом». Догадка
 * бренда ищет префикс по всему индексу имён, и в каталоге есть карточки, у
 * которых в поле марки записано название товара («RETINOL», «Collagen By
 * Watsons», «VitaminSea.beauty»). Пока этого списка не было, запрос
 * «retinol cream» превращался в фильтр по одному мусорному «бренду» и честно
 * отвечал пустотой — при том, что кремов с ретинолом в каталоге сотни.
 *
 * Окно запроса, состоящее из такого слова, брендом не считается; поиск по
 * тексту при этом остаётся, и «retinol» находит ретинол в составах.
 */
export const DOMAIN_TOKEN_STEMS: string[] = [
  // русские формы и сырьё
  'крем',
  'гель',
  'масло',
  'молочко',
  'пенка',
  'мусс',
  'спрей',
  'лосьон',
  'тоник',
  'сыворотка',
  'маска',
  'патчи',
  'бальзам',
  'кондиционер',
  'шампунь',
  'скраб',
  'пилинг',
  'эксфолиант',
  'праймер',
  'мыло',
  'пудра',
  'тушь',
  'бритва',
  'вода',
  'соль',
  'сахар',
  'мёд',
  'мед',
  'молоко',
  'чай',
  'кофе',
  'алоэ',
  'ромашка',
  'облепиха',
  'зверобой',
  'черный',
  'белый',
  'сухой',
  'жирный',
  'косметич',
  'уход',
  'актив',
  'кислот',
  'витамин',
  'пептид',
  'протеин',
  'церамид',
  'гиалурон',
  'коллаген',
  'эластин',
  'кератин',
  'сквален',
  'цинк',
  'сера',
  'глина',
  'уголь',
  'жемчуг',
  'экстракт',
  'эфирн',
  'отдушк',
  // латинские формы и сырьё (каталог подписан по-английски)
  'cream',
  'gel',
  'oil',
  'milk',
  'foam',
  'mousse',
  'spray',
  'mist',
  'lotion',
  'toner',
  'tonic',
  'serum',
  'mask',
  'patches',
  'balm',
  'conditioner',
  'shampoo',
  'scrub',
  'peeling',
  'peel',
  'exfoliat',
  'primer',
  'soap',
  'powder',
  'water',
  'aqua',
  'salt',
  'sugar',
  'honey',
  'tea',
  'tree',
  'coffee',
  'aloe',
  'chamomile',
  'sunflower',
  'black',
  'white',
  'pure',
  'clean',
  'care',
  'skin',
  'face',
  'body',
  'hair',
  'beauty',
  'derma',
  'cosmetic',
  'retinol',
  'retinal',
  'collagen',
  'keratin',
  'hyaluronic',
  'niacinamide',
  'vitamin',
  'ascorbic',
  'panthenol',
  'salicylic',
  'glycolic',
  'lactic',
  'azelaic',
  'hyaluronic',
  'peptide',
  'ceramide',
  'squalane',
  'allantoin',
  'centella',
  'cica',
  'propolis',
  'caffeine',
  'zinc',
  'acid',
  'extract',
  'butter',
  'wax',
  'clay',
  'charcoal',
  'pearl',
];

/**
 * Русское слово запроса → формы, которыми та же позиция подписана в каталоге.
 *
 * Каталог собран из европейских марок и назван по-английски/на языке марки, а
 * человек пишет «скраб», «термальная вода», «мицеллярка». Без перевода такое
 * слово не встречается ни в одном названии и составе, и поиск объявлял его
 * ненайденным, хотя средства с этим свойством в каталоге есть.
 *
 * Ключ — основа (сравнение как в stemMatches), значения — подстроки, которые
 * ищутся в тексте карточки. Чинит «не нашлось ни одного» для форм, которых нет
 * в CATEGORY_STEMS намеренно: каталогу не на что вешать категорию «скраб».
 */
export const TEXT_SYNONYMS: Array<[string, string[]]> = [
  // Формы, которых нет в CATEGORY_STEMS намеренно: каталогу не на что вешать
  // «скраб» (у него нет своей полки), но искать его по-русски обязаны умеем.
  ['скраб', ['scrub', 'exfoliat', 'peeling', 'gommage']],
  ['мицелл', ['micell', 'мицелл']],
  [
    'выпадени',
    [
      'hair loss',
      'hair fall',
      'anti-chute',
      'antichute',
      'chute',
      'anticaída',
      'caída',
      'haarausfall',
      'выпаден',
    ],
  ],
  ['перхот', ['dandruff', 'pellicul', 'caspa', 'schuppen', 'перхот']],
  ['гидрофильн', ['cleansing oil', 'oil cleanser', 'cleansing balm', 'гидрофильн']],
  ['пилинг', ['peeling', 'peel', 'exfoliat', 'scrub']],
  ['эксфолиант', ['exfoliat', 'peeling', 'scrub']],
  ['скатк', ['peeling', 'exfoliat']],
  ['гоммаж', ['gommage', 'peeling']],
  ['отшелуш', ['exfoliat', 'peeling']],
  ['праймер', ['primer', 'base']],
  ['мыл', ['soap', 'syndet', 'savon']],
  ['термальн', ['thermal', 'spring water', 'mist']],
  ['сплэш', ['splash', 'mist']],
  // сырьё и текстуры: в названиях карточек они всегда латиницей
  ['вода', ['water', 'aqua']],
  ['масло', ['oil', 'oleum']],
  ['молочк', ['milk', 'lait']],
  ['мусс', ['mousse']],
  ['спрей', ['spray', 'mist']],
  ['бальзам', ['balm']],
  ['гель', ['gel']],
  ['соль', ['salt']],
  ['сахар', ['sugar']],
  ['мед', ['honey']],
  ['мёд', ['honey']],
  ['медов', ['honey']],
  ['кофе', ['coffee', 'caffeine']],
  ['ромашк', ['chamomile', 'matricaria']],
  ['алоэ', ['aloe']],
  ['облепих', ['seabuckthorn', 'hippophae']],
  ['зверобой', ['hypericum']],
  ['глин', ['clay']],
  ['уголь', ['charcoal']],
  ['древесн', ['charcoal', 'wood']],
  ['жемчуг', ['pearl']],
  ['воск', ['wax']],
  ['ланолин', ['lanolin']],
  // зоны применения, для которых в каталоге нет категории
  ['рук', ['hand']],
  ['ног', ['foot', 'leg']],
  ['стоп', ['foot']],
  ['губ', ['lip']],
  ['бров', ['brow']],
  // Кудри: по-русски это слово есть только в русских названиях, а полка
  // подписана по-английски (Curl Shampoo, Strictly Curls, Bukle Jölesi).
  ['кудр', ['curl', 'curly', 'curls']],
  ['локон', ['curl', 'curls']],
  ['букле', ['buckle', 'bukle', 'curl']],
  // свойства без своей оси в словаре целей
  ['защит', ['protect', 'protection']],
  ['питан', ['nourishing', 'nutrition']],
  ['матирующ', ['matting', 'matt', 'oil control']],
  ['сужающ', ['tightening', 'pore']],
  ['тонизирующ', ['toning']],
  ['охлажд', ['cooling']],
  ['согрев', ['warming']],
  ['детск', ['baby', 'kids']],
  ['мужск', ['men']],
  ['натуральн', ['natural']],
  ['органик', ['organic']],
  ['аптечн', ['dermo', 'pharmacy']],
  ['после солнца', ['after sun']],
];

/**
 * Написания популярных брендов кириллицей → имя бренда каталога. Обычная
 * транслитерация дала бы «цорркс» вместо «косрекс», поэтому список куратский и
 * короткий: всё, чего в нём нет, пользователь может написать латиницей — это
 * ловит индекс брендов, а с 13.10.2026 и нечёткое сравнение
 * (`parseMatchQuery` → `findFuzzyBrand`), которое терпит 1–2 ошибки в длине.
 * Значения обязаны существовать в каталоге — проверяется тестом
 * `brand aliases resolve to catalog brands`.
 */
export const BRAND_QUERY_ALIASES: Record<string, string> = {
  цераве: 'CeraVe',
  кераве: 'CeraVe',
  гарньер: 'Garnier',
  гарнье: 'Garnier',
  нивея: 'Nivea',
  лореаль: "L'Oréal Paris",
  лреаль: "L'Oréal Paris",
  лярош: 'La Roche-Posay',
  'рош позе': 'La Roche-Posay',
  авен: 'Avène',
  биодерма: 'Bioderma',
  виши: 'Vichy',
  урьяж: 'Uriage',
  косркс: 'COSRX',
  косрекс: 'COSRX',
  косрикс: 'COSRX',
  керастаз: 'Kérastase',
  миша: 'Missha',
  бентон: 'Benton',
  исана: 'ISANA',
  мамонд: 'Mamonde',
  ланейж: 'Laneige',
  иннисфри: 'Innisfree',
  'бьюти оф джосон': 'Beauty of Joseon',
  ануа: 'Anua',
  'раунд лаб': 'Round Lab',
  мизон: 'Mizon',
  этид: 'Etude House',
  'холика холика': 'Holika Holika',
  зия: 'Ziaja',
  накоми: 'Nacomi',
  эвелин: 'Eveline Cosmetics',
  'бобби браун': 'Bobbi Brown',
  бобби: 'Bobbi Brown',
  кликник: 'Clinique',
  дермадолга: 'Dermalogica',
  киз: "Kiehl's",
  ориджинс: 'Origins',
  ordinary: 'The Ordinary',
  'зе ordinary': 'The Ordinary',
  'хаван тропик': 'Hawaiian Tropic',
  нейтрогена: 'Neutrogena',
  авенио: 'Aveeno',
  пондс: "Pond's",
  пальмолив: 'Palmolive',
  ревлон: 'Revlon',
  ланком: 'Lancôme',
  кларанс: 'Clarins',
  каудали: 'Caudalie',
  нюкс: 'Nuxe',
  'ив роше': 'Yves Rocher',
  топа: 'Tołpa',
  гималайя: 'Himalaya',
  апивита: 'Apivita',
  коррес: 'Korres',
  веледа: 'Weleda',
  ритуалс: 'Rituals',
  батист: 'Batiste',
  олаплекс: 'Olaplex',
  редкен: 'Redken',
  велла: 'Wella',
  сиос: 'Syoss',
  балеа: 'Balea',
  циен: 'Cien',
  юисерин: 'Eucerin',
  янсен: 'Janssen Cosmetics',
  морфос: 'Morfose',
  дермокил: 'Dermokil',
  синоз: 'Sinoz',
  отаси: 'Otacı',
  пастел: 'Pastel',
  талия: 'Thalia',
  'бонди сандс': 'Bondi Sands',
  сукин: 'Sukin',
  'блу лизард': 'Blue Lizard',
  'хад лабо': 'Hada Labo',
  сисейдо: 'Shiseido',
  шисейдо: 'Shiseido',
  'скин кутикалз': 'SkinCeuticals',
  'мад хиппи': 'Mad Hippie',
  'дронк элифант': 'Drunk Elephant',
  пурито: 'Purito Seoul',
  'пиунган юл': 'Pyunkang Yul',
  'сом бай ми': 'Some By Mi',
  изтри: 'Isntree',
  торриден: 'Torriden',
  биоданс: 'Biodance',
  мидихил: 'Mediheal',
  атоми: 'Atomy',
  байома: 'BYOMA',
  ариул: 'Ariul',
  илион: 'Illiyoon',
  джумисо: 'Jumiso',
  белиф: 'belif',
  'др джат': 'Dr. Jart+',
  'доктор джарт': 'Dr. Jart+',
  'доктор алтея': 'Dr.Althea',
  'др алтея': 'Dr.Althea',
  алтея: 'Dr.Althea',
  'скин 1004': 'SKIN1004',
  скин1004: 'SKIN1004',
  'бьюти оф чосон': 'Beauty of Joseon',
  кореако: 'KOREACO',
};

/**
 * narrative/categoryConfig.ts — 23 индивидуальных конфига категорий.
 *
 * Категорийность достигается конфигом (существительное, поверхность,
 * contact-time, шаг рутины, нюанс, советов по применению) + слотами в общих
 * семейственных шаблонах, а не 23-кратным полным авторством текстов.
 */
import type { CategoryNarrativeConfig } from './types';

const CONFIGS: CategoryNarrativeConfig[] = [
  // ─── Face: F1 очищение ───
  {
    id: 'cleanser',
    noun: 'Очищение',
    nounLower: 'очищение',
    family: 'cleanse',
    surface: 'skin',
    rinseOff: true,
    step: 1,
    phase: 'both',
    nuance:
      'Это rinse-off: активы работают 30–60 секунд, поэтому главное — мягкая база без пересушивания.',
    routineNotes: [
      'Распределяйте по влажной коже и смывайте за 30–60 секунд.',
      'Не держите пену дольше минуты: очищение не должно «работать» часами.',
    ],
  },
  {
    id: 'exfoliant',
    noun: 'Эксфолиант',
    nounLower: 'эксфолиант',
    family: 'cleanse',
    surface: 'skin',
    rinseOff: false,
    step: 1,
    phase: 'pm',
    nuance:
      'Кислотный шаг требует вечера и SPF на следующий день — даже если кожа «нормально переносит».',
    routineNotes: [
      'Используйте вечером 2–3 раза в неделю; утром обязателен SPF.',
      'Наносите на сухую кожу, избегая зоны вокруг глаз.',
    ],
  },
  {
    id: 'scalp_scrub',
    noun: 'Скраб для кожи головы',
    nounLower: 'скраб',
    family: 'hair_rinse',
    surface: 'scalp',
    rinseOff: true,
    step: 1,
    phase: 'pm',
    nuance:
      'Это глубокая очистка кожи головы: достаточно 1 раза в неделю, чаще — риск пересушить скальп.',
    routineNotes: [
      'Достаточно 1 раза в неделю: нанесите на влажную кожу головы до мытья.',
      'Массируйте деликатно, без давления — скраб работает составом, а не абразивом.',
    ],
  },
  // ─── Face: F2 тонизация/пэды/маски ───
  {
    id: 'toner',
    noun: 'Тонер',
    nounLower: 'тонер',
    family: 'tone',
    surface: 'skin',
    rinseOff: false,
    step: 2,
    phase: 'both',
    nuance:
      'Тонер остаётся на коже — всё, что в нём раздражает, будет контактировать с кожей часами.',
    routineNotes: [
      'Наносите руками или диском сразу после умывания.',
      'Не ждите высыхания: следующий шаг — на слегка влажную кожу.',
    ],
  },
  {
    id: 'pads',
    noun: 'Пэды для лица',
    nounLower: 'пэды',
    family: 'tone',
    surface: 'skin',
    rinseOff: false,
    step: 2,
    phase: 'both',
    nuance:
      'Пэды держатся на коже дольше обычного тонера, поэтому концентрация и мягкость важнее вдвойне.',
    routineNotes: [
      'Протирайте лицо по массажным линиям, избегая зоны вокруг глаз.',
      'Один пэд — одна процедура; банку храните закрытой и в тени.',
    ],
  },
  {
    id: 'essence',
    noun: 'Эссенция',
    nounLower: 'эссенция',
    family: 'tone',
    surface: 'skin',
    rinseOff: false,
    step: 2,
    phase: 'both',
    nuance:
      'Эссенция — лёгкий leave-on слой: её задача подготовить кожу и добавить фоновую поддержку.',
    routineNotes: [
      'Вбивайте ладонями, не растирая, — так эссенция работает полнее.',
      'Слой тоньше сыворотки: это подготовка кожи, а не лечение.',
    ],
  },
  {
    id: 'mask',
    noun: 'Маска',
    nounLower: 'маска',
    family: 'tone',
    surface: 'skin',
    rinseOff: false,
    step: 2,
    phase: 'pm',
    nuance:
      'Маска — интенсивный контакт 10–20 минут: рабочие дозы здесь важнее, чем в тонере, но и раздражители ощутимее.',
    routineNotes: [
      'Держите 10–20 минут и не давайте полотну пересыхать на лице.',
      'Остатки эссенции не смывайте — вбейте в кожу и закройте кремом.',
    ],
  },
  // ─── Face: F3 концентрированный leave-on ───
  {
    id: 'serum',
    noun: 'Сыворотка',
    nounLower: 'сыворотка',
    family: 'treat',
    surface: 'skin',
    rinseOff: false,
    step: 3,
    phase: 'both',
    nuance: 'Сыворотка — главный рабочий слой рутины: именно её дозы определяют результат.',
    routineNotes: [
      'Наносите 2–4 капли на влажную кожу и закрывайте кремом через минуту.',
      'Не смешивайте в один приём с ретинолом или кислотами, если они не в вашем плане.',
    ],
  },
  {
    id: 'retinol',
    noun: 'Ретинол-средство',
    nounLower: 'ретинол-средство',
    family: 'treat',
    surface: 'skin',
    rinseOff: false,
    step: 3,
    phase: 'pm',
    nuance:
      'Ретиноиды работают только вечером и требуют лесенки ввода плюс обязательный SPF утром.',
    routineNotes: [
      'Вводите лесенкой: 2 вечера в неделю, затем постепенно чаще.',
      'Горошина на всё лицо, на сухую кожу; утром — обязательный SPF.',
    ],
  },
  {
    id: 'spot_treatment',
    noun: 'Точечное средство',
    nounLower: 'точечное средство',
    family: 'treat',
    surface: 'skin',
    rinseOff: false,
    step: 3,
    phase: 'pm',
    nuance:
      'Точечный формат означает высокие локальные дозы — переносимость важнее универсальности.',
    routineNotes: [
      'Наносите точечно на воспаление тонким слоем, 1–2 раза в день.',
      'Не распределяйте по всей коже: это локальная формула.',
    ],
  },
  {
    id: 'eye_cream',
    noun: 'Крем для глаз',
    nounLower: 'крем для глаз',
    family: 'treat',
    surface: 'skin',
    rinseOff: false,
    step: 4,
    phase: 'both',
    nuance: 'Зона вокруг глаз тоньше и реактивнее: отдушки и сильные активы здесь рискуют больше.',
    routineNotes: [
      'Наносите по орбитальной косточке безымянным пальцем, не под ресницы.',
      'Достаточно капли с рисовое зёрнышко на оба глаза.',
    ],
  },
  {
    id: 'cream',
    noun: 'Крем',
    nounLower: 'крем',
    family: 'treat',
    surface: 'skin',
    rinseOff: false,
    step: 4,
    phase: 'both',
    nuance: 'Крем закрывает рутину окклюзией: его база и липиды важнее редких активов.',
    routineNotes: [
      'Закрывайте им сыворотку: крем — последний leave-on слой перед SPF.',
      'Наносите на слегка влажную кожу — так липиды лягут ровнее.',
    ],
  },
  {
    id: 'face_oil',
    noun: 'Масло для лица',
    nounLower: 'масло',
    family: 'treat',
    surface: 'skin',
    rinseOff: false,
    step: 4,
    phase: 'pm',
    nuance: 'Масло — окклюзионный финиш: комедогенность базы здесь решает всё.',
    routineNotes: [
      'Наносите 2–3 капли последним слоем или смешивайте с кремом.',
      'Без крема под маслом сухая кожа может чувствовать стянутость — комбинируйте.',
    ],
  },
  // ─── Face: F4 SPF ───
  {
    id: 'spf',
    noun: 'SPF',
    nounLower: 'SPF',
    family: 'protect',
    surface: 'skin',
    rinseOff: false,
    step: 5,
    phase: 'am',
    nuance:
      'В SPF главное — фильтры и их стабильность: уходовые активы здесь вторичны. Саму силу защиты (SPF/UVA-PF) по списку INCI проверить нельзя — её присваивают средству тестами готовой продукции, поэтому балл здесь — про чистоту формулы, а не про «насколько вы защищены».',
    routineNotes: [
      'Наносите за 10–15 минут до выхода: две полоски на лицо и шею.',
      'При активном солнце обновляйте слой каждые 2 часа.',
    ],
  },
  {
    id: 'hair_spf',
    noun: 'SPF для волос',
    nounLower: 'SPF для волос',
    family: 'hair_leave',
    surface: 'hair',
    rinseOff: false,
    step: 5,
    phase: 'am',
    nuance:
      'UV-защита волос важна для окрашенных и светлых волос: фильтры предотвращают выгорание и сухость.',
    routineNotes: [
      'Распыляйте на сухие волосы перед солнцем и обновляйте после купания.',
      'Особенно важно для окрашенных и светлых волос.',
    ],
  },
  // ─── Hair: F5 rinse-off ───
  {
    id: 'shampoo',
    noun: 'Шампунь',
    nounLower: 'шампунь',
    family: 'hair_rinse',
    surface: 'scalp',
    rinseOff: true,
    step: 1,
    phase: 'both',
    nuance:
      'Шампунь — это прежде всего ПАВ-база, которую вы смоете: уходовые активы в ней почти не успевают сработать.',
    routineNotes: [
      'Распределяйте по коже головы, а не по длине: длина очистится пеной при смывании.',
      'Смывайте тщательно: остатки ПАВ — частая причина зуда.',
    ],
  },
  {
    id: 'conditioner',
    noun: 'Кондиционер',
    nounLower: 'кондиционер',
    family: 'hair_rinse',
    surface: 'hair',
    rinseOff: true,
    step: 2,
    phase: 'both',
    nuance:
      'Кондиционер работает за 1–2 минуты: катионные агенты и силиконы/масла важнее «экстрактов».',
    routineNotes: [
      'Наносите на длину и концы, отступая от корней 3–5 см.',
      'Держите 1–2 минуты и смывайте прохладной водой.',
    ],
  },
  {
    id: 'hair_mask',
    noun: 'Маска для волос',
    nounLower: 'маска для волос',
    family: 'hair_rinse',
    surface: 'hair',
    rinseOff: true,
    step: 2,
    phase: 'pm',
    nuance:
      'Маска держится 5–10 минут — это максимум контакта для rinse-off: здесь состав раскрывается полнее.',
    routineNotes: [
      'Держите 5–10 минут; не наносите на корни, если маска не для скальпа.',
      'Под тёплое полотенце маска сработает полнее.',
    ],
  },
  // ─── Hair: F6 leave-on ───
  {
    id: 'hair_serum',
    noun: 'Сыворотка для волос',
    nounLower: 'сыворотка для волос',
    family: 'hair_leave',
    surface: 'hair',
    rinseOff: false,
    step: 3,
    phase: 'both',
    nuance:
      'Несмываемая сыворотка остаётся на волосах до следующего мытья — состав работает долго.',
    routineNotes: [
      'Наносите на подсушенные полотенцем волосы, от середины длины.',
      'Достаточно 1–2 капель: больше — эффект грязных волос.',
    ],
  },
  {
    id: 'hair_oil',
    noun: 'Масло для волос',
    nounLower: 'масло для волос',
    family: 'hair_leave',
    surface: 'hair',
    rinseOff: false,
    step: 4,
    phase: 'both',
    nuance: 'Масло — финишный блеск и защита кончиков: важна база, а не активы.',
    routineNotes: [
      'Наносите на кончики и длину, избегая прикорневой зоны.',
      'Капли достаточно: масло — финиш, а не лечение.',
    ],
  },
  {
    id: 'leave_in',
    noun: 'Несмываемый уход',
    nounLower: 'несмываемый уход',
    family: 'hair_leave',
    surface: 'hair',
    rinseOff: false,
    step: 3,
    phase: 'both',
    nuance:
      'Leave-in работает весь день: лёгкость текстуры и термозащита важнее маркетинговых экстрактов.',
    routineNotes: [
      'Распределяйте по влажным волосам перед сушкой.',
      'Для термозащиты наносите до фена, а не после.',
    ],
  },
  {
    id: 'styling',
    noun: 'Стайлинг',
    nounLower: 'стайлинг',
    family: 'hair_leave',
    surface: 'hair',
    rinseOff: false,
    step: 4,
    phase: 'am',
    nuance:
      'Стайлинг — это фиксация: смотрим на спирты, полимеры и то, насколько легко он смывается.',
    routineNotes: [
      'На влажные волосы — для формы, на сухие — для финиша.',
      'Смывайте в тот же день: стайлинг не должен ночевать на волосах.',
    ],
  },
  {
    id: 'scalp_care',
    noun: 'Уход за кожей головы',
    nounLower: 'уход за кожей головы',
    family: 'hair_leave',
    surface: 'scalp',
    rinseOff: false,
    step: 2,
    phase: 'pm',
    nuance: 'Средство остаётся на скальпе часами: успокаивающие и антимикробные компоненты решают.',
    routineNotes: [
      'Наносите по проборам на чистую кожу головы, не смывайте.',
      'Работает курсом 4–6 недель: разовые нанесения мало дают.',
    ],
  },
];

const BY_ID = new Map(CONFIGS.map((c) => [c.id, c]));

/** Fallback-конфиг для неизвестных/алиасных типов (other, ampoule, face-wash…). */
const FALLBACK: CategoryNarrativeConfig = {
  id: 'other',
  noun: 'Средство',
  nounLower: 'средство',
  family: 'treat',
  surface: 'skin',
  rinseOff: false,
  step: 3,
  phase: 'both',
  nuance: 'Универсальная категория: оцениваем состав без категорийных допущений.',
  routineNotes: [
    'Используйте по инструкции производителя.',
    'Первые дни следите за реакцией кожи.',
  ],
};

/** Алиасы productType → канонический конфиг (зеркалят normalizeBagProductType). */
const ALIASES: Record<string, string> = {
  'eye-cream': 'eye_cream',
  'face-wash': 'cleanser',
  moisturizer: 'cream',
  retinol: 'retinol',
  spot_treatment: 'spot_treatment',
  exfoliant: 'exfoliant',
  face_oil: 'face_oil',
  ampoule: 'serum',
};

export function getCategoryConfig(productType: string): CategoryNarrativeConfig {
  const canonical = ALIASES[productType] ?? productType;
  return BY_ID.get(canonical) ?? { ...FALLBACK, id: productType };
}

export const ALL_CATEGORY_IDS = CONFIGS.map((c) => c.id);

/**
 * Localized long-form content blocks for the Spirit AI Expert System.
 *
 * Topic detection (acne, SPF, aging…) is language-agnostic (regex matches both
 * RU and EN); the returned text is localized via the `lang` argument.
 */

import type { Lang } from './labels';

export interface ContentProfile {
  skinType?: string;
  concerns?: string[];
  isPregnant?: boolean;
  isSensitive?: boolean;
}

// ─── HELP ──────────────────────────────────────────────────────────────────────

export function helpText(lang: Lang): string {
  if (lang === 'en') {
    return [
      '**What I can do:**\n',
      '🧪 **Ingredients:**',
      '• Name an ingredient — I’ll explain what it is, what it does, concentrations, conflicts',
      '• *“what is retinol?”*, *“niacinamide”*, *“hyaluronic acid”*',
      '',
      '🛡️ **Safety:**',
      '• *“is retinol safe during pregnancy?”*, *“comedogenicity of coconut oil?”*',
      '',
      '🧴 **Combining:**',
      '• *“can I combine retinol and niacinamide?”*, *“retinol + vitamin C”*',
      '',
      '⏰ **When to apply:**',
      '• *“when to apply retinol?”*, *“order of application”*',
      '',
      '📊 **Comparison:**',
      '• *“retinol vs bakuchiol”*, *“AHA or BHA?”*',
      '',
      '📋 **Concentrations:**',
      '• *“working concentration of niacinamide?”*, *“what % of retinol?”*',
      '',
      '🧴 **Routine:**',
      '• *“analyze my routine”*, *“build me a hydration routine”*, *“conflicts in my bag?”*',
      '',
      '📚 **How-to guides:**',
      '• *“how to start retinol without irritation?”*, *“salicylic vs mandelic acid”*',
      '',
      '☀️ **Advice:**',
      '• *“how to protect skin from the sun?”*, *“fighting acne”*, *“seasonal tips”*',
      '',
      'I use a database of 36,000+ verified ingredients plus expert knowledge on the most popular actives.',
    ].join('\n');
  }
  return [
    '**Что я умею:**\n',
    '🧪 **Ингредиенты:**',
    '• Назовите ингредиент — расскажу что это, для чего, концентрации, конфликты',
    '• *«что такое ретинол?»*, *«ниацинамид»*, *«hyaluronic acid»*',
    '',
    '🛡️ **Безопасность:**',
    '• *«ретинол при беременности?»*, *«комедогенность кокосового масла?»*',
    '',
    '🧴 **Сочетание:**',
    '• *«можно ли сочетать ретинол и ниацинамид?»*, *«retinol + vitamin C»*',
    '',
    '⏰ **Когда наносить:**',
    '• *«когда наносить ретинол?»*, *«порядок нанесения»*',
    '',
    '📊 **Сравнение:**',
    '• *«ретинол vs бакучиол»*, *«AHA или BHA?»*',
    '',
    '📋 **Концентрации:**',
    '• *«рабочая концентрация ниацинамида?»*, *«сколько % ретинола?»*',
    '',
    '🧴 **Рутина:**',
    '• *«анализ моей рутины»*, *«собери мне уход на увлажнение»*, *«конфликты в моей косметичке?»*',
    '',
    '📚 **Как применять:**',
    '• *«как начать ретинол без раздражения?»*, *«салициловая или миндальная кислота?»*',
    '',
    '☀️ **Советы:**',
    '• *«как защитить кожу от солнца?»*, *«борьба с акне»*, *«сезонные советы»*',
    '',
    'Я использую базу из 36,000+ проверенных ингредиентов и экспертные знания о самых популярных активах.',
  ].join('\n');
}

// ─── General routine order guide ────────────────────────────────────────────────

export function generalRoutineGuide(lang: Lang): string {
  if (lang === 'en') {
    return [
      '**Order of application (lightest to heaviest):**\n',
      '🌅 **Morning:**',
      '1. Cleanse (gentle gel/foam)',
      '2. Toner',
      '3. Serum (vitamin C, niacinamide)',
      '4. Moisturizer',
      '5. SPF (essential!)',
      '',
      '🌙 **Evening:**',
      '1. Makeup removal (cleansing oil/micellar)',
      '2. Cleanse',
      '3. Toner',
      '4. Actives (retinol, AHA/BHA, peptides)',
      '5. Moisturizer/oil',
      '',
      '💡 *Rule: from the most fluid texture to the thickest.*',
    ].join('\n');
  }
  return [
    '**Порядок нанесения продуктов (от лёгкого к тяжёлому):**\n',
    '🌅 **Утро:**',
    '1. Очищение (мягкий гель/пенка)',
    '2. Тонер',
    '3. Сыворотка (витамин C, ниацинамид)',
    '4. Увлажняющий крем',
    '5. SPF (обязательно!)',
    '',
    '🌙 **Вечер:**',
    '1. Демакияж (гидрофильное масло/мицеллярка)',
    '2. Очищение',
    '3. Тонер',
    '4. Активы (ретинол, AHA/BHA, пептиды)',
    '5. Увлажняющий крем/масло',
    '',
    '💡 *Правило: от самой жидкой текстуры к самой густой.*',
  ].join('\n');
}

// ─── Greeting ────────────────────────────────────────────────────────────────

export function greetingText(lang: Lang): string {
  if (lang === 'en') {
    return [
      'Hi! I’ll help you make sense of cosmetics and skincare. 🌿\n',
      'Ask me, for example:',
      '• *“what is niacinamide?”*',
      '• *“can I combine retinol and vitamin C?”*',
      '• *“routine for oily skin”*',
      '• *“analyze my routine”*',
    ].join('\n');
  }
  return [
    'Привет! Я помогу разобраться с косметикой и уходом. 🌿\n',
    'Спросите меня, например:',
    '• *«что такое ниацинамид?»*',
    '• *«можно ли сочетать ретинол и витамин C?»*',
    '• *«уход для жирной кожи»*',
    '• *«анализ моей рутины»*',
  ].join('\n');
}

// ─── Seasonal advice ────────────────────────────────────────────────────────────

export function seasonalAdvice(lang: Lang, month: number, notes: string[] = []): string {
  let season: string;
  let tips: string[];

  if (lang === 'en') {
    if (month >= 11 || month <= 1) {
      season = 'winter';
      tips = [
        'Boost hydration — dry indoor air dehydrates skin (humidifier helps!)',
        'Use occlusives (petrolatum, squalane) to protect the barrier — apply as the last step in the evening',
        'Don’t skip SPF even in winter — UVA penetrates clouds and glass',
        'Add a vitamin C serum (10-15%) in the morning to fight dullness and boost SPF protection',
        'Retinol can be used more actively in winter — less UV risk; good time to start or increase concentration',
        'Add panthenol (2-5%) and centella for soothing wind-chapped skin',
        'Ceramides are essential — they prevent transepidermal water loss in dry air',
        '**Monthly rotation:** Nov — barrier repair focus (ceramides + squalane) · Dec — introduce or step up retinol · Jan — intensive hydration (HA + glycerin masks)',
      ];
    } else if (month >= 2 && month <= 4) {
      season = 'spring';
      tips = [
        'Start ramping up SPF — the sun is getting stronger (move from 30 to 50)',
        'Introduce antioxidants (vitamin C 15% + E + ferulic acid) against photoaging',
        'Light peels (AHA 5-10%) help renew skin after winter — 1-2×/week in the evening',
        'Switch to lighter textures — heavy creams may be unnecessary as humidity rises',
        'Niacinamide (5%) helps regulate sebum as skin gets oilier in warmth',
        'Add a hydrating toner with glycerin or beta-glucan for lightweight moisture',
        '**Monthly rotation:** Feb — gentle AHA to shed winter dullness · Mar — antioxidant serum + SPF boost · Apr — lighter moisturizer, add niacinamide',
      ];
    } else if (month >= 5 && month <= 7) {
      season = 'summer';
      tips = [
        'SPF 30-50 is a must, reapply every 2 hours in the sun (1/4 tsp for the face)',
        'Avoid retinol and strong acids — they increase photosensitivity; bakuchiol is a safe alternative',
        'Light textures: gels, serums, mist sprays — layer hydration instead of heavy creams',
        'Morning antioxidants (vitamin C + E + ferulic acid) boost UV protection significantly',
        'Hydrate with hyaluronic acid — it won’t feel heavy; apply on damp skin + light gel cream',
        'Zinc PCA (1-2%) helps control excess sebum in heat',
        'Post-sun: aloe + panthenol + centella for recovery — avoid actives for 24-48 hours',
        '**Monthly rotation:** May — transition to gel textures, SPF 50 · Jun — hydration focus (HA mists) · Jul — minimal actives, maximum protection',
      ];
    } else {
      season = 'autumn';
      tips = [
        'Great time to introduce retinol and AHA peels — UV index is dropping',
        'Repair the barrier after summer: ceramides + cholesterol + fatty acids (3:1:1 ratio)',
        'Niacinamide (5%) helps even out tone after summer pigmentation',
        'Gradually move to richer textures — add squalane drops to your moisturizer',
        'Azelaic acid (10%) targets post-summer dark spots — safe and gentle',
        'Start layering: vitamin C in AM + retinol in PM for maximum anti-aging',
        'Add peptides for collagen support — they pair with everything',
        '**Monthly rotation:** Aug — repair barrier (ceramides), start retinol · Sep — add AHA 2×/week · Oct — full retinol + AHA alternation, richer cream',
      ];
    }
    const lines = [`**Seasonal tips (${season})**\n`, ...tips.map((t) => `• ${t}`)];
    if (notes.length > 0) {
      lines.push('\n**Your notes:**');
      lines.push(...notes.map((n) => `• ${n}`));
    }
    return lines.join('\n');
  }

  if (month >= 11 || month <= 1) {
    season = 'зима';
    tips = [
      'Усильте увлажнение — сухой воздух в помещениях обезвоживает кожу (увлажнитель воздуха помогает!)',
      'Используйте окклюзивы (вазелин, сквалан) для защиты барьера — наносите последним слоем вечером',
      'Не забывайте SPF даже зимой — UVA проникает через облака и стекло',
      'Добавьте сыворотку с витамином C (10-15%) утром — борется с тусклостью и усиливает SPF',
      'Ретинол зимой можно использовать активнее — меньше UV-риска; хорошее время начать или повысить концентрацию',
      'Добавьте пантенол (2-5%) и центеллу для успокоения обветренной кожи',
      'Церамиды обязательны — предотвращают потерю влаги в сухом воздухе',
      '**Ротация по месяцам:** Ноя — восстановление барьера (церамиды + сквалан) · Дек — введение/усиление ретинола · Янв — интенсивное увлажнение (ГК + глицериновые маски)',
    ];
  } else if (month >= 2 && month <= 4) {
    season = 'весна';
    tips = [
      'Начинайте усиливать SPF-защиту — солнце активнее (переход с 30 на 50)',
      'Введите антиоксиданты (витамин C 15% + E + феруловая кислота) для защиты от фотостарения',
      'Лёгкие пилинги (AHA 5-10%) обновят кожу после зимы — 1-2 раза в неделю вечером',
      'Переходите на лёгкие текстуры — тяжёлые кремы становятся лишними с ростом влажности',
      'Ниацинамид (5%) регулирует себум — кожа жирнеет в тепле',
      'Добавьте увлажняющий тонер с глицерином или бета-глюканом для лёгкого увлажнения',
      '**Ротация по месяцам:** Фев — мягкая AHA для сияния после зимы · Мар — антиоксидантная сыворотка + усиление SPF · Апр — лёгкий крем, добавление ниацинамида',
    ];
  } else if (month >= 5 && month <= 7) {
    season = 'лето';
    tips = [
      'SPF 30-50 обязателен, обновляйте каждые 2 часа на солнце (1/4 ч.л. на лицо)',
      'Избегайте ретинола и сильных кислот — повышают фоточувствительность; бакучиол — безопасная замена',
      'Лёгкие текстуры: гели, сыворотки, мист-спреи — наслаивайте увлажнение вместо тяжёлых кремов',
      'Антиоксиданты утром (витамин C + E + феруловая кислота) значительно усиливают защиту от UV',
      'Увлажняйте гиалуроновой кислотой — не утяжеляет; наносите на влажную кожу + гель-крем',
      'Цинк PCA (1-2%) контролирует избыточный себум в жару',
      'После солнца: алоэ + пантенол + центелла — без активов 24-48 часов',
      '**Ротация по месяцам:** Май — переход на гели, SPF 50 · Июн — фокус на увлажнении (HA-мисты) · Июл — минимум активов, максимум защиты',
    ];
  } else {
    season = 'осень';
    tips = [
      'Отличное время для введения ретинола и AHA-пилингов — UV-индекс падает',
      'Восстановите барьер после лета: церамиды + холестерин + жирные кислоты (3:1:1)',
      'Ниацинамид (5%) выровняет тон после летней пигментации',
      'Постепенно переходите на более питательные текстуры — добавьте сквалан в крем',
      'Азелаиновая кислота (10%) борется с пост-летними тёмными пятнами — мягко и безопасно',
      'Начинайте наслаивать: витамин C утром + ретинол вечером для максимального анти-эйдж эффекта',
      'Добавьте пептиды для поддержки коллагена — сочетаются со всем',
      '**Ротация по месяцам:** Авг — восстановление барьера (церамиды), старт ретинола · Сен — AHA 2×/нед · Окт — полная ротация ретинол + AHA, более плотный крем',
    ];
  }
  const lines = [`**Сезонные советы (${season})**\n`, ...tips.map((t) => `• ${t}`)];
  if (notes.length > 0) {
    lines.push('\n**Ваши заметки:**');
    lines.push(...notes.map((n) => `• ${n}`));
  }
  return lines.join('\n');
}

// ─── How-to guides (introduction protocols for strong actives) ─────────────────

/**
 * Step-by-step "how to introduce X safely" guides. Keyed by canonical
 * ingredient id (same ids used by the entity extractor).
 */
const HOWTO_RU: Record<string, string[]> = {
  retinol: [
    '**Как вводить ретинол — без ожогов и шелушений:**\n',
    '1️⃣ **Начните с низкой концентрации** — 0.01–0.1% для первого знакомства',
    '2️⃣ **Только вечером** — ретинол разрушается на свету и повышает фоточувствительность',
    '3️⃣ **На сухую кожу** — после умывания подождите 10-15 минут: влага усиливает проникновение и раздражение',
    '4️⃣ **Схема «лесенкой»:**',
    '• Недели 1-2: 2 раза в неделю',
    '• Недели 3-4: через день',
    '• Далее: каждый вечер, если кожа спокойна',
    '5️⃣ **Горошина на всё лицо** — больше не значит лучше',
    '6️⃣ **Закрывайте увлажняющим кремом** (через 20 минут) — метод «сэндвича»: крем → ретинол → крем снижает раздражение',
    '7️⃣ **SPF 30+ утром обязательно** — всегда',
    '',
    '⚠️ **Не сочетайте в один вечер с:** AHA/BHA-кислотами, бензоилпероксидом, витамином C (кислая форма).',
    '🤰 **При беременности ретинол запрещён.**',
    '',
    '💡 *Лёгкое шелушение в первые недели — норма (ретиноизация). Сильное жжение и краснота — снизьте частоту или концентрацию.*',
  ],
  aha_bha: [
    '**Как вводить кислоты (AHA/BHA):**\n',
    '1️⃣ Начните с 1-2 раз в неделю вечером',
    '2️⃣ Наносите на сухую чистую кожу, избегайте зоны вокруг глаз',
    '3️⃣ Через 10-20 минут — увлажняющий крем',
    '4️⃣ Постепенно увеличивайте частоту до 3-4 раз в неделю максимум',
    '5️⃣ Утром SPF 30+ обязателен — кислоты повышают фоточувствительность',
    '',
    '⚠️ **Не сочетайте в один вечер:** ретинол, бензоилпероксид, несколько кислот сразу.',
    '',
    '💡 *Чувствительной коже — миндальная или PHA-кислота; жирной и плотной — гликолевая и салициловая.*',
  ],
  vitamin_c: [
    '**Как применять витамин C:**\n',
    '1️⃣ **Утром** — антиоксидантная защита усиливает действие SPF',
    '2️⃣ На чистую сухую кожу, до увлажняющего крема и SPF',
    '3️⃣ Начните с 10%, при хорошей переносимости можно 15-20%',
    '4️⃣ L-аскорбиновая кислота работает при pH < 3.5 — дайте впитаться 1-2 минуты перед следующим слоем',
    '5️⃣ Храните флакон вдали от света — витамин C окисляется и темнеет',
    '',
    '⚠️ Не смешивайте в одном нанесении кислотную форму (L-ascorbic) с ретинолом и медными пептидами.',
    '',
    '💡 *Чувствительной коже подойдут мягкие формы: sodium ascorbyl phosphate, ascorbyl glucoside.*',
  ],
  niacinamide: [
    '**Как применять ниацинамид:**\n',
    '🧪 **Механизм:** витамин B3 — усиливает синтез церамидов, снижает выработку себума, тормозит перенос меланина (осветляет), подавляет воспаление.',
    '📋 **Концентрация:** 2-5% — рабочая; 10% — для жирной кожи (может раздражать чувствительную).',
    '⏰ **Когда:** утром и вечером. Утром: очищение → тонер → ниацинамид → крем → SPF.',
    '🤝 **Сочетается** с ретинолом (усиливает эффект, снижает раздражение), витамином C, кислотами, гиалуроновой кислотой.',
    '',
    '💡 *Один из самых универсальных и мягких активов. Миф о несовместимости с витамином C опровергнут современными исследованиями.*',
  ],
  hyaluronic_acid: [
    '**Гиалуроновая кислота — как получить максимум:**\n',
    '🧪 **Механизм:** гумектант — удерживает воду в 1000 раз больше собственного веса. Кожа вырабатывает её сама, но с возрастом синтез падает.',
    '⚠️ **Главное правило:** наносите на ВЛАЖНУЮ кожу и закрывайте кремом. Иначе в сухом воздухе вытянет воду из глубоких слоёв кожи.',
    '📋 **Размер молекул:** высокомолекулярная — плёнка на поверхности; низкомолекулярная — проникает глубже, но не в дерму.',
    '',
    '💡 *Гиалуронка не увлажняет сама по себе — она притягивает воду. Без окклюзива (крема) эффект обратный.*',
  ],
  salicylic_acid: [
    '**Салициловая кислота (BHA) — подробный гид:**\n',
    '🧪 **Механизм:** жирорастворимая кислота — проникает внутрь пор, отшелушивает стенки, растворяет себум. Антибактериальная и противовоспалительная.',
    '📋 **Концентрация:** 0.5-1% — ежедневная поддержка; 2% — активное лечение акне; 4-30% — пилинги (только косметолог).',
    '⏰ **Схема:** после очищения на сухую кожу → ждать 2-5 минут → крем. Жирная: 2% ежедневно; комбинированная: через день; чувствительная: 1 раз/нед или миндальная вместо BHA.',
    '⚠️ Не в одно нанесение с ретинолом. SPF 30+ утром.',
    '',
    '💡 *Шелушение в первые 2-4 недели — адаптация. Миф: BHA истончает кожу — на деле отшелушивает мёртвый слой, кожа становится плотнее.*',
  ],
  azelaic_acid: [
    '**Азелаиновая кислота — мягкая, но эффективная:**\n',
    '🧪 **Механизм:** дикарбоновая кислота — подавляет тирозиназу (пигментация), убивает C. acnes (акне), снижает воспаление и покраснение.',
    '📋 **Концентрация:** 10% — домашний уход; 15-20% — по назначению врача.',
    '✅ **Единственная кислота, безопасная при беременности и ГВ.**',
    '⏰ Тонким слоем на проблемные зоны вечером → подождать 2-3 мин → следующий этап. Лёгкое пощипывание в первые 2 недели — норма.',
    '',
    '💡 *Миф: нельзя с ниацинамидом — на деле отлично сочетаются и усиливают друг друга.*',
  ],
  centella: [
    '**Центелла азиатская — успокоение и восстановление:**\n',
    '🧪 **Механизм:** мадекассосид, азиатикозид, азиатиковая кислота — ускоряют заживление, снижают воспаление, стимулируют коллаген III типа.',
    '📋 **Концентрация:** 5% экстракта или 1% мадекассосида — интенсив; 1-2% — ежедневная поддержка.',
    '⏰ При раздражении, после процедур, для «закрытия» ретинола и кислот, при розацеа и куперозе.',
    '',
    '💡 *Миф: центелла забивает поры — она некомедогенна и подходит коже с акне.*',
  ],
  peptides: [
    '**Пептиды — сигнальные молекулы для кожи:**\n',
    '🧪 **Механизм:** короткие цепочки аминокислот — передают сигналы клеткам: синтезировать коллаген, эластин, расслаблять мышцы.',
    '• Медные пептиды (GHK-Cu) — заживление и обновление',
    '• Аргирелин — «ботокс-эффект», расслабление мимических морщин',
    '⏰ С 25-30 лет для профилактики; после ретинола как поддержка. Утром и вечером.',
    '⚠️ Медные пептиды — не с кислыми формами витамина C в одно нанесение.',
    '',
    '💡 *Миф: пептиды заменяют ретинол — эффект мягче и медленнее (8-12 недель). Сила в мягкости и совместимости с любыми активами.*',
  ],
  ceramides: [
    '**Церамиды — строительный материал барьера:**\n',
    '🧪 **Механизм:** липидные молекулы — 50% межклеточного «цемента» рогового слоя. Заполняют промежутки, восстанавливают барьер, предотвращают потерю влаги.',
    '📋 Идеальная комбинация: церамиды + холестерин + жирные кислоты (3:1:1) — имитация естественных липидов кожи.',
    '⏰ При нарушенном барьере (стянутость, шелушение), после кислот/ретинола, для поддержки при активном уходе.',
    '',
    '💡 *Миф: церамиды тяжёлые для жирной кожи — некомедогенны и нужны всем, у жирной кожи тоже бывает повреждённый барьер.*',
  ],
  spf_filters: [
    '**SPF-фильтры — главное средство от старения:**\n',
    '🧪 **Зачем:** UVB вызывает ожоги; UVA — фотостарение, пигментацию, разрушение коллагена. Оба проникают через облака.',
    '📋 SPF 30 — ежедневно; SPF 50 — интенсивное солнце, пляж, после процедур.',
    '• Минеральные (zinc oxide, titanium dioxide) — для чувствительной и при пигментации',
    '• Современные химические — лёгкие текстуры, без белого следа',
    '⏰ 1/4 ч.л. на лицо, за 15-20 мин до выхода. Обновлять каждые 2 часа на солнце.',
    '',
    '💡 *Миф: SPF вызывает дефицит витамина D — исследования не подтверждают, уровень D не падает при регулярном использовании.*',
  ],
  bakuchiol: [
    '**Бакучиол — растительная альтернатива ретинолу:**\n',
    '🧪 **Механизм:** из семян Psoralea corylifolia — активирует те же гены, что и ретинол (коллаген, обновление), без раздражения.',
    '📋 **Концентрация:** 0.5-2%. Не требует «лесенки» — можно с первого дня.',
    '✅ Не повышает фоточувствительность — можно утром и вечером. Безопасен при беременности (в отличие от ретинола).',
    '⚠️ Доказательная база скромнее ретинола (десятки vs сотни исследований).',
    '',
    '💡 *Миф: бакучиол = ретинол — эффект похожий, но механизм отличается. Хорош для тех, кто не переносит ретинол.*',
  ],
  zinc: [
    '**Цинк в косметике — много функций:**\n',
    '🧪 Формы: PCA — себум и матирование; оксид — минеральный UV-фильтр; сульфат — заживление.',
    '📋 1-2% (PCA) в сыворотках; до 25% (оксид) в SPF. Противовоспалительный, антибактериальный.',
    '⏰ Для жирной/проблемной кожи, при акне и розацеа. Оксид цинка — единственный SPF-фильтр, безопасный при беременности.',
    '',
    '💡 *Цинк не заменяет лечение акне — это поддержка. При тяжёлых формах нужны ретиноиды или системная терапия.*',
  ],
  panthenol: [
    '**Пантенол (провитамин B5) — универсальный восстановитель:**\n',
    '🧪 **Механизм:** в коже → пантотеновая кислота — ускоряет регенерацию, снижает воспаление, притягивает влагу, укрепляет барьер.',
    '📋 **Концентрация:** 2-5% — интенсив (после процедур, ожогов); 1-2% — ежедневная поддержка.',
    '⏰ При раздражении, после пилингов, при солнечных ожогах, для восстановления барьера, для кожи головы.',
    '🤝 Сочетается со всеми активами — помогает переносить ретинол и кислоты.',
    '',
    '💡 *Миф: пантенол только для ожогов — это универсальный ингредиент для ежедневного ухода, подходит всем типам кожи.*',
  ],
  squalane: [
    '**Сквалан — лёгкое масло для всех:**\n',
    '🧪 **Механизм:** гидрированная форма сквалена (10-12% кожного сала). Сквален окисляется → сквалан стабилен. Некомедогенен (0-1).',
    '⏰ Для всех типов кожи, особенно сухой и обезвоженной. 2-3 капли в крем или перед кремом.',
    '🤝 Сочетается со всеми ингредиентами. Можно добавлять в тональный для естественного финиша.',
    '📋 Источники: сахарный тростник, оливки (не печень акулы, как раньше).',
    '',
    '💡 *Миф: масла не для жирной кожи — сквалан идентичен кожному салу, не забивает поры и подходит всем.*',
  ],
  ectoin: [
    '**Эктоин — как применять:**\n',
    '🌅 Утро и/или вечер: сыворотка или крем с эктоином 0.3–2% после очищения.',
    '🎯 Зачем: защищает клетки от стресса (УФ, смог, перепады), успокаивает, усиливает барьер — топ-актив для чувствительной и «городской» кожи.',
    '🤝 Сочетается со всем: гиалуроновая кислота, ниацинамид, SPF. Отлично после кислот и ретиноидов как «щит».',
    '⏱ Эффект накопительный: снижение реактивности — за 2–4 недели.',
    '',
    '💡 *Эктоин — осмолит из бактерий, выживающих в экстремальных условиях: он формирует защитную водную оболочку вокруг клеток кожи.*',
  ],
  new_retinoids: [
    '**Ретиноиды нового поколения (ретиналь, HPR, ретинил ретиноат) — как применять:**\n',
    '🌙 Только вечер. Старт: 2–3 раза в неделю, горошина на всё лицо, поверх увлажняющего крема («сэндвич» снижает раздражение).',
    '⚡ Чем отличаются: ретиналь работает быстрее ретинола (1 шаг конверсии); HPR и ретинил ретиноат — мягкие эфиры с меньшим раздражением.',
    '📈 Через 8–12 недель: плотность, тон, поры, акне. Обязателен SPF 30+ утром.',
    '⚠️ Не сочетайте в один приём с AHA/BHA и витамином C; не используйте при беременности и ГВ.',
    '',
    '💡 *Раздражение в первые 2–4 недели («ретиноидный дерматит») — норма адаптации: сократите частоту, добавьте церамиды.*',
  ],
  tranexamic: [
    '**Транексамовая кислота — как применять:**\n',
    '🌅 Утро и вечер: сыворотка 2–5% курсом от 8–12 недель против пигментации и постакне-пятен.',
    '🎯 Механизм: блокирует плазминогенный путь передачи сигнала меланоцитам — уменьшает мелазму и поствоспалительную пигментацию.',
    '🤝 Лучшая связка: ниацинамид + NAG + SPF 50. Можно сочетать с витамином C и ретиноидами (в разные приёмы).',
    '✅ Одна из немногих «осветляющих», безопасных при чувствительной коже и розацеа.',
    '',
    '💡 *Без ежедневного SPF 50 любой осветляющий актив, включая транексамовую кислоту, теряет смысл.*',
  ],
  pha: [
    '**PHA-кислоты (глюконолактон, лактобионовая, мальтобионовая) — как применять:**\n',
    '🌙 2–4 вечера в неделю: тонер или сыворотка с PHA 4–10% вместо агрессивных AHA.',
    '🎯 Зачем: крупная молекула не проникает глубоко — мягкое обновление без жжения; заодно увлажняют (работают как гумектанты).',
    '👍 Для кого: чувствительная кожа, розацеа, атопия, беременность (после консультации), первый опыт кислот.',
    '🤝 Сочетаются с ниацинамидом, пептидами, церамидами; не требуют длительной адаптации.',
    '',
    '💡 *PHA — «кислоты для тех, кому нельзя кислоты»: отшелушивают, но не провоцируют реактивность.*',
  ],
  urea: [
    '**Мочевина (urea) — как применять:**\n',
    '💧 До 10% — увлажнитель и компонент NMF: сыворотки/кремы для сухой и обезвоженной кожи лица.',
    '🦶 10–20% — кератолитик: смягчает огрубевшую кожу стоп и локтей; 20%+ — только по назначению.',
    ' Зачем: притягивает воду, восстанавливает NMF, в низких дозах успокаивает зуд (экзема, ксероз).',
    '🤝 Отлично с церамидами и глицерином. На повреждённую кожу высокие проценты могут жечь.',
    '',
    '💡 *Мочевина — один из самых изученных увлажнителей: в коже она часть натурального увлажняющего фактора.*',
  ],
  brightening: [
    '**Осветляющие активы (арбутин, коевая кислота, тиамидол, 4-бутилрезорцинол) — как применять:**\n',
    '🌅 Утро: осветляющая сыворотка + SPF 50 каждый день, без пропусков.',
    '🎯 Иерархия силы: тиамидол и 4-бутилрезорцинол > арбутин/коевая > ниацинамид (транспорт меланина).',
    '🤝 Связки: арбутин + ниацинамид; транексамовая + витамин C. Не смешивайте 2–3 сильных ингибитора тирозиназы в один приём.',
    '⏱ Первые результаты — 8–12 недель; пигментация возвращается без SPF.',
    '⚠️ Коевая кислота в ЕС ограничена 1%; при беременности предпочитайте азелаиновую кислоту и ниацинамид.',
    '',
    '💡 *Пигментация «живёт» в нескольких слоях кожи — поэтому осветление всегда курсовое и медленное.*',
  ],
  prebiotics: [
    '**Пре- и постбиотики (инулин, ферменты, лизаты) — как применять:**\n',
    '💧 Ежедневно, утро и/или вечер: тонер или сыворотка с инулином/альфа-глюкан олигосахаридом, лизатами (bifida, lactococcus) и ферментами.',
    '🎯 Зачем: «кормят» полезную микрофлору и дают готовые метаболиты — барьер стабильнее, реактивность ниже.',
    '👍 Для кого: чувствительная, городская, пост-антибиотик кожа; после кислот и ретиноидов.',
    '🤝 Сочетаются со всем; особенно хороши с церамидами и эктоином.',
    '',
    '💡 *Микробиом — «невидимый орган» кожи: его баланс напрямую связан с акне, розацеа и чувствительностью.*',
  ],
  ferulic: [
    '**Феруловая кислота — как применять:**\n',
    '🌅 Утро: в паре с витамином C и E (классика CE Ferulic) — удваивает фотозащиту антиоксидантов.',
    '🎯 Зачем: стабилизирует аскорбиновую кислоту и сама мощный антиоксидант из отрубей/риса.',
    '🤝 Сочетания: витамин C + E + феруловая; ресвератрол + феруловая для вечернего антиоксидантного ухода.',
    '⚠️ Чистый витамин C в таких формулах кислый (pH ~2.5) — при чувствительной коже выбирайте мягкие дериваты C + феруловая.',
    '',
    '💡 *Исследования: связка C+E+феруловая повышает фотозащиту кожи до ~8x против УФ-повреждений.*',
  ],
};

const HOWTO_EN: Record<string, string[]> = {
  retinol: [
    '**How to introduce retinol — without burns and peeling:**\n',
    '1️⃣ **Start low** — 0.01–0.1% for your first exposure',
    '2️⃣ **Evening only** — retinol degrades in light and increases photosensitivity',
    '3️⃣ **On dry skin** — wait 10-15 minutes after cleansing: damp skin absorbs more and gets more irritated',
    '4️⃣ **Ladder schedule:**',
    '• Weeks 1-2: twice a week',
    '• Weeks 3-4: every other day',
    '• Then: nightly, if skin stays calm',
    '5️⃣ **A pea-sized amount for the whole face** — more is not better',
    '6️⃣ **Buffer with moisturizer** (after 20 minutes) — the “sandwich” method: moisturizer → retinol → moisturizer reduces irritation',
    '7️⃣ **SPF 30+ every morning** — always',
    '',
    '⚠️ **Do not pair in the same evening with:** AHA/BHA acids, benzoyl peroxide, vitamin C (acid form).',
    '🤰 **Retinol is not allowed during pregnancy.**',
    '',
    '💡 *Mild flaking in the first weeks is normal (retinization). Strong burning and redness — reduce frequency or concentration.*',
  ],
  aha_bha: [
    '**How to introduce acids (AHA/BHA):**\n',
    '1️⃣ Start with 1-2 evenings a week',
    '2️⃣ Apply to clean dry skin, avoid the eye area',
    '3️⃣ Moisturizer after 10-20 minutes',
    '4️⃣ Gradually increase to at most 3-4 evenings a week',
    '5️⃣ SPF 30+ every morning is mandatory — acids increase photosensitivity',
    '',
    '⚠️ **Do not combine in one evening:** retinol, benzoyl peroxide, several acids at once.',
    '',
    '💡 *Sensitive skin — mandelic or PHA acids; oily and resilient skin — glycolic and salicylic.*',
  ],
  vitamin_c: [
    '**How to use vitamin C:**\n',
    '1️⃣ **In the morning** — antioxidant protection boosts your SPF',
    '2️⃣ On clean dry skin, before moisturizer and SPF',
    '3️⃣ Start with 10%; if tolerated well, move to 15-20%',
    '4️⃣ L-ascorbic acid works at pH < 3.5 — let it absorb for 1-2 minutes before the next layer',
    '5️⃣ Keep the bottle away from light — vitamin C oxidizes and darkens',
    '',
    '⚠️ Do not layer the acid form (L-ascorbic) with retinol or copper peptides in one application.',
    '',
    '💡 *For sensitive skin use gentle forms: sodium ascorbyl phosphate, ascorbyl glucoside.*',
  ],
  niacinamide: [
    '**How to use niacinamide:**\n',
    '🧪 **Mechanism:** vitamin B3 — boosts ceramide synthesis, reduces sebum, slows melanin transfer (brightens), suppresses inflammation.',
    '📋 **Concentration:** 2-5% — effective range; 10% — for oily skin (may irritate sensitive).',
    '⏰ **When:** morning and evening. AM: cleanse → toner → niacinamide → cream → SPF.',
    '🤝 **Pairs well** with retinol (boosts effect, reduces irritation), vitamin C, acids, hyaluronic acid.',
    '',
    '💡 *One of the most versatile and well-tolerated actives. The myth about incompatibility with vitamin C has been debunked.*',
  ],
  hyaluronic_acid: [
    '**Hyaluronic acid — how to get the most:**\n',
    '🧪 **Mechanism:** humectant — holds 1000× its weight in water. Skin produces it naturally but synthesis drops with age.',
    '⚠️ **Key rule:** apply to DAMP skin and seal with cream. Otherwise in dry air it pulls water from deeper skin layers.',
    '📋 **Molecular size:** high-molecular — surface film; low-molecular — penetrates deeper but not into the dermis.',
    '',
    '💡 *HA doesn’t moisturize on its own — it attracts water. Without an occlusive (cream) the effect is reversed.*',
  ],
  salicylic_acid: [
    '**Salicylic acid (BHA) — detailed guide:**\n',
    '🧪 **Mechanism:** oil-soluble acid — penetrates into pores, exfoliates pore walls, dissolves sebum. Antibacterial and anti-inflammatory.',
    '📋 **Concentration:** 0.5-1% — daily support; 2% — active acne treatment; 4-30% — peels (professional only).',
    '⏰ **Protocol:** after cleansing on dry skin → wait 2-5 min → cream. Oily: 2% daily; combination: every other day; sensitive: 1×/week or mandelic instead.',
    '⚠️ Don’t layer with retinol in one application. SPF 30+ in the morning.',
    '',
    '💡 *Peeling in the first 2-4 weeks is adaptation. Myth: BHA thins skin — it exfoliates dead cells, skin actually thickens.*',
  ],
  azelaic_acid: [
    '**Azelaic acid — gentle yet effective:**\n',
    '🧪 **Mechanism:** dicarboxylic acid — inhibits tyrosinase (pigmentation), kills C. acnes (acne), reduces inflammation and redness.',
    '📋 **Concentration:** 10% — home care; 15-20% — prescription.',
    '✅ **The only acid safe during pregnancy and breastfeeding.**',
    '⏰ Thin layer on problem areas in the evening → wait 2-3 min → next step. Mild tingling in the first 2 weeks is normal.',
    '',
    '💡 *Myth: can’t pair with niacinamide — they actually complement each other beautifully.*',
  ],
  centella: [
    '**Centella asiatica — calming and repair:**\n',
    '🧪 **Mechanism:** madecassoside, asiaticoside, asiatic acid — speed healing, reduce inflammation, stimulate collagen type III.',
    '📋 **Concentration:** 5% extract or 1% madecassoside — intensive; 1-2% — daily support.',
    '⏰ For irritation, post-procedure, to buffer retinol and acids, for rosacea and couperose.',
    '',
    '💡 *Myth: centella clogs pores — it’s non-comedogenic and suitable for acne-prone skin.*',
  ],
  peptides: [
    '**Peptides — signaling molecules for skin:**\n',
    '🧪 **Mechanism:** short amino acid chains — signal cells to produce collagen, elastin, or relax muscles.',
    '• Copper peptides (GHK-Cu) — healing and renewal',
    '• Argireline — “botox effect”, relaxing expression lines',
    '⏰ From age 25-30 for prevention; after retinol as support. Morning and evening.',
    '⚠️ Copper peptides — not with acid-form vitamin C in one application.',
    '',
    '💡 *Myth: peptides replace retinol — effect is milder and slower (8-12 weeks). Strength is in gentleness and compatibility.*',
  ],
  ceramides: [
    '**Ceramides — building blocks of the barrier:**\n',
    '🧪 **Mechanism:** lipid molecules — 50% of intercellular “cement” in the stratum corneum. Fill gaps, restore barrier, prevent moisture loss.',
    '📋 Ideal combination: ceramides + cholesterol + fatty acids (3:1:1) — mimics natural skin lipids.',
    '⏰ For compromised barrier (tightness, flaking), after acids/retinol, to support any active routine.',
    '',
    '💡 *Myth: ceramides are heavy for oily skin — they’re non-comedogenic and everyone needs them.*',
  ],
  spf_filters: [
    '**SPF filters — the #1 anti-aging product:**\n',
    '🧪 **Why:** UVB causes burns; UVA causes photoaging, pigmentation, collagen breakdown. Both penetrate clouds.',
    '📋 SPF 30 — daily; SPF 50 — intense sun, beach, post-procedure.',
    '• Mineral (zinc oxide, titanium dioxide) — for sensitive skin and pigmentation',
    '• Modern chemical — light textures, no white cast',
    '⏰ 1/4 teaspoon for the face, 15-20 min before going out. Reapply every 2 hours in the sun.',
    '',
    '💡 *Myth: SPF causes vitamin D deficiency — studies don’t confirm this; D levels don’t drop with regular use.*',
  ],
  bakuchiol: [
    '**Bakuchiol — plant-based retinol alternative:**\n',
    '🧪 **Mechanism:** from Psoralea corylifolia seeds — activates the same genes as retinol (collagen, renewal) without irritation.',
    '📋 **Concentration:** 0.5-2%. No ladder needed — use from day one.',
    '✅ Doesn’t increase photosensitivity — can be used AM and PM. Safe during pregnancy (unlike retinol).',
    '⚠️ Smaller evidence base than retinol (dozens vs hundreds of studies).',
    '',
    '💡 *Myth: bakuchiol = retinol — similar results but different mechanisms. Great for those who can’t tolerate retinol.*',
  ],
  zinc: [
    '**Zinc in skincare — multiple functions:**\n',
    '🧪 Forms: PCA — sebum control and mattifying; oxide — mineral UV filter; sulfate — healing.',
    '📋 1-2% (PCA) in serums; up to 25% (oxide) in SPF. Anti-inflammatory, antibacterial.',
    '⏰ For oily/problem skin, acne and rosacea. Zinc oxide — the only SPF filter safe during pregnancy.',
    '',
    '💡 *Zinc doesn’t replace acne treatment — it’s support. Severe cases need retinoids or systemic therapy.*',
  ],
  panthenol: [
    '**Panthenol (provitamin B5) — universal repair agent:**\n',
    '🧪 **Mechanism:** in skin → pantothenic acid — speeds regeneration, reduces inflammation, attracts moisture, strengthens barrier.',
    '📋 **Concentration:** 2-5% — intensive (post-procedure, burns); 1-2% — daily support.',
    '⏰ For irritation, post-peel, sunburn, barrier repair, scalp care.',
    '🤝 Pairs with all actives — helps skin tolerate retinol and acids.',
    '',
    '💡 *Myth: panthenol is only for burns — it’s a versatile daily ingredient for all skin types.*',
  ],
  squalane: [
    '**Squalane — a light oil for everyone:**\n',
    '🧪 **Mechanism:** hydrogenated form of squalene (10-12% of sebum). Squalene oxidizes → squalane is stable. Non-comedogenic (0-1).',
    '⏰ For all skin types, especially dry and dehydrated. 2-3 drops mixed with cream or before cream.',
    '🤝 Pairs with all ingredients. Can add to foundation for a natural finish.',
    '📋 Sources: sugarcane, olives (not shark liver anymore).',
    '',
    '💡 *Myth: oils aren’t for oily skin — squalane mimics natural sebum, doesn’t clog pores, suits everyone.*',
  ],
  ectoin: [
    '**Ectoin — how to use:**\n',
    '🌅 Morning and/or evening: a 0.3–2% ectoin serum or cream after cleansing.',
    '🎯 Why: shields cells from stress (UV, pollution, temperature), soothes, reinforces the barrier — a top active for sensitive, “urban” skin.',
    '🤝 Pairs with everything: hyaluronic acid, niacinamide, SPF. Great as a “shield” after acids and retinoids.',
    '⏱ Cumulative effect: reduced reactivity within 2–4 weeks.',
    '',
    '💡 *Ectoin is an osmolyte from extremophile bacteria: it forms a protective water shell around skin cells.*',
  ],
  new_retinoids: [
    '**New-generation retinoids (retinal, HPR, retinyl retinoate) — how to use:**\n',
    '🌙 Evening only. Start 2–3x/week, pea-sized for the whole face, over moisturizer (the “sandwich” reduces irritation).',
    '⚡ Differences: retinal works faster than retinol (one conversion step); HPR and retinyl retinoate are milder esters with less irritation.',
    '📈 In 8–12 weeks: density, tone, pores, acne. SPF 30+ in the morning is mandatory.',
    '⚠️ Do not layer with AHA/BHA or vitamin C in the same application; avoid during pregnancy and nursing.',
    '',
    '💡 *Irritation in the first 2–4 weeks (“retinoid dermatitis”) is normal adaptation: reduce frequency, add ceramides.*',
  ],
  tranexamic: [
    '**Tranexamic acid — how to use:**\n',
    '🌅 Morning and evening: a 2–5% serum in courses of 8–12 weeks for pigmentation and post-acne marks.',
    '🎯 Mechanism: blocks the plasminogen signaling pathway to melanocytes — reduces melasma and post-inflammatory pigmentation.',
    '🤝 Best pairing: niacinamide + NAG + SPF 50. Can be combined with vitamin C and retinoids (separate applications).',
    '✅ One of the few brighteners safe for sensitive skin and rosacea.',
    '',
    '💡 *Without daily SPF 50 any brightening active, including tranexamic acid, is pointless.*',
  ],
  pha: [
    '**PHA acids (gluconolactone, lactobionic, maltobionic) — how to use:**\n',
    '🌙 2–4 evenings a week: a 4–10% PHA toner or serum instead of aggressive AHAs.',
    '🎯 Why: the large molecule doesn’t penetrate deeply — gentle renewal without stinging, plus hydration (they act as humectants).',
    '👍 For whom: sensitive skin, rosacea, atopy, pregnancy (after consultation), first acid experience.',
    '🤝 Pair with niacinamide, peptides, ceramides; no long adaptation needed.',
    '',
    '💡 *PHAs are “acids for those who can’t use acids”: they exfoliate without provoking reactivity.*',
  ],
  urea: [
    '**Urea — how to use:**\n',
    '💧 Up to 10% — humectant and NMF component: serums/creams for dry, dehydrated facial skin.',
    '🦶 10–20% — keratolytic: softens rough feet and elbows; 20%+ only as directed.',
    '🎯 Why: draws in water, restores NMF, at low doses calms itch (eczema, xerosis).',
    '🤝 Great with ceramides and glycerin. High percentages may sting on damaged skin.',
    '',
    '💡 *Urea is one of the most studied moisturizers: in skin it is part of the natural moisturizing factor.*',
  ],
  brightening: [
    '**Brightening actives (arbutin, kojic acid, thiamidol, 4-butylresorcinol) — how to use:**\n',
    '🌅 Morning: brightening serum + SPF 50 every day, no skips.',
    '🎯 Strength hierarchy: thiamidol and 4-butylresorcinol > arbutin/kojic > niacinamide (melanin transfer).',
    '🤝 Pairings: arbutin + niacinamide; tranexamic + vitamin C. Don’t stack 2–3 strong tyrosinase inhibitors in one application.',
    '⏱ First results in 8–12 weeks; pigmentation returns without SPF.',
    '⚠️ Kojic acid is limited to 1% in the EU; in pregnancy prefer azelaic acid and niacinamide.',
    '',
    '💡 *Pigmentation “lives” in several skin layers — that’s why brightening is always a slow, course-based process.*',
  ],
  prebiotics: [
    '**Pre- and postbiotics (inulin, ferments, lysates) — how to use:**\n',
    '💧 Daily, morning and/or evening: a toner or serum with inulin/alpha-glucan oligosaccharide, lysates (bifida, lactococcus) and ferments.',
    '🎯 Why: they “feed” beneficial flora and deliver ready metabolites — a more stable barrier and lower reactivity.',
    '👍 For whom: sensitive, urban, post-antibiotic skin; after acids and retinoids.',
    '🤝 Pair with anything; especially good with ceramides and ectoin.',
    '',
    '💡 *The microbiome is the skin’s “invisible organ”: its balance is directly linked to acne, rosacea and sensitivity.*',
  ],
  ferulic: [
    '**Ferulic acid — how to use:**\n',
    '🌅 Morning: paired with vitamins C and E (the CE Ferulic classic) — doubles antioxidant photoprotection.',
    '🎯 Why: stabilizes ascorbic acid and is itself a potent antioxidant from bran/rice.',
    '🤝 Pairings: vitamin C + E + ferulic; resveratrol + ferulic for evening antioxidant care.',
    '⚠️ Pure vitamin C in such formulas is acidic (pH ~2.5) — for sensitive skin choose gentle C derivatives + ferulic.',
    '',
    '💡 *Studies: the C+E+ferulic combo boosts skin photoprotection up to ~8x against UV damage.*',
  ],
};

export function howToGuide(lang: Lang, guideId: string): string | null {
  const map = lang === 'en' ? HOWTO_EN : HOWTO_RU;
  const block = map[guideId];
  return block ? block.join('\n') : null;
}

// ─── Routine building (goal-oriented step plans) ─────────────────────────────────

export type RoutineGoal =
  | 'hydration'
  | 'anti_age'
  | 'sensitive_acne'
  | 'acne'
  | 'brightening'
  | 'generic';

export function detectRoutineGoal(q: string): RoutineGoal {
  if (/увлажн|гидрат|moistur|hydrat|сухост|обезвож|dehydrat/i.test(q)) return 'hydration';
  if (/анти-?эйдж|анти-?возраст|омолож|морщин|anti-?ag|wrinkl|старен|antiage/i.test(q))
    return 'anti_age';
  if (/чувствител.*акне|акне.*чувствител|sensitive.*acne|acne.*sensitive/i.test(q))
    return 'sensitive_acne';
  if (/акне|acne|прыщ|высыпан|breakout/i.test(q)) return 'acne';
  if (/осветл|сиян|brighten|тон|pigment|пигмент|dark.?spot|тускл|glow|ровный/i.test(q))
    return 'brightening';
  return 'generic';
}

const ROUTINES_RU: Record<RoutineGoal, string[]> = {
  hydration: [
    '**Рутина на увлажнение — пошаговый план:**\n',
    '🌅 **Утро:**',
    '1. Мягкое очищение (гель/пенка без SLS)',
    '2. Тонер или эссенция с глицерином',
    '3. Сыворотка: гиалуроновая кислота + пантенол (на влажную кожу!)',
    '4. Увлажняющий крем с церамидами',
    '5. SPF 30-50',
    '',
    '🌙 **Вечер:**',
    '1. Демакияж (гидрофильное масло)',
    '2. Мягкое очищение',
    '3. Сыворотка: гиалуроновая кислота + ниацинамид',
    '4. Более насыщенный крем или + пара капель сквалана',
    '',
    '**Ключевые ингредиенты:** глицерин, гиалуроновая кислота, мочевина 5%, пантенол, церамиды, сквалан.',
    '',
    '💡 *Наносите humectants на влажную кожу и «закрывайте» кремом — иначе влага испарится. Зимой добавьте окклюзив (плотный крем/вазелин точечно).*',
  ],
  anti_age: [
    '**Антивозрастная рутина — что действительно работает:**\n',
    '🌅 **Утро:**',
    '1. Мягкое очищение',
    '2. Сыворотка с витамином C 10-15% (антиоксидантная защита)',
    '3. Увлажняющий крем с пептидами или ниацинамидом',
    '4. SPF 30-50 — **главный антивозрастной продукт**',
    '',
    '🌙 **Вечер:**',
    '1. Демакияж + очищение',
    '2. Ретинол 0.1-0.5% (вводить постепенно, см. «как начать ретинол»)',
    '3. Увлажняющий крем с церамидами',
    '',
    '**Доказательная база:** SPF + ретинол + витамин C — это 90% результата. Пептиды — поддержка.',
    '',
    '💡 *Ретинол и витамин C — в разные времена суток. Новые активы вводите по одному, с интервалом 2 недели.*',
  ],
  sensitive_acne: [
    '**Рутина для чувствительной кожи, склонной к акне:**\n',
    'Принцип: минимум агрессии, максимум барьера + мягкие активы.\n',
    '🌅 **Утро:**',
    '1. Очень мягкое очищение (крем-гель, без SLS и отдушек)',
    '2. Ниацинамид 2-5% — себум и воспаление без раздражения',
    '3. Лёгкий некомедогенный крем (церамиды, центелла)',
    '4. Минеральный SPF 30+ (zinc oxide — он же подсушивает воспаления)',
    '',
    '🌙 **Вечер:**',
    '1. Мягкое очищение',
    '2. Азелаиновая кислота 10% (или миндальная кислота 5% через день) — мягче салициловой',
    '3. Барьерный крем с церамидами и пантенолом',
    '',
    '⚠️ **Избегайте:** скрабов, спирта, отдушек, эфирных масел, бензоилпероксида в высоких %, частого умывания.',
    '',
    '💡 *Азелаиновая кислота — лучший выбор: работает и от акне, и от покраснений, и при чувствительности. Один новый актив раз в 2 недели + патч-тест.*',
  ],
  acne: [
    '**Рутина против акне:**\n',
    '🌅 **Утро:**',
    '1. Мягкое очищение (можно с салициловой кислотой 0.5-2%)',
    '2. Ниацинамид 5% — себум и воспаление',
    '3. Лёгкий гель-крем, некомедогенный',
    '4. Матирующий SPF 30+',
    '',
    '🌙 **Вечер:**',
    '1. Очищение',
    '2. BHA (салициловая кислота 2%) ИЛИ ретинол — чередовать через день',
    '3. Лёгкий увлажняющий крем',
    '',
    '**Точечно:** бензоилпероксид 2.5% на воспаления (не в один вечер с ретинолом).',
    '',
    '💡 *Не пересушивайте: обезвоженная кожа производит больше себума. Результат оценивайте через 6-8 недель.*',
  ],
  generic: [
    '**Базовая рутина ухода:**\n',
    '🌅 **Утро:** очищение → тонер → сыворотка → увлажнение → SPF',
    '🌙 **Вечер:** демакияж → очищение → тонер → активы → увлажнение',
    '',
    'Уточните цель — соберу план точнее: «рутина на увлажнение», «анти-эйдж рутина», «рутина для осветления», «рутина для чувствительной кожи с акне».',
  ],
  brightening: [
    '**Рутина для осветления и ровного тона:**\n',
    '🌅 **Утро:**',
    '1. Мягкое очищение',
    '2. Сыворотка с витамином C 10-15% (осветляет + антиоксидант)',
    '3. Ниацинамид 5% — тормозит перенос меланина',
    '4. Увлажняющий крем',
    '5. SPF 50 — **без него пигментация вернётся**',
    '',
    '🌙 **Вечер:**',
    '1. Демакияж + очищение',
    '2. Азелаиновая кислота 10% ИЛИ AHA 5-10% (чередовать через день)',
    '3. Увлажняющий крем с церамидами',
    '',
    '**Дополнительно:** альфа-арбутин или транексамовая кислота точечно на пятна.',
    '',
    '💡 *Результат по пигментации — через 8-12 недель. SPF — критически важен: без него все осветляющие активы бесполезны.*',
  ],
};

const ROUTINES_EN: Record<RoutineGoal, string[]> = {
  hydration: [
    '**Hydration-focused routine — a step-by-step plan:**\n',
    '🌅 **Morning:**',
    '1. Gentle cleanse (gel/foam without SLS)',
    '2. Toner or essence with glycerin',
    '3. Serum: hyaluronic acid + panthenol (on damp skin!)',
    '4. Moisturizer with ceramides',
    '5. SPF 30-50',
    '',
    '🌙 **Evening:**',
    '1. Makeup removal (cleansing oil)',
    '2. Gentle cleanse',
    '3. Serum: hyaluronic acid + niacinamide',
    '4. Richer cream or + a few drops of squalane',
    '',
    '**Key ingredients:** glycerin, hyaluronic acid, urea 5%, panthenol, ceramides, squalane.',
    '',
    '💡 *Apply humectants to damp skin and seal with a cream — otherwise the water evaporates. In winter add an occlusive (rich cream/spot petrolatum).*',
  ],
  anti_age: [
    '**Anti-aging routine — what actually works:**\n',
    '🌅 **Morning:**',
    '1. Gentle cleanse',
    '2. Vitamin C serum 10-15% (antioxidant shield)',
    '3. Moisturizer with peptides or niacinamide',
    '4. SPF 30-50 — **the #1 anti-aging product**',
    '',
    '🌙 **Evening:**',
    '1. Makeup removal + cleanse',
    '2. Retinol 0.1-0.5% (introduce gradually — see “how to start retinol”)',
    '3. Moisturizer with ceramides',
    '',
    '**Evidence base:** SPF + retinol + vitamin C deliver 90% of the result. Peptides are support.',
    '',
    '💡 *Retinol and vitamin C go at different times of day. Introduce new actives one at a time, 2 weeks apart.*',
  ],
  sensitive_acne: [
    '**Routine for sensitive, acne-prone skin:**\n',
    'Principle: minimal aggression, maximum barrier + gentle actives.\n',
    '🌅 **Morning:**',
    '1. Very gentle cleanse (cream-gel, no SLS, no fragrance)',
    '2. Niacinamide 2-5% — sebum and inflammation without irritation',
    '3. Light non-comedogenic cream (ceramides, centella)',
    '4. Mineral SPF 30+ (zinc oxide — also helps dry out breakouts)',
    '',
    '🌙 **Evening:**',
    '1. Gentle cleanse',
    '2. Azelaic acid 10% (or mandelic acid 5% every other day) — gentler than salicylic',
    '3. Barrier cream with ceramides and panthenol',
    '',
    '⚠️ **Avoid:** scrubs, alcohol, fragrances, essential oils, high-% benzoyl peroxide, over-cleansing.',
    '',
    '💡 *Azelaic acid is the best pick: works for acne, redness and sensitivity alike. One new active per 2 weeks + patch test.*',
  ],
  acne: [
    '**Anti-acne routine:**\n',
    '🌅 **Morning:**',
    '1. Gentle cleanse (optionally with salicylic acid 0.5-2%)',
    '2. Niacinamide 5% — sebum and inflammation',
    '3. Light gel-cream, non-comedogenic',
    '4. Mattifying SPF 30+',
    '',
    '🌙 **Evening:**',
    '1. Cleanse',
    '2. BHA (salicylic 2%) OR retinol — alternate every other day',
    '3. Light moisturizer',
    '',
    '**Spot treatment:** benzoyl peroxide 2.5% on breakouts (not on retinol nights).',
    '',
    '💡 *Don’t over-dry: dehydrated skin produces more sebum. Judge results after 6-8 weeks.*',
  ],
  generic: [
    '**Basic skincare routine:**\n',
    '🌅 **Morning:** cleanse → toner → serum → moisturizer → SPF',
    '🌙 **Evening:** makeup removal → cleanse → toner → actives → moisturizer',
    '',
    'Tell me your goal and I’ll build a more precise plan: “hydration routine”, “anti-age routine”, “brightening routine”, “routine for sensitive acne-prone skin”.',
  ],
  brightening: [
    '**Brightening & even-tone routine:**\n',
    '🌅 **Morning:**',
    '1. Gentle cleanse',
    '2. Vitamin C serum 10-15% (brightens + antioxidant)',
    '3. Niacinamide 5% — slows melanin transfer',
    '4. Moisturizer',
    '5. SPF 50 — **without it pigmentation will return**',
    '',
    '🌙 **Evening:**',
    '1. Makeup removal + cleanse',
    '2. Azelaic acid 10% OR AHA 5-10% (alternate every other day)',
    '3. Moisturizer with ceramides',
    '',
    '**Add-on:** alpha-arbutin or tranexamic acid as spot treatment on dark spots.',
    '',
    '💡 *Pigmentation results show after 8-12 weeks. SPF is critical — without it all brightening actives are wasted.*',
  ],
};

export function routineGuide(lang: Lang, goal: RoutineGoal): string {
  const map = lang === 'en' ? ROUTINES_EN : ROUTINES_RU;
  return map[goal].join('\n');
}

// ─── Personal routine advice (profile-driven, шаг «персональный подбор») ────

export interface RoutineProfile {
  skinType?: string;
  concerns?: string[];
  isPregnant?: boolean;
  isSensitive?: boolean;
}

export const SKIN_TYPE_LABELS: Record<Lang, Record<string, string>> = {
  ru: {
    oily: 'жирная',
    dry: 'сухая',
    sensitive: 'чувствительная',
    combination: 'комбинированная',
    normal: 'нормальная',
  },
  en: {
    oily: 'oily',
    dry: 'dry',
    sensitive: 'sensitive',
    combination: 'combination',
    normal: 'normal',
  },
};

export const CONCERN_LABELS: Record<Lang, Record<string, string>> = {
  ru: {
    hydration: 'увлажнение',
    acne: 'акне',
    postacne: 'постакне',
    anti_aging: 'анти-эйдж',
    aging: 'анти-эйдж',
    brightening: 'сияние и ровный тон',
    dullness: 'тусклый тон',
    pigmentation: 'пигментация',
    sensitivity: 'чувствительность',
    redness: 'покраснения',
    rosacea: 'розацеа',
    couperose: 'купероз',
    wrinkles: 'морщины',
    pores: 'расширенные поры',
    blackheads: 'чёрные точки',
    oiliness: 'жирность',
    dryness: 'сухость',
    atopic: 'атопичная кожа',
    perioral: 'периоральный дерматит',
    dark_circles: 'тёмные круги',
    puffiness: 'отёчность',
  },
  en: {
    hydration: 'hydration',
    acne: 'acne',
    postacne: 'post-acne marks',
    anti_aging: 'anti-aging',
    aging: 'anti-aging',
    brightening: 'brightening & even tone',
    dullness: 'dullness',
    pigmentation: 'pigmentation',
    sensitivity: 'sensitivity',
    redness: 'redness',
    rosacea: 'rosacea',
    couperose: 'couperose',
    wrinkles: 'wrinkles',
    pores: 'enlarged pores',
    blackheads: 'blackheads',
    oiliness: 'oiliness',
    dryness: 'dryness',
    atopic: 'atopic skin',
    perioral: 'perioral dermatitis',
    dark_circles: 'dark circles',
    puffiness: 'puffiness',
  },
};

/** Рекомендации по типу кожи: что + почему + с чем сочетать. */
const PERSONAL_RECS_RU: Record<string, string[]> = {
  oily: [
    '• **Ниацинамид 4–5%** — регулирует себум, сужает поры, выравнивает тон. *Почему:* доказанное снижение жирности за 4–8 недель. 💡 Сочетайте с цинком PCA и гиалуроновой кислотой; не наслаивайте с высококонцентрированными кислотами в один прием.',
    '• **BHA (салициловая кислота 0.5–2%)** — жирорастворимая, проникает в поры и растворяет сальные пробки. 💡 2–3 вечера в неделю, сверху лёгкий гель-крем, утром обязательно SPF.',
    '• **Лёгкое увлажнение гель-текстуры** (глицерин + гиалуроновая кислота). *Почему:* жирная кожа часто обезвожена, плотные кремы лишь добавляют блеск. 💡 Наносите на влажную кожу.',
  ],
  dry: [
    '• **Церамиды + холестерол** — восстанавливают липидный барьер и «запечатывают» влагу. *Почему:* сухой коже не хватает собственных липидов. 💡 Наносите после увлажняющей сыворотки, отличное сочетание со скваланом.',
    '• **Сыворотка с гиалуроновой кислотой и глицерином на влажную кожу** — притягивает воду в роговой слой. 💡 Обязательно «закрывайте» кремом — иначе в сухом воздухе она может тянуть влагу из кожи.',
    '• **Сквалан или некомедогенные масла** — питание и мягкость без забитых пор. 💡 Финальный шаг вечерней рутины.',
  ],
  combination: [
    '• **Ниацинамид 4–5%** — балансирует Т-зону и не пересушивает щёки. 💡 Отлично сочетается с гиалуроновой кислотой и цинком.',
    '• **Зонирование ухода**: Т-зоне — лёгкий гель, щекам — более плотный крем. *Почему:* разным участкам нужна разная липидная нагрузка. 💡 Мульти-маскинг 1–2 раза в неделю усиливает эффект.',
    '• **Мягкое очищение без SLS** — агрессивные ПАВы усиливают блеск Т-зоны, «смывая» защиту. 💡 Утром достаточно умывания водой или очень мягким гелем.',
  ],
  sensitive: [
    '• **Центелла азиатская / мадекассосид** — успокаивают, снижают покраснение, ускоряют восстановление. 💡 Сочетаются с пантенолом и церамидами.',
    '• **Пантенол + аллантоин** — проверенный успокаивающий дуэт для реактивной кожи. 💡 Ищите их в несмываемом уходе после очищения.',
    '• **Минимализм в формулах**: избегайте отдушек, эфирных масел и Alcohol Denat в начале состава. 💡 Любой новый актив вводите по одному и с патч-тестом на предплечье.',
  ],
  normal: [
    '• **Антиоксиданты (витамин C, токоферол)** утром — защита от фотостарения и ровный тон. 💡 Витамин C усиливает работу SPF.',
    '• **Базовое увлажнение + SPF 30+** — лучшая анти-эйдж стратегия при нормальной коже. 💡 Гиалуроновая кислота на влажную кожу + крем с церамидами.',
    '• **1–2 актива под цели** (ретинол вечером, кислоты 1–2 раза в неделю), чтобы не перегружать кожу. 💡 Вводите постепенно, по одному.',
  ],
};

const PERSONAL_RECS_EN: Record<string, string[]> = {
  oily: [
    '• **Niacinamide 4–5%** — regulates sebum, refines pores, evens tone. *Why:* proven oil-reduction over 4–8 weeks. 💡 Pair with zinc PCA and hyaluronic acid; avoid layering with high-strength acids at once.',
    '• **BHA (salicylic acid 0.5–2%)** — oil-soluble, gets inside pores and clears congestion. 💡 2–3 evenings a week, light gel cream on top, SPF in the morning.',
    '• **Lightweight gel hydration** (glycerin + hyaluronic acid). *Why:* oily skin is often dehydrated; heavy creams only add shine. 💡 Apply to damp skin.',
  ],
  dry: [
    '• **Ceramides + cholesterol** — rebuild the lipid barrier and lock in moisture. *Why:* dry skin lacks its own lipids. 💡 Apply after a hydrating serum; pairs beautifully with squalane.',
    '• **Hyaluronic acid + glycerin serum on damp skin** — draws water into the surface layers. 💡 Always seal with a cream — in dry air it can otherwise pull moisture out.',
    '• **Squalane or non-comedogenic oils** — nourishment without clogged pores. 💡 Final step of the evening routine.',
  ],
  combination: [
    '• **Niacinamide 4–5%** — balances the T-zone without overdrying cheeks. 💡 Pairs well with hyaluronic acid and zinc.',
    '• **Zone your skincare**: light gel on the T-zone, richer cream on cheeks. *Why:* different zones need different lipid load. 💡 Multi-masking 1–2 times a week boosts the effect.',
    '• **Gentle SLS-free cleansing** — harsh surfactants make the T-zone shinier by stripping protection. 💡 In the morning, water or a very mild gel is enough.',
  ],
  sensitive: [
    '• **Centella asiatica / madecassoside** — soothe, reduce redness, speed up recovery. 💡 Pair with panthenol and ceramides.',
    '• **Panthenol + allantoin** — a proven soothing duo for reactive skin. 💡 Look for them in leave-on care after cleansing.',
    '• **Minimalist formulas**: avoid fragrance, essential oils and Alcohol Denat high in the list. 💡 Introduce any new active one at a time with a patch test.',
  ],
  normal: [
    '• **Antioxidants (vitamin C, tocopherol)** in the morning — photodamage protection and even tone. 💡 Vitamin C boosts your SPF.',
    '• **Basic hydration + SPF 30+** — the best anti-aging strategy for normal skin. 💡 Hyaluronic acid on damp skin + ceramide cream.',
    '• **1–2 actives toward your goals** (retinol in the evening, acids 1–2 times a week) to avoid overload. 💡 Introduce gradually, one at a time.',
  ],
};

/** Добавки под цели профиля и особые состояния. */
const CONCERN_ADDONS_RU: Record<string, string> = {
  hydration:
    '• **К цели «увлажнение»:** гиалуроновая кислота + глицерин на влажную кожу и крем-«запечатывание» сверху — классическая рабочая связка.',
  acne: '• **К цели «акне»:** цинк (PCA или глюконат) и азелаиновая кислота мягко работают с высыпаниями; ретиноиды — только после консультации.',
  anti_aging:
    '• **К цели «анти-эйдж»:** ретинол вечером, начиная с 0.1–0.3% 2 раза в неделю, + пептиды как поддержка. Обязателен утренний SPF.',
  brightening:
    '• **К цели «сияние»:** витамин C утром и ниацинамид в связке выравнивают тон; без SPF осветляющие активы теряют смысл.',
  pigmentation:
    '• **К цели «пигментация»:** азелаиновая кислота или альфа-арбутин точечно + SPF 50 каждый день.',
};

const CONCERN_ADDONS_EN: Record<string, string> = {
  hydration:
    '• **For your hydration goal:** hyaluronic acid + glycerin on damp skin, sealed with a cream — a classic working combo.',
  acne: '• **For your acne goal:** zinc (PCA or gluconate) and azelaic acid gently address breakouts; retinoids only after consultation.',
  anti_aging:
    '• **For your anti-aging goal:** retinol in the evening, starting at 0.1–0.3% twice a week, + peptides as support. Morning SPF is mandatory.',
  brightening:
    '• **For your brightening goal:** vitamin C in the morning paired with niacinamide evens the tone; without SPF, brightening actives are wasted.',
  pigmentation:
    '• **For your pigmentation goal:** azelaic acid or alpha-arbutin as spot treatment + SPF 50 daily.',
};

const PREGNANCY_NOTE_RU =
  '⚠️ **Режим беременности включён:** исключаем ретинол и высокие концентрации салициловой кислоты. Безопасные замены: бакучиол, азелаиновая кислота, ниацинамид, витамин C.';
const PREGNANCY_NOTE_EN =
  '⚠️ **Pregnancy mode is on:** we exclude retinol and high concentrations of salicylic acid. Safe swaps: bakuchiol, azelaic acid, niacinamide, vitamin C.';

const SENSITIVITY_NOTE_RU =
  '💬 Так как у вас **повышенная чувствительность**, вводите любой новый актив по одному, с патч-тестом, и следите за реакцией 3–5 дней.';
const SENSITIVITY_NOTE_EN =
  '💬 Since your **sensitivity is high**, introduce any new active one at a time with a patch test, and watch the reaction for 3–5 days.';

/**
 * Персональный блок рекомендаций: тип кожи + цели + особые состояния.
 * Разнообразный ответ с пояснениями «почему» и «с чем сочетать».
 */
export function personalRoutineAdvice(
  lang: Lang,
  profile: RoutineProfile,
  recsTitle: string,
): string {
  const recs = lang === 'en' ? PERSONAL_RECS_EN : PERSONAL_RECS_RU;
  const addons = lang === 'en' ? CONCERN_ADDONS_EN : CONCERN_ADDONS_RU;
  const lines: string[] = [recsTitle];

  const skinRecs = recs[profile.skinType ?? ''] ?? recs.normal;
  lines.push(...skinRecs);

  for (const c of profile.concerns ?? []) {
    if (addons[c]) lines.push(addons[c]);
  }

  if (profile.isPregnant) lines.push(lang === 'en' ? PREGNANCY_NOTE_EN : PREGNANCY_NOTE_RU);
  if (profile.isSensitive) lines.push(lang === 'en' ? SENSITIVITY_NOTE_EN : SENSITIVITY_NOTE_RU);

  return lines.join('\n');
}

// ─── Ingredient-vs-ingredient explainers (curated comparisons) ─────────────────

const COMPARE_RU: Record<string, string[]> = {
  'salicylic|mandelic': [
    '**Салициловая vs миндальная кислота:**\n',
    '🧪 **Салициловая (BHA):**',
    '• Жирорастворимая — проникает внутрь пор и растворяет себум',
    '• Для жирной кожи, акне, чёрных точек',
    '• Рабочая концентрация 0.5-2%',
    '• Более агрессивная, может сушить',
    '',
    '🌸 **Миндальная (AHA):**',
    '• Крупная молекула — работает на поверхности, медленнее и мягче',
    '• Для чувствительной кожи, розацеа, мягкого отшелушивания',
    '• Рабочая концентрация 5-10%',
    '• Дополнительно антибактериальный эффект при акне',
    '',
    '🎯 **Выбор:**',
    '• Жирная кожа/акне/забитые поры → салициловая',
    '• Чувствительная/реактивная кожа или первый опыт кислот → миндальная',
    '',
    '💡 *Не используйте обе одновременно. SPF 30+ утром обязателен с любой кислотой.*',
  ],
  'retinol|bakuchiol': [
    '**Ретинол vs бакучиол:**\n',
    '🧪 Ретинол — золотой стандарт: коллаген, акне, поры, но раздражение и фоточувствительность.',
    '🌿 Бакучиол — растительный «дублёр» по тем же клиническим конечным точкам (исследование 2019: 0.5% бакучиола ≈ 0.5% ретинола за 12 недель), но мягче и стабилен днём.',
    '🎯 Выбор:',
    '• Максимальная доказательная база и акне → ретинол',
    '• Чувствительная кожа, беременность/ГВ, дневное применение → бакучиол',
    '',
    '💡 *Бакучиол не связывается с ретиноидными рецепторами напрямую, но включает те же гены-мишени — отсюда схожий эффект.*',
  ],
  'retinol|retinal': [
    '**Ретинол vs ретиналь:**\n',
    '🧬 Путь в коже: ретинол → ретиналь → ретиноевая кислота. Ретиналю нужен один шаг, ретинолу — два.',
    '⚡ Поэтому ретиналь работает быстрее и при меньших концентрациях, с меньшим «периодом адаптации».',
    '🎯 Выбор:',
    '• Бюджетно и максимально изучено → ретинол',
    '• Быстрее результат и меньше раздражения → ретиналь',
    '',
    '💡 *Оба — только вечером, оба требуют SPF 30+ утром и запрещены при беременности.*',
  ],
  'hyaluronic|polyglutamic': [
    '**Гиалуроновая vs полиглутаминовая кислота:**\n',
    '💧 Гиалуроновая (HA) — классический гумектант: притягивает воду в роговой слой, разные веса молекул — разная глубина.',
    '🧴 Полиглутаминовая (PGA) — образует эластичную плёнку на поверхности и удерживает влагу дольше; по данным in vitro, удерживает в 4–5 раз больше воды, чем HA.',
    '🎯 Выбор:',
    '• Лёгкое послойное увлажнение → HA',
    '• «Запечатать» влагу и разгладить текстуру → PGA',
    '',
    '💡 *Лучший ход — использовать обе: HA тянет воду, PGA не даёт ей испариться.*',
  ],
  'glycolic|lactic': [
    '**Гликолевая vs молочная кислота:**\n',
    '⚡ Гликолевая — самая мелкая AHA: глубже проникает, сильнее стимулирует обновление и коллаген; выше риск жжения.',
    '💧 Молочная — крупнее и мягче + бонус-гумектант: отшелушивает деликатнее, подходит сухой и чувствительной коже.',
    '🎯 Выбор:',
    '• Плотная кожа, тусклость, анти-эйдж → гликолевая 5–10%',
    '• Сухая/чувствительная, первый опыт → молочная 5–10%',
    '',
    '💡 *Любая AHA повышает фоточувствительность: SPF 30+ обязателен ещё неделю после отмены.*',
  ],
};

const COMPARE_EN: Record<string, string[]> = {
  'salicylic|mandelic': [
    '**Salicylic vs mandelic acid:**\n',
    '🧪 **Salicylic (BHA):**',
    '• Oil-soluble — penetrates into pores and dissolves sebum',
    '• For oily skin, acne, blackheads',
    '• Working concentration 0.5-2%',
    '• More aggressive, can dry the skin',
    '',
    '🌸 **Mandelic (AHA):**',
    '• Large molecule — works on the surface, slower and gentler',
    '• For sensitive skin, rosacea, gentle exfoliation',
    '• Working concentration 5-10%',
    '• Bonus antibacterial effect against acne',
    '',
    '🎯 **Which to pick:**',
    '• Oily skin/acne/clogged pores → salicylic',
    '• Sensitive/reactive skin or your first acid → mandelic',
    '',
    '💡 *Do not use both at once. SPF 30+ every morning is mandatory with any acid.*',
  ],
  'retinol|bakuchiol': [
    '**Retinol vs bakuchiol:**\n',
    '🧪 Retinol — the gold standard: collagen, acne, pores, but irritation and photosensitivity.',
    '🌿 Bakuchiol — a plant “stand-in” with the same clinical endpoints (2019 study: 0.5% bakuchiol ≈ 0.5% retinol over 12 weeks), yet milder and daytime-stable.',
    '🎯 Choice:',
    '• Maximal evidence base and acne → retinol',
    '• Sensitive skin, pregnancy/nursing, daytime use → bakuchiol',
    '',
    '💡 *Bakuchiol doesn’t bind retinoid receptors directly but switches on the same target genes — hence the similar effect.*',
  ],
  'retinol|retinal': [
    '**Retinol vs retinal:**\n',
    '🧬 Skin pathway: retinol → retinal → retinoic acid. Retinal needs one step, retinol two.',
    '⚡ So retinal works faster at lower concentrations, with a shorter “adaptation period”.',
    '🎯 Choice:',
    '• Budget-friendly and most studied → retinol',
    '• Faster results and less irritation → retinal',
    '',
    '💡 *Both are evening-only, both require SPF 30+ in the morning, both are forbidden in pregnancy.*',
  ],
  'hyaluronic|polyglutamic': [
    '**Hyaluronic vs polyglutamic acid:**\n',
    '💧 Hyaluronic (HA) — the classic humectant: draws water into the stratum corneum; different molecular weights reach different depths.',
    '🧴 Polyglutamic (PGA) — forms an elastic surface film and holds moisture longer; in vitro it binds 4–5x more water than HA.',
    '🎯 Choice:',
    '• Light layered hydration → HA',
    '• “Sealing” moisture and smoothing texture → PGA',
    '',
    '💡 *Best move — use both: HA pulls water in, PGA stops it from evaporating.*',
  ],
  'glycolic|lactic': [
    '**Glycolic vs lactic acid:**\n',
    '⚡ Glycolic — the smallest AHA: penetrates deeper, drives renewal and collagen harder; higher stinging risk.',
    '💧 Lactic — larger and milder, plus a humectant bonus: exfoliates gently, suits dry and sensitive skin.',
    '🎯 Choice:',
    '• Thick skin, dullness, anti-aging → glycolic 5–10%',
    '• Dry/sensitive, first experience → lactic 5–10%',
    '',
    '💡 *Any AHA raises photosensitivity: SPF 30+ is mandatory for a week after stopping.*',
  ],
};

export function compareGuide(lang: Lang, a: string, b: string): string | null {
  const map = lang === 'en' ? COMPARE_EN : COMPARE_RU;
  const key = Object.keys(map).find((k) => {
    const [x, y] = k.split('|');
    return (a.includes(x) && b.includes(y)) || (a.includes(y) && b.includes(x));
  });
  return key ? map[key].join('\n') : null;
}

// ─── General skincare topics ─────────────────────────────────────────────────────

export type Topic =
  | 'pregnancy'
  | 'spf'
  | 'acne'
  | 'oily'
  | 'sensitive'
  | 'moisturization'
  | 'hyperpigmentation'
  | 'aging'
  | 'default';

export function detectTopic(q: string, concerns: string[]): Topic {
  if (/беремен|pregnan|лактац|кормл|\bгв\b|breastfeed/i.test(q)) return 'pregnancy';
  if (/spf|солнц|\bsun\b|sunscreen|загар/i.test(q) || concerns.includes('photodamage'))
    return 'spf';
  if (/акне|acne|прыщ|breakout|высыпан/i.test(q) || concerns.includes('acne')) return 'acne';
  if (/жирн|себум|sebum|oily|блеск|лоснит/i.test(q) || concerns.includes('oily')) return 'oily';
  if (
    /чувствительн|раздраж|покрасн|sensitive|redness|купероз|розацеа/i.test(q) ||
    concerns.includes('sensitive') ||
    concerns.includes('redness') ||
    concerns.includes('rosacea') ||
    concerns.includes('couperose')
  )
    return 'sensitive';
  if (
    /увлажн|moistur|сух|\bdry\b|dehydrat|шелуш|стянут/i.test(q) ||
    concerns.includes('dry') ||
    concerns.includes('dehydrated')
  )
    return 'moisturization';
  if (
    /пигмент|пятн|\bтон\b|осветл|brighten|pigment|dark spot/i.test(q) ||
    concerns.includes('hyperpigmentation')
  )
    return 'hyperpigmentation';
  if (
    /морщин|wrinkl|старен|\baging\b|омолож|возрастн|анти-?эйдж|anti-?age/i.test(q) ||
    concerns.includes('aging') ||
    concerns.includes('wrinkles')
  )
    return 'aging';
  return 'default';
}

const TOPICS_RU: Record<Topic, string[]> = {
  pregnancy: [
    '**Уход во время беременности и ГВ**\n',
    'Безопасны и эффективны:',
    '• **Азелаиновая кислота** — против акне, розацеа и пигментации',
    '• **Ниацинамид** — барьер, себум, тон',
    '• **Гиалуроновая кислота, глицерин, пантенол** — увлажнение',
    '• **Витамин C** — антиоксидант и сияние',
    '• **Минеральный SPF** (zinc oxide, titanium dioxide)',
    '',
    '**Избегайте:** ретиноиды (ретинол, адапален, третиноин), высокие дозы салициловой кислоты, гидрохинон.',
    '',
    '💡 *При сомнениях по конкретному средству спросите меня — например «ретинол при беременности».*',
  ],
  spf: [
    '**SPF-защита: что нужно знать**\n',
    '• **SPF 15** блокирует ~93% UVB, **SPF 30** — ~97%, **SPF 50** — ~98%',
    '• UVA-лучи проникают через облака и стекло — SPF нужен ежедневно',
    '• Наносите **за 15-20 минут** до выхода на солнце',
    '• Обновляйте каждые **2 часа** на солнце, после купания или потоотделения',
    '• **Минеральные фильтры** (zinc oxide, titanium dioxide) — для чувствительной кожи',
    '• **Химические фильтры** (avobenzone, octocrylene) — более лёгкие текстуры',
    '• Антиоксиданты (витамин C, E) усиливают защиту от фотостарения',
    '',
    '💡 *SPF — самый эффективный антивозрастной продукт. Ни один ретинол не компенсирует отсутствие солнцезащиты.*',
  ],
  acne: [
    '**Борьба с акне: стратегия**\n',
    '• **Салициловая кислота (BHA 1-2%)** — очищает поры изнутри',
    '• **Ниацинамид (2-5%)** — контролирует себум, уменьшает воспаление',
    '• **Азелаиновая кислота (10-20%)** — антибактериальная + осветляет пост-акне',
    '• **Бензоилпероксид (2.5%)** — убивает бактерии (но не с ретинолом!)',
    '• **Ретинол/адапален** — предотвращает закупорку пор',
    '',
    '**Подбор продуктов:**',
    '• Очищение: гель с BHA 0.5-2% или мягкий гель без активов',
    '• Сыворотка: ниацинамид 5% + цинк PCA',
    '• Крем: лёгкий гель-крем с церамидами, некомедогенный',
    '• SPF: матирующий, без масел, SPF 30+',
    '',
    '**Избегайте:** кокосовое масло, высокие концентрации масел, тяжёлые окклюзивы на лице',
    '',
    '💡 *Азелаиновая кислота — один из немногих активов, безопасных при беременности. Результат оценивайте через 6-8 недель.*',
  ],
  oily: [
    '**Уход за жирной кожей**\n',
    '• **Ниацинамид (5%)** — снижает выработку себума и сужает поры',
    '• **Салициловая кислота (BHA 1-2%)** — растворяет себум внутри пор',
    '• **Цинк (Zinc PCA)** — матирует и успокаивает',
    '• **Лёгкое увлажнение** — гель/флюид с гиалуроновой кислотой (не пропускайте!)',
    '• **Матирующий SPF** без жирной плёнки',
    '',
    '**Подбор продуктов:**',
    '• Очищение: гель (можно с BHA), не пересушивающий',
    '• Сыворотка: ниацинамид 5% + цинк PCA',
    '• Крем: гель-крем с HA, без масел и окклюзивов',
    '• SPF: матирующий, oil-free, некомедогенный',
    '',
    '**Избегайте:** агрессивного очищения и спирта — они усиливают жирность в ответ.',
    '',
    '💡 *Жирная кожа тоже нуждается в увлажнении — обезвоженность провоцирует ещё больше себума.*',
  ],
  sensitive: [
    '**Уход за чувствительной кожей**\n',
    '• **Минимализм** — короткая рутина из мягких средств (3-4 продукта)',
    '• **Успокаивающие:** центелла, пантенол, аллантоин, бета-глюкан',
    '• **Барьер:** церамиды, сквалан, холестерин',
    '• **Ниацинамид (2-5%)** — укрепляет барьер, снижает реактивность',
    '• **Минеральный SPF** — мягче для реактивной кожи',
    '',
    '**Подбор продуктов:**',
    '• Очищение: крем-гель, без SLS и отдушек',
    '• Сыворотка: центелла + ниацинамид 2-5%',
    '• Крем: барьерный с церамидами + скваланом + пантенолом',
    '• SPF: минеральный (zinc oxide)',
    '',
    '**Избегайте:** отдушек, эфирных масел, высоких концентраций кислот и спирта.',
    '',
    '💡 *Вводите по одному средству и делайте патч-тест — так легко найти триггер.*',
  ],
  moisturization: [
    '**Увлажнение кожи: как это работает**\n',
    'Три типа увлажняющих ингредиентов:',
    '• **Гумектанты** (притягивают воду): глицерин, гиалуроновая кислота, мочевина, пантенол',
    '• **Эмоленты** (смягчают): сквалан, масла жожоба, подсолнечное масло',
    '• **Окклюзивы** (запечатывают): вазелин, минеральное масло, пчелиный воск',
    '',
    '**Подбор продуктов:**',
    '• Тонер: увлажняющий с глицерином, гиалуроновой кислотой',
    '• Сыворотка: ГК + пантенол (наносить на влажную кожу!)',
    '• Крем: церамиды + сквалан (сухая), гель с ГК (жирная)',
    '• Ночь: слипинг-маска или окклюзивный слой при сильной сухости',
    '',
    '**Правило нанесения:** гумектанты → эмоленты → окклюзивы',
    '',
    '💡 *Для максимального увлажнения наносите гумектанты на влажную кожу — они притягивают воду, а не из воздуха. Мочевина 5% — отличный humectant для очень сухой кожи.*',
  ],
  hyperpigmentation: [
    '**Борьба с пигментацией и неровным тоном**\n',
    '• **Витамин C (10-20%)** — антиоксидант, осветляет и выравнивает тон',
    '• **Ниацинамид (5%)** — тормозит перенос меланина',
    '• **Азелаиновая кислота (10-20%)** — безопасна при беременности',
    '• **Альфа-арбутин, транексамовая кислота** — точечно по пятнам',
    '• **AHA-кислоты** — ускоряют обновление и осветляют пост-акне',
    '',
    '**Подбор продуктов:**',
    '• Сыворотка: витамин C 15% + феруловая кислота',
    '• Лечение: азелаиновая кислота 10% или альфа-арбутин',
    '• Эксфолиант: AHA 5-10% 2 раза в неделю',
    '• SPF: тонированный SPF 50 (оксид железа защищает от видимого света)',
    '',
    '**Главное правило:** ежедневный SPF — без него пигментация возвращается.',
    '',
    '💡 *Результат по пигментации виден через 8-12 недель — наберитесь терпения. Транексамовая кислота — один из самых эффективных активов от мелазмы.*',
  ],
  aging: [
    '**Антивозрастной уход: что реально работает**\n',
    '**Доказанная эффективность:**',
    '• **SPF ежедневно** — предотвращает 80% видимого старения',
    '• **Ретинол (0.1-0.5%)** — золотой стандарт, стимулирует коллаген',
    '• **Витамин C (10-20%)** — антиоксидант + синтез коллагена',
    '• **Пептиды** — сигнальные молекулы для обновления',
    '• **Ниацинамид** — укрепляет барьер, выравнивает тон',
    '',
    '**Подбор продуктов:**',
    '• Сыворотка утро: витамин C 15% + E + феруловая кислота',
    '• Сыворотка вечер: ретинол 0.1-0.5% (вводить постепенно)',
    '• Крем: пептидный + церамиды для поддержки барьера',
    '• SPF: SPF 50 — главный антивозрастной продукт',
    '',
    '**Начните с:** SPF утром + ретинол вечером + увлажнение',
    '',
    '💡 *Бакучиол — растительная альтернатива ретинолу, если кожа слишком чувствительна. Витамин C + E + феруловая кислота — самая доказанная антиоксидантная комбинация.*',
  ],
  default: [
    '**Основы ухода за кожей для начинающих**\n',
    'Уход за кожей строится на трёх китах: очищение, увлажнение, защита.',
    '',
    '**Базовая рутина:**',
    ' **Утро:**',
    '1. Очищение — мягкий гель или пенка',
    '2. Тонер (опционально) — для баланса pH',
    '3. Сыворотка — антиоксидант (витамин C) или ниацинамид',
    '4. Увлажнение — крем по типу кожи',
    '5. SPF — обязательно! Даже в пасмурную погоду',
    '',
    '🌙 **Вечер:**',
    '1. Демакияж (если есть макияж/SPF) — мицеллярная вода или масло',
    '2. Очищение — гель или пенка',
    '3. Активы — ретинол, кислоты (1-3 раза в неделю)',
    '4. Увлажнение — более питательный крем',
    '',
    '**Главные правила:**',
    '• Вводите новые продукты по одному, с интервалом 2 недели',
    '• Патч-тест перед первым использованием',
    '• SPF — самый важный антивозрастной продукт',
    '• Не пересушивайте кожу — это провоцирует ещё больше проблем',
    '',
    '💡 *Спросите меня о конкретных ингредиентах или проблемах — например, «что подойдёт для жирной кожи» или «как бороться с акне».*',
  ],
};

const TOPICS_EN: Record<Topic, string[]> = {
  pregnancy: [
    '**Skincare during pregnancy & breastfeeding**\n',
    'Safe and effective:',
    '• **Azelaic acid** — against acne, rosacea and pigmentation',
    '• **Niacinamide** — barrier, sebum, tone',
    '• **Hyaluronic acid, glycerin, panthenol** — hydration',
    '• **Vitamin C** — antioxidant and glow',
    '• **Mineral SPF** (zinc oxide, titanium dioxide)',
    '',
    '**Avoid:** retinoids (retinol, adapalene, tretinoin), high-dose salicylic acid, hydroquinone.',
    '',
    '💡 *If unsure about a specific product, ask me — e.g. “retinol during pregnancy”.*',
  ],
  spf: [
    '**SPF protection: what you need to know**\n',
    '• **SPF 15** blocks ~93% UVB, **SPF 30** ~97%, **SPF 50** ~98%',
    '• UVA rays penetrate clouds and glass — SPF is needed daily',
    '• Apply **15-20 minutes** before sun exposure',
    '• Reapply every **2 hours** in the sun, after swimming or sweating',
    '• **Mineral filters** (zinc oxide, titanium dioxide) — for sensitive skin',
    '• **Chemical filters** (avobenzone, octocrylene) — lighter textures',
    '• Antioxidants (vitamin C, E) boost protection against photoaging',
    '',
    '💡 *SPF is the most effective anti-aging product. No retinol compensates for missing sun protection.*',
  ],
  acne: [
    '**Fighting acne: a strategy**\n',
    '• **Salicylic acid (BHA 1-2%)** — cleans pores from within',
    '• **Niacinamide (2-5%)** — controls sebum, reduces inflammation',
    '• **Azelaic acid (10-20%)** — antibacterial + brightens post-acne marks',
    '• **Benzoyl peroxide (2.5%)** — kills bacteria (but not with retinol!)',
    '• **Retinol/adapalene** — prevents pore clogging',
    '',
    '**Product picks:**',
    '• Cleanser: gel with BHA 0.5-2% or gentle gel without actives',
    '• Serum: niacinamide 5% + zinc PCA',
    '• Cream: light gel-cream with ceramides, non-comedogenic',
    '• SPF: mattifying, oil-free, SPF 30+',
    '',
    '**Avoid:** coconut oil, high oil concentrations, heavy occlusives on the face',
    '',
    '💡 *Azelaic acid is one of the few actives safe during pregnancy. Judge results after 6-8 weeks.*',
  ],
  oily: [
    '**Caring for oily skin**\n',
    '• **Niacinamide (5%)** — reduces sebum production and tightens pores',
    '• **Salicylic acid (BHA 1-2%)** — dissolves sebum inside pores',
    '• **Zinc (Zinc PCA)** — mattifies and soothes',
    '• **Light hydration** — gel/fluid with hyaluronic acid (don’t skip!)',
    '• **Mattifying SPF** without a greasy film',
    '',
    '**Product picks:**',
    '• Cleanser: gel (optionally with BHA), non-stripping',
    '• Serum: niacinamide 5% + zinc PCA',
    '• Cream: gel-cream with HA, no oils or occlusives',
    '• SPF: mattifying, oil-free, non-comedogenic',
    '',
    '**Avoid:** harsh cleansing and alcohol — they increase oiliness in response.',
    '',
    '💡 *Oily skin needs hydration too — dehydration triggers even more sebum.*',
  ],
  sensitive: [
    '**Caring for sensitive skin**\n',
    '• **Minimalism** — a short routine of gentle products (3-4 products)',
    '• **Soothing:** centella, panthenol, allantoin, beta-glucan',
    '• **Barrier:** ceramides, squalane, cholesterol',
    '• **Niacinamide (2-5%)** — strengthens the barrier, reduces reactivity',
    '• **Mineral SPF** — gentler for reactive skin',
    '',
    '**Product picks:**',
    '• Cleanser: cream-gel, no SLS, no fragrance',
    '• Serum: centella + niacinamide 2-5%',
    '• Cream: barrier repair with ceramides + squalane + panthenol',
    '• SPF: mineral (zinc oxide)',
    '',
    '**Avoid:** fragrances, essential oils, high acid concentrations and alcohol.',
    '',
    '💡 *Introduce one product at a time and patch-test — that’s how you find the trigger.*',
  ],
  moisturization: [
    '**Hydration: how it works**\n',
    'Three types of moisturizing ingredients:',
    '• **Humectants** (attract water): glycerin, hyaluronic acid, urea, panthenol',
    '• **Emollients** (soften): squalane, jojoba oil, sunflower oil',
    '• **Occlusives** (seal): petrolatum, mineral oil, beeswax',
    '',
    '**Product picks:**',
    '• Toner: hydrating with glycerin, hyaluronic acid',
    '• Serum: HA + panthenol (apply to damp skin!)',
    '• Cream: ceramides + squalane (dry skin), HA gel (oily skin)',
    '• Night: sleeping mask or occlusive layer for very dry skin',
    '',
    '**Application rule:** humectants → emollients → occlusives',
    '',
    '💡 *For maximum hydration apply humectants to damp skin — they draw in water rather than pulling it from the air. Urea 5% is an excellent humectant for very dry skin.*',
  ],
  hyperpigmentation: [
    '**Fighting pigmentation and uneven tone**\n',
    '• **Vitamin C (10-20%)** — antioxidant, brightens and evens tone',
    '• **Niacinamide (5%)** — slows melanin transfer',
    '• **Azelaic acid (10-20%)** — safe during pregnancy',
    '• **Alpha-arbutin, tranexamic acid** — spot treatment',
    '• **AHA acids** — speed up renewal and fade post-acne marks',
    '',
    '**Product picks:**',
    '• Serum: vitamin C 15% + ferulic acid',
    '• Treatment: azelaic acid 10% or alpha-arbutin',
    '• Exfoliant: AHA 5-10% twice a week',
    '• SPF: tinted SPF 50 (iron oxide protects against visible light)',
    '',
    '**Key rule:** daily SPF — without it pigmentation returns.',
    '',
    '💡 *Pigmentation results show after 8-12 weeks — be patient. Tranexamic acid is one of the most effective actives for melasma.*',
  ],
  aging: [
    '**Anti-aging: what actually works**\n',
    '**Proven efficacy:**',
    '• **Daily SPF** — prevents 80% of visible aging',
    '• **Retinol (0.1-0.5%)** — the gold standard, stimulates collagen',
    '• **Vitamin C (10-20%)** — antioxidant + collagen synthesis',
    '• **Peptides** — signaling molecules for renewal',
    '• **Niacinamide** — strengthens the barrier, evens tone',
    '',
    '**Product picks:**',
    '• AM serum: vitamin C 15% + E + ferulic acid',
    '• PM serum: retinol 0.1-0.5% (introduce gradually)',
    '• Cream: peptide cream + ceramides for barrier support',
    '• SPF: SPF 50 — the #1 anti-aging product',
    '',
    '**Start with:** SPF in the morning + retinol in the evening + hydration',
    '',
    '💡 *Bakuchiol is a plant-based retinol alternative if your skin is too sensitive. Vitamin C + E + ferulic acid is the most proven antioxidant combo.*',
  ],
  default: [
    '**Skincare basics for beginners**\n',
    'Skincare is built on three pillars: cleansing, hydration, protection.',
    '',
    '**Basic routine:**',
    ' ☀️ **Morning:**',
    '1. Cleanse — gentle gel or foam',
    '2. Toner (optional) — to balance pH',
    '3. Serum — antioxidant (vitamin C) or niacinamide',
    '4. Moisturizer — cream for your skin type',
    '5. SPF — mandatory! Even on cloudy days',
    '',
    '🌙 **Evening:**',
    '1. Makeup removal (if wearing makeup/SPF) — micellar water or oil',
    '2. Cleanse — gel or foam',
    '3. Actives — retinol, acids (1-3 times per week)',
    '4. Moisturizer — richer cream',
    '',
    '**Key rules:**',
    '• Introduce new products one at a time, 2 weeks apart',
    '• Patch-test before first use',
    '• SPF is the most important anti-aging product',
    "• Don't over-dry your skin — it causes more problems",
    '',
    '💡 *Ask me about specific ingredients or concerns — for example, “what works for oily skin” or “how to fight acne”.*',
  ],
};

const GENERAL_EXAMPLES_RU = [
  '',
  'Задайте мне конкретный вопрос — например:',
  '• *«что делает ретинол?»*',
  '• *«можно ли мешать AHA и витамин C?»*',
  '• *«как бороться с акне?»*',
  '• *«SPF 30 vs 50»*',
];

const GENERAL_EXAMPLES_EN = [
  '',
  'Ask me a specific question — for example:',
  '• *“what does retinol do?”*',
  '• *“can I mix AHA and vitamin C?”*',
  '• *“how to fight acne?”*',
  '• *“SPF 30 vs 50”*',
];

export function generalSkincare(
  lang: Lang,
  q: string,
  concerns: string[],
  profileHintLine: string | null,
): string {
  const topic = detectTopic(q, concerns);
  const block = (lang === 'en' ? TOPICS_EN : TOPICS_RU)[topic];

  if (topic !== 'default') return block.join('\n');

  // default topic gets profile hint + examples
  const lines = [...block];
  if (profileHintLine) lines.push('', profileHintLine);
  lines.push(...(lang === 'en' ? GENERAL_EXAMPLES_EN : GENERAL_EXAMPLES_RU));
  return lines.join('\n');
}

export function profileHint(
  lang: Lang,
  profile: ContentProfile | undefined,
  concernLabelFn: (c: string) => string,
): string | null {
  if (!profile) return null;
  const bits: string[] = [];
  if (profile.skinType)
    bits.push(`${lang === 'en' ? 'skin type' : 'тип кожи'}: ${concernLabelFn(profile.skinType)}`);
  if (profile.isPregnant) bits.push(lang === 'en' ? 'pregnancy' : 'беременность');
  if (profile.isSensitive) bits.push(lang === 'en' ? 'sensitivity' : 'чувствительность');
  if (profile.concerns && profile.concerns.length > 0) {
    bits.push(
      profile.concerns
        .map((c) => concernLabelFn(c))
        .slice(0, 3)
        .join(', '),
    );
  }
  if (bits.length === 0) return null;
  return lang === 'en'
    ? `Given your profile (${bits.join('; ')}) I can suggest actives — ask “what’s good for…”.`
    : `С учётом вашего профиля (${bits.join('; ')}) могу подобрать активы — спросите «что подойдёт для…».`;
}

// ─── Product type advice ─────────────────────────────────────────────────────────

const PRODUCT_ADVICE_RU: Record<string, string[]> = {
  cream: [
    '• **Для сухой кожи:** церамиды, сквалан, масла, мочевина',
    '• **Для жирной кожи:** лёгкий гель-крем, ниацинамид, без тяжёлых масел',
    '• **Для чувствительной:** пантенол, центелла, без отдушек',
  ],
  cleanser: [
    '• **Для сухой/чувствительной:** мягкие ПАВ, кремовая текстура, без SLS',
    '• **Для жирной:** гель, может содержать салициловую кислоту',
    '• Не должно быть ощущения стянутости после умывания',
  ],
  serum: [
    '• **Сияние/тон:** витамин C, ниацинамид',
    '• **Увлажнение:** гиалуроновая кислота, пантенол',
    '• **Анти-эйдж:** ретинол, пептиды (вечер)',
  ],
  sunscreen: [
    '• **SPF 30-50**, защита широкого спектра (UVA+UVB)',
    '• **Минеральные** (zinc/titanium) — для чувствительной кожи',
    '• Наносите за 15-20 минут, обновляйте каждые 2 часа на солнце',
  ],
  spf: [
    '• **SPF 30-50**, защита широкого спектра (UVA+UVB)',
    '• **Минеральные** (zinc/titanium) — для чувствительной кожи',
    '• Наносите за 15-20 минут, обновляйте каждые 2 часа на солнце',
  ],
};

const PRODUCT_ADVICE_EN: Record<string, string[]> = {
  cream: [
    '• **For dry skin:** ceramides, squalane, oils, urea',
    '• **For oily skin:** light gel-cream, niacinamide, no heavy oils',
    '• **For sensitive:** panthenol, centella, fragrance-free',
  ],
  cleanser: [
    '• **For dry/sensitive:** mild surfactants, creamy texture, no SLS',
    '• **For oily:** gel, may contain salicylic acid',
    '• Skin shouldn’t feel tight after washing',
  ],
  serum: [
    '• **Glow/tone:** vitamin C, niacinamide',
    '• **Hydration:** hyaluronic acid, panthenol',
    '• **Anti-age:** retinol, peptides (evening)',
  ],
  sunscreen: [
    '• **SPF 30-50**, broad-spectrum (UVA+UVB)',
    '• **Mineral** (zinc/titanium) — for sensitive skin',
    '• Apply 15-20 min before, reapply every 2 hours in the sun',
  ],
  spf: [
    '• **SPF 30-50**, broad-spectrum (UVA+UVB)',
    '• **Mineral** (zinc/titanium) — for sensitive skin',
    '• Apply 15-20 min before, reapply every 2 hours in the sun',
  ],
};

export function productTypeAdvice(lang: Lang, type: string, label: string): string {
  const map = lang === 'en' ? PRODUCT_ADVICE_EN : PRODUCT_ADVICE_RU;
  const fallback =
    lang === 'en'
      ? [
          '• Choose based on your skin type and goal',
          '• Check the formula: actives should be near the top of the list',
          '• Avoid fragrances if your skin is reactive',
        ]
      : [
          '• Ориентируйтесь на свой тип кожи и цель ухода',
          '• Изучите состав: активы должны быть в начале списка',
          '• Избегайте отдушек, если кожа реактивна',
        ];
  const tips = map[type] ?? fallback;
  const title = lang === 'en' ? `**How to choose: ${label}**\n` : `**Как выбрать: ${label}**\n`;
  const tail =
    lang === 'en'
      ? 'Name a specific product or ingredient — and I’ll break down the formula in detail.'
      : 'Назовите конкретный продукт или ингредиент — и я разберу состав подробнее.';
  return [title, ...tips, '', tail].join('\n');
}

export function categorySearchPrompt(lang: Lang): string {
  return lang === 'en'
    ? 'What are we looking for? Specify:\n- An ingredient name (e.g. *“retinol”*)\n- A concern (e.g. *“acne”*, *“wrinkles”*)\n- A category (e.g. *“antioxidants”*, *“UV filters”*)'
    : 'Что ищем? Уточните:\n- Название ингредиента (напр. *«ретинол»*)\n- Тип проблемы (напр. *«акне»*, *«морщины»*)\n- Категорию (напр. *«антиоксиданты»*, *«UV фильтры»*)';
}

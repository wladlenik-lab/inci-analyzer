/**
 * Localization dictionaries for ingredient taxonomy (categories, functions).
 *
 * Moved out of the deleted Spirit expert service (plan «Мэтч» Step 4):
 * the analysis UI (SearchScreen, IngredientsList, IngredientDetailScreen)
 * still localizes COSING taxonomy keys via these maps.
 */

export type Lang = 'ru' | 'en';

/**
 * Detect the language of a free-text question.
 * Cyrillic letters → Russian, otherwise English. Used as a fallback when the
 * user profile does not specify a language.
 */
export function detectLang(text: string, fallback: Lang = 'ru'): Lang {
  if (!text) return fallback;
  let cyr = 0;
  let lat = 0;
  for (const ch of text) {
    if (/[\u0400-\u04FF]/.test(ch)) cyr++;
    else if (/[a-z]/i.test(ch)) lat++;
  }
  if (cyr === 0 && lat === 0) return fallback;
  return cyr >= lat ? 'ru' : 'en';
}

/** Resolve the response language from an explicit profile language + question text. */
export function resolveLang(profileLang: string | undefined, question: string): Lang {
  if (profileLang === 'ru' || profileLang === 'en') return profileLang;
  return detectLang(question);
}

// ─── Short UI labels ─────────────────────────────────────────────────────────

export interface LabelSet {
  functions: string;
  workingConcentration: string;
  noConcData: string;
  from: string;
  to: string;
  typically: (v: string) => string;
  whenToApply: string;
  safety: string;
  pregnancySafe: string;
  pregnancyUnsafe: string;
  comedogenicScore: (n: number) => string;
  nonComedogenic: string;
  bestFor: string;
  avoidIf: string;
  conflicts: string;
  synergies: string;
  alternatives: string;
  // compare
  category: string;
  rating: string;
  concentration: string;
  pregnancy: string;
  comedogenicity: string;
  yes: string;
  no: string;
  unknown: string;
  conflictLabel: string;
  noDirectConflicts: string;
  commonFunctions: string;
  needTwoToCompare: string;
  // combine
  compatibilityOf: (name: string) => string;
  avoidCombiningWith: string;
  noKnownConflicts: string;
  bestPairings: string;
  compatibilityAB: (a: string, b: string) => string;
  greatCombo: string;
  notRecommendedCombo: string;
  doNotUseTogether: string;
  recommendationAltTiming: string;
  canCombine: string;
  // timing
  whenToApplyTitle: (name: string) => string;
  noSpecificTiming: string;
  doNotPairWith: string;
  // routine
  emptyBag: string;
  routineTitle: (n: number) => string;
  ingredientsCount: (n: number) => string;
  noName: string;
  detectedConflicts: string;
  noConflictsBetweenProducts: string;
  summary: (good: number, warn: number, bad: number) => string;
  pregnancyNotRecommended: (names: string) => string;
  // safety personal
  notRecommendedDuringPregnancy: (name: string) => string;
  safeAlternatives: (names: string) => string;
  highComedogenic: (n: number) => string;
  // how-to / routine building
  howToTitle: (name: string) => string;
  howItWorksTitle: (name: string) => string;
  routineBuildTitle: (goal: string) => string;
  routineForSensitiveAcne: string;
  // персональный подбор ухода (по профилю)
  routineNeedProfile: string;
  personalRoutineIntro: (profileBits: string) => string;
  personalRecsTitle: string;
  // fallback / misc
  noIngredientFound: string;
  emptyPrompt: string;
  yourNotes: string;
  // format adaptation
  yesAnswer: string;
  noAnswer: string;
  dependsAnswer: string;
  // 14-3: диалоговые продолжения
  morePrompt: string;
  closingLine: string;
  // context-aware safety verdicts
  safetyVerdictYes: (name: string) => string;
  safetyVerdictNo: (name: string) => string;
  safetyVerdictDepends: (name: string) => string;
  pregnancyUnsafeWarning: (name: string) => string;
  pregnancySafeNote: (name: string) => string;
  highComedogenicWarning: (name: string, n: number) => string;
  safeAlternativesList: (names: string) => string;
  safetyBriefSummary: (name: string, safe: boolean) => string;
  foundIn: (products: string) => string;
  expertAction: (action: string) => string;
  // rebuild: honest-fallback contract
  correctedInterpretation: (to: string) => string;
  didYouMeanAsk: (from: string, to: string) => string;
  whichOneDidYouMean: (list: string) => string;
  notFoundTerms: (terms: string) => string;
  clarifyPrompt: string;
  clarifyExamples: string;
  capabilitySummary: string;
}

const RU_LABELS: LabelSet = {
  functions: 'Функции',
  workingConcentration: 'Рабочая концентрация',
  noConcData:
    '🔬 **Публичных рабочих концентраций нет.** Ориентируйтесь на позицию в INCI: ближе к началу — выше доля.',
  from: 'от',
  to: 'до',
  typically: (v) => `(обычно ${v})`,
  whenToApply: 'Когда наносить',
  safety: 'Безопасность',
  pregnancySafe: 'Безопасен при беременности',
  pregnancyUnsafe: '**Не** безопасен при беременности',
  comedogenicScore: (n) => `Комедогенность: ${n}/5`,
  nonComedogenic: 'Не комедогенен',
  bestFor: 'Подходит для',
  avoidIf: 'Избегать при',
  conflicts: 'Конфликты',
  synergies: 'Синергии',
  alternatives: 'Альтернативы',
  category: 'Категория',
  rating: 'Рейтинг',
  concentration: 'Концентрация',
  pregnancy: 'Беременность',
  comedogenicity: 'Комедогенность',
  yes: 'Безопасен',
  no: 'Нет',
  unknown: '?',
  conflictLabel: 'Конфликт',
  noDirectConflicts: '✅ Прямых конфликтов не обнаружено.',
  commonFunctions: 'Общие функции',
  needTwoToCompare: 'Для сравнения укажите два ингредиента. Например: *«ретинол и ниацинамид»*.',
  compatibilityOf: (name) => `**${name} — совместимость**\n`,
  avoidCombiningWith: '⚠️ **Избегайте сочетания с:**',
  noKnownConflicts: '✅ Нет известных конфликтов — можно сочетать с большинством ингредиентов.',
  bestPairings: '✨ **Лучшие сочетания:**',
  compatibilityAB: (a, b) => `**Совместимость: ${a} + ${b}**\n`,
  greatCombo: '✅ **Отличное сочетание!**',
  notRecommendedCombo: '⚠️ **Не рекомендуется сочетать:**',
  doNotUseTogether:
    '**Не используйте вместе!** Это может привести к раздражению или инактивации активов.',
  recommendationAltTiming: '💡 **Рекомендация:** Используйте в разное время суток или через день.',
  canCombine:
    '🔶 **Прямых данных о конфликте нет.** Это не гарантия совместимости: вводите по одному и следите за реакцией кожи.',
  whenToApplyTitle: (name) => `**${name} — когда наносить**\n`,
  noSpecificTiming: 'Нет специфических рекомендаций по времени.',
  doNotPairWith: '⚠️ **Не сочетайте с:**',
  emptyBag:
    'В вашей косметичке пока нет продуктов. Добавьте продукты через анализ фото или ручной ввод — и я смогу проанализировать вашу рутину!',
  routineTitle: (n) => `**Анализ вашей рутины** (${n} продуктов)\n`,
  ingredientsCount: (n) => `${n} ингредиентов`,
  noName: 'Без названия',
  detectedConflicts: '**Обнаруженные конфликты:**',
  noConflictsBetweenProducts: '✅ Конфликтов между продуктами не обнаружено.',
  summary: (good, warn, bad) =>
    `**Сводка:** ${good} хороших, ${warn} спорных, ${bad} проблемных ингредиентов`,
  pregnancyNotRecommended: (names) => `⚠️ **При беременности не рекомендуется:** ${names}`,
  notRecommendedDuringPregnancy: (name) => `⚠️ **${name} не рекомендуется при беременности.**`,
  safeAlternatives: (names) => `Безопасные альтернативы: ${names}`,
  highComedogenic: (n) => `⚠️ Высокая комедогенность (${n}/5) — может забивать поры.`,
  howToTitle: (name) => `**${name} — как правильно применять**\n`,
  howItWorksTitle: (name) => `**${name} — как работает**\n`,
  routineBuildTitle: (goal) => `**Рутина: ${goal}**\n`,
  routineForSensitiveAcne: 'Уход для чувствительной кожи, склонной к акне',
  routineNeedProfile:
    'Чтобы подобрать уход именно вам, мне нужно знать о вас больше. 🌿\n\nЗаполните, пожалуйста, **профиль** (вкладка «Профиль» или онбординг):\n- тип кожи (жирная/сухая/комбинированная/нормальная/чувствительная);\n- основные цели (увлажнение, акне, сияние, анти-эйдж);\n- чувствительность и беременность, если актуально.\n\nПосле этого вернитесь и задайте тот же вопрос — я подберу уход на основе вашего профиля: что подойдет, почему и с чем сочетать.',
  personalRoutineIntro: (bits) => `Смотрю на ваш профиль: ${bits}. Вот что подойдет именно вам 👇`,
  personalRecsTitle: '**Персональные рекомендации по вашему профилю:**',
  noIngredientFound:
    'Не удалось найти ингредиент по вашему запросу. Попробуйте:\n- Ввести название на английском (напр. *«Retinol»*)\n- Использовать другое написание\n- Написать *«помощь»* для списка команд',
  emptyPrompt:
    'Напишите ваш вопрос — например, *«что такое ретинол?»* или *«анализ моей рутины»*. Напишите *«помощь»* для полного списка команд.',
  yourNotes: '**Ваши заметки:**',
  yesAnswer: '✅ **Да**',
  noAnswer: '❌ **Нет**',
  dependsAnswer: '🔶 **Зависит от контекста**',
  morePrompt:
    '\n\n*Хотите узнать больше? Ответьте «да» — расскажу подробнее, или сразу задайте следующий вопрос.*',
  closingLine:
    'Хорошо! Спрашивайте про следующий ингредиент — разберу состав, безопасность и концентрации.',
  safetyVerdictYes: (name) => `✅ **Да, ${name} безопасен.**`,
  safetyVerdictNo: (name) => `❌ **Нет, ${name} не безопасен.**`,
  safetyVerdictDepends: (name) => `🔶 **Неоднозначно — ${name} зависит от контекста.**`,
  pregnancyUnsafeWarning: (name) =>
    `⚠️ **${name} не рекомендуется при беременности** — данные указывают на потенциальный риск.`,
  pregnancySafeNote: (name) => `✅ ${name} считается безопасным при беременности.`,
  highComedogenicWarning: (name, n) =>
    `⚠️ ${name} имеет высокую комедогенность (${n}/5) — может забивать поры.`,
  safeAlternativesList: (names) => `💡 **Безопасные альтернативы:** ${names}`,
  safetyBriefSummary: (name, safe) =>
    safe ? `${name} — безопасный ингредиент.` : `${name} — требует осторожности.`,
  foundIn: (products) => `🧴 **Где встречается:** ${products}`,
  expertAction: (action) => `🎯 **Что делать:** ${action}`,
  // rebuild: honest-fallback contract
  correctedInterpretation: (to) => `Похоже, вы имели в виду **${to}** — отвечаю про него.\n`,
  didYouMeanAsk: (from, to) =>
    `Я не нашла «${from}». Возможно, вы имели в виду **${to}**? Напишите название ещё раз — и я разберу его подробно.`,
  whichOneDidYouMean: (list) => `Уточните, пожалуйста, что вы имели в виду: ${list}?`,
  notFoundTerms: (terms) =>
    `Я не нашла в своей базе: **${terms}**. Если это ингредиент — попробуйте английское написание (INCI).`,
  clarifyPrompt:
    'Хм, я не уверена, что правильно поняла вопрос. Не хочу отвечать «мимо» — лучше уточню.',
  clarifyExamples:
    'Попробуйте спросить, например:\n• «что такое ретинол?»\n• «можно ли сочетать AHA и витамин C?»\n• «у меня сухая кожа — что посоветуешь купить»\n• «в чем разница между spf 15 и 30»',
  capabilitySummary:
    'Я разбираю ингредиенты и составы: безопасность (беременность, чувствительность), концентрации, сочетания и подбор ухода по типу кожи и возрасту.',
};

const EN_LABELS: LabelSet = {
  functions: 'Functions',
  workingConcentration: 'Working concentration',
  noConcData:
    '🔬 **No public working thresholds.** Judge by INCI position: closer to the top means a larger share.',
  from: 'from',
  to: 'up to',
  typically: (v) => `(typically ${v})`,
  whenToApply: 'When to apply',
  safety: 'Safety',
  pregnancySafe: 'Pregnancy-safe',
  pregnancyUnsafe: '**Not** pregnancy-safe',
  comedogenicScore: (n) => `Comedogenicity: ${n}/5`,
  nonComedogenic: 'Non-comedogenic',
  bestFor: 'Best for',
  avoidIf: 'Avoid if',
  conflicts: 'Conflicts',
  synergies: 'Synergies',
  alternatives: 'Alternatives',
  category: 'Category',
  rating: 'Rating',
  concentration: 'Concentration',
  pregnancy: 'Pregnancy',
  comedogenicity: 'Comedogenicity',
  yes: 'Safe',
  no: 'No',
  unknown: '?',
  conflictLabel: 'Conflict',
  noDirectConflicts: '✅ No direct conflicts found.',
  commonFunctions: 'Shared functions',
  needTwoToCompare: 'Name two ingredients to compare. For example: *“retinol and niacinamide”*.',
  compatibilityOf: (name) => `**${name} — compatibility**\n`,
  avoidCombiningWith: '⚠️ **Avoid combining with:**',
  noKnownConflicts: '✅ No known conflicts — pairs well with most ingredients.',
  bestPairings: '✨ **Best pairings:**',
  compatibilityAB: (a, b) => `**Compatibility: ${a} + ${b}**\n`,
  greatCombo: '✅ **Great combination!**',
  notRecommendedCombo: '⚠️ **Not recommended to combine:**',
  doNotUseTogether: '**Do not use together!** This can cause irritation or inactivate the actives.',
  recommendationAltTiming:
    '💡 **Recommendation:** Use at different times of day or on alternating days.',
  canCombine:
    '🔶 **No documented direct conflict.** That is not a guarantee of compatibility — introduce one at a time and watch your skin’s reaction.',
  whenToApplyTitle: (name) => `**${name} — when to apply**\n`,
  noSpecificTiming: 'No specific timing recommendations.',
  doNotPairWith: '⚠️ **Do not pair with:**',
  emptyBag:
    'Your cosmetic bag is empty for now. Add products via photo analysis or manual entry — and I will analyze your routine!',
  routineTitle: (n) => `**Your routine analysis** (${n} products)\n`,
  ingredientsCount: (n) => `${n} ingredients`,
  noName: 'Untitled',
  detectedConflicts: '**Detected conflicts:**',
  noConflictsBetweenProducts: '✅ No conflicts found between products.',
  summary: (good, warn, bad) =>
    `**Summary:** ${good} good, ${warn} questionable, ${bad} problematic ingredients`,
  pregnancyNotRecommended: (names) => `⚠️ **Not recommended during pregnancy:** ${names}`,
  notRecommendedDuringPregnancy: (name) => `⚠️ **${name} is not recommended during pregnancy.**`,
  safeAlternatives: (names) => `Safe alternatives: ${names}`,
  highComedogenic: (n) => `⚠️ High comedogenicity (${n}/5) — may clog pores.`,
  howToTitle: (name) => `**${name} — how to use it properly**\n`,
  howItWorksTitle: (name) => `**${name} — how it works**\n`,
  routineBuildTitle: (goal) => `**Routine: ${goal}**\n`,
  routineForSensitiveAcne: 'Routine for sensitive, acne-prone skin',
  routineNeedProfile:
    'To pick a routine that fits YOU, I need to know more about you. 🌿\n\nPlease fill in your **profile** (the “Profile” tab or onboarding):\n- skin type (oily/dry/combination/normal/sensitive);\n- main goals (hydration, acne, brightening, anti-aging);\n- sensitivity and pregnancy, if relevant.\n\nThen come back and ask the same question — I will tailor the routine to your profile: what suits you, why, and how to combine it.',
  personalRoutineIntro: (bits) =>
    `Looking at your profile: ${bits}. Here is what suits you best 👇`,
  personalRecsTitle: '**Personal recommendations based on your profile:**',
  noIngredientFound:
    'Could not find an ingredient matching your query. Try:\n- A different spelling\n- The INCI (English) name\n- Type *“help”* for the list of commands',
  emptyPrompt:
    'Type your question — for example, *“what is retinol?”* or *“analyze my routine”*. Type *“help”* for the full list of commands.',
  yourNotes: '**Your notes:**',
  yesAnswer: '✅ **Yes**',
  noAnswer: '❌ **No**',
  dependsAnswer: '🔶 **It depends**',
  morePrompt:
    '\n\n*Want to know more? Reply “yes” for a detailed breakdown, or ask your next question right away.*',
  closingLine:
    'Alright! Ask about the next ingredient — I will break down its composition, safety and concentrations.',
  safetyVerdictYes: (name) => `✅ **Yes, ${name} is safe.**`,
  safetyVerdictNo: (name) => `❌ **No, ${name} is not safe.**`,
  safetyVerdictDepends: (name) => `🔶 **It depends — ${name} requires context.**`,
  pregnancyUnsafeWarning: (name) =>
    `⚠️ **${name} is not recommended during pregnancy** — data indicates potential risk.`,
  pregnancySafeNote: (name) => `✅ ${name} is considered safe during pregnancy.`,
  highComedogenicWarning: (name, n) =>
    `⚠️ ${name} has high comedogenicity (${n}/5) — may clog pores.`,
  safeAlternativesList: (names) => `💡 **Safe alternatives:** ${names}`,
  safetyBriefSummary: (name, safe) =>
    safe ? `${name} is a safe ingredient.` : `${name} requires caution.`,
  foundIn: (products) => `🧴 **Where it's found:** ${products}`,
  expertAction: (action) => `🎯 **What to do:** ${action}`,
  // rebuild: honest-fallback contract
  correctedInterpretation: (to) => `It looks like you meant **${to}** — answering about it.\n`,
  didYouMeanAsk: (from, to) =>
    `I couldn't find “${from}”. Did you mean **${to}**? Type the name again and I'll break it down in detail.`,
  whichOneDidYouMean: (list) => `Could you clarify which one you meant: ${list}?`,
  notFoundTerms: (terms) =>
    `I couldn't find these in my base: **${terms}**. If it's an ingredient — try the English (INCI) spelling.`,
  clarifyPrompt:
    'Hmm, I’m not sure I understood the question correctly. I’d rather clarify than answer off-topic.',
  clarifyExamples:
    'Try asking, for example:\n• “what is retinol?”\n• “can I combine AHA and vitamin C?”\n• “I have dry skin — what should I buy?”\n• “what’s the difference between spf 15 and 30”',
  capabilitySummary:
    'I break down ingredients and formulas: safety (pregnancy, sensitivity), concentrations, combinations, and routine building by skin type and age.',
};

export function labels(lang: Lang): LabelSet {
  return lang === 'en' ? EN_LABELS : RU_LABELS;
}

// ─── Category / function / concern maps ────────────────────────────────────────

const CATEGORY_RU: Record<string, string> = {
  active: 'активный компонент',
  humectant: 'увлажнитель',
  emollient: 'эмолент',
  occlusive: 'окклюзив',
  surfactant: 'ПАВ',
  emulsifier: 'эмульгатор',
  preservative: 'консервант',
  fragrance: 'отдушка',
  solvent: 'растворитель',
  uv_filter: 'УФ-фильтр',
  thickener: 'загуститель',
  antioxidant: 'антиоксидант',
  pH_adjuster: 'регулятор pH',
  colorant: 'краситель',
  chelating: 'хелатирующий агент',
  antimicrobial: 'антимикробный агент',
  botanical: 'растительный экстракт',
  silicone: 'силикон',
  peptide: 'пептид',
  protein: 'протеин',
  amino_acid: 'аминокислота',
  soothing: 'успокаивающий компонент',
  moisturizer: 'увлажняющий компонент',
  additive: 'добавка',
  other: 'ингредиент',
  unknown: 'ингредиент',
};

const CATEGORY_EN: Record<string, string> = {
  active: 'active',
  humectant: 'humectant',
  emollient: 'emollient',
  occlusive: 'occlusive',
  surfactant: 'surfactant',
  emulsifier: 'emulsifier',
  preservative: 'preservative',
  fragrance: 'fragrance',
  solvent: 'solvent',
  uv_filter: 'UV filter',
  thickener: 'thickener',
  antioxidant: 'antioxidant',
  pH_adjuster: 'pH adjuster',
  colorant: 'colorant',
  chelating: 'chelating agent',
  antimicrobial: 'antimicrobial',
  botanical: 'botanical extract',
  silicone: 'silicone',
  peptide: 'peptide',
  protein: 'protein',
  amino_acid: 'amino acid',
  soothing: 'soothing agent',
  moisturizer: 'moisturizer',
  additive: 'additive',
  other: 'ingredient',
  unknown: 'ingredient',
};

const FUNCTION_RU: Record<string, string> = {
  hydration: 'увлажнение',
  moisturizing: 'увлажнение',
  barrier_repair: 'восстановление барьера',
  anti_aging: 'антивозрастное',
  exfoliation: 'отшелушивание',
  brightening: 'осветление',
  sebum_control: 'контроль себума',
  cell_renewal: 'обновление клеток',
  antioxidant: 'антиоксидант',
  soothing: 'успокоение',
  anti_inflammatory: 'противовоспалительное',
  cleansing: 'очищение',
  conditioning: 'кондиционирование',
  film_forming: 'плёнкообразование',
  UV_protection: 'УФ-защита',
  preservative: 'консервация',
  emulsifying: 'эмульгирование',
  fragrance: 'ароматизация',
  thickening: 'загущение',
  pH_adjusting: 'регулирование pH',
  chelating: 'хелатирование',
  antimicrobial: 'антимикробное',
  antistatic: 'антистатик',
  skin_conditioning: 'кондиционирование кожи',
  emollient: 'смягчение',
  keratolytic: 'кератолитик',
  buffering: 'буферизация pH',
  opacifying: 'матирование',
  viscosity_controlling: 'контроль вязкости',
  masking: 'маскировка запаха',
  perfuming: 'ароматизация',
  hair_conditioning: 'кондиционирование волос',
  anti_acne: 'против акне',
  astringent: 'вяжущее',
  absorbent: 'абсорбент',
  denaturant: 'денатурант',
  skin_protecting: 'защита кожи',
  humectant: 'увлажнение',
  tonic: 'тонизирование',
  plasticizer: 'пластификатор',
  depilatory: 'депиляция',
  antidandruff: 'против перхоти',
  uv_protection: 'УФ-защита',
  ph_adjuster: 'регулирование pH',
  solvent: 'растворитель',
  binding: 'связывание',
  thickener: 'загуститель',
  abrasive: 'абразив',
  antiperspirant: 'антиперспирант',
  bulking: 'наполнитель',
  colorant: 'краситель',
  deodorant: 'дезодорант',
  detangling: 'распутывание волос',
  epilating: 'эпиляция',
  firming: 'повышение упругости',
  foaming: 'пенообразование',
  gelling: 'гелеобразование',
  hair_dyeing: 'окрашивание волос',
  hair_fixing: 'фиксация волос',
  oral_care: 'уход за полостью рта',
  oxidising: 'окислитель',
  pearlescent: 'перламутровый эффект',
  pore_care: 'уход за порами',
  reducing: 'восстановитель',
  tanning: 'для загара',
  penetration_enhancer: 'проводник активов',
  scalp_soothing: 'успокоение кожи головы',
  dandruff_control: 'против перхоти',
  growth_stimulation: 'стимуляция роста',
  heat_protection: 'термозащита',
  frizz_control: 'контроль пушистости',
  bond_repair: 'восстановление связей',
};

const FUNCTION_EN: Record<string, string> = {
  hydration: 'hydration',
  moisturizing: 'moisturizing',
  barrier_repair: 'barrier repair',
  anti_aging: 'anti-aging',
  exfoliation: 'exfoliation',
  brightening: 'brightening',
  sebum_control: 'sebum control',
  cell_renewal: 'cell renewal',
  antioxidant: 'antioxidant',
  soothing: 'soothing',
  anti_inflammatory: 'anti-inflammatory',
  cleansing: 'cleansing',
  conditioning: 'conditioning',
  film_forming: 'film forming',
  UV_protection: 'UV protection',
  preservative: 'preservative',
  emulsifying: 'emulsifying',
  fragrance: 'fragrance',
  thickening: 'thickening',
  pH_adjusting: 'pH adjusting',
  chelating: 'chelating',
  antimicrobial: 'antimicrobial',
  antistatic: 'antistatic',
  skin_conditioning: 'skin conditioning',
  emollient: 'emollient',
  keratolytic: 'keratolytic',
  buffering: 'buffering',
  opacifying: 'opacifying',
  viscosity_controlling: 'viscosity controlling',
  masking: 'masking',
  perfuming: 'perfuming',
  hair_conditioning: 'hair conditioning',
  anti_acne: 'anti-acne',
  astringent: 'astringent',
  absorbent: 'absorbent',
  denaturant: 'denaturant',
  skin_protecting: 'skin protecting',
  humectant: 'humectant',
  tonic: 'tonic',
  plasticizer: 'plasticizer',
  depilatory: 'depilatory',
  antidandruff: 'anti-dandruff',
  uv_protection: 'UV protection',
  ph_adjuster: 'pH adjusting',
  solvent: 'solvent',
  binding: 'binding',
  thickener: 'thickener',
  abrasive: 'abrasive',
  antiperspirant: 'antiperspirant',
  bulking: 'bulking',
  colorant: 'colorant',
  deodorant: 'deodorant',
  detangling: 'detangling',
  epilating: 'epilating',
  firming: 'firming',
  foaming: 'foaming',
  gelling: 'gelling',
  hair_dyeing: 'hair dyeing',
  hair_fixing: 'hair fixing',
  oral_care: 'oral care',
  oxidising: 'oxidising',
  pearlescent: 'pearlescent',
  pore_care: 'pore care',
  reducing: 'reducing',
  tanning: 'tanning',
  penetration_enhancer: 'penetration enhancer',
  scalp_soothing: 'scalp soothing',
  dandruff_control: 'anti-dandruff',
  growth_stimulation: 'growth stimulation',
  heat_protection: 'heat protection',
  frizz_control: 'frizz control',
  bond_repair: 'bond repair',
};

const CONCERN_RU: Record<string, string> = {
  oily: 'жирная кожа',
  dry: 'сухая кожа',
  sensitive: 'чувствительная кожа',
  combination: 'комбинированная',
  normal: 'нормальная кожа',
  acne: 'акне',
  hyperpigmentation: 'гиперпигментация',
  aging: 'возрастные изменения',
  wrinkles: 'морщины',
  pores: 'расширенные поры',
  'dark spots': 'тёмные пятна',
  dehydrated: 'обезвоженная',
  'dull skin': 'тусклая кожа',
  dull: 'тусклая кожа',
  redness: 'покраснения',
  irritation: 'раздражение',
  'damaged barrier': 'повреждённый барьер',
  eczema: 'экзема',
  rosacea: 'розацеа',
  pregnancy: 'беременность',
  blackheads: 'чёрные точки',
  texture: 'неровная текстура',
  photodamage: 'фотостарение',
  scars: 'рубцы',
  'eye area': 'зона вокруг глаз',
  puffiness: 'отёчность',
  'dark circles': 'тёмные круги',
  'very dry': 'очень сухая',
  'rough skin': 'грубая кожа',
  keratosis: 'кератоз',
  melasma: 'мелазма',
  'acne-prone': 'склонная к акне',
  'all skin types': 'все типы кожи',
  winter: 'зимний уход',
  slugging: 'слаггинг',
  couperose: 'купероз',
  'very sensitive': 'очень чувствительная',
  hydration: 'увлажнение',
  breastfeeding: 'грудное вскармливание',
  // Дескрипторы из `cf` каталога и словаря CONCERN_TO_CF (goalEngine): они
  // попадают в «Под ваши задачи» на карточках подбора. Замер по живому каталогу:
  // 61 достижимый токен, 23 без подписи — без них в русский интерфейс утекал
  // внутренний английский id («Под ваши задачи: lines»).
  'acne scars': 'следы от акне',
  blemish: 'несовершенства',
  breakout: 'высыпания',
  damaged: 'повреждённая кожа',
  'expression lines': 'мимические морщины',
  'fine lines': 'мелкие морщинки',
  firming: 'подтянутость',
  glycation: 'гликация',
  irritated: 'раздражённая кожа',
  'large pores': 'заметные поры',
  lifting: 'лифтинг-эффект',
  mature: 'зрелая кожа',
  'post-acne': 'постакне',
  'post-procedure': 'после процедур',
  radiance: 'сияние',
  'retinol-intolerant': 'непереносимость ретинола',
  sagging: 'потеря упругости',
  sebum: 'избыток себума',
  shine: 'жирный блеск',
  sunburn: 'солнечный ожог',
  tired: 'усталая кожа',
  'uneven tone': 'неровный тон',
  'very dry body skin': 'очень сухая кожа тела',
};

const CONCERN_EN: Record<string, string> = {
  oily: 'oily skin',
  dry: 'dry skin',
  sensitive: 'sensitive skin',
  combination: 'combination skin',
  normal: 'normal skin',
  acne: 'acne',
  hyperpigmentation: 'hyperpigmentation',
  aging: 'aging',
  wrinkles: 'wrinkles',
  pores: 'enlarged pores',
  'dark spots': 'dark spots',
  dehydrated: 'dehydrated skin',
  'dull skin': 'dull skin',
  dull: 'dull skin',
  redness: 'redness',
  irritation: 'irritation',
  'damaged barrier': 'damaged barrier',
  eczema: 'eczema',
  rosacea: 'rosacea',
  pregnancy: 'pregnancy',
  blackheads: 'blackheads',
  texture: 'uneven texture',
  photodamage: 'photodamage',
  scars: 'scars',
  'eye area': 'eye area',
  puffiness: 'puffiness',
  'dark circles': 'dark circles',
  'very dry': 'very dry skin',
  'rough skin': 'rough skin',
  keratosis: 'keratosis',
  melasma: 'melasma',
  'acne-prone': 'acne-prone skin',
  'all skin types': 'all skin types',
  winter: 'winter care',
  slugging: 'slugging',
  couperose: 'couperose',
  'very sensitive': 'very sensitive skin',
  hydration: 'hydration',
  breastfeeding: 'breastfeeding',
  // Те же дескрипторы, что в CONCERN_RU: словари обязаны быть симметричны,
  // иначе в английском режиме подпись пропадёт и строка скроется.
  'acne scars': 'acne scars',
  blemish: 'blemishes',
  breakout: 'breakouts',
  damaged: 'damaged skin',
  'expression lines': 'expression lines',
  'fine lines': 'fine lines',
  firming: 'firming',
  glycation: 'glycation',
  irritated: 'irritated skin',
  'large pores': 'visible pores',
  lifting: 'lifting',
  mature: 'mature skin',
  'post-acne': 'post-acne marks',
  'post-procedure': 'post-procedure care',
  radiance: 'radiance',
  'retinol-intolerant': 'retinol intolerance',
  sagging: 'sagging',
  sebum: 'excess sebum',
  shine: 'shine',
  sunburn: 'sunburn',
  tired: 'tired-looking skin',
  'uneven tone': 'uneven tone',
  'very dry body skin': 'very dry body skin',
};

function humanize(key: string): string {
  return key.replace(/_/g, ' ');
}

export function categoryLabel(lang: Lang, key: string): string {
  const map = lang === 'en' ? CATEGORY_EN : CATEGORY_RU;
  return map[key] ?? humanize(key);
}

export function functionLabel(lang: Lang, key: string): string {
  const map = lang === 'en' ? FUNCTION_EN : FUNCTION_RU;
  return map[key] ?? humanize(key);
}

export function concernLabel(lang: Lang, key: string): string {
  const map = lang === 'en' ? CONCERN_EN : CONCERN_RU;
  return map[key] ?? humanize(key);
}

/**
 * То же, что concernLabel, но БЕЗ гуманизации неизвестного ключа: возвращает
 * null, если подписи нет. Нужно там, где показать сырой id хуже, чем не
 * показать ничего — например в «Под ваши задачи» на карточках подбора, где
 * внутренний токен каталога («no-fragrance», «lines») не должен доезжать до
 * пользователя.
 */
export function concernLabelStrict(lang: Lang, key: string): string | null {
  const map = lang === 'en' ? CONCERN_EN : CONCERN_RU;
  return map[key] ?? null;
}

/**
 * Label for a knowledge-overlay `bestFor`/`avoidIf` token. Those tokens are
 * concern-like ("acne", "sensitive") but a few are function keys ("barrier_repair"),
 * so resolve against the concern map first, then the function map, before
 * falling back to a humanized key. Prevents raw snake_case DB keys leaking to UI.
 */
export function concernOrFunctionLabel(lang: Lang, key: string): string {
  const cMap = lang === 'en' ? CONCERN_EN : CONCERN_RU;
  if (cMap[key]) return cMap[key];
  const fMap = lang === 'en' ? FUNCTION_EN : FUNCTION_RU;
  if (fMap[key]) return fMap[key];
  return humanize(key);
}

export const RATING_EMOJI: Record<string, string> = {
  good: '✅',
  warning: '⚠️',
  bad: '🔴',
  neutral: '⚪',
  unknown: '❓',
};

// ─── Product-type labels ───────────────────────────────────────────────────────

const PRODUCT_TYPE_RU: Record<string, string> = {
  cream: 'крем',
  serum: 'сыворотка',
  toner: 'тонер',
  gel: 'гель',
  lotion: 'лосьон',
  mask: 'маска',
  scrub: 'скраб',
  peel: 'пилинг',
  cleanser: 'очищающее средство',
  shampoo: 'шампунь',
  conditioner: 'кондиционер',
  balm: 'бальзам',
  oil: 'масло',
  spray: 'спрей',
  essence: 'эссенция',
  moisturizer: 'увлажняющий крем',
  sunscreen: 'солнцезащита',
  spf: 'SPF',
  soap: 'мыло',
};

const PRODUCT_TYPE_EN: Record<string, string> = {
  cream: 'cream',
  serum: 'serum',
  toner: 'toner',
  gel: 'gel',
  lotion: 'lotion',
  mask: 'mask',
  scrub: 'scrub',
  peel: 'peel',
  cleanser: 'cleanser',
  shampoo: 'shampoo',
  conditioner: 'conditioner',
  balm: 'balm',
  oil: 'oil',
  spray: 'spray',
  essence: 'essence',
  moisturizer: 'moisturizer',
  sunscreen: 'sunscreen',
  spf: 'SPF',
  soap: 'soap',
};

export function productTypeLabel(lang: Lang, key: string): string {
  const map = lang === 'en' ? PRODUCT_TYPE_EN : PRODUCT_TYPE_RU;
  return map[key] ?? key;
}

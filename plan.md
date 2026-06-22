# Грандиозный план буста вкладки «Эксперт» (Spirit AI)

INCI Analyzer · `wladlenik-lab/inci-analyzer` · аудит + дорожная карта

---

## 0. TL;DR

Чат «Эксперт» — это **полностью локальный rule-based движок** (без LLM): 4 стадии
`classifyIntent → extractEntities → knowledgeOverlay → buildResponse`.
Он не «глупый» по архитектуре, но «слабенький» по трём конкретным причинам:

1. **Дырявое извлечение сущностей** — теряет короткие токены, из-за чего «витамин с»
   и «vitamin c» физически не распознаются (доказано экспериментом, см. §2.1).
2. **Ответы только на русском** — `profile.language` в движок вообще не передаётся;
   все формулировки, причины конфликтов и синергий захардкожены по-русски,
   поэтому на английском «нормально рассказать о синергиях и конфликтах» он не может.
3. **Крошечная и несбалансированная база знаний** — всего **73 ингредиента**,
   из них **только 28 пар конфликтов** на всю базу (синергий 111). Отсюда «мало ответов»
   и «путается».

План ниже даёт колоссальный прирост в три горизонта: **(A) Хирургия** (быстрые
фиксы багов, 1–2 дня), **(B) Усиление движка** (язык, контекст, матчинг, ~1 неделя),
**(C) Масштаб знаний + опциональный гибридный LLM** (кратный рост охвата).

---

## 1. Как сейчас устроена вкладка «Эксперт»

Точка входа UI: `src/screens/ProgressScreen.tsx` → `askSpiritAssistant()`
(`src/services/apiClient.ts:278`) → `askSpirit()` (`src/services/spirit/spiritService.ts:28`).

Пайплайн (`spiritService.ts`):

```
question
  → classifyIntent(q)        // intentClassifier.ts — 11 интентов, regex + приоритеты
  → extractEntities(q)       // entityExtractor.ts — n-gram + RU→EN словарь + COSING fuzzy
  → buildResponse(...)       // responseBuilder.ts — markdown-ответ под каждый интент
```

Данные:
- `src/data/cosing-compiled.json` — 36 492 ингредиента COSING (rating/флаги безопасности).
- `src/data/ingredient-knowledge.json` — **73** курируемых записи (descriptionRu/En,
  концентрации, конфликты, синергии, тайминг, bestFor/avoidIf, fun facts).
- Слияние: `knowledgeOverlay.ts` (`getEnrichedIngredient`) — overlay поверх COSING.

Сильные стороны, которые нужно сохранить: офлайн, мгновенность, приватность,
структурированные markdown-карточки, учёт профиля (беременность, чувствительность),
анализ косметички (`buildRoutineAnalysis`).

---

## 2. Диагностика: почему «слабенький» (с привязкой к жалобам)

### 2.1 КРИТИЧНО — «витамин с он не воспринимает» (и `vitamin c`)

Причина — фильтр токенов в `entityExtractor.ts:256-260`:

```ts
const words = question.toLowerCase().replace(/[?!,.]/g,'').split(/\s+/)
  .filter(w => w.length > 2 && !STOPWORDS.has(w));
```

Однобуквенные токены `с` / `c` отбрасываются (`length > 2`), а `с` ещё и стоп-слово.
В словаре `RU_TO_EN_INGREDIENT` ключ есть только как **двухсловная** фраза
`'витамин с': 'vitamin c'`, но к моменту построения n-грамм слово `с` уже выкинуто,
поэтому фраза никогда не собирается. Эмпирическая проверка (повтор логики движка):

```
"что такое витамин с"  -> ["витамин"]
"what is vitamin c"    -> ["vitamin"]
"vitamin c"            -> ["vitamin"]      // overlay-ключ "vitamin c" не достигается
```

Итог: запрос про витамин C всегда сваливается в `buildSmartFallback`. То же самое
сломает «витамин е», «витамин а», «витамин b3», «ниацинамид 5%» и любые
аббревиатуры/одиночные буквы.

### 2.2 КРИТИЧНО — английский язык не поддержан в ответах

- `askSpirit()` принимает `profile`, но **не использует `profile.language`** —
  параметр языка не доходит до `buildResponse`.
- `responseBuilder.ts` хардкодит русский во всех заголовках/подписях
  (`**Функции:**`, `**Конфликты:**`, `**Рабочая концентрация:**`, таблицы сравнения и т.д.).
- `buildDescription` (`knowledgeOverlay.ts:188`) всегда предпочитает `descriptionRu`,
  игнорируя `descriptionEn`.
- **Причины конфликтов и синергий в JSON — только русские.** Проверка:
  на 73 записи — 28 conflicts / 111 synergies, и `reasonEn` нет ни у одной.
  Значит даже при идеальном распознавании англоязычный юзер получит русский текст —
  ровно жалоба «на англ не может рассказать о синергиях и конфликтах».

### 2.3 КРИТИЧНО — мало данных, особенно по конфликтам

- 73 ингредиента — это меньше, чем активный лексикон бьюти-пользователя.
- **28 пар конфликтов на всю базу** — крайне разреженно; половина запросов
  «можно ли сочетать X и Y» упрётся в отсутствие данных у одного из участников.
- Матчинг конфликтов/синергий — по подстроке имени (`responseBuilder.ts:282-298,356-373`):
  `conflict.with` = свободный текст («Vitamin C (L-Ascorbic Acid)», «AHA/BHA acids»),
  а имя из COSING = «Ascorbic Acid». Совпадение срабатывает нестабильно и однонаправленно.

### 2.4 Слабая классификация интентов → «путается»

`intentClassifier.ts`:
- Слишком жадные паттерны. `/или\b/i` ⇒ **любой** вопрос со словом «или» уезжает в
  `INGREDIENT_COMPARE`. `/совместим/i` живёт сразу в `INGREDIENT_COMBINE` (82) и
  `ROUTINE_ANALYSIS` (70) — конкуренция и непредсказуемость.
- Скоринг = `priority * matchCount`: лишние совпадения по широким regex перекрывают
  более релевантный, но «узкий» интент.
- `isCompound` (`:302`) триггерится слишком легко и склеивает два ответа через `---`,
  что выглядит как «бот сам с собой разговаривает».
- `\b` не работает с кириллицей (JS `\b` — ASCII-only), часть RU-границ слов ломается.

### 2.5 Извлечение сущностей ограничено словарём ~120 терминов

- Русские названия резолвятся только через ручной `RU_TO_EN_INGREDIENT`. Нет в словаре —
  нет ответа (COSING-имена английские, fuzzy по русскому не спасает).
- `levenshteinRatio` (`entityExtractor.ts:389`) — **не** Левенштейн, а доля общих символов;
  даёт ложные срабатывания и пропуски (например «retinol» vs «retinal»).
- Нет нормализации `ё/е`, дефисов, латиницы-в-кириллице раскладки, опечаток.

### 2.6 Контекст диалога игнорируется → нет follow-up

`spiritService.ts:31` — `_history` принимается, но не используется. Поэтому
«а с чем его сочетать?», «а при беременности?», «а концентрация?» после первого
вопроса не работают — каждый запрос обрабатывается с нуля.

### 2.7 Прочее

- `QuickPrompts.tsx` — подсказки только на русском, не зависят от `profile.language`.
- Нет аналитики «не отвечено» — невозможно системно закрывать пробелы.
- Нет дедупликации синонимов («vitamin c» и «l-ascorbic acid» — две записи overlay).

---

## 3. Грандиозный план улучшений

### Фаза A — Хирургия багов (1–2 дня, огромный эффект)

**A1. Починить распознавание «витамин C/E/A», аббревиатур и одиночных токенов.**
- В `extractEntities` добавить пред-нормализацию паттернов **до** фильтра длины:
  `vitamin c|витамин с|вит. с|vit c → "vitamin c"`, аналогично B3→niacinamide,
  B5→panthenol, E→tocopherol, A→retinol, C→ascorbic acid.
- Понизить порог фильтра (`length > 2` → `length >= 2`) и не выкидывать токены,
  входящие в известные мультисловные ключи; собирать n-граммы из «сырых» слов.
- Прогонять `RU_TO_EN_INGREDIENT` по фразам **до** удаления стоп-слов.

**A2. Прокинуть язык в движок.**
- `askSpirit(question, profile, …)` → определять `lang = profile.language` (+ авто-детект
  по символам кириллицы/латиницы как fallback) и передавать в `buildResponse`.

**A3. Английские причины конфликтов/синергий.**
- Расширить тип на `reasonEn` (`knowledgeOverlay.ts:KnowledgeConflict/Synergy`) и
  выбирать `reasonEn` при `lang==='en'` (fallback на `reason`).
- Заполнить `reasonEn` для существующих 73 записей (быстрый проход, см. C1 про генерацию).
- `buildDescription` — учитывать язык: `lang==='en' ? descriptionEn ?? descriptionRu : …`.

**A4. Локализовать каркас ответов.**
- Вынести все подписи `responseBuilder.ts` в словарь `L[lang]` (Функции/Конфликты/
  Синергии/Безопасность/Концентрация/таблицы и т.д.). Это снимает жалобу про английский.

**A5. Убрать ложные срабатывания интентов.**
- `/или\b/` → требовать контекст сравнения (`X или Y`, наличие 2 сущностей).
- Поднять порог `isCompound`, ограничить склейку только осмысленными парами
  (например INFO+COMBINE), иначе отдавать один ответ.

*Выход фазы A:* «vitamin c», «витамин с», английские ответы, конфликты/синергии на EN —
работают. Это закрывает 3 из 4 явных жалоб почти сразу.

### Фаза B — Усиление движка (≈1 неделя)

**B1. Настоящий fuzzy-матчинг сущностей.**
- Заменить псевдо-Левенштейн на нормальную edit-distance (или triple: exact → alias →
  Damerau-Levenshtein с порогом по длине). Нормализация `ё→е`, дефисы, раскладка.
- Добавить «каноникализацию» дублей overlay: `vitamin c` ↔ `l-ascorbic acid` →
  одна каноническая запись с алиасами.

**B2. Контекст диалога (follow-up).**
- Использовать `history`: хранить «последние упомянутые ингредиенты/интент» и
  доразрешать местоимения/эллипсис («а с чем его сочетать?», «а при беременности?»).
- Лёгкий стейт в `ResponseContext` (lastEntities, lastIntent).

**B3. Структурированный матчинг конфликтов/синергий.**
- Перейти от свободного текста `conflict.with` к **ключам-идентификаторам**
  (canonical id ингредиента/класса: `retinoids`, `aha_bha`, `vitamin_c`, `bpo`).
- Двунаправленность: если у A есть конфликт с классом, в который входит B — срабатывает
  всегда, независимо от написания имени COSING.
- Понятие «классов» (retinoids, exfoliating acids, vitamin C derivatives) для групповых
  правил — резко повышает покрытие при том же объёме данных.

**B4. Расширить интенты и сценарии.**
- Новые интенты: `PRODUCT_RECOMMENDATION` («посоветуй сыворотку для пор»),
  `INGREDIENT_ALTERNATIVE` («чем заменить ретинол»), `ROUTINE_BUILD` (пошаговый сбор
  рутины), `PRICE/TIER` (что входит в Free/Pro), `WHY` («почему нельзя BPO+ретинол»).
- Перенести жёсткие тексты `buildGeneralSkincare` в данные (по concern), чтобы их можно
  было расширять без правки кода.

**B5. Локализовать `QuickPrompts` и подсказки** по `profile.language`; динамические
подсказки от профиля (тип кожи, беременность, цели).

**B6. Eval-харнесс «качества чата».**
- Набор из 150–300 реальных вопросов (RU+EN) с ожиданием «должен распознать ингредиент /
  должен дать конфликт / не должен свалиться в fallback».
- Метрика «answer coverage» и «fallback rate» в CI (vitest). Без этого нельзя измерить
  «колоссальный прирост» объективно.
- Логировать (локально/в Supabase) запросы, попавшие в fallback — это backlog для C1.

### Фаза C — Масштаб знаний + (опционально) гибридный LLM

**C1. Кратно расширить базу знаний: 73 → 300–500+ ингредиентов.**
- Приоритет по популярности: топ-актив, кислоты, фильтры SPF, ботаника, ПАВ, силиконы,
  консерванты, пептиды, увлажнители.
- Для **каждой** записи обязательны: `descriptionRu/En`, концентрации, `conflicts`/
  `synergies` (с `reasonRu/En` и каноническими id), bestFor/avoidIf, timing.
- **Радикально нарастить конфликты** (сейчас 28!) — это прямой ответ на жалобу.
  Использовать классовые правила (B3), чтобы не писать N² пар вручную.
- Процесс: дополнить `scripts/enrich-cosing-knowledge.ts` генерацией/валидацией overlay;
  ревью человеком; покрытие тестами. Возможна полуавтоматическая генерация черновиков
  (LLM офлайн на этапе билда), но в продукт уезжает только проверенный JSON.

**C2. Классовая модель совместимости (knowledge graph lite).**
- Таблица «класс × класс» (retinoids × exfoliating acids = medium, retinoids × BPO = high,
  vitamin C × niacinamide = ok/синергия и т.д.). Один источник правды для конфликтов/
  синергий/тайминга — даёт «грамотные» ответы про синергии и конфликты на любом языке.

**C3. (Опционально, премиум) Гибридный режим LLM.**
- Сохранить локальный движок как дефолт (офлайн/приватность/бесплатно), а для Premium —
  «умный» режим: брать структурированные факты из overlay/COSING и подавать их как
  контекст в LLM (RAG), чтобы он формулировал свободные ответы и закрывал «половину
  формулировок», которые regex не ловит. Уже есть тиры (Free/Pro/Premium) и упоминание
  «Premium AI tips» — ложится в монетизацию.
- Безопасность: LLM отвечает **только** на основе переданных фактов (anti-hallucination),
  с дисклеймером и сохранением источников.

---

## 4. Приоритеты и порядок

| # | Действие | Жалоба, которую закрывает | Эффект | Сложность |
|---|---|---|---|---|
| A1 | Фикс «витамин C» / коротких токенов | «витамин с не воспринимает» | 🔥🔥🔥 | низкая |
| A2–A4 | Язык + EN-причины + локализация каркаса | «на англ не может про синергии/конфликты» | 🔥🔥🔥 | низкая/средняя |
| A5 | Чистка жадных интентов | «путается» | 🔥🔥 | низкая |
| B1 | Настоящий fuzzy + нормализация | «половину формулировок не ловит» | 🔥🔥 | средняя |
| B2 | Контекст диалога | «путается», follow-up | 🔥🔥 | средняя |
| B3/C2 | Классовая модель конфликтов | конфликты/синергии | 🔥🔥🔥 | средняя |
| C1 | База 73 → 300–500+ | «мало ответов» | 🔥🔥🔥 | высокая (объём) |
| B6 | Eval-харнесс | измеримость прироста | 🔥 | низкая |
| C3 | Гибридный LLM (Premium) | свободные формулировки | 🔥🔥 | высокая |

Рекомендуемый порядок: **A1→A2→A3→A4→A5** (одна PR, мгновенный wow-эффект и зелёный
существующий тест `рабочая концентрация витамина C`), затем **B6+B1+B3**, параллельно
накатывать **C1**, в конце — опциональный **C3**.

---

## 5. Метрики успеха

- **Fallback rate** на eval-наборе: цель < 10% (сейчас, по сути, всё «не из словаря»
  и любой `витамин C` → fallback).
- **Entity recall**: доля вопросов, где ингредиент распознан (RU и EN отдельно).
- **Conflict/synergy coverage**: доля пар «X+Y», на которые есть содержательный вердикт.
- **EN parity**: 100% ответов доступны на английском (заголовки + причины).
- **Размер базы**: ≥300 записей, ≥150 пар/классовых правил конфликтов.

---


## 6. написание кода с указанием его расположения которым нужно пользоваться (я просто уже начал реализайию и прикрепляю то что уже успел сделать).

1. inci-analyzer>src>services>spirit>labels.ts 

/**
 * Localization for the Spirit AI Expert System.
 *
 * The expert chat answers in the user's language (`profile.language`). When the
 * language is not provided we auto-detect it from the question text (Cyrillic →
 * ru, otherwise en). All user-facing strings produced by the response builder
 * live here so the engine stays language-agnostic.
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

interface LabelSet {
  functions: string;
  workingConcentration: string;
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
  // fallback / misc
  noIngredientFound: string;
  emptyPrompt: string;
  yourNotes: string;
}

const RU_LABELS: LabelSet = {
  functions: 'Функции',
  workingConcentration: 'Рабочая концентрация',
  from: 'от',
  to: 'до',
  typically: v => `(обычно ${v})`,
  whenToApply: 'Когда наносить',
  safety: 'Безопасность',
  pregnancySafe: 'Безопасен при беременности',
  pregnancyUnsafe: '**Не** безопасен при беременности',
  comedogenicScore: n => `Комедогенность: ${n}/5`,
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
  compatibilityOf: name => `**${name} — совместимость**\n`,
  avoidCombiningWith: '⚠️ **Избегайте сочетания с:**',
  noKnownConflicts: '✅ Нет известных конфликтов — можно сочетать с большинством ингредиентов.',
  bestPairings: '✨ **Лучшие сочетания:**',
  compatibilityAB: (a, b) => `**Совместимость: ${a} + ${b}**\n`,
  greatCombo: '✅ **Отличное сочетание!**',
  notRecommendedCombo: '⚠️ **Не рекомендуется сочетать:**',
  doNotUseTogether: '**Не используйте вместе!** Это может привести к раздражению или инактивации активов.',
  recommendationAltTiming: '💡 **Рекомендация:** Используйте в разное время суток или через день.',
  canCombine: '✅ **Можно сочетать.** Прямых конфликтов не обнаружено.',
  whenToApplyTitle: name => `**${name} — когда наносить**\n`,
  noSpecificTiming: 'Нет специфических рекомендаций по времени.',
  doNotPairWith: '⚠️ **Не сочетайте с:**',
  emptyBag: 'В вашей косметичке пока нет продуктов. Добавьте продукты через анализ фото или ручной ввод — и я смогу проанализировать вашу рутину!',
  routineTitle: n => `**Анализ вашей рутины** (${n} продуктов)\n`,
  ingredientsCount: n => `${n} ингредиентов`,
  noName: 'Без названия',
  detectedConflicts: '**Обнаруженные конфликты:**',
  noConflictsBetweenProducts: '✅ Конфликтов между продуктами не обнаружено.',
  summary: (good, warn, bad) => `**Сводка:** ${good} хороших, ${warn} спорных, ${bad} проблемных ингредиентов`,
  pregnancyNotRecommended: names => `⚠️ **При беременности не рекомендуется:** ${names}`,
  notRecommendedDuringPregnancy: name => `⚠️ **${name} не рекомендуется при беременности.**`,
  safeAlternatives: names => `Безопасные альтернативы: ${names}`,
  highComedogenic: n => `⚠️ Высокая комедогенность (${n}/5) — может забивать поры.`,
  noIngredientFound: 'Не удалось найти ингредиент по вашему запросу. Попробуйте:\n- Ввести название на английском (напр. *«Retinol»*)\n- Использовать другое написание\n- Написать *«помощь»* для списка команд',
  emptyPrompt: 'Напишите ваш вопрос — например, *«что такое ретинол?»* или *«анализ моей рутины»*. Напишите *«помощь»* для полного списка команд.',
  yourNotes: '**Ваши заметки:**',
};

const EN_LABELS: LabelSet = {
  functions: 'Functions',
  workingConcentration: 'Working concentration',
  from: 'from',
  to: 'up to',
  typically: v => `(typically ${v})`,
  whenToApply: 'When to apply',
  safety: 'Safety',
  pregnancySafe: 'Pregnancy-safe',
  pregnancyUnsafe: '**Not** pregnancy-safe',
  comedogenicScore: n => `Comedogenicity: ${n}/5`,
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
  compatibilityOf: name => `**${name} — compatibility**\n`,
  avoidCombiningWith: '⚠️ **Avoid combining with:**',
  noKnownConflicts: '✅ No known conflicts — pairs well with most ingredients.',
  bestPairings: '✨ **Best pairings:**',
  compatibilityAB: (a, b) => `**Compatibility: ${a} + ${b}**\n`,
  greatCombo: '✅ **Great combination!**',
  notRecommendedCombo: '⚠️ **Not recommended to combine:**',
  doNotUseTogether: '**Do not use together!** This can cause irritation or inactivate the actives.',
  recommendationAltTiming: '💡 **Recommendation:** Use at different times of day or on alternating days.',
  canCombine: '✅ **Safe to combine.** No direct conflicts found.',
  whenToApplyTitle: name => `**${name} — when to apply**\n`,
  noSpecificTiming: 'No specific timing recommendations.',
  doNotPairWith: '⚠️ **Do not pair with:**',
  emptyBag: 'Your cosmetic bag is empty for now. Add products via photo analysis or manual entry — and I will analyze your routine!',
  routineTitle: n => `**Your routine analysis** (${n} products)\n`,
  ingredientsCount: n => `${n} ingredients`,
  noName: 'Untitled',
  detectedConflicts: '**Detected conflicts:**',
  noConflictsBetweenProducts: '✅ No conflicts found between products.',
  summary: (good, warn, bad) => `**Summary:** ${good} good, ${warn} questionable, ${bad} problematic ingredients`,
  pregnancyNotRecommended: names => `⚠️ **Not recommended during pregnancy:** ${names}`,
  notRecommendedDuringPregnancy: name => `⚠️ **${name} is not recommended during pregnancy.**`,
  safeAlternatives: names => `Safe alternatives: ${names}`,
  highComedogenic: n => `⚠️ High comedogenicity (${n}/5) — may clog pores.`,
  noIngredientFound: 'Could not find an ingredient matching your query. Try:\n- A different spelling\n- The INCI (English) name\n- Type *“help”* for the list of commands',
  emptyPrompt: 'Type your question — for example, *“what is retinol?”* or *“analyze my routine”*. Type *“help”* for the full list of commands.',
  yourNotes: '**Your notes:**',
};

export function labels(lang: Lang): LabelSet {
  return lang === 'en' ? EN_LABELS : RU_LABELS;
}

// ─── Category / function / concern maps ────────────────────────────────────────

const CATEGORY_RU: Record<string, string> = {
  active: 'активный компонент', humectant: 'увлажнитель', emollient: 'эмолент',
  occlusive: 'окклюзив', surfactant: 'ПАВ', emulsifier: 'эмульгатор',
  preservative: 'консервант', fragrance: 'отдушка', solvent: 'растворитель',
  uv_filter: 'УФ-фильтр', thickener: 'загуститель', antioxidant: 'антиоксидант',
  pH_adjuster: 'регулятор pH', colorant: 'краситель', chelating: 'хелатирующий агент',
  antimicrobial: 'антимикробный агент', botanical: 'растительный экстракт',
  silicone: 'силикон', peptide: 'пептид', protein: 'протеин', amino_acid: 'аминокислота',
  soothing: 'успокаивающий компонент', moisturizer: 'увлажняющий компонент',
  additive: 'добавка', other: 'ингредиент', unknown: 'ингредиент',
};

const CATEGORY_EN: Record<string, string> = {
  active: 'active', humectant: 'humectant', emollient: 'emollient',
  occlusive: 'occlusive', surfactant: 'surfactant', emulsifier: 'emulsifier',
  preservative: 'preservative', fragrance: 'fragrance', solvent: 'solvent',
  uv_filter: 'UV filter', thickener: 'thickener', antioxidant: 'antioxidant',
  pH_adjuster: 'pH adjuster', colorant: 'colorant', chelating: 'chelating agent',
  antimicrobial: 'antimicrobial', botanical: 'botanical extract',
  silicone: 'silicone', peptide: 'peptide', protein: 'protein', amino_acid: 'amino acid',
  soothing: 'soothing agent', moisturizer: 'moisturizer',
  additive: 'additive', other: 'ingredient', unknown: 'ingredient',
};

const FUNCTION_RU: Record<string, string> = {
  hydration: 'увлажнение', moisturizing: 'увлажнение', barrier_repair: 'восстановление барьера',
  anti_aging: 'антивозрастное', exfoliation: 'отшелушивание', brightening: 'осветление',
  sebum_control: 'контроль себума', cell_renewal: 'обновление клеток', antioxidant: 'антиоксидант',
  soothing: 'успокоение', anti_inflammatory: 'противовоспалительное', cleansing: 'очищение',
  conditioning: 'кондиционирование', film_forming: 'плёнкообразование', UV_protection: 'УФ-защита',
  preservative: 'консервация', emulsifying: 'эмульгирование', fragrance: 'ароматизация',
  thickening: 'загущение', pH_adjusting: 'регулирование pH', chelating: 'хелатирование',
  antimicrobial: 'антимикробное',
};

const FUNCTION_EN: Record<string, string> = {
  hydration: 'hydration', moisturizing: 'moisturizing', barrier_repair: 'barrier repair',
  anti_aging: 'anti-aging', exfoliation: 'exfoliation', brightening: 'brightening',
  sebum_control: 'sebum control', cell_renewal: 'cell renewal', antioxidant: 'antioxidant',
  soothing: 'soothing', anti_inflammatory: 'anti-inflammatory', cleansing: 'cleansing',
  conditioning: 'conditioning', film_forming: 'film forming', UV_protection: 'UV protection',
  preservative: 'preservative', emulsifying: 'emulsifying', fragrance: 'fragrance',
  thickening: 'thickening', pH_adjusting: 'pH adjusting', chelating: 'chelating',
  antimicrobial: 'antimicrobial',
};

const CONCERN_RU: Record<string, string> = {
  oily: 'жирная кожа', dry: 'сухая кожа', sensitive: 'чувствительная кожа',
  combination: 'комбинированная', normal: 'нормальная кожа', acne: 'акне',
  hyperpigmentation: 'гиперпигментация', aging: 'возрастные изменения', wrinkles: 'морщины',
  pores: 'расширенные поры', 'dark spots': 'тёмные пятна', dehydrated: 'обезвоженная',
  'dull skin': 'тусклая кожа', dull: 'тусклая кожа', redness: 'покраснения', irritation: 'раздражение',
  'damaged barrier': 'повреждённый барьер', eczema: 'экзема', rosacea: 'розацеа',
  pregnancy: 'беременность', blackheads: 'чёрные точки', texture: 'неровная текстура',
  photodamage: 'фотостарение', scars: 'рубцы', 'eye area': 'зона вокруг глаз',
  puffiness: 'отёчность', 'dark circles': 'тёмные круги', 'very dry': 'очень сухая',
  'rough skin': 'грубая кожа', keratosis: 'кератоз', melasma: 'мелазма',
  'acne-prone': 'склонная к акне', 'all skin types': 'все типы кожи', winter: 'зимний уход',
  slugging: 'слаггинг', couperose: 'купероз', 'very sensitive': 'очень чувствительная',
};

const CONCERN_EN: Record<string, string> = {
  oily: 'oily skin', dry: 'dry skin', sensitive: 'sensitive skin',
  combination: 'combination skin', normal: 'normal skin', acne: 'acne',
  hyperpigmentation: 'hyperpigmentation', aging: 'aging', wrinkles: 'wrinkles',
  pores: 'enlarged pores', 'dark spots': 'dark spots', dehydrated: 'dehydrated skin',
  'dull skin': 'dull skin', dull: 'dull skin', redness: 'redness', irritation: 'irritation',
  'damaged barrier': 'damaged barrier', eczema: 'eczema', rosacea: 'rosacea',
  pregnancy: 'pregnancy', blackheads: 'blackheads', texture: 'uneven texture',
  photodamage: 'photodamage', scars: 'scars', 'eye area': 'eye area',
  puffiness: 'puffiness', 'dark circles': 'dark circles', 'very dry': 'very dry skin',
  'rough skin': 'rough skin', keratosis: 'keratosis', melasma: 'melasma',
  'acne-prone': 'acne-prone skin', 'all skin types': 'all skin types', winter: 'winter care',
  slugging: 'slugging', couperose: 'couperose', 'very sensitive': 'very sensitive skin',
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

export const RATING_EMOJI: Record<string, string> = {
  good: '✅', warning: '⚠️', bad: '🔴', neutral: '⚪', unknown: '❓',
};

// ─── Product-type labels ───────────────────────────────────────────────────────

const PRODUCT_TYPE_RU: Record<string, string> = {
  cream: 'крем', serum: 'сыворотка', toner: 'тонер', gel: 'гель', lotion: 'лосьон',
  mask: 'маска', scrub: 'скраб', peel: 'пилинг', cleanser: 'очищающее средство',
  shampoo: 'шампунь', conditioner: 'кондиционер', balm: 'бальзам', oil: 'масло',
  spray: 'спрей', essence: 'эссенция', moisturizer: 'увлажняющий крем',
  sunscreen: 'солнцезащита', spf: 'SPF', soap: 'мыло',
};

const PRODUCT_TYPE_EN: Record<string, string> = {
  cream: 'cream', serum: 'serum', toner: 'toner', gel: 'gel', lotion: 'lotion',
  mask: 'mask', scrub: 'scrub', peel: 'peel', cleanser: 'cleanser',
  shampoo: 'shampoo', conditioner: 'conditioner', balm: 'balm', oil: 'oil',
  spray: 'spray', essence: 'essence', moisturizer: 'moisturizer',
  sunscreen: 'sunscreen', spf: 'SPF', soap: 'soap',
};

export function productTypeLabel(lang: Lang, key: string): string {
  const map = lang === 'en' ? PRODUCT_TYPE_EN : PRODUCT_TYPE_RU;
  return map[key] ?? key;
}



2.  inci-analyzer>src>services>spirit>content.ts

/**
 * Localized long-form content blocks for the Spirit AI Expert System.
 *
 * Topic detection (acne, SPF, aging…) is language-agnostic (regex matches both
 * RU and EN); the returned text is localized via the `lang` argument.
 */

import { Lang } from './labels';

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
      '• *“analyze my routine”*, *“conflicts in my bag?”*',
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
    '• *«анализ моей рутины»*, *«конфликты в моей косметичке?»*',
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
        'Boost hydration — dry indoor air dehydrates skin',
        'Use occlusives (petrolatum, squalane) to protect the barrier',
        'Don’t skip SPF even in winter — UVA penetrates clouds',
        'Add a vitamin C serum to fight dullness',
        'Retinol can be used more actively in winter — less UV risk',
      ];
    } else if (month >= 2 && month <= 4) {
      season = 'spring';
      tips = [
        'Start ramping up SPF — the sun is getting stronger',
        'Introduce antioxidants (vitamin C, resveratrol) against photoaging',
        'Light peels (AHA 5-10%) help renew skin after winter',
        'Switch to lighter textures — heavy creams may be unnecessary',
      ];
    } else if (month >= 5 && month <= 7) {
      season = 'summer';
      tips = [
        'SPF 30-50 is a must, reapply every 2 hours in the sun',
        'Avoid retinol and strong acids — they increase photosensitivity',
        'Light textures: gels, serums, mist sprays',
        'Morning antioxidants boost UV protection (vitamin C + E + ferulic acid)',
        'Hydrate with hyaluronic acid — it won’t feel heavy',
      ];
    } else {
      season = 'autumn';
      tips = [
        'Great time to introduce retinol and AHA peels',
        'Repair the barrier after summer: ceramides, cholesterol, fatty acids',
        'Niacinamide helps even out tone after summer pigmentation',
        'Gradually move to richer textures',
      ];
    }
    const lines = [`**Seasonal tips (${season})**\n`, ...tips.map(t => `• ${t}`)];
    if (notes.length > 0) {
      lines.push('\n**Your notes:**');
      lines.push(...notes.map(n => `• ${n}`));
    }
    return lines.join('\n');
  }

  if (month >= 11 || month <= 1) {
    season = 'зима';
    tips = [
      'Усильте увлажнение — сухой воздух в помещениях обезвоживает кожу',
      'Используйте окклюзивы (вазелин, сквалан) для защиты барьера',
      'Не забывайте SPF даже зимой — UVA проникает через облака',
      'Добавьте сыворотку с витамином C для борьбы с тусклостью',
      'Ретинол зимой можно использовать активнее — меньше UV-риска',
    ];
  } else if (month >= 2 && month <= 4) {
    season = 'весна';
    tips = [
      'Начинайте усиливать SPF-защиту — солнце становится активнее',
      'Введите антиоксиданты (витамин C, ресвератрол) для защиты от фотостарения',
      'Лёгкие пилинги (AHA 5-10%) помогут обновить кожу после зимы',
      'Переходите на более лёгкие текстуры — тяжёлые кремы могут быть лишними',
    ];
  } else if (month >= 5 && month <= 7) {
    season = 'лето';
    tips = [
      'SPF 30-50 обязателен, обновляйте каждые 2 часа на солнце',
      'Избегайте ретинола и сильных кислот — они повышают фоточувствительность',
      'Лёгкие текстуры: гели, сыворотки, мист-спреи',
      'Антиоксиданты утром усиливают защиту от UV (витамин C + E + феруловая кислота)',
      'Увлажняйте гиалуроновой кислотой — она не утяжеляет',
    ];
  } else {
    season = 'осень';
    tips = [
      'Отличное время для введения ретинола и AHA-пилингов',
      'Восстановите барьер после лета: церамиды, холестерин, жирные кислоты',
      'Ниацинамид поможет выровнять тон после летней пигментации',
      'Постепенно переходите на более питательные текстуры',
    ];
  }
  const lines = [`**Сезонные советы (${season})**\n`, ...tips.map(t => `• ${t}`)];
  if (notes.length > 0) {
    lines.push('\n**Ваши заметки:**');
    lines.push(...notes.map(n => `• ${n}`));
  }
  return lines.join('\n');
}

// ─── General skincare topics ─────────────────────────────────────────────────────

type Topic =
  | 'pregnancy' | 'spf' | 'acne' | 'oily' | 'sensitive'
  | 'moisturization' | 'hyperpigmentation' | 'aging' | 'default';

export function detectTopic(q: string, concerns: string[]): Topic {
  if (/беремен|pregnan|лактац|кормл|гв\b|breastfeed/i.test(q)) return 'pregnancy';
  if (/spf|солнц|sun|защит|загар/i.test(q) || concerns.includes('photodamage')) return 'spf';
  if (/акне|acne|прыщ|breakout|высыпан/i.test(q) || concerns.includes('acne')) return 'acne';
  if (/жирн|себум|sebum|oily|блеск|лоснит/i.test(q) || concerns.includes('oily')) return 'oily';
  if (/чувствительн|раздраж|покрасн|sensitive|redness|купероз|розацеа/i.test(q) ||
      concerns.includes('sensitive') || concerns.includes('redness') ||
      concerns.includes('rosacea') || concerns.includes('couperose')) return 'sensitive';
  if (/увлажн|moistur|сух|dry|dehydrat|шелуш|стянут/i.test(q) ||
      concerns.includes('dry') || concerns.includes('dehydrated')) return 'moisturization';
  if (/пигмент|пятн|тон\b|осветл|brighten|pigment|dark spot/i.test(q) ||
      concerns.includes('hyperpigmentation')) return 'hyperpigmentation';
  if (/морщин|wrinkl|старен|aging|омолож|возрастн/i.test(q) ||
      concerns.includes('aging') || concerns.includes('wrinkles')) return 'aging';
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
    '**Избегайте:** кокосовое масло, высокие концентрации масел, тяжёлые окклюзивы на лице',
    '',
    '💡 *Азелаиновая кислота — один из немногих активов, безопасных при беременности.*',
  ],
  oily: [
    '**Уход за жирной кожей**\n',
    '• **Ниацинамид (5%)** — снижает выработку себума и сужает поры',
    '• **Салициловая кислота (BHA 1-2%)** — растворяет себум внутри пор',
    '• **Цинк (Zinc PCA)** — матирует и успокаивает',
    '• **Лёгкое увлажнение** — гель/флюид с гиалуроновой кислотой (не пропускайте!)',
    '• **Матирующий SPF** без жирной плёнки',
    '',
    '**Избегайте:** агрессивного очищения и спирта — они усиливают жирность в ответ.',
    '',
    '💡 *Жирная кожа тоже нуждается в увлажнении — обезвоженность провоцирует ещё больше себума.*',
  ],
  sensitive: [
    '**Уход за чувствительной кожей**\n',
    '• **Минимализм** — короткая рутина из мягких средств',
    '• **Успокаивающие:** центелла, пантенол, аллантоин, бета-глюкан',
    '• **Барьер:** церамиды, сквалан, холестерин',
    '• **Ниацинамид (2-5%)** — укрепляет барьер, снижает реактивность',
    '• **Минеральный SPF** — мягче для реактивной кожи',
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
    '**Правило нанесения:** гумектанты → эмоленты → окклюзивы',
    '',
    '💡 *Для максимального увлажнения наносите гумектанты на влажную кожу — они притягивают воду, а не из воздуха.*',
  ],
  hyperpigmentation: [
    '**Борьба с пигментацией и неровным тоном**\n',
    '• **Витамин C (10-20%)** — антиоксидант, осветляет и выравнивает тон',
    '• **Ниацинамид (5%)** — тормозит перенос меланина',
    '• **Азелаиновая кислота (10-20%)** — безопасна при беременности',
    '• **Альфа-арбутин, транексамовая кислота** — точечно по пятнам',
    '• **AHA-кислоты** — ускоряют обновление и сходят пост-акне',
    '',
    '**Главное правило:** ежедневный SPF — без него пигментация возвращается.',
    '',
    '💡 *Результат по пигментации виден через 8-12 недель — наберитесь терпения.*',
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
    '**Начните с:** SPF утром + ретинол вечером + увлажнение',
    '',
    '💡 *Бакучиол — растительная альтернатива ретинолу, если кожа слишком чувствительна.*',
  ],
  default: [
    '**Общие рекомендации по уходу за кожей:**\n',
    '• Очищение → тонер → сыворотка → увлажнение → SPF (утро)',
    '• Очищение → тонер → активы → увлажнение (вечер)',
    '• Вводите новые продукты по одному, с интервалом 2 недели',
    '• Патч-тест перед первым использованием',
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
    '**Avoid:** coconut oil, high oil concentrations, heavy occlusives on the face',
    '',
    '💡 *Azelaic acid is one of the few actives safe during pregnancy.*',
  ],
  oily: [
    '**Caring for oily skin**\n',
    '• **Niacinamide (5%)** — reduces sebum production and tightens pores',
    '• **Salicylic acid (BHA 1-2%)** — dissolves sebum inside pores',
    '• **Zinc (Zinc PCA)** — mattifies and soothes',
    '• **Light hydration** — gel/fluid with hyaluronic acid (don’t skip!)',
    '• **Mattifying SPF** without a greasy film',
    '',
    '**Avoid:** harsh cleansing and alcohol — they increase oiliness in response.',
    '',
    '💡 *Oily skin needs hydration too — dehydration triggers even more sebum.*',
  ],
  sensitive: [
    '**Caring for sensitive skin**\n',
    '• **Minimalism** — a short routine of gentle products',
    '• **Soothing:** centella, panthenol, allantoin, beta-glucan',
    '• **Barrier:** ceramides, squalane, cholesterol',
    '• **Niacinamide (2-5%)** — strengthens the barrier, reduces reactivity',
    '• **Mineral SPF** — gentler for reactive skin',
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
    '**Application rule:** humectants → emollients → occlusives',
    '',
    '💡 *For maximum hydration apply humectants to damp skin — they draw in water rather than pulling it from the air.*',
  ],
  hyperpigmentation: [
    '**Fighting pigmentation and uneven tone**\n',
    '• **Vitamin C (10-20%)** — antioxidant, brightens and evens tone',
    '• **Niacinamide (5%)** — slows melanin transfer',
    '• **Azelaic acid (10-20%)** — safe during pregnancy',
    '• **Alpha-arbutin, tranexamic acid** — spot treatment',
    '• **AHA acids** — speed up renewal and fade post-acne marks',
    '',
    '**Key rule:** daily SPF — without it pigmentation returns.',
    '',
    '💡 *Pigmentation results show after 8-12 weeks — be patient.*',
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
    '**Start with:** SPF in the morning + retinol in the evening + hydration',
    '',
    '💡 *Bakuchiol is a plant-based retinol alternative if your skin is too sensitive.*',
  ],
  default: [
    '**General skincare recommendations:**\n',
    '• Cleanse → toner → serum → moisturizer → SPF (morning)',
    '• Cleanse → toner → actives → moisturizer (evening)',
    '• Introduce new products one at a time, 2 weeks apart',
    '• Patch-test before first use',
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

export function profileHint(lang: Lang, profile: ContentProfile | undefined,
  concernLabelFn: (c: string) => string): string | null {
  if (!profile) return null;
  const bits: string[] = [];
  if (profile.skinType) bits.push(`${lang === 'en' ? 'skin type' : 'тип кожи'}: ${concernLabelFn(profile.skinType)}`);
  if (profile.isPregnant) bits.push(lang === 'en' ? 'pregnancy' : 'беременность');
  if (profile.isSensitive) bits.push(lang === 'en' ? 'sensitivity' : 'чувствительность');
  if (profile.concerns && profile.concerns.length > 0) {
    bits.push(profile.concerns.map(c => concernLabelFn(c)).slice(0, 3).join(', '));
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
  const fallback = lang === 'en'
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
  const tail = lang === 'en'
    ? 'Name a specific product or ingredient — and I’ll break down the formula in detail.'
    : 'Назовите конкретный продукт или ингредиент — и я разберу состав подробнее.';
  return [title, ...tips, '', tail].join('\n');
}

export function categorySearchPrompt(lang: Lang): string {
  return lang === 'en'
    ? 'What are we looking for? Specify:\n- An ingredient name (e.g. *“retinol”*)\n- A concern (e.g. *“acne”*, *“wrinkles”*)\n- A category (e.g. *“antioxidants”*, *“UV filters”*)'
    : 'Что ищем? Уточните:\n- Название ингредиента (напр. *«ретинол»*)\n- Тип проблемы (напр. *«акне»*, *«морщины»*)\n- Категорию (напр. *«антиоксиданты»*, *«UV фильтры»*)';
}


это то что я написал - остальное за тобой - продолжай разработку.
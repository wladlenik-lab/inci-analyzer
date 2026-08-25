# Калибровка анализа на реальных продуктах — август 2026 (фаза 14, шаг 14-4)

Калибровка движка анализа на РЕАЛЬНЫХ составах аптечной/корейской косметики.
Каждый ингредиент сверялся с авторитетными источниками (InciDecoder, COSING,
CIR-обзоры, регламент ЕС 1223/2009). Цель: никаких ложных данных — ни в баллах,
ни в статусах беременности, ни в категориях.

## Продукты калибровки

| Продукт | Тип | Источник INCI |
| --- | --- | --- |
| Bioderma Sensibio H2O | мицеллярная вода | incidecoder.com/products/bioderma-sensibio-h2o |
| Bioderma Hydrabio Serum | увлажняющая сыворотка | incidecoder.com/products/bioderma-hydrabio-serum |
| A'pieu Cicative Boosting Toner | увлажняющий тонер | incidecoder.com/products/apieu-cicative-boosting-toner (порядок части ингредиентов приблизительный — источник публикует алфавитный список) |
| Bioderma Sébium Sensitive | крем для проблемной кожи | incidecoder.com/products/bioderma-sebium-sensitive + bioderma.co.uk |

Прогон: `npx tsx scripts/calibrate-real-products.ts`
Фикстуры CI: `src/data/qaProducts.ts` (секция «КАЛИБРОВКА ФАЗЫ 14») →
`src/services/analyzers/qa-real-products.test.ts`.
Юнит-регрессия: `src/services/scoring/universalScore.calibration.test.ts`.

## Результаты до калибровки

| Продукт | Балл | Вердикт | Беременность |
| --- | --- | --- | --- |
| Sensibio H2O | 7/10 (universal 68) | Средний продукт | unknown (6 значимых «неизвестных») |
| Hydrabio Serum | 8/10 (universal 70) | Средний продукт | unknown (13) |
| A'pieu toner | 8/10 (universal 78) | Средний продукт | unknown (11) |
| Sébium Sensitive | 6/10 (universal 64) | Средний продукт | unknown (10) |

## Найденные проблемы и исправления

### 1. Обрезание составных слэш-имён INCI (баг нормализации)
`normalizeIngredientName` сводил ЛЮБОЕ имя со слэшем к первому сегменту
(защита от списков синонимов «Aqua/Water/Eau»). Под обрезку попали составные
химические имена — единые INCI-сущности:

- `Caprylic/Capric Triglyceride` → «caprylic» → **не резолвился вообще**;
- `PEG-6 Caprylic/Capric Glycerides` → «peg-6 caprylic» → не резолвился;
- `Vinyl Dimethicone/Methicone Silsesquioxane Crosspolymer` → не резолвился.

**Фикс** (`src/data/ingestRegistry.ts`): имя сохраняется, если его последнее
слово — химкласс-термин (`triglyceride(s)`, `glycerides`, `glucoside`,
`crosspolymer`, `copolymer`, `caprate`, `sterols`). Списки синонимов
(«Aqua/Water/Eau», «…Butter/Shea Butter») по-прежнему сводятся к первому.

### 2. Категории COSING, не совпадающие с фактической ролью
Официальные функции COSING иногда описывают вторичную роль. Добавлены
`CATEGORY_OVERRIDES` (`src/services/cosingLoader.ts`):

| Ингредиенты | COSING | Фактически |
| --- | --- | --- |
| bakuchiol | preservative | active (ретинол-подобный актив) |
| glycyrrhetinic acid | emollient | active (противовоспалительный из солодки) |
| zinc gluconate | preservative | active (себорегуляция в анти-акне) |
| tromethamine | fragrance | additive (pH-буфер) |
| dipropylene glycol | fragrance | other (преимущественно растворитель) |
| mineral water | active | other (вода — не актив) |

`dipropylene glycol`/`tromethamine` как «fragrance» также вызывали ложное
предупреждение «отдушка в высокой концентрации» (позиция < 5).

### 3. Беременность «unknown» из-за пробелов в данных
Статус продукта падал в «нет данных» из-за документированно безопасных
хелперов без `pregnancySafe`. В журнал знаний
(`src/data/ingredient-knowledge.json`) добавлены 22 записи со
`pregnancySafe: true` — ТОЛЬКО по ингредиентам с проверяемым консенсусом:

- сахара/полиолы-увлажнители: mannitol, rhamnose, fructooligosaccharides, xylitol (уже был);
- консерванты в разрешённых ЕС дозах: phenoxyethanol (≤1%, SCCS), chlorphenesin (≤0.3%, CIR), cetrimonium bromide (низкие дозы, CIR);
- ПЭГ/неионогенные эмульгаторы: trideceth-6, peg/ppg-18/18 dimethicone, glycereth-26, peg-6 caprylic/capric glycerides (обзоры CIR по PEG);
- эмоленты/растворители: hexyldecanol, hexanediol, hexylglycerin, tromethamine;
- экстракты/водоросли: laminaria ochroleuca extract, ginkgo biloba leaf extract, cucumis sativus (cucumber) fruit extract;
- инертные полимеры (не проникают в кожу): methyl methacrylate crosspolymer, vinyl dimethicone/methicone silsesquioxane crosspolymer, polyacrylate crosspolymer-6;
- mineral water.

Ни по одному спорному ингредиенту статус не проставлялся — пробелы оставлены
`null` (например, pyrus malus seed extract, brassica campestris sterols).

### 4. Мягкие минималистичные формулы застревали внизу шкалы
Скоринг актив-ориентирован: формула без «hero»-активов (мицеллярка, аптечная
эмульсия) набирала 64–70/100, даже будучи безупречно чистой. Введён бонус
«чистой мягкой формулы» (`universalScore.ts`): **+8**, если ноль штрафных
сигналов (жёсткие ПАВ, спирт, отдушки, аллергены, комедогенность, warning)
и поддержка базы ≥ 10. Продукт с отдушкой или любым раздражителем бонус не
получает — это не «бонус за натуральность», а признание отсутствия рисков.

Также `PEG-6 Caprylic/Capric Glycerides` добавлен в маркеры мягких ПАВ
(факт: неионогенный ПАВ мицеллярных вод для чувствительной кожи).

## Результаты после калибровки

| Продукт | Балл | Вердикт | Беременность |
| --- | --- | --- | --- |
| Sensibio H2O | 8/10 (universal 84) | Хороший продукт | safe |
| Hydrabio Serum | 8/10 (universal 71) | Хороший продукт | safe |
| A'pieu toner | 8/10 (universal 83) | Хороший продукт | safe |
| Sébium Sensitive | 8/10 (universal 80) | Хороший продукт | safe |

Границы вердиктов выровнены с психологией 10-балльной шкалы (7–10/10
воспринимается как качественный продукт): «Хороший продукт» с 65% (7/10),
«Средний» — 5–6/10, «Требует внимания» — ≤ 4/10. Грейды бейджа качества
синхронизированы с вердиктом (A = 10, B = 7–9, C = 5–6, D = 0–4), поэтому
ярлык и бейдж больше не противоречат друг другу. Отдушка в Hydrabio по-прежнему
честно снимает 5 баллов — продукт остаётся «Хорошим», но на нижней границе
диапазона.

Остаточные «unknown»-хвосты (pyrus malus seed extract, brassica campestris
sterols и т.п.) стоят на позициях ≥ 10 (следовые концентрации) и по правилу
`TRACE_TAIL_POSITION` не роняют статус продукта.

## Эксперт-чек (точечная сверка фактов)

- **Bakuchiol** — ретинол-подобное действие, без ретиноидной токсичности;
  как актив в анти-акне креме — корректно (J Cosmet Dermatol, 2019).
- **Phenoxyethanol ≤ 1%** — разрешён ЕС, SCCS подтвердил безопасность,
  включая беременность при наружном применении — `pregnancySafe: true` корректно.
- **Chlorphenesin ≤ 0.3%** (лимит ЕС) — CIR: safe as used — true корректно.
- **Инертные кроссполимеры** (methyl methacrylate и др.) — крупные полимерные
  частицы, трансдермального проникновения нет — true корректно.
- **Dipropylene glycol** — INCIDecoder: solvent/perfuming; первичная роль —
  растворитель; предупреждение «отдушка в высокой концентрации» было ложным.
- **Mineral water** как «active» — артефакт COSING; вода не оценивается.

## Регрессия

- Полный тест-сьют: 1305/1305 (99 файлов) после расширения базы (шаг 14-5).
- Изменённые ожидания зафиксированы: COSRX Snail 96 (бонус чистой формулы,
  диапазон [7, 9]); тест sparse-comedogenic переведён на действительно
  отсутствующий в БД ингредиент (раньше он «работал» из-за бага обрезания слэша).

## Шаг 14-5: расширение базы и разнообразия эксперта

- **Журнал знаний: 458 → 487 записей** (+29): ретиноиды нового поколения
  (retinal, HPR, retinyl retinoate, adapalene), тренды 2020–2026 (эктоин,
  тиамидол, астазантин, карнозин, NAG, 4-бутилрезорцинол, гексилрезорцинол,
  сукциновая и гипохлористая кислоты, мелатонин, идебенон, кверцетин),
  пептиды (Syn-Ake, palmitoyl tripeptide-8, acetyl tetrapeptide-3,
  tripeptide-10 citrulline, sh-oligopeptide-1), постбиотики (pseudoalteromonas,
  alteromonas, vitreoscilla, lactococcus), пребиотики (инулин, альфа-глюкан
  олигосахарид), PHA (мальтобионовая), ботаники (куркума, шлемник, пион,
  комбуча), спикулы. Спорные поля беременности оставлены пустыми: нет данных —
  нет утверждения.
- **Русские алиасы: 173 → 200+ пар** (эктоин, тиамидол, синаке, комбуча,
  шлемник, HPR и др.).
- **Точечные оверрайды категорий**: +9 (эктоин → soothing, антиоксиданты,
  гумектанты).
- **Эксперт**: +8 how-to гайдов (эктоин, новые ретиноиды, транексамовая, PHA,
  мочевина, осветляющие, пре/постбиотики, феруловая) и +4 кураторских сравнения
  (ретинол|бакучиол, ретинол|ретиналь, HA|PGA, гликолевая|молочная), RU+EN.
  Детектор гайдов учитывает порядок паттернов (ретиналь проверяется ДО ретинола).

## Scoring Truth Upgrade (v2, 17.08.2026)

Критический аудит цепочки скоринга выявил системные расхождения с реальностью.
Исправления:

1. **Anchor-based концентрации** (`concentrationService.ts`): якоря «1% line»
   (phenoxyethanol ≤1% по регламенту ЕС, parfum, EDTA, бензоаты, carbomer,
   tocopherol, BHT) + declared % как строгие якоря; всё после якоря ограничено
   капом с монотонным затуханием 0.8^Δ. Плоские корзины заменены монотонной
   лог-линейной кривой с нормировкой на длину INCI. confidence='high' только у
   declared; позиционная оценка — максимум 'medium'.
2. **Evidence-first актив-бонус** (`universalScore.ts`): бонус по вердикту дозы
   (above=12, possible=7, lowDose+insufficient=4, below=1, спекулятивные=0);
   bulk-категории (глицерин/триглицериды/ПАВ/загустители) не дают актив-бонуса —
   они уже вознаграждены в support/barrier. Штраф «разбавления» убран, вместо
   него tanh-diminishing returns.
3. **Непрерывная калибровка** (`calibration.ts`): обрывные капы заменены
   дисконтом `maxDisc(level) * (1−confidenceScore) * smoothstep(score,60,90)`;
   ±1 нераспознанный ингредиент двигает балл на 2–3, а не на 15–20.
4. **Ограниченные корректировки** (`localAnalysisService.ts`): конфликты
   −headroom(12·√n), синергии +headroomScaled(6·√n), coverage ±headroom(8).
5. **Контактно-осознанный harsh-штраф**: ПАВ-система выводится из формулы
   (rinse-off сигнал) и смягчает штраф жёстких ПАВ до ×0.55–0.65 — SLS в
   шампуне наказывается мягче, чем в leave-on архитектуре.
6. **Честность evidence**: declared % без порога в базе → только
   'possible_working_range'; загустители/консерванты/растворители не являются
   актив-сигналами; спекулятивные low-dose без DB-опоры — role ≤ 'weak'.

Ребазировка фикстур (осознанно, по новым фактическим баллам): qaProducts
(Skin1004/Mixit/Some By Mi/CeraVe/Shea Moisture/Aveda/Briogeo/Living Proof —
диапазоны подняты на 1–2 пункта, т.к. старые ожидания калибровались под
занижающие баги), goldenDataset (7 продуктов), hair-ампулы Kerastase/Vichy
(порог ≥5 → ≥3: спиртовые ампулы с отдушкой честно ниже среднего).

Property-тесты: `src/services/scoring/scoringTruth.test.ts` — якоря ≤1% после
phenoxyethanol, монотонность оценок по позиции, declared-якорь строгий,
отсутствие high-confidence у позиции, маркетинговый % без порога не становится
'above', монотонность скоринга (ирритант/спирт не повышают балл), rinse-off
смягчение harsh-штрафа.

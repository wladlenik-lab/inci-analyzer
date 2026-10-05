# Data Accuracy Audit — Concentrations & Pregnancy (Sept 2026)

**Цель:** перейти от «угадывателя» к «анализатору» — проверить, что имеющиеся записи
`workingConcentrations` и `pregnancySafe` соответствуют **реальности** (CIR / SCCS /
EU CosIng / PubMed / derm-консенсус), а не просто заполнены.

**Ключевое отличие от `npm run validate:data`:** валидатор проверяет **схему и
целостность** (типы, `min ≤ max`, наличие provenance), но НЕ достоверность значений.
Заполненное поле может содержать неверное число. Этот аудит — про точность.

**Инструменты:** `scripts/audit-accuracy.ts` (выгрузка проверяемых фактов + красные
флаги), `scripts/audit-top-actives.ts` (топ-N активов по реальной встречаемости
`weightedPop` с их концентрациями).

---

## 1. Верифицировано ТОЧНО (топ активов по реальной встречаемости)

Сверено с авторитетными источниками; значения в базе корректны.

| Ингредиент | В базе (min–max, typical) | Авторитетный источник | Вердикт |
|---|---|---|---|
| niacinamide | 2–10, 2–5% | CIR; derm-консенсус (2–5% стандарт, 10% максимум) | ✓ |
| salicylic acid | 0.5–2, 1–2% | EU CosIng / FDA OTC (leave-on ≤2%) | ✓ |
| lactic acid | 5–15, 5–12% | AHA cosmetic consensus | ✓ |
| glycolic acid | 5–30, 5–10% | AHA; typical верен, max=30 = пилинг-уровень | ✓ (см. флаг F3) |
| sodium hyaluronate | 0.1–2, 0.1–1% | HMW-HA derm consensus | ✓ |
| tocopherol | 0.1–5, 0.5–2% | антиоксидант CIR | ✓ |
| tocopheryl acetate | 0.1–5, 1% | CIR | ✓ |
| panthenol | 0.5–10, 1–5% | pro-B5 consensus | ✓ |
| allantoin | 0.1–2, 0.1–0.5% | soothing, EU тип. ≤0.5% | ✓ |
| ceramide np | 0.1–5, 0.5–2% | барьерные липиды | ✓ |
| l-ascorbic acid | 5–20, 10–20% | Pinnell/derm (10–20% оптимум) | ✓ |
| retinol | 0.1–1, 0.1–0.5% | derm-консенсус | ✓ |
| retinal | 0.03–0.1, 0.05–0.1% | ~10× ретинола | ✓ |
| adapalene | 0.1–0.3, 0.1% | Rx/OTC | ✓ |
| azelaic acid | 10–20, 10–20% | Rx 15–20%, cosmetic 10% | ✓ |
| benzoyl peroxide | 2.5–10, 2.5–5% | OTC acne | ✓ |
| tranexamic acid | 2–5, 2–5% | topical TXA | ✓ |
| kojic acid | 1–4, 1–2% | brightening | ✓ |
| ferulic acid | 0.5–2, 0.5–1% | CE-Ferulic 0.5% | ✓ |
| alpha-arbutin | 1–2, 1–2% | **SCCS 2023: ≤2% face** | ✓ |
| **arbutin (β)** | 1–7, 2–5% | **SCCS 2023: β-arbutin ≤7% face** | ✓ (подтверждено внешне) |
| 3-o-ethyl ascorbic acid | 0.5–5, 1–2% | производная vit C | ✓ |
| disodium edta | 0.05–0.2, 0.1% | хелатор | ✓ |
| sodium benzoate / potassium sorbate | 0.1–0.5 / 0.1–1 | консерванты EU | ✓ |
| octocrylene | 0.1–5, 1–3% | UV-фильтр (EU ≤10%) | ✓ |
| titanium dioxide | 2–25, 5–15% | UV/пигмент | ✓ |

**Вывод:** высокочастотные концентрации — analyzer-grade. `irritantDoseRegistry`
(caution-пороги: niacinamide 15%, LAA 20%, salicylic 2.5%, retinol 1%, retinal 0.2%,
BPO 5%, azelaic 20%) — тоже сверен, точен.

---

## 2. Ошибки найдены и ИСПРАВЛЕНЫ

| Ингредиент | Было | Стало | Обоснование |
|---|---|---|---|
| copper peptide (GHK-Cu) | max **3** | max **2** | источники: коммерч. 0.05–2%, выше — без пользы |
| adenoine (опечатка-дубликат `adenosine`) | max **1** | max **0.1** | adenosine рабочая 0.04–0.1% (KFDA) |

### Беременность (вариант b — «с осторожностью», не «избегать»)
Данные `pregnancySafe:false` противоречили и коду (`PREGNANCY_CAUTION_PATTERNS`),
и derm-консенсусу. Исправлено:

| Ингредиент | Было | Стало | Источник |
|---|---|---|---|
| salicylic acid | false → «избегать» | убран → «с осторожностью» | уже в PREGNANCY_CAUTION_PATTERNS; ≤2% BHA допустимо |
| benzoyl peroxide | false | убран → caution | в PREGNANCY_CAUTION_PATTERNS |
| glycolic acid | false | убран + паттерн → caution | derm/NIH: AHA ≤10% безопасны; пилинги 20–30% — осторожно |
| lactic acid | false | убран + паттерн → caution | аналогично glycolic: AHA ≤10% безопасны |
| mandelic acid | false | убран + паттерн → caution | консенсус: рекомендованная кислота при беременности |

Ретиноиды + hydroquinone + oxybenzone остаются `false` (верно). Зафиксировано тестом
`pregnancySafety.test.ts` → «AHA/BHA/BPO → caution».

---

## 3. Флаги — РЕШЕНО (по итогам сверки с источниками)

- **F1 `centella asiatica`** → исправлено: было typ 5–40% / max 50 → **min 0.5, max 10, typical 1–5%**.
  Обоснование: CIR «Safety Assessment of Centella asiatica-derived Ingredients» (2015/2023)
  + Valeherb formulation guide: экстракт в leave-on = 0.5–2% (до ~5% в исследованиях).
  Прежние 5–40% соответствовали «centella water», а не экстракту. Соседний ключ
  `centella asiatica leaf extract` уже 0.5–10 / 2–5% — теперь согласовано.
- **F2 дубликаты масел** → реконсилизированы к INCI-ключам (эмоленты, не dose-response):
  `argan oil` 1–100 → **1–10** (= `argania spinosa kernel oil`);
  `coconut oil` 1–100 → **1–20** (= `cocos nucifera oil`; comedogenic 4 сохранён).
- **F3 `glycolic acid`** → **max 30 оставлен** (охватывает пилинги, по решению владельца).
  5–10% — уже рабочая/высокая leave-on доза: это отражают `typical 5-10%` и
  `irritantDoseRegistry` (caution 12%, hard ceiling 20%). Значения не менялись.
- **F4 `retinal`** → добавлена конкретная цитата, grade A обоснован:
  «Retinaldehyde 0.1%/0.05% RCT (photoaged skin); PMC9618501; PMC12928007».
- **Гигиена:** `adenoine` (опечатка-дубликат `adenosine`) — значение исправлено (max 1→0.1);
  сам ключ рекомендуется удалить/слить (отдельная задача).

---

## 4. Провенанс + слой 2 (активы рангов 46–130 по встречаемости)

**Слой 2 сверен** (ranks 46–130): концентрации в основном точны — hyaluronic acid 0.1–1,
caffeine 1–3, sodium ascorbyl phosphate 1–3, ascorbyl palmitate 0.2–1, camellia sinensis 1–2,
zinc oxide 10–25, adenosine 0.04–0.1, ceramide ap/eop 0.5–2, sodium cocoyl isethionate 10–20.
Исправлено:
- **`centella asiatica extract`** (основной INCI-ключ, rank 112): было 1–50 / typ 5–40% →
  **0.5–10 / typ 1–5%** (CIR: экстракт = 0.5–2%). F1 ранее правил только голый ключ
  `centella asiatica` — реальный INCI-ключ был пропущен; теперь оба согласованы.
- **`bisabolol`**: min/max null → **0.1 / 1** (из typical 0.1–1%) — закрывает пробел, который
  ratio-фолбэк dose-guidance не покрыл бы (нужен хотя бы min).

**Провенанс (обновлено):**
- grade **A** без конкретной ссылки: **0** (`retinal` исправлен — PMC9618501/PMC12928007).
- «self-cited» (`source: "INCI Analyzer curation"` при grade B): было **2** → **0**.
  `menthol` → CIR Mentha piperita (2023) + SCCS; `bisabolol` → PubMed 24894548 + PMC9002489.
- Оставшиеся без формальной ссылки — описательные источники (в основном grade B ботаника/
  масла/ферменты), низкий риск; бэклог на поштучное добавление ссылок (батчами по запросу).
- Напоминание: `data-completeness.json` 100% = поля ЗАПОЛНЕНЫ, не что значения ВЕРНЫ.

---

## 4b. Слой 3 (ранги 130–240) + aloe vera + провенанс-батч

**Слой 3 сверен** (ranks 130–240 — в основном ботаника/масла/пептиды): концентрации точны.
Пептиды корректно на ppm-уровне (palmitoyl tripeptide-1/-5, palmitoyl tetrapeptide-7,
acetyl hexapeptide-8 = 0.01–0.1 / typ 0.05%), retinyl palmitate 0.1–0.5%, ascorbyl glucoside 1–2%,
zinc pca 1–2%, ectoin 0.5–1%, snail secretion 5–10%, ferulic 0.5–1%, azelaic 10–20%, retinol 0.1–1.
- **Пограничный флаг:** `madecassoside` typ 0.5–2% — для чистого (>90%) мадекассозида авторитетно
  0.05–0.5% (Valeherb); 0.5–2% оправдано лишь для низкоконцентрированных форм → уточнить по форме.

**`aloe vera` — решено: форма = СОК/гель** (не экстракт). CIR (PubMed 17613130): aloe-ингредиенты
от 0.1% (концентраты) до высоких % (сок). Сок water-based, легитимно 10–99% → текущие 5–100 / typ
10–50% **корректны**. Экстракт — отдельный ключ `aloe barbadensis leaf extract` (0.1–10 / 1–5%),
тоже верен. Разные формы, не конфликт → **без изменений** (как arbutin: сверка подтвердила данные).

**Провенанс-батч — добавлены проверенные ссылки (grade B обоснован):**
- `piroctone olamine` → EU CosIng Annex V (консервант). *SCCS-мнение конкретно не подтвердилось — не фабрикую.*
- `adenosine` → MFDS(KFDA) функциональный актив + PMC9804842, PMC4950680
- `alpha-arbutin` → SCCS opinion α-arbutin (2023): ≤2% face / 0.5% body
- `ceramide ap`, `ceramide eop` → CIR Safety Assessment of Ceramides (2020), PubMed 33203269
  (`ceramide np` уже имел CIR-ссылку)

Итого: self-cited «INCI Analyzer curation» = **0**; grade-A-без-ссылки = **0**.

---

## 4c. Слой 4 (ранги 240–341) + madecassoside + провенанс-батч 2

**Слой 4 сверен** (ranks 240–341 — хвост ботаники/пептидов): концентрации точны — bakuchiol
0.5–1, resveratrol 0.5–1, tetrahexyldecyl ascorbate 1–3, magnesium ascorbyl phosphate 1–3,
hydroxypinacolone retinoate 0.1–0.2, galactomyces ferment 50–80% (база, как PITERA), copper
tripeptide-1 0.1%, palmitoyl pentapeptide-4 / tripeptide-38 0.05% (ppm), melatonin 0.5%,
hexylresorcinol 0.25–0.5%, phenylethyl resorcinol 0.1–0.5% (лимит ЕС), kojic 1–2%, vitamin C
10–20%, selenium sulfide 1–2.5% (grade A).
- Гигиена (низкий импакт): дубли масел common vs INCI (`sunflower oil`/`apricot kernel oil`
  max 100 vs `helianthus`/`prunus armeniaca` max 15) — та же проблема F2.

**`madecassoside` — решено: чистый изолят** (>90%): было 0.1–5 / typ 0.5–2% → **0.05–0.5 / typ
0.1–0.5%** (Valeherb: madecassoside 90% = 0.05–0.3%; Nopal Life: изолированный 0.1–0.5%).

**Провенанс-батч 2 (проверенные ссылки):**
- `carnosine` → PMC6262686 (anti-glycation, topical cream)
- `glutathione` → PMC11862975 (systematic review) + double-blind RCT (topical GSSG)
- `rosa canina fruit oil` → MDPI Cosmetics 2025;12(3):125 + PMC11043540
- `witch hazel` → CIR Hamamelis virginiana (2017) + PMC12250947
- `ectoin` — УЖЕ был процитирован (CIR + PMC8850511) → не трогали.
- Ферменты — проверено (не фабриковал): `bifida ferment lysate` УЖЕ имел CIR + PubMed 37218728,
  `lactobacillus ferment` тоже cited. Без конкретной ссылки был только `lactobacillus ferment lysate`
  → добавлено PMC10558477 (barrier RCT) + PMC10574390 (probiotic constituents review).
- **F2 дубли масел (доведено):** `apricot kernel oil` / `jojoba oil` / `sunflower oil`
  (common-имена, max 100) → **max 15 / typ 1-15%**, сведены к их INCI-ключам
  (`prunus armeniaca` / `simmondsia chinensis` / `helianthus annuus`, все 1-15%).

---

## 4d. Гигиена provenance + дедупликация (финал батча)

**Удалено:** ключ-опечатка `adenoine` (дубликат `adenosine`; не матчит реальный INCI) —
685 → **684** записи.

**Self-citation устранён:** все ~38 записей с `source: "INCI Analyzer curation (X)"` (аллергены,
красители, fragrance, comedogenic-scale, ботаника) → реальные ссылки:
- `(EU allergen list)` → EU Reg. 1223/2009 Annex III (+ Reg. 2023/1545)
- `(CI colorant index)` / `(EU/FDA approved colorant)` → EU CosIng Annex IV + Colour Index
- `(INCI function)` / `(EU CosIng function)` → EU CosIng
- `(EU CosIng preservative limits)` → Annex V; `(hair-dye limits)` → Annex III
- `(CIR …)` → соответствующий CIR assessment; `(EU Reg. Annex II ban)` → Reg. 1223/2009 Annex II
- Итог: `INCI Analyzer curation` в базе = **0**.

**Осталось (item 1 — честно):** часть ботаники/масел имеет описательные источники
(«botanical literature», «essential-oil literature», «dermatology studies») без формальной ссылки —
в основном grade B/C, где это допустимо, но улучшаемо. Это большой поштучный бэклог (десятки
записей), требующий индивидуального поиска источника; **ссылки не фабрикуются**. Высокоимпактные
активы уже процитированы (§4, §4b, §4c).

---

## 4e. Провенанс-хвост: высокочастотная ботаника/масла (Задача A)

Процитированы **14 высокочастотных** записей (по реальной встречаемости), ранее имевших
описательные источники («dermatology studies», «humectant/barrier studies»). Все ссылки сверены
с первоисточниками (CIR/PubMed/DOI), **без фабрикаций**:

| ингредиент | cnt | проверенный источник |
|---|---|---|
| hydroxyacetophenone | 113 | CIR Hydroxyacetophenone, Final Report 2022 |
| argania spinosa kernel oil | 69 | CIR Plant-Derived Fatty Acid Oils (2017), IJT 36(Suppl 3) |
| helianthus annuus seed oil | 57 | CIR Helianthus annuus (2023), PubMed 36994824 |
| prunus amygdalus dulcis oil | 52 | CIR Plant-Derived Fatty Acid Oils (2017) + Sweet Almond Oil FR |
| cocos nucifera oil | 46 | CIR Cocos nucifera Final Report, PubMed 21772024 |
| persea gratissima oil | 32 | CIR Plant-Derived Fatty Acid Oils (2017) |
| glycine soja oil | 31 | CIR Soy-Derived Ingredients (2020) |
| xylitol | 28 | CIR Mannitol/Sorbitol/Xylitol (2024), PubMed 39555956 |
| vitis vinifera seed oil | 28 | CIR Vitis vinifera (Grape)-Derived Ingredients |
| olea europaea fruit oil | 26 | CIR Plant-Derived Fatty Acid Oils (2017) |
| gluconolactone | 17 | CIR Glycolactones (2022) |
| coconut oil (дубль ключа) | 14 | = cocos nucifera oil (CIR Final Report) |
| prunus armeniaca kernel oil | 13 | CIR Plant-Derived Fatty Acid Oils (2017) |
| capryloyl salicylic acid | 10 | CIR Salicylates (2018) + C8-LHA peel study, DOI 10.1111/j.1473-2165.2008.00403.x |

**Итог:** записей без конкретной ссылки стало **55** (было ~70). Оставшийся низкочастотный хвост
(cnt ≤ 9) — масла/баттеры (marula, baobab, camellia, tamanu, evening primrose, borage, sesame,
pomegranate/raspberry/cranberry seed), экстракты (centella leaf, scutellaria, honey, propolis,
calendula, ginseng, rosa damascena), пептиды (palmitoyl tripeptide-5/38, tripeptide-1), кислоты
(lactobionic, mandelic, succinic, asiatic/madecassic). Требует поштучной сверки с CIR/SCCS —
батчи по запросу, **ссылки не фабрикуются**. Jojoba (жидкий воск) — отдельный CIR assessment
(Simmondsia chinensis, 2023); ключ `jojoba oil` ждёт дедупликации (F2).

**Гейт после Задачи A:** `validate:data` ✅ (684, provenance-quality gate зелёный) · `tsc` ✅ ·
vitest **1467** ✅ · uncited 70 → 55.

---

## 4f. F2 (дедупликация общих имён масел) — исследовано, НЕ ВЫПОЛНЕНО (net-negative)

Цель: слить дубли общих имён масел (`coconut oil`, `argan oil`, `sunflower oil`,
`apricot kernel oil`, `jojoba oil`) в их INCI-ключи. Глубокое исследование + эмпирический
probe (`decodeAll`+`buildIndexes`) показали: **удаление дублей небезопасно**.

- Каждое масло = **2 разные записи**: синтетическая «Coconut Oil» (`buildSyntheticEntry` из
  overlay-ключа) + каноническая COSING «COCOS NUCIFERA OIL» (aliases=[]). Дубль реален.
- НО общие имена **нагрузконосящие по всему движку анализа**: `universalScore.ts` (скоринг),
  `hairEnrichmentOverlay.ts` (курируемые hair-данные по общим именам), skin-fit карта в
  `cosingDecode.ts`, `ruIngredientNames.ts` (RU→общее имя), `unifiedAnalysis` (fungal-acne),
  `curlAnalysisService`, и 6+ анализаторов (FaceOil/EyeCream/Conditioner/LeaveIn/Cleanser/
  HairOil/HairMask/Cream). Большинство матчат `ing.name` **без алиасов** (alias-inclusive
  только HairMask/HairOil через `findByCategory`).
- Удаление ключей ⇒ `ing.name` становится INCI-каноническим ⇒ name-only матчеры теряют масло
  (регресс скоринга/энричмента) + теряется курируемый skin-fit и hair-enrichment.

**Вывод:** безопасный дедуп = рефакторинг скоринг-движка + 6+ анализаторов + курируемых
оверлеев (skin-fit, hair-enrichment) + тестов, с риском тихих регрессий, которые golden A/B
может не покрыть. **Несоразмерно** выгоде (5 уже согласованных дублей). **Решение: не удалять.**

**Побочная находка (отдельная задача):** name-only матчеры не детектят INCI-имена масел
(«Helianthus Annuus Seed Oil» ≠ 'sunflower oil') — реальный баг точности; чинится отдельно
(alias-inclusive матчинг по всему движку + golden A/B), без дедупа. Все пробные правки
(инжекция алиасов, FaceOil/EyeCream) **откачены**; baseline зелёный (tsc/eslint/1600 tests/golden A/B).

---

## 4g. INCI-детекция масел — ИСПРАВЛЕНО (побочная находка F2, аддитивно)

Реальный баг точности: name-only матчеры не детектили масла по INCI-имени
(«Helianthus Annuus Seed Oil» не матчил ключ 'sunflower oil') → масла реальных продуктов
(INCI-листинг) не определялись в FaceOil/EyeCream/hair-анализе. Исправлено **аддитивно**
(дубли НЕ удалены — см. §4f):

- `cosingDecode.ts`: `COMMON_NAME_ALIASES` (5 масел common→INCI) + `applyCommonNameAliases()`,
  вызывается в `decodeAll` **до** `applyHairEnrichment` (он смотрит `name+aliases`), чтобы
  канонические записи COSING несли общие алиасы.
- Alias-inclusive анализаторы (HairMask/HairOil/Conditioner через `findByCategory`) починены
  инъекцией автоматически.
- Name-only матчеры: `FaceOilAnalyzer.analyzeOils` → alias-inclusive (проброшен dbMap);
  `EyeCreamAnalyzer` HEAVY_TEXTURE, `unifiedAnalysis` (fungal), `curlAnalysisService`,
  `LeaveInAnalyzer` SEALING_EMOLLIENTS, `CleanserAnalyzer` CLEANSING_EMOLLIENTS → добавлены
  INCI-подстроки ('cocos nucifera', 'argania spinosa', 'simmondsia chinensis'). `universalScore`
  уже был двуязычным.
- Тесты: +4 cosingDecode.test (инжекция алиасов), +2 face-products.test (INCI-масло детектится
  через алиас / не детектится без него).
- Гейт: golden A/B **131** ✅ (без регресса скоринга), vitest **1606**/126, tsc/eslint/prettier/
  validate:data(684)/build — все 0.

---

## 5. Заключение

- Концентрации топ-N активов **в основном достоверны** (сверено с CIR/SCCS/derm).
- Найдено и исправлено **2 ошибки концентраций** + **5 pregnancy-ошибок** (безопасность).
- Внешняя проверка **опровергла 1 мой ложный флаг** (arbutin max 7 = корректный β-arbutin
  по SCCS) — подтверждает необходимость сверки с источниками, а не «на глаз».
- Выполнено с момента первых правок: `adenoine` ключ-опечатка **удалён** (§4d); `aloe vera`
  (5–100 / typ 10–50%) **подтверждён** как сок/гель-форма — корректно (CIR PubMed 17613130),
  а `aloe barbadensis leaf extract` (1–5%) — отдельная экстракт-форма; высокочастотный
  провенанс-хвост процитирован (§4e, Задача A); INCI-детекция масел исправлена (§4g);
  дублирующий dead-код `calculateOverallScore` удалён (localAnalysisService).
- Остались (осознанно отложены): F2-дедупликация общих имён масел — **net-negative**, не
  выполнена (§4f); провенанс-бэклог — ~55 низкочастотных grade-B записей с описательными
  источниками (батчи по запросу, §4e); alias-inclusive детекция покрывает 5 масел F2 —
  полный охват всех масел/активов в name-only матчерах — отдельная задача.

**Регрессионный гейт (финальный аудит сессии):** все 6 шагов CI зелёные — `tsc` ✅ ·
`validate:data` ✅ (684) · `eslint --max-warnings 0` ✅ · `prettier --check` ✅ · vitest **1616** ✅ ·
`build` ✅. Покрытие: lines **81.12%**, funcs 74.17% (7 критических файлов доведены до ~97–100%).

**Институционализировано (Task B — data-quality gate):** инварианты достоверности вынесены в
`scripts/lib/provenanceQuality.ts` (self-citation запрещён; grade 'A' ⇒ конкретная ссылка PMC/DOI/
CIR/SCCS/CosIng/IARC/Reg) и подключены к `scripts/validate-knowledge.ts` → `npm run validate:data`
→ CI (job lint-and-test, ci.yml). Данные больше не могут тихо деградировать к «угадывателю»:
любая новая запись с self-citation или grade A без ссылки → красный CI. 10 юнит-тестов
(`provenanceQuality.test.ts`) покрывают позитивные и негативные кейсы; `audit-accuracy.ts`
переиспользует тот же `CITATION_RE` (единый источник правды).

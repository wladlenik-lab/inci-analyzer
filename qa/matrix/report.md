# Аудит анализатора: матрица 113 реальных средств

Дата: 24.10.2026, углубление P1–P4 — 25–26.10.2026. Корпус: **113 средств** (20 якорных
брендов × ≥3 + добор до ≥3 на каждый из 23 типов + волна тонких классов P2).
Headless-харнесс: **113/113 PASS**, 0 OPEN (харнесс). UI-прогон: **113/113 OK**
(скриншоты 390/1280 px + выгруженный текст по всем карточкам) и машинная
сверка экрана с харнессом: **663 сравнения, 0 расхождений**
(`npm run qa:matrix:ui:audit`).

## Покрытие корпуса

- Типы: **23/23** имеют ≥3 средство. Минимум — 3, максимум — spf 17, cream 16,
  serum 9, cleanser 9, toner 6, retinol 5.
- Якорные бренды: **20/20** имеют ≥3 средство. Всего брендов в корпусе — 46
  (добор идёт gap-заполнителями: Banana Boat, Blue Lizard, Sun Bum,
  Black Girl Sunscreen, Medik8, Facetheory, Benton, …).
- РФ: **15 средств** (Librederm 3, Natura Siberica 3, Art&Fact 3, Mixit 3, Vitex 3).
- Провенанс: **91** средство подтверждено двумя независимыми доменами,
  **16** имеют один независимый источник (tier `single-source`), **6** — ни одного
  внешнего источника (tier `unverified`, см. D-25). Заглушка `kind: "project"`
  внешним источником больше не считается.
  Разбивка по каждому средству с доказательством — `qa/matrix/provenance.md`.
- Сила доказательства (P3), а не только число доменов: **45** — страница бренда или
  официального ритейлера плюс независимое подтверждение (`strong`), **46** — только
  базы (`paired-database`: две базы могут копировать одну этикетку), 16 — один
  источник, 6 — без внешнего. Ориентир на квартал: `strong` ≥ 45 — достигнут,
  и это строка отчёта, а не гейт CI.
- Раскрытие чисел (P1): **21** карточка несёт опубликованную брендом долю —
  **13** по ключевым активам и ещё **8** только по UV-фильтрам (американские
  OTC-санскрины печатают active-перечень: Neutrogena Hydro Boost SPF 50,
  Neutrogena Ultra Sheer SPF 110, Banana Boat Ultra Sport, Sun Bum, Blue Lizard,
  CeraVe Body Lotion, LRP Toleriane UV); **3** — с заявленным pH
  (pH 3.50–3.70 у The Ordinary AHA 30%+BHA 2%, 4.80–5.80 у сыворотки для волос и
  3.60–3.80 у The Ordinary Lactic Acid 10% + HA — все три цифры напечатаны в
  таблице «More Testing Shows» официальной страницы бренда), **66** — со ссылкой на первичный акт по опасным компонентам
  (207 ссылок). Запись COSRX с pH 6.5, взятым со страницы ритейлера, из реестра
  убрана: заявление бренда — это бренд, а не пересказ продавца. Недовыполнение по
  pH (3 вместо 8) — O-11: рынок эти цифры не публикует, выдумывать их харнесс
  запрещает обеим сторонам.
- Дубли INCI, битые ссылки, неизвестные типы, пустые обоснования коридоров — 0.
- Реестр закрепления (D-37/D-43/D-44): **61** карточка обязаны быть в корпусе
  (регрессия типа, тонкий класс, ремонт INCI), из них **30** — тонкие классы P2,
  **55** несут `regression: true`. Выпадение любой из них — красное и в
  `validateMatrix`, и в тесте, и в самом генераторе (он выходит с кодом 1,
  если квота типов/брендов/РФ не сошлась).

### Покрытие по типам

| Тип | Кол-во | Тип | Кол-во |
|---|---:|---|---:|
| spf | 17 | cream | 16 |
| serum | 9 | cleanser | 9 |
| toner | 6 | retinol | 5 |
| pads | 3 | eye_cream | 3 |
| mask | 3 | exfoliant | 3 |
| face_oil | 3 | essence | 3 |
| spot_treatment | 3 | conditioner | 3 |
| hair_mask | 3 | hair_serum | 3 |
| hair_oil | 3 | leave_in | 3 |
| scalp_care | 3 | hair_spf | 3 |
| styling | 3 | shampoo | 3 |
| scalp_scrub | 3 | | |

## Результат харнесса

- PASS: **113/113**. OPEN харнесса: 0. Пункт провенанса O-09 отработан
  (вторые источники + переход на актуальные формулы), остаток по нему — D-25.
- На средство — **18 машинных проверок**: роутинг, распознавание активов,
  оси, архетип, claim, safety-флаги, dose-registry, `dose-source` (раскрытая доза
  в обе стороны: что бренд опубликовал — обязано дойти, чего не опубликовал — не
  имеет права появиться числом «от производителя»), `dose-provenance` (у каждой
  раскрытой цифры — страница, где она напечатана, и эта страница числится среди
  источников карточки), `ph-consistency` (движок и кураторский `PH_MAP` обязаны
  говорить одно и то же), `safety-refs` (опасный вердикт без ссылки на акт —
  мнение приложения), разбор балла, текстовая гигиена, полнота парсинга,
  коридор, беременность и два инварианта детерминизма.
- Предупреждения (не провалы): `claim` 73 (у средства нет словесной цели в названии —
  честный `claimCheck = null`), `pregnancy` 48 (часть эксципиентов без
  `pregnancySafe`), `resolution` 26 (единичные редкие INCI, в т.ч. ботанические
  трёхязычные списки вроде «Saccharum Officinarum/Sugar Cane Extract»),
  `type-routing` 5 (`other`/смешанная форма), `archetype` 4.
- Крэшей, сырых i18n-ключей, `NaN/undefined`, чужих поверхностей в тексте — 0.
- Детерминизм: один INCI → один балл и один текст (проверяется на каждом продукте
  и отдельным тестом).

### Распределение баллов

| Балл | Было (первый прогон 93) | Стало |
|---:|---:|---:|
| 3 | 2 | 2 |
| 4 | 6 | 6 |
| 5 | 19 | 16 |
| 6 | 10 | 10 |
| 7 | 15 | 14 |
| 8 | 22 | 22 |
| 9 | 13 | 18 |
| 10 | 6 | 5 |

Состав корпуса между прогонами менялся (добавлены редкие формы и РФ-бренды),
поэтому сравнение — ориентир, а не один и тот же набор. Главное изменение:
**10/10 теперь только у санскринов** с полноценной UV-системой; моно-активные
сыворотки и «увлажняющие» пэды опустились до 9. «Пустая» формула (вода + глицерин)
по-прежнему 6, агрессивная (спирт + SLS + отдушка) — 3.

### Средние по категориям

| Тип | Средний балл | Тип | Средний балл |
|---|---:|---|---:|
| spf | 9.4 | scalp_care | 9.0 |
| retinol | 8.7 | spot_treatment | 8.3 |
| essence | 8.3 | exfoliant | 8.0 |
| eye_cream | 8.0 | serum | 7.9 |
| pads | 7.8 | cream | 7.4 |
| toner | 7.3 | cleanser | 6.8 |
| hair_serum | 6.7 | hair_mask | 6.3 |
| face_oil | 6.0 | mask | 6.0 |
| hair_spf | 6.0 | leave_in | 5.7 |
| conditioner | 5.3 | hair_oil | 5.0 |
| shampoo | 5.0 | scalp_scrub | 4.7 |
| styling | 4.3 | | |

Полная матрица 93 средств с вердиктами — `report-auto.md`.

### UV-фильтры в данных

Поле `uvFilters` заполнено для всех 9 SPF/hair_spf, где состав содержит фильтры
(9 из 10; у Aveda Sun Care фильтра нет — это предупреждение, а не выдуманный
список). У Neutrogena Hydro Boost и LRP Toleriane проценты фильтров взяты из
INCI, у остальных — `null` («бренд не публикует»).

## Исправленные дефекты

Подробности — `defects.md`. Новые корневые фиксы этого прохода:

- **D-15. Гигиена INCI.** Zero-width символы и пробелы вокруг слэша
  (`Peg-6 Caprylic/ Capric`, `Vp/ Methacrylamide`) не совпадали с COSING;
  `Deionized Water` не был водой. Нормализация в `ingestRegistry` + тесты.
  Авеню/Гарнье/Биодерма/Селимакс получили точные строки вместо OCR-мусора
  (`CAPRY-LIC`, склеенные токены, `Biottin`).
- **D-16. Ложный запрет наноформы.** Annex II содержит `Styrene/Acrylates copolymer
  (nano)`; парсер переносил это на обычный плёнкообразователь. Cicaplast SPF50 и
  Natura Siberica Shampoo получали потолок 3.5/10 «запрещённое вещество».
  Теперь nano-строка не даёт имён, обычный сополимер легален (`prohibitedRules`).
- **D-17. «Hydrolyzed» ≠ протеин.** Гидролизованная гиалуроновая кислота и губка
  давали протеиновый бонус +6. Гидратирующий пэд получал барьерную надбавку как
  протеиновая маска. Белый список протеинов в `universalScore`.
- **D-18. Функциональные агенты в signal-driven режиме.** Мицеллярный PEG-6 не
  имел active-сигнала и выкидывался из расчёта осей — Sensibio H2O не показывал
  «Очищение». Оставлены ПАВ/плёнкообразователи/кондиционеры (`productActions`).
- **D-19. Верхняя полоса балла.** 10/10 требует широты доказательств: UV-система
  широкого спектра либо два разных hero-актива + раскрытая доза/UV. Без
  лечебного ядра в первых 12 позициях вклад гумектантов ограничен 12/24 —
  гидратирующие пэды/эссенции больше не в одном балле с кислотным тонером.
- **D-20. Ось, определяющая тип.** SPF для волос (Moroccanoil, Bumble) и точечные
  средства (Vichy S.O.S.) не показывали «Солнцезащиту»/«Против акне» в топе:
  фильтры/салицилат стоят в хвосте списка. Подъём определяющей оси применяется
  к финальным actions, включая legacy-ветку (пэды).
- **D-21. Беременность: UV и спирт.** Benzophenone-3/4, авобензон, октиноксат и
  alcohol denat давали «Стоп-лист». Теперь «Осторожно»; ретиноиды и гидрохинон
  остаются запрещены.
- **D-22. Автоопределение формы.** `Tone Balancing Essence` уезжала в тонер
  (слово-обещание `balancing`), `BHA Blackhead Power Liquid` — в тонер,
  Kérastase/Christophe Robin/Living Proof/John Frieda не открывали волосяной
  орган. Убраны promise-стемы, добавлены hair-only бренды, стайлинг выше
  leave-in, BHA-жидкость → эксфолиант.
- **D-23. Измерения харнесса.** Наивный `split(',')` считал `1,2-Hexanediol` за два
  токена (ложный «недобор»); топ осей сортировался по coarse `strength`, а не по
  весу; слэш-актив `Tocopheryl Linoleate/Oleate` объявлялся потерянным.
- **D-24. Корпус.** Два пэда были обрезаны до 4 ингредиентов (`seed:`-карточки);
  заменены полными INCI (Round Lab 24, COSRX 14) с двумя источниками. Добавлены
  реальные средства для закрытия типов/брендов: Uriage Roséliane/Water Cream,
  Avène Tolérance Control, Librederm Vitamin C, Celimax Noni, Natura Siberica
  Pads/Hair Mask, Art&Fact Salicylic 2%, The Ordinary Rose Hip Oil/Retinol 0.5%,
  COSRX Galactomyces, Vichy Normaderm S.O.S., OGX Penetrating Oil, Moroccanoil
  Protect & Prevent, Bumble Invisible Oil Primer, Inkey Caffeine Scalp Treatment
  (16 новых средств).

## Подтверждённые находки (не дефекты)

- **A'pieu Cicative Boosting Toner** содержит Diethylene Glycol — вещество Annex II.
  Балл 4/10, в UI явная карточка «Запрещённое в ЕС вещество» и строка потолка
  в разборе балла. Это не ложное срабатывание: состав с сайта бренда/базы
  действительно содержит DEG.
- **Moroccanoil Protect & Prevent** и **Bumble Invisible Oil Primer** держат
  UV-фильтры в хвосте INCI; после D-20 «Солнцезащита» в топе осей, а
  беременность — «Осторожно», не «Стоп-лист».
- **Round Lab Birch Juice Pad / COSRX One Step Pad**: прежние 4-ингредиентные
  карточки были обрезаны; полные составы (24 и 14) подтверждены двумя доменами.

## Бывшие открытые пункты

- **O-01 (калибровка верхней полосы)** — частично закрыт: 10/10 остались только у
  SPF; введён кап активов без лечебного ядра. Остаточное наблюдение: 18 средств
  на 9, включая гидратирующие формулы (пэд Round Lab, тонер Skin1004). Это
  WATCH, а не провал: коридор и обоснование в данных.
- **O-07 (покрытие)** — закрыт: 23/23 типов, 20/20 брендов, РФ 15.
- **O-08 (автоопределение)** — сокращён до 6 предупреждений `other`/смешанной
  формы; все — с честным «не удалось определить», без уверенной чужой формы.
- **O-09 (провенанс)** — разобран на два шага, выполнен полностью:
  1. **второй независимый источник там, где он есть**: конвейер
     `scripts/qa-second-source.ts` (+ ручные кандидаты через
     `scripts/qa-add-source.ts`) нашёл и машинно подтвердил **16** вторых
     доменов — 45 → 61 подтверждённых;
  2. **формулы, второй источник которых физически не существует** (публично
     живёт уже другая редакция состава), переведены на актуальную публикацию:
     `scripts/qa-refresh-formulas.ts` группирует кандидатов, требует
     согласия ≥2 доменов и пишет `qa/corpus/refreshed.json`, который
     применяет генератор корпуса. Обновлено **10** записей (L'Oréal Elvive,
     Round Lab Birch Sun, Celimax pads, Bioderma Hydrabio, Art&Fact
     Niacinamide 10%+Zinc 1%, Olaplex No.5, John Frieda, Nioxin System 2/4,
     Christophe Robin, Aveda Sun Care), каждая перепроверена `--check` (10/10)
     и переснята в UI. Кандидат Beauty of Joseon Dynasty Cream отклонён:
     карточка ритейлера дописала к составу блок «Specifications …», и такой
     список не проходит фильтр пригодности INCI (D-28).
     Итог: **71 подтверждён / 16 single-source / 6 без внешнего источника**.
  Остаток — не недоработка проверки, а свойство рынка: 16 средств опубликованы
  только в одной редакции (региональные карточки L'Oréal/Garnier/Nivea, снятые
  с продажи позиции Shea Moisture/Living Proof/It's a 10), а 6 записей РФ- и
  нишевых брендов до сих пор не имеют ни одной внешней публикации состава в
  машиночитаемом виде (D-25: страницы mixit.ru/Art&Fact рендерятся JavaScript,
  goldapple отдаёт 403 неботу). По каждой такой записи причина и ближайший
  не принятый домен зафиксированы в `qa/matrix/provenance.md`.

## Конвейер провенанса (O-09): второй источник → актуальная формула

- Шаг 1, `npx tsx scripts/qa-second-source.ts [--only=id]` — автоматический
  обход; `npx tsx scripts/qa-add-source.ts --id=… --url=…` или
  `--file=qa/corpus/source-candidates.json` — ручные кандидаты с той же
  машинной сверкой; `--verify` перепроверяет все записанные ссылки, `--prune`
  убирает те, что больше не проходят порог.
- Шаг 2, `npx tsx scripts/qa-refresh-formulas.ts [--apply] [--no-web] [--only=id]`:
  собирает кандидатов со всех площадок, группирует их по совпадению составов,
  и если группу держат ≥2 независимых домена — предлагает перевести запись на
  эту актуальную публикацию. `--check` сверяет каждую уже применённую запись
  (страница открывается, список извлекается, доменов ≥2, составы согласуются).
  `qa/corpus/refresh-candidates.json` — ссылки, найденные руками, где поиск
  бессилен (значение `obf:<штрихкод>` — карточка Open Beauty Facts по коду,
  самый надёжный второй домен для масс-маркета); `--apply` пишет
  `qa/corpus/refreshed.json`, его читает генератор.
- Защелка от тихой потери записи (D-28): нормализация и проверка пригодности
  INCI вынесены в `scripts/lib/inciText.ts`, и обновлённый состав обязан им
  соответствовать — и на этапе кандидата, и в `addToPool`. Непрошедший
  кандидат не подменяет запись и не удаляет её из корпуса, а остаётся
  исходным составом с предупреждением.
- Отчёты: `qa/corpus/second-sources.json` (принятые источники),
  `qa/corpus/second-source-report.json` (все кандидаты с процентом совпадения —
  видно, почему отказано), `qa/corpus/refresh-report.json` (кластеры и диффы по
  каждой записи refresh), `qa/corpus/source-aliases.json` (английские поисковые
  имена для локализованных/опечатанных названий OBF).
- Порог совпадения строже прежнего: `containment ≥ 0.90 и overlap ≥ 0.70`
  (или совпадение первых 8 ингредиентов при ≥0.95/≥0.80). Это отклонило, например,
  Nice One для Olaplex No.5 (91% containment, но 55% overlap — там уже новая
  редакция состава): источник был записан, затем удалён `--verify --prune`.
- Следствие refresh: у 9 записей состав изменился, и харнесс вскрыл два
  самостоятельных дефекта — ложный запрет Annex II на цитрусовые экстракты
  (D-26) и незачёт альтернативной скальп-оси (D-27). Оба починены в корне с
  тестами; корпус после этого снова 93/93.
- Счёт ведёт `provenanceSummary()` из `src/data/qaBrandMatrix.ts`; его печатает
  `npm run qa:matrix:validate`, инварианты закреплены тестом
  «Провенанс: source «project» не является внешним подтверждением».

## Углубление матрицы: P1–P4 (25.10.2026)

План второй половины кампании: матрица должна быть не «ещё 93 строками», а
проверяемым утверждением о силе каждой карточки.

### P1 — проверяемая сила карточки

- **Схема** (`src/data/qaBrandMatrix.ts`): `safetyRefs[]` (имя компонента, URL,
  `kind: CIR | SCCS | regulatory`, дата, note) + `expectedPhRange()` — заявление
  бренда о pH сворачивается в зону на стороне харнесса, а не в данных;
  `declaredInInci` у актива отличает «число видно разбору из входного текста» от
  «число напечатано только в описании витрины».
- **Харнесс** (15 → 18 проверок): `declaredDoseCheck` переписан в `dose-source`
  и работает в обе стороны (раскрытое обязано дойти тем же числом в допуске
  ±0.5 п.п., нераскрытое не имеет права появиться числом «от бренда» — иначе
  fail); добавлены `ph-consistency` (движок против кураторского `PH_MAP`:
  рассинхрон пар = fail, заявленный pH вне зон активов = warn), `safety-refs`
  (каждый запрещённый/аллергенный/ЭД-флаг обязан иметь ссылку, иначе warn
  «вердикт без источника») и `dose-provenance` (у каждой цифры — URL внутри
  источников карточки; осиротевшее число без страницы-источника = fail).
- **Данные**: реестр ссылок `qa/corpus/safety-refs-source.json` →
  `scripts/qa-safety-refs.ts` оставляет только те страницы, где имя вещества
  реально напечатано (31 подтверждённая ссылка, 3 отклонено: EUR-Lex не отдаёт
  тело документа машине, поэтому актами служат консолидированные Annex II/III/V/VI
  Регламента (EC) 1223/2009 в машиночитаемом издании legislation.gov.uk, а EU-CELEX
  указан в note). Сборщик чисел `scripts/qa-harvest-doses.ts` берёт концентрацию и
  pH только из «зоны заявления» страницы (title/h1/og-description/JSON-LD товара и
  вступление до «Ingredients / Reviews»), требует двух доменов либо печати числа
  в самом списке, и хранит fragment-доказательство; `--verify` перечитывает
  страницы (шаг недельного CI). Поиск страниц, где pH напечатан, вынесен в
  отдельный инструмент `scripts/qa-find-ph.ts` (`npm run qa:ph`): он берёт
  карточку без pH, находит страницу средства у бренда или официального
  ритейлера, принимает её только если состав на странице совпадает с корпусом
  по тому же гейту (containment ≥0.90, overlap ≥0.70), и лишь потом ищет число
  в контексте формулы — «pH balanced» без цифры фактом не считается, как и
  число из прозы про водопроводную воду (парсер закреплён тестом).
- Роль источника больше не назначается по умолчанию: `kindOf` помечает страницу
  как `brand`, только если домен принадлежит бренду (с снятием диакритики:
  «Avène» → «avene»), это явно указанный сайт изготовителя (belita.by для
  Vitex) либо подтверждение человека через `--kind=`. Раньше любая неизвестная
  витрина считалась брендом и получала право в одиночку легализовать число
  (D-47); четыре уже записанные строки пересчитаны в `retailer`.
- Что это вскроло: D-29 (движок приписывал сквалану бренд-дозу из хвоста
  названия), D-30 (legacy-ветка роутера теряла конфликты pH), D-31 (генератор
  терял проценты, напечатанные в опубликованном списке, и приписывал цинку
  чужие 10%), D-32 (ни один опасный вердикт не имел ссылки на акт), D-40
  (торговое имя фильтра с упаковки — «Octisalate 5%» — не резолвилось в INCI-
  запись, и именно там, где бренд раскрыл долю).

### P2 — волна тонких классов и региональный инвариант

- Поиск кандидатов `scripts/qa-find-candidates.ts` (тот же гейт двух доменов, плюс
  `--require/--forbid` по содержанию состава), перенос в корпус
  `scripts/qa-adopt-candidates.ts` с кураторскими бренд/категорией и полем
  `thinClass`. Записи с `thinClass` добавляются генератором **сверх квот** и
  автоматически попадают в регрессионный набор (`regression: true`).
- Вошли **30** карточек тонких классов (целая волна P2, а не пять): наноматериалы
  и ограниченные формы UV-фильтров (Bioderma Photoderm Spray `[Nano]`,
  Nivea Sun SPF30 с TiO2 (Nano), сопоставимый разбор без nano — Photoderm
  Invisible Spray), минеральные санскрины с раскрытыми процентами фильтров
  (CeraVe Body Lotion, CeraVe Mineral, Blue Lizard ZnO 10% + TiO2 8%),
  FDA-active-перечни (Neutrogena Hydro Boost SPF 50, Neutrogena Ultra Sheer
  SPF 110, Banana Boat Ultra Sport, Sun Bum), ретиноиды против растительной
  альтернативы (Medik8 Crystal Retinal 3, Facetheory Bakuchiol, The Inkey List
  Retinol), пороги аллергенов leave-on против rinse-off (Nivea Verzachtende
  Tonic, COSRX Hydrium Cleanser, CeraVe SA Cleanser, Eucerin DermoPure,
  Neutrogena Ultra Gentle), отдельные карточки масс-маркета с EAN,
  «номер линейки ≠ доза»
  (Vichy Liftactiv Serum 10), «sun в INCI ≠ санскрин» (Bioderma Atoderm Body
  Balm) и починенные INCI.
  Классы «SPF для волос без первичного UV-фильтра» (второй карточкой) и
  «кириллический INCI с реальной упаковки» волна **не** закрыла: для них не
  нашлось двух независимых публикаций одного состава — это O-12, а не
  «карточка на одном источнике».
- Вскрыто: D-33 (бакучиол ломал тип на `retinol`), D-34 (коридор не знал про
  ограниченные формы и фильтры), D-35 (`[Nano]` не резолвился в вещество),
  D-36 (кнопка «Развернуть» витрины попадала в список и ломала региональный
  инвариант), D-37 (квоты молча вытесняли закреплённые карточки — введён
  реестр `QA_MATRIX_FORCED_IDS`), D-38 (ретиналь был «эмолентом» и терял ось
  anti_aging), D-39 (гель-крем на эмульсионной паре уезжал в сыворотки),
  D-41 (вывод генератора не проходил `prettier --check`), D-42 (WAF-403
  считался сгнившим источником), D-43 (потолок выборки вешал генератор
  бесконечным циклом и тихонько съедал квоту типа), D-44 (префиксный ключ
  дубля склеивал две разные редакции одного средства), D-45 (кандидат без
  единого внешнего источника занял квоту типа и увеличил остаток провенанса).
- Региональный инвариант: `scripts/qa-regional-probe.ts` собирает независимые
  публикации одного средства (гейт совпадения составов),
  `src/services/qaBrandMatrix.regional.test.ts` требует одинаковых типа, топ-осей
  и балла, плюс согласие автоопределения. Трёхдоменных согласованных публикаций
  в этом корпусе нет ни у одного средства (бренд отдаёт третью публикацию тем же
  текстом или не отдаёт), поэтому фикстура строится на двух доменах, а треть
  добавится, когда появится; сам тест не «зелёный по умолчанию» — пустая
  фикстура падает с подсказкой.

### P3 — сила доказательства вместо «ещё доменов»

- `externalSourceRoles()` делит домены на «издателей этикетки» (бренд, ритейлер,
  регулятор) и «базы»; `evidenceStrength()` даёт `strong | paired-database |
  single | none`. `qa:matrix:validate` печатает разбивку, `provenance.md`
  получает колонку «сила» и список `paired-database` как очередь на
  brand-подтверждение.
- Структурное расхождение публикаций: `sourceDisagreement{missing, extra,
  decision}` переносится в карточку из `refreshed.json`, а `validateMatrix`
  ругается, если карточка называет расхождение текстом в notes и не заполняет
  поле.

### P4 — редакционный ритм

- Еженедельно (`.github/workflows/qa-provenance.yml`): живость записанных
  источников (`qa-add-source --verify`), совпадение составов
  (`qa-refresh-formulas --check`), перечитывание реестра раскрытых чисел
  (`qa-harvest-doses --verify`) и ссылок на акт (`qa-safety-refs --verify`),
  инварианты корпуса (`qa:matrix:validate`) и сверка `provenance.md`
  с корпусом. Мёртвая ссылка красит гейт, страница, закрытая от бота (WAF/403),
  — отдельная видимая строка (D-42).
- Ежеквартально (`.github/workflows/qa-formula-drift.yml`, `30 5 1 1,4,7,10 *`):
  `qa-refresh-formulas.ts --all` переспрашивает и подтверждённые записи, кладёт
  отчёт в артефакт и открывает PR со списком «рынок уехал сюда» — редакции не
  применяются молча, `--apply` остаётся человеком.
- Владельцы остатка: `qa/matrix/provenance.md` (провенанс), `qa/matrix/defects.md`
  (дефекты), `qa/matrix/known-open.json` (то, что харнесс считает разобранным).

### Ритм перепроверки

| Что | Как часто | Команда | Краснеет, если | Владелец остатка |
|---|---|---|---|---|
| живость записанных вторых источников | еженедельно | `qa-add-source.ts --verify --dry-run` | ссылка мертва или состав разойшёлся (WAF — отдельная строка, не флаг) | `qa/matrix/provenance.md`, data team |
| совпадение корпуса с публикацией | еженедельно | `qa-refresh-formulas.ts --check` | подтверждённая редакция больше не печатается на двух доменах | `qa/corpus/refreshed.json`, data team |
| раскрытые числа и ссылки на акт | еженедельно | `qa-harvest-doses.ts --verify`, `qa-safety-refs.ts --verify` | страница больше не печатает цифру/имя вещества | `qa/corpus/doses.json`, `safety-refs.json`, data team |
| инварианты корпуса и закрепления | еженедельно | `npm run qa:matrix:validate` | дубль, битая ссылка, неизвестный тип, закреплённая карточка вне корпуса, неразобранная квота типов/брендов/РФ | `src/data/qaBrandMatrixData.ts`, data team |
| не разъехались ли редакции | еженедельно | сверка `provenance.md` с генератором | файл отчёта расходится с корпусом | `qa/matrix/provenance.md`, data team |
| полный переспрос рынка | ежеквартально | `qa-refresh-formulas.ts --all` (artifact + PR) | — (находки открывают PR, `--apply` остаётся человеком) | владелец workflow: release engineering |
| регрессии анализа | на каждый PR | `npm test`, `npm run qa:matrix` | любое расхождение харнесса или теста | campaign owner |
| самодостаточность коммиченного дерева | на каждый PR | `npm test` (`scripts/tracked-imports.test.ts`) | отслеживаемый файл ссылается на относительный модуль, которого нет в том же коммите (в CI это TS2307, локально — зелёно) | campaign owner |

Рука человека остаётся в двух местах: применение новых редакций (`--apply`) и
курация тех 22 записей, где второй домен больше не публикуется (O-09/D-25,
O-11 по pH, O-12 по незакрытым тонким классам).

## Остаточные WATCH

- **O-02.** Часть эксципиентов без `pregnancySafe` даёт «Нет данных» (49
  предупреждений). Поведение честное, но требует курирования CIR/SCCS.
- **O-03.** Protease в COSING — emollient; ось отшелушивания не выводится.
- **O-04.** `claimCheck = null`, когда в названии нет слова-цели (74 средства).
  UI предлагает выбрать назначение вручную — это не «подтверждение».
- **O-10.** У масел нет отдельной «питательной» оси; Garnier Bio Oil показывает
  только антиоксидант. Зафиксировано, а не замаскировано.
- **O-11 (раскрытые числа).** Цель этапа P1 — 20 карточек с концентрацией и 8
  с pH. По дозам цель закрыта: **21** карточка несёт опубликованную долю
  (13 по активам + 8 по активному перечню UV-фильтров, где американские OTC-средства
  печатают active-перечень). По pH — **3 из 8**, и это проверено двумя
  независимыми способами, а не «не искалось»:
  1. полный прогон `qa-harvest-doses.ts --force` по всем карточкам фиксирует по
     каждой «раскрытых чисел на странице средства нет»;
  2. отдельный инструмент `qa-find-ph.ts` (`npm run qa:ph`) прошёл **все 111
     карточек без pH**: нашёл страницу бренда/ритейлера, сверил состав с
     корпусом по гейту двух доменов и искал число в контексте формулы —
     заявлений о pH найдено **два**: The Ordinary Lactic 10% + HA (домен бренда,
     легализовано, стало третьей карточкой) и Round Lab Birch Pad 5.0–6.0
     (только витрина palacebeauty.com; официального сайта Round Lab для
     сверки не дозвонился: 429/404/JS-оболочка, второй домен отсутствует —
     значит число в корпус **не попало**). Остальные 109 карточек — ноль.
  То, что рынок эти цифры не публикует, — вывод с доказательством, а не
  отговорка: выдумывать их харнесс запрещает обеим сторонам. Путь к закрытию:
  ручная курация по бумажной упаковке/скриншоту бренда. Реестр найденных
  кандидатов с цитатами — `qa/corpus/ph-candidates.json`. Owner: data team.
- **O-12 (незакрытые тонкие классы).** Из шести классов волны P2 закрыты четыре;
  «SPF для волос без первичного UV-фильтра» и «кириллический INCI с реальной
  упаковки» остались без карточки — и оба вывода опираются на прогон,
  а не на оценку:
  - hair-SPF без фильтра: два захода `qa-find-candidates.ts --forbid=<список
    фильтров>` (10 разных средств: Klorane Sun, Wella Invigo Sun, Lolane
    Sun mist, Moroccanoil Sun Care, Bumble Surf, Aussie Sun и др.) — **0
    принятых пар**. У средств, заявляющих защиту волос, фильтр в составе есть
    (потому карточка Aveda и висит с warn «состав защиты не подтверждает»), а
    безфильтровые «sun»-средства не подтверждаются вторым доменом;
  - кириллический INCI: в Open Beauty Facts поле `ingredients_text_ru` для
    наших марок содержит **латинский** INCI («Aqua, Sodium Laureth Sulfate…»)
    — то есть кириллического списка в базе нет; страницы RU-производителей и
    витрин (babushkaagafia.ru, chistaya-liniya.ru, apteka.ru, mixit.ru,
    belita.by) либо не отвечают, либо отдают 432 (антибот), либо отдают
    JS-оболочку без текста состава. Под два независимых домена список,
    напечатанный кириллицей, не найден.
  Инструмент (`qa-find-candidates.ts --require/--forbid=…`) ждёт кандидата;
  врать квоту одной публикацией отказались. Закрыто из остатка P2: карточки
  волн P2 прогнаны через живой браузер (113/113 OK) и сверены с харнессом
  машиной (`qa-matrix-ui-audit.ts`, 663 сравнения). Owner: data team.
- **O-13 (вне репозитория, нужен человек).** Три пункта, которые гейт не
  закроет, потому что они не в коде: (a) API-ключ COSING уже лежит в истории
  (`d408534b`, `f377484e` — предки `origin/main`): требуется ротация, а
  вычистка из истории — это перезапись общего `main` (force-push) без
  односторонних действий; (b) в репозитории GitHub не заданы
  `SUPABASE_ACCESS_TOKEN`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` —
  из-за этого `Deploy to Production` падает на «Plan (dry-run against real
  schema)», и 5 миграций, вошедших в `99146f76…1852c0e1`, к продакшен-БД не
  применены; значения есть в локальном `.env`. (c) Dependabot сообщает
  49 уязвимостей (19 high, 24 moderate, 6 low) на default branch, `npm audit`
  в сборочной копии — 35 (8 high). CI при этом зелёный: `Lint & Unit Tests` и
  `E2E Tests (Chromium)` — success на `0e82bb69` (run 41688930744), включая
  129 e2e-тестов. Owner: release engineering / владелец проекта. Подробности —
  D-48…D-55 в `qa/matrix/defects.md`.
- **D-25 (остаток O-09).** 6 записей по-прежнему без внешнего источника:
  Vichy Dercos Neogenic, Art&Fact Peptide Cream, Mixit ×3, COSRX AC Collection
  Blemish Spot Cream. Это ровно тот перечень, что разборан в D-25: он держится
  вручную-курируемыми записями и явным allowlist'ом в генераторе — автоматически
  подобранный кандидат без внешнего источника больше не занимает место в
  корпусе (D-45). Их формулы публикуются только на JS-страницах брендов или
  на ритейлерах, закрывающих bots (goldapple 403) — то есть курация возможна
  только руками по бумажной упаковке/скриншоту, а не проверкой по сети.
  Ещё 16 записей остаются `single-source` по той же причине одной редакции.
  По всем 22 — перечень с причиной и ближайшим непринятым доменом:
  `qa/matrix/provenance.md` (генератор `scripts/qa-provenance-report.ts`).
  Отдельный случай: пара источников It's A 10 Miracle Leave-In закрыта
  WAF-челленджем (strawberryNet отдаёт 403) — ссылка жива, но машинно не
  перечитывается; гейт показывает это отдельной строкой, а не красным
  флагом и не молчаливой удачей записи (D-42). Owner: data team.
- **O-06.** Исторический долг автоопределения на полном каталоге
  (`audit:autodetect`): с названием — 80% верно и 12% уверенная ошибка
  (было 47%/27%); только по INCI — 42% верно. Вне 93-средного корпуса.

## Гейты

- `npm run lint` (tsc + eslint `--max-warnings 0`) — OK; `npm run lint:scripts` — OK;
  `npx prettier --check` на затронутых файлах — OK (вывод генератора корпуса
  теперь сам прогоняется через prettier, D-41).
- `npm test` — **201 файл / 2790 тестов**, все pass. Тяжёлым тестам на реальных
  формулах поднят `testTimeout` до 20 с: модуль разбора декодирует весь COSING
  в каждый воркер, и в полном прогоне на 200 файлов дефолтные пять секунд ловили
  не ошибку, а нехватку CPU (в изоляции те же тесты укладываются в 2 с; проверки
  не ослаблены — изменён только часовой лимит).
- `npm run validate:data` — 744 записи, валидно.
- `npm run audit:coverage` — 30 233 позиции INCI, 0 неразознанных.
- `npm run audit:autodetect` — 80% верно с названием (12% уверенная ошибка),
  42% только по INCI; исторический долг зафиксирован в O-06.
- `npx tsx scripts/check-i18n-parity.ts` — **2755 ключей RU / 2755 EN**, паритет OK.
- `npm run qa:corpus` — генератор выходит 0 и сам проверяет инварианты покрытия
  (23 типа ≥3, 20 брендов ≥3, РФ ≥15, корпус ≥90): незакрытая квота = код 1 (D-43).
- `npm run qa:matrix:validate` — 0 ошибок данных, 23/23 типов, строки провенанса
  (91 / 16 / 6), силы доказательства, раскрытых чисел и реестра закрепления.
- `npm run qa:matrix` — **113/113 PASS** (18 проверок на средство).
- `npx tsx scripts/qa-add-source.ts --verify --dry-run` — живость и совпадение всех
  записанных вторых источников: **24 проходят порог**, 1 запись вне машинной
  сверки (WAF-403, D-42), 4 записи реестра — кандидаты вне выборки (не ошибка).
- `npx tsx scripts/qa-refresh-formulas.ts --check` — обновлённые формулы: каждая
  подтверждена ≥2 независимыми доменами и совпадает с корпусом.
- `npx tsx scripts/qa-harvest-doses.ts --verify` — раскрытые числа и pH
  перечитаны со страниц-источников, потерь нет (три pH-заявления подтверждены
  заново, включая новое — 3.60–3.80 с официальной страницы The Ordinary).
- `npm run qa:ph` — поиск опубликованного pH по всем карточкам без него:
  111 карточек → 2 заявления, 1 принято (домен бренда), 1 отклонено за
  отсутствием второго домена; реестр с цитатами —
  `qa/corpus/ph-candidates.json`.
- `npx tsx scripts/qa-safety-refs.ts --verify` — **31/31** ссылки на акт живы и
  по-прежнему печатают имя вещества.
- `npx tsx scripts/qa-provenance-report.ts` — `qa/matrix/provenance.md`:
  91 / 16 / 6 с причиной по каждой незакрытой записи плюс колонка «сила»
  и очередь `paired-database`.
- `npm run qa:matrix:ui` — **113/113 OK**: живой Chromium (dev-сервер на 5173),
  для каждой карточки выбор типа → вставка INCI → «Анализировать» → раскрытие
  состава → вкладка «Профиль средства», скриншоты 390 и 1280 px, дамп текста.
- `npm run qa:matrix:ui:audit` — **663 сравнения экрана и харнесса, 0
  расхождений**: балл «Итог для вас» == `score` из `analysis.json`, «N
  компонентов» == число позиций разбора, счётчик нераспознанных == вердикту
  `resolution`, «Стоп-лист»/«Осторожно» только там, где их требует реестр,
  каждая раскрытая цифра видна в тексте, скриншоты на месте, следов
  сломанного рендера нет. Парсеры сверки закреплены тестом с негативным
  контролем: непрочитанная формулировка даёт NaN, а не молчаливый ноль (D-46).
- `npx playwright test e2e/critical-path-1-analysis.spec.ts` — **40 passed**
  (5 браузерных проектов, 1.1 мин).

## Артефакты

`qa/matrix/<бренд>/<средство>/`: `verdict.md`, `visible-text.md`, `text-audit.md`,
`visible-text-ui.md`, `analysis.json`, `screenshot-desktop.png`, `screenshot-mobile.png`.
Сводки: `qa/matrix/results.json`, `report-auto.md`, `known-open.json` (пуст —
открытых пунктов, скрывающих падения, нет).
Провенанс: `qa/corpus/second-sources.json` (принятые вторые источники),
`qa/matrix/provenance.md` (tier по каждому средству и причина остатка),
`qa/corpus/second-source-report.json` (все кандидаты и причины отказа),
`qa/corpus/source-aliases.json` (поисковые имена), `qa/corpus/source-candidates.json`
(ручные кандидаты на сверку).

Что из этого в git, а что нет (зафиксировано в `.gitignore`, 03.11.2026): дерево
`qa/matrix/<бренд>/**` и `qa/matrix/results.json` — вывод прогона, 1077 файлов /
37,4 МБ, пересоздаются командами `npm run qa:matrix` и `npm run qa:matrix:ui`; в
истории остаются человеческие выводы (`report.md`, `defects.md`, `provenance.md`,
`baseline.md`, `report-auto.md`, `known-open.json`) и входные данные корпуса
(`qa/corpus/*.json`, 42 файла). Почему не коммитить: машинный вывод добавлял
в историю десятки мегабайт за каждую пересъёмку и прятал среди 769 пунктов
реальные изменения.

Браузерная проверка реального пути (не только Playwright-скрипт): Round Lab
1025 Dokdo Toner, выбран тип «Тоник», вставлен INCI, нажата кнопка
«Анализировать»; итог **8/10**, заголовок «Увлажняющий тонер», 16 компонентов.
Скриншот: `qa/matrix/browser-proof-roundlab.png` (PNG в .gitignore).

## Матрица 93 средств

| Бренд | Средство | Тип | Балл | Статус | OPEN / предупреждения |
|---|---|---|---:|---|---|
| Round Lab | 1025 Dokdo Toner | toner | 8 | PASS | claim, pregnancy |
| Skin1004 | Madagascar Centella Toning Toner | toner | 9 | PASS | claim, pregnancy |
| COSRX | AHA/BHA Clarifying Treatment Toner | toner | 8 | PASS | claim |
| Librederm | Гиалуроновая сыворотка-активатор увлажняющая | serum | 7 | PASS | — |
| Librederm | Гиалуроновый крем для лица, шеи и области декольте | cream | 7 | PASS | resolution, claim, pregnancy |
| Librederm | Витамин С интенсивная антивозрастная сыворотка для лица | serum | 6 | PASS | resolution |
| Celimax | The Real Noni Energy Ampoule | serum | 9 | PASS | claim, pregnancy |
| Avène | Tolérance Control Soothing Skin Recovery Cream | cream | 5 | PASS | resolution, claim, pregnancy |
| Uriage | Roséliane Anti-Redness Cream | cream | 7 | PASS | claim, pregnancy |
| Uriage | Eau Thermale Water Cream | cream | 7 | PASS | claim |
| Natura Siberica | Oblepikha C-Berrica Vitamin C Ultra Glow Face Pads | pads | 7 | PASS | archetype, claim, pregnancy |
| Natura Siberica | Oblepikha Mask For Severely Damaged Hair | hair_mask | 8 | PASS | resolution, claim |
| Art&Fact | Salicylic Acid 2% + Zinc Oxide 0.5% (spot treatment) | spot_treatment | 8 | PASS | resolution |
| The Ordinary | 100% Organic Cold-Pressed Rose Hip Seed Oil | face_oil | 6 | PASS | type-routing, claim, pregnancy |
| COSRX | Galactomyces 95 Tone Balancing Essence | essence | 9 | PASS | claim |
| The Ordinary | Retinol 0.5% in Squalane | retinol | 9 | PASS | — |
| Vichy | Normaderm S.O.S. Acne Rescue Spot Corrector | spot_treatment | 8 | PASS | claim, pregnancy |
| OGX | Renewing + Argan Oil of Morocco Penetrating Oil | hair_oil | 5 | PASS | resolution, claim, pregnancy |
| Moroccanoil | Protect & Prevent Spray | hair_spf | 8 | PASS | claim |
| Bumble and Bumble | Hairdresser's Invisible Oil Heat/UV Protective Primer | hair_spf | 5 | PASS | claim, pregnancy |
| The Inkey List | Caffeine Stimulating Scalp Treatment | scalp_care | 9 | PASS | claim, pregnancy |
| L'Oréal Paris | L'Oreal Elvive Total Repair 5 Shampoo | shampoo | 4 | PASS | resolution, claim |
| L'Oréal Paris | Loreal Pure-Claly Mask Clear & Comfort | mask | 5 | PASS | resolution, claim, pregnancy |
| L'Oréal Paris | L’Oréal Paris Elseve 3 Mucizevi Kil Banyo Öncesi Kil Maskesi | hair_mask | 3 | PASS | resolution, claim |
| Garnier | Garnier Whole Blends - Coconut & Cocoa Butter Smoothing Shampoo | shampoo | 5 | PASS | claim |
| Garnier | SkinActive Micellar Foaming Face Wash | cleanser | 5 | PASS | claim, pregnancy |
| Garnier | Whole Blends Honey Treasures Repairing Conditioner | conditioner | 6 | PASS | resolution, claim, pregnancy |
| Nivea | Nivea Sheet Mask Urban Skin Detox | mask | 5 | PASS | claim, pregnancy |
| Nivea | NIVEA SUN Hassas Anında Koruma Güneş Alerjisine Karşı Sprey SPF 50+ | spf | 10 | PASS | — |
| Nivea | 3in1 shower, Shampoo & conditioner | shampoo | 5 | PASS | resolution, claim, pregnancy |
| CeraVe | CeraVe Hydrating Cleanser | cleanser | 8 | PASS | pregnancy |
| CeraVe | CeraVe Moisturising Cream | cream | 9 | PASS | pregnancy |
| CeraVe | Foaming Facial Cleanser | cleanser | 7 | PASS | resolution, claim, pregnancy |
| Neutrogena | Alcohol-Free Toner | toner | 7 | PASS | claim, pregnancy |
| Neutrogena | Hydro Boost Water Gel Lotion SPF 50 | spf | 7 | PASS | resolution |
| Neutrogena | Stubborn Texture Niacinamide Serum | serum | 9 | PASS | claim |
| Round Lab | Birch Juice Moisturizing Sunscreen SPF50+ PA++++ | spf | 10 | PASS | pregnancy |
| Round Lab | Birch Juice Moisturizing Pad | pads | 9 | PASS | archetype, pregnancy |
| Skin1004 | Madagascar Centella Hyalu-Cica Water-Fit Sun Serum | spf | 10 | PASS | pregnancy |
| Skin1004 | Skin1004 Madagascar Centella Ampoule | serum | 8 | PASS | claim |
| Celimax | Celimax The Vita-A Retinol Shot (serum) | retinol | 9 | PASS | — |
| Celimax | Celimax Ji Woo Gae Blemish Toner Pads | pads | 6 | PASS | resolution, archetype, claim |
| COSRX | BHA Blackhead Power Liquid | exfoliant | 8 | PASS | claim |
| COSRX | One Step Original Clear Pad | pads | 9 | PASS | resolution, archetype, claim |
| Beauty of Joseon | Ginseng Essence Water | essence | 8 | PASS | claim, pregnancy |
| Beauty of Joseon | Dynasty Cream | cream | 8 | PASS | claim, pregnancy |
| Beauty of Joseon | Beauty of Joseon Revive Eye Serum | eye_cream | 8 | PASS | resolution, claim |
| La Roche-Posay | Cicaplast Baume B5 SPF50 | spf | 10 | PASS | — |
| La Roche-Posay | Lipikar Eczema Soothing Relief Cream | cream | 8 | PASS | resolution, claim, pregnancy |
| La Roche-Posay | Toleriane Double Repair Face Moisturizer UV SPF 30 | spf | 10 | PASS | resolution |
| Vichy | Dercos Anti-Dandruff Shampoo | shampoo | 5 | PASS | claim |
| Vichy | Vichy Dercos Neogenic Scalp Serum | hair_serum | 6 | PASS | resolution, claim, pregnancy |
| Bioderma | Sensibio H2O | cleanser | 7 | PASS | claim |
| Bioderma | Hydrabio Serum | serum | 7 | PASS | claim |
| Bioderma | Sébium Sensitive | cream | 7 | PASS | claim |
| Avène | Intense Protect 50+ | spf | 9 | PASS | resolution, pregnancy |
| Avène | Cicalfate Repairing Protective Cream | cream | 6 | PASS | resolution, claim, pregnancy |
| Uriage | Xémose Anti-Itch Soothing Cream | cream | 8 | PASS | claim, pregnancy |
| Natura Siberica | Natura Siberica Oblepikha Shampoo | shampoo | 6 | PASS | resolution, claim, pregnancy |
| Art&Fact | Art&Fact Niacinamide 5% + Zinc PCA | serum | 9 | PASS | type-routing, claim |
| Art&Fact | Art&Fact Peptide Cream | cream | 9 | PASS | claim |
| Mixit | Mixit Hydrating Sheet Mask | mask | 8 | PASS | — |
| Mixit | Mixit Eye Care Peptide Cream | eye_cream | 9 | PASS | claim |
| Mixit | Mixit Hyaluronic Acid Serum | serum | 8 | PASS | claim |
| Vitex | Скраб-актив для кожи головы обновляющий | scalp_scrub | 5 | PASS | claim, pregnancy |
| Vitex | Мусс-гель для укладки волос High Style | styling | 5 | PASS | claim, pregnancy |
| Vitex | Гель для укладки волос Super Strong Wet Effect | styling | 4 | PASS | claim, pregnancy |
| Some By Mi | Some By Mi AHA-BHA-PHA 30 Days Miracle Toner | toner | 8 | PASS | claim |
| A'pieu | Cicative Boosting Toner | toner | 4 | PASS | claim, pregnancy |
| L'Oréal Paris | L'Oreal Revitalift Filler Eye Cream 30ml | eye_cream | 7 | PASS | resolution, claim, pregnancy |
| The Ordinary | The Ordinary AHA 30% + BHA 2% Peeling Solution | exfoliant | 8 | PASS | — |
| L'Oréal Paris | L'Oréal Paris Revitalift %5 Saf Glikolik Asit Peeling Etkili Tonik | exfoliant | 8 | PASS | — |
| The Ordinary | 100% Plant-Derived Squalane | face_oil | 7 | PASS | type-routing, claim |
| Garnier | Garnier Bio Facial Oil Lavanding 30ml | face_oil | 5 | PASS | claim, pregnancy |
| COSRX | COSRX Advanced Snail 96 Mucin Power Essence | essence | 8 | PASS | claim, pregnancy |
| CeraVe | CeraVe Retinol Serum Tegen Post-Acne Vlekjes | retinol | 8 | PASS | claim |
| COSRX | COSRX AC Collection Blemish Spot Cream | spot_treatment | 9 | PASS | resolution |
| Olaplex | Olaplex No.5 Bond Maintenance Conditioner | conditioner | 5 | PASS | claim, pregnancy |
| Redken | Redken Acidic Bonding Concentrate Conditioner | conditioner | 5 | PASS | claim, pregnancy |
| Shea Moisture | Shea Moisture Manuka Honey & Mafura Oil Hair Masque | hair_mask | 8 | PASS | claim, pregnancy |
| John Frieda | John Frieda Frizz Ease Extra Strength Serum | hair_serum | 5 | PASS | claim, pregnancy |
| The Ordinary | The Ordinary Multi-Peptide Serum for Hair Density | hair_serum | 9 | PASS | claim, pregnancy |
| The Ordinary | 100% Organic Argan Oil | hair_oil | 6 | PASS | type-routing, claim |
| Moroccanoil | Moroccanoil Treatment Light | hair_oil | 4 | PASS | type-routing, claim, pregnancy |
| K18 | K18 Leave-In Molecular Repair Hair Mask | leave_in | 6 | PASS | claim, pregnancy |
| It's A 10 | It's A 10 Miracle Leave-In Product | leave_in | 4 | PASS | claim |
| Olaplex | Olaplex No.6 Bond Smoother | leave_in | 7 | PASS | claim, pregnancy |
| Nioxin | Nioxin Scalp + Hair Treatment System | scalp_care | 9 | PASS | claim, pregnancy |
| The Inkey List | The Inkey List Salicylic Acid Scalp Treatment | scalp_care | 9 | PASS | claim |
| Aveda | Aveda Sun Care Protective Hair Veil | hair_spf | 5 | PASS | type-routing, claim |
| Living Proof | Living Proof Full Thickening Mousse | styling | 4 | PASS | claim |
| Briogeo | Briogeo Scalp Revival Charcoal Scrub | scalp_scrub | 6 | PASS | resolution, claim, pregnancy |
| Christophe Robin | Christophe Robin Cleansing Purifying Scrub with Sea Salt | scalp_scrub | 3 | PASS | claim |


Полные предупреждения и OPEN — в `report-auto.md`.

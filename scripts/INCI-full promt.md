INCI Analyzer — Полный вводный промт для IDE-агента
1. ЧТО ЭТО ЗА ПРОЕКТ
INCI Analyzer — это PWA-приложение для анализа косметических составов. Пользователь сканирует этикетку (OCR через Tesseract.js), штрих-код (html5-qrcode) или вводит INCI-состав вручную — и получает мгновенную детальную оценку: скоринг 0–100, разбор каждого ингредиента, детекция конфликтов/синергий, комедогенность, UV-фильтры, эндокринные дизрапторы, соответствие типу кожи, и структурированный отчёт.Ключевая архитектура: Весь анализ работает локально в браузере — ноль сетевых запросов для анализа ингредиентов. База из 36,518 ингредиентов COSING 2026 (EU Commission) хранится в PWA-бандле. Supabase используется только для auth, профилей, истории, косметички и прогресса.
Технологический стек:
Vite 6 + React 19 + TypeScript 5.8	Сборка, code-splitting, PWA (vite-plugin-pwa)
Tailwind CSS 4	CSS-переменные, тёмная/светлая тема
Zustand 5	Глобальное состояние, persist в localStorage
Supabase JS 2	Auth, Storage, Edge Functions (НЕ для ингредиентов!)
Tesseract.js 5	OCR в браузере
html5-qrcode	Barcode/QR сканер
Motion 12 (framer-motion)	Анимации
Lucide React	Иконки (tree-shakeable)
react-router-dom 6	Навигация, lazy loading
Vitest 4	Юнит-тесты (22/22 pass)
Playwright	E2E тесты

2. ЭКРАНЫ И ИХ ФУНКЦИОНАЛЬНОСТЬ
2.1 Onboarding (OnboardingScreen.tsx, 793 строки)
Маршрут: Показывается один раз при первом запуске (или при mini-onboarding из Profile).Слайды (8 шагов):
1.Приветствие — что умеет приложение
2.Профиль — имя, возраст, пол, тип кожи (normal/dry/oily/combination/sensitive), чувствительность (low/medium/high), беременность, строгий режим, аллергены
3.Персонализация (кожа) — выбор целей (anti-aging, hydration, brightening, acne, soothing, barrier)
4.Персонализация (волосы) — тип (straight/wavy/curly/coily), толщина (fine/medium/thick), густота, пористость (low/medium/high), тип скальпа, curl type (2A-4C), окрашенные
5.Проблемы волос — рост, перхоть, ломкость, сухость, жирность, пушистость, объём, секущиеся кончики
6.Обзор возможностей
7.Согласие — чекбоксы: Privacy Policy, Terms of Service, медицинский дисклеймер
8.Финализация — completeOnboarding() → navigates to Home

Данные сохраняются через updateProfile() → Zustand → localStorage + Supabase sync.

2.2 Home (HomeScreen.tsx, 234 строки)
Маршрут: / (root)Что показывает:
Заголовок "INCI Analyzer" + кнопка поиска (→ /search)
Два главных карточки: Face Care (персиковая) и Hair Care (голубая) — ведут к SubcategoryScreen
Quick Start — "Универсальный анализ" → сразу на InputScreen
Персональные заметки — на основе профиля (тип кожи, concerns, беременность, чувствительность)
Tip of the day — карусель советов (i18n, Fisher-Yates shuffle по дню года)

2.3 Input (InputScreen.tsx, ~600 строк)
Маршрут: /inputТри способа ввода:
Ручной — textarea, пользователь вставляет INCI-список (через запятую/точку с запятой/перенос строки)
OCR (фото) — PhotoScannerModal → Tesseract.js → нормализация через normalizeInci()
Штрих-код — ScannerModal → html5-qrcode → запрос к OpenFoodFacts API → fallback на ручной ввод
После ввода:
autoDetectProductType(rawComposition) — определяет тип продукта по ключевым словам (spf, cleanser, serum, cream, etc.)
Пользователь может выбрать тип вручную из списка подкатегорий
Вызывается analyzeProductLocally() → результат сохраняется в setCurrentAnalysis() → навигация на ResultScreen
2.4 Result (ResultScreen.tsx, ~400 строк)
Маршрут: /resultГлавный экран результата анализа. Показывает:
Overall Score — круговой индикатор 0–100, цветовой код (красный/жёлтый/зелёный)
Algorithm Verdict (flash_verdict) — "За 5 секунд" вердикт из structuredReport
Product Profile — archetype (e.g. "Увлажняющий тонер"), action axes (hydration/barrier/antioxidant/etc. с силой 0-3), flags, bestFor/avoidIf
Score Breakdown — 4 оси: Качество состава (40 pts), Соответствие типу (15 pts), Безопасность, Прозрачность
Ingredients List — каждый ингредиент с рейтингом (good/warning/bad/unknown), функциями, позицией
Comedogenic Card — flagged ingredients с рейтингом 0–5
UV Filter Card — поколение фильтров (1=legacy, 2=acceptable, 3=modern), UVA/UVB покрытие, reef-safe
Fungal Acne Card — безопасность для Malassezia-prone skin
Endocrine Card — дизрапторы с severity
Concentration Card — обнаруженные %, маркетинговые дозы (trace amount)
Conflicts & Synergies — обнаруженные пары конфликтов/синергий
Structured Report — findings (✅/⚠️/❌/💡), skin_match (кому подходит), conclusion
Next Steps — рекомендации
Кнопки: Сохранить в историю, Добавить в косметичку, Поделиться
2.5 Cosmetic Bag (CosmeticBagScreen.tsx, 700+ строк)
Маршрут: /cosmeticbagУмная косметичка — центральная фича для управления рутиной.Основные возможности:
AM/PM/Both/Shelf — распределение продуктов по времени суток
Drag & Drop — ручная сорировка порядка нанесения
Add Product Modal — добавление из истории, ввод нового, или из шаблона Wizard
Edit Product Modal — редактирование
Archive — пометить как закончившийся
Expiry tracking — срок годности
Scenarios — несколько рутин ("Основная", "Летняя", etc.)
Routine Analysis (analyzeRoutineWithProfile):
analyzeRoutineInline() — быстрый sync анализ:
Конфликты между продуктами (ретиноид+кислоты, BPO+ретинол, витамин C+ниацинамид)
Синергии (ниацинамид+HA, пептиды+ретинол)
Missing steps (нет cleanser/SPF/moisturizer/serum)
Duplicate actives
Health indicator (green/yellow/red)
analyzeRoutineWithProfile() — расширенный async анализ с учётом профиля:
Allergy check — аллергены пользователя в ингредиентах
Pregnancy check — небезопасные при беременности (ретиноиды, салициловая кислота, etc.)
Concentration + sensitivity — высокие концентрации для чувствительной кожи
Skin type fit — советы для жирной/сухой/чувствительной кожи
Concern coverage — покрытие целей пользователя (acne, aging, brightening, etc.)
Weekly schedule — расписание по дням (чередование ретинол/кислоты, rest days)
Seasonal notes — зима/весна/лето/осень советы
Hair routine analysis — отдельный анализ для волос (analyzeHairRoutine)
pH conflicts — cleanser + acid actives
Profile warnings (critical/warning/info severity)
Routine Wizard:
Подбор рутины по целям (hydration, anti-aging, acne, brightening, barrier repair)
Шаблоны с placeholder-продуктами → replaceWizardPlaceholders()
2.6 Progress / Spirit AI (ProgressScreen.tsx, 386 строк)
Маршрут: /progressДва таба:Spirit AI (чат-ассистент):
Чат с AI-ассистентом о косметике и уходе
askSpiritAssistant() — отправляет prompt + profile + cosmetic bag + seasonal notes + routine analysis
Streaming response (chunked)
Quick Prompts — быстрые вопросы ("Что в моей рутине?", "Какие конфликты?", etc.)
Context-aware: Spirit знает текущую рутину, профиль, сезон
Fallback для гостей
Progress Diary:
Дневник ухода с оценкой настроения кожи (moodScore), symptom level
Фото-дневник
Trending графики
Привязка к анализам
2.7 History (HistoryScreen.tsx, ~300 строк)
Маршрут: /history
Список всех анализов с группировкой по дате
Поиск по названию продукта
Фильтры (face/hair, score range)
Bulk-удаление
Переход на ResultScreen для повторного просмотра
Синхронизация с Supabase при авторизации
2.8 Profile (ProfileScreen.tsx, ~400 строк)
Маршрут: /profileРедактирование профиля:
Имя, возраст, пол
Тип кожи, чувствительность, беременность, строгий режим
Цели (concerns)
Аллергии (ручной ввод через запятую)
Hair profile (все поля: тип, толщина, густота, пористость, скальп, curl, окрашенные, concerns)
Язык (ru/en), тема (light/dark/system)
PIN-lock (вкл/выкл, хэш, timeout 5/15 мин)
Уведомления, haptics
Концентрация (percent/ratio/ppm)
Показать/скрыть unknown ingredients
Подписки:
Free (10 анализов/мес)
Pro (безлимит, 50 ⭐/мес)
Premium (безлимит + AI советы, 100 ⭐/мес)
Оплата через Telegram Stars
Экспорт данных, Delete account, Logout
2.9 Search (SearchScreen.tsx, ~350 строк)
Маршрут: /search
Поиск ингредиентов в базе COSING (fuzzy search через searchIngredientFuzzy())
Переход на IngredientDetailScreen
2.10 Ingredient Detail (IngredientDetailScreen.tsx, ~350 строк)
Маршрут: /ingredient/:name
Детальная карточка ингредиента из COSING:
INCI name, CAS number, функции
Рейтинг (good/warning/bad), категория
Comedogenic, allergen, endocrine disruptor, pregnancy safe
Annex info (если есть)
Skin type fit, hair type fit
Conflicts, synergies
2.11 Comparison (ComparisonScreen.tsx, ~250 строк)
Маршрут: /compare
Сравнение двух анализов из истории
compareProductsLocally() — совместимость, конфликты, синергии
Action plan (разнести на утро/вечер, etc.)
2.12 Admin (AdminScreen.tsx, ~450 строк)
Маршрут: /admin (только для admin)
Мониторинг пользователей
Аудит-лог
Управление контентом
2.13 Shared Analysis (SharedAnalysisScreen.tsx, ~150 строк)
Маршрут: /shared/:id
Deep link для шаринга анализа
Загрузка из Supabase, отображение результата
3. КАК РАБОТАЕТ АНАЛИЗАТОР
Pipeline анализа:
Пользователь вводит INCI-список
        ↓
normalizeInci() — парсинг, очистка (убрать скобки, %, звёздочки)
        ↓
resolveIngredientsByNames() → cosingResolver.ts
        ↓ (для каждого ингредиента)
1. normalize → lowercase, trim → exact lookup в cosing-index.json (O(1))
2. Если не найден → fuzzy match (Levenshtein ≤2 для коротких, ≤3 для длинных)
3. Если не найден → null (rating = "unknown")
        ↓
compactToResolved() — преобразование compact формата → ResolvedIngredient
  (category mapping, function mapping, UV filter generation, hair functions,
   skin type fit, hair type fit, scalp type fit, porosity fit,
   conflict detection, synergy detection, comedogenic, safety flags)
        ↓
calculateOverallScore() — скоринг:
  1. Quality (40 pts) = (good - bad*2 - warn*0.5) / total * 40
  2. Type Fit (15 pts) = hasRequired/required.length * 15 - hasUnwanted * 5
  3. Safety = pregnancy check, sensitivity check
  4. Transparency (10 pts) = known/total * 10
  Final = score * 0.7 + (goodCount/total) * 30
        ↓
generateStructuredReport() — flash_verdict, findings, skin_match, conclusion
generateProductProfile() — archetype, action axes, flags, bestFor/avoidIf
        ↓
Conflict/Synergy detection — попарная проверка conflicts/synergies из DB entries
        ↓
Warnings — pregnancy, sensitivity, comedogenic high, endocrine, allergen
        ↓
Result: AnalysisResult (полный объект с score, ingredients, scales, conflicts, synergies, etc.)
Product Type Expectations (19 типов):
PRODUCT_TYPE_EXPECTATIONS в localAnalysisService.ts:
Face: cleanser, face-wash, toner, serum, essence, ampoule, cream, eye-cream, mask, spf
Hair: shampoo, conditioner, hair_mask, hair-oil, hair-serum, leave_in, scalp_care
universal — fallback
Каждый тип имеет required, nice, unwanted функции.

4. COSING 2026 — ЛОКАЛЬНАЯ БАЗА ДАННЫХ
Файлы:
Файл	Размер	Записей	Описание
src/data/cosing.json	10.4 MB	36,518	Компактный формат (short keys)
src/data/cosing-index.json	1.8 MB	49,859	Index: name/alias/CAS → array index
src/data/annexes.json	284 KB	3,858	Annex II–VI regulatory data
Compact Format (cosing.json):
{
  "n": "NIACINAMIDE",           // INCI name
  "cas": "98-92-0",             // CAS number
  "fn": ["SKIN CONDITIONING"],  // COSING functions (raw)
  "cat": "active",              // mapped category (18 categories)
  "rat": "good",                // rating: good | warning | bad
  "ann": "",                    // annex entry or ""
  "mc": "",                     // max concentration
  "alg": false,                 // allergen
  "edc": false,                 // endocrine disruptor
  "cmd": 0,                     // comedogenic 0-5
  "psa": true,                  // pregnancy safe
  "dsc": "Витамин B3..."       // description
}
Resolution Pipeline (cosingResolver.ts, 684 строки):
Exact match — O(1) в cosing-index.json
Fuzzy match — Levenshtein distance (max 2 для коротких имён, 3 для длинных), confidence 0.7
Alias protection — первичные INCI-имена защищены от перезаписи алиасами (AQUA/WATER fix)
In-memory cache — LRU cache (1000 entries) для повторяющихся запросов
Rating Logic (build-cosing-json.ts):
bad: Annex II (prohibited), endocrine disruptors, mercury, hydroquinone
warning: Annex III (restricted), EU fragrance allergens (28 шт.), harsh surfactants (SLS/SLES), fragrance-only (PERFUMING без primary non-fragrance function)
good: всё остальное
Category Mapping (79 COSING functions → 18 categories):
humectant, antioxidant, uv_filter, preservative, colorant, fragrance, surfactant, emulsifier, emollient, soothing, additive, hair_conditioner, film_former, solvent, chelating, reducing, denaturant, abrasive + peptide, silicone, active (по keywords)
Annexes (annexes.json):
Annex II: 2,429 запрещённых веществ
Annex III: 969 ограниченных (с max% и warnings)
Annex IV: 252 разрешённых красителя
Annex V: 175 разрешённых консервантов
Annex VI: 33 разрешённых UV-фильтра
Conflict & Synergy Rules (в cosingResolver.ts):
8 Conflict Rules:
Retinoids + Acids (pH incompatibility)
Vitamin C + Niacinamide (reduced efficacy at low pH)
BPO + Retinoids (BPO oxidizes retinoids)
Retinoids + Vitamin C (pH conflict)
AHA/BHA + Retinoids (double exfoliation)
Copper Peptides + Vitamin C (copper inactivates ascorbic acid)
Copper Peptides + Strong Actives (degrades peptide complex)
Niacinamide + Vitamin C (flushing at high concentrations)
10 Synergy Rules:
Niacinamide + HA (hydration + barrier)
Vitamin C + E + Ferulic (antioxidant photoprotection)
Ceramide + Cholesterol + Fatty Acid (triple lipid barrier)
Retinol + Peptides (peptides soothe retinoid irritation)
Retinol + HA/Panthenol (hydration buffers irritation)
Niacinamide + Ceramide/Peptide (barrier + anti-aging)
BHA + Niacinamide (pores + anti-inflammatory)
HA + Ceramide/Squalane (hydration + barrier sealing)
AHA + HA/Ceramide (exfoliation + repair)
Zinc + Niacinamide + BHA (acne-fighting trio)
Build Scripts:
npx tsx scripts/build-cosing-json.ts   # → cosing.json + cosing-index.json
npx tsx scripts/build-annexes-json.ts  # → annexes.json
PWA Build:
COSING data изолирован в отдельный chunk cosing-data (12.8 MB, gzip: 1.9 MB)
maximumFileSizeToCacheInBytes: 15 MB
ingredientDbService chunk: всего 10.56 KB (thin wrapper)
Total PWA precache: 95 entries, 15.5 MB
5. ТЕКУЩЕЕ СОСТОЯНИЕ ПРОЕКТА (Где мы сейчас)
Выполнено (COSING Migration Phase 2):
✅ Task 1: COSING JSON data built — 36,518 entries, index with alias protection, annexes.json
✅ Task 2: cosingResolver.ts — full local resolution, zero network requests, 22/22 tests pass
✅ Task 3: Analysis rules improved — 8 conflicts, 10 synergies, PWA build fixed, AQUA/WATER fix, GLYCERIN rating fix
✅ README.md и ROADMAP.md обновлены под новую архитектуру
Ключевые файлы:
Файл	Строк	Роль
src/services/cosingResolver.ts	684	Главный resolver: exact → fuzzy → cache
src/services/ingredientDbService.ts	87	Thin wrapper → cosingResolver (backward compat)
src/services/localAnalysisService.ts	1032	Весь анализ: scoring, conflicts, cosmetic bag, comparison
src/services/routineProfileAnalysis.ts	465	Routine + profile: allergies, pregnancy, weekly schedule, seasonal
src/services/reportBuilder.ts	328	Structured report + product profile
src/services/autoDetectProductType.ts	113	Автоопределение типа продукта
src/services/hairRoutineAnalysis.ts	~?	Анализ волос
scripts/build-cosing-json.ts	403	Build COSING JSON
scripts/build-annexes-json.ts	323	Build Annexes JSON
src/store/appStore.ts	841	Zustand store: всё состояние
src/types.ts	669	Все TypeScript типы
src/i18n.ts	~2000+	Полная локализация ru/en
6. ЧТО НУЖНО ДЕЛАТЬ (Remaining Tasks)
Из COSING-First плана (.qoder/plans/COSING-First_Architecture_dfe42b2c.md):
Task 4: Supabase Schema (Auth-Only) — НЕ ВЫПОЛНЕН
Создать новую минимальную Supabase schema: user_profiles, user_routines, user_analyses, product_ratings, admin_audit_log
RLS policies
Миграции в supabase/migrations/
Целевой размер: ~40 MB на 7000 пользователей (вместо 790 MB)
Task 5: Миграция Frontend — ЧАСТИЧНО ВЫПОЛНЕН
localAnalysisService.ts всё ещё использует await resolveIngredientsByNames() (async) — хотя cosingResolver работает синхронно. Можно сделать sync для performance
routineProfileAnalysis.ts — переписать без Supabase зависимостей
Offline-first UX — убрать loading spinners для анализа (данные локальные, ответ мгновенный)
Task 6: Verification и тестирование — ЧАСТИЧНО ВЫПОЛНЕН
✅ 22/22 unit tests pass (cosingResolver)
❌ End-to-end тесты с реальными составами не проведены
❌ Spot-checks для trendy ингредиентов (PDRN, spicules, exosomes) не проверены
❌ Annex cross-checks не верифицированы полностью
Task 7: Deployment — НЕ ВЫПОЛНЕН
Новый Supabase проект с auth-only schema
Production build verification
Деплой на Netlify/Vercel/Cloudflare
Из ROADMAP.md:
Phase 3: Engine Intelligence (In Progress)
 Spirit AI Awareness — интеграция текущей рутины пользователя в AI-контекст (ЧАСТИЧНО сделано — askSpiritAssistant уже получает cosmeticBag)
 AI-Powered Summary — LLM-вердикты (уже есть curlAnalysisService.ts для cloud AI, но нужно offline fallback)
Phase 4: Content & Growth
 Expert Articles — дерматологические советы на Result screen
 Partner API — INCI analysis engine для 3rd party apps
 Advanced Search — фильтры по concern и "Spirit-approved"
Мои идеи для улучшений (от предыдущего агента):
A. Performance:
Sync resolution — resolveIngredientsByNames() сейчас async (Promise wrapper), хотя cosingResolver полностью синхронный. Убрав Promise можно ускорить анализ в ~10x
Trie-based fuzzy search — сейчас Levenshtein проходит по 5000 entries. Замена на BK-tree или trie ускорит fuzzy match в 50-100x
Lazy COSING loading — загружать cosing.json как Web Worker для неблокирующего парсинга (сейчас 10.4 MB JSON парсится при первом импорте)
B. Анализ:
Annex cross-reference в ResultScreen — показывать Annex III max% для restricted ингредиентов (данные уже в annexes.json, но UI не использует)
pH-based conflict detection — некоторые ингредиенты работают только при определённом pH (ascorbic acid pH 2.5-3.5, niacinamide pH 5-7). Добавить pH ranges в cosing.json
Concentration estimation из позиции — INCI-список упорядочен по убыванию концентрации. Позиция ингредиента + тип продукта → примерная оценка концентрации
C. UX:
Progressive Web App install prompt — кастомный UI для "Добавить на главный экран" с объяснением преимуществ offline
Ingredient comparison — side-by-side сравнение двух ингредиентов из Search
Routine templates — готовые шаблоны рутин для разных целей (K-beauty 10-step, minimal 3-step, anti-aging, acne-fighting)
Barcode → product database — кэшировать OpenFoodFacts результаты для повторных сканирований
D. Data Quality:
Expand comedogenic data — сейчас только keyword-based (15 имён). Добавить данные из клинических исследований для 200+ ингредиентов
EU allergen auto-detection — сейчас 28 аллергенов захардкожены. COSING имеет поле для allergen classification — автоматизировать
Protein/moisture balance для волос — proteinMoistureAnalysis уже в типах AnalysisResult, но не реализован в анализе
7. КОНТЕКСТ ДЛЯ AI-АГЕНТА
Coding Conventions:
TypeScript strict — все типы, no any (минимально)
i18n — ВСЕ строки через t() из src/i18n.ts. Никогда не хардкодить русский/английский текст
Tailwind CSS variables — bg-background, text-text-primary, border-border-main. НЕ hex colors
Zustand — глобальное состояние через useAppStore(). НЕ useState для глобальных данных
Lucide React — все иконки
Lazy loading — каждый screen = отдельный chunk (lazyNamed factory)
Ingredient matching — ВСЕГДА lowercase, replace(/\s+/g, ' ').trim()
Safety disclaimer — mandatory на Result screen
Ключевые зависимости:
ingredientDbService.ts — это THIN WRAPPER вокруг cosingResolver.ts. Все новые вызовы должны идти через него
cosingResolver.ts — единственный источник истины для ингредиентов
localAnalysisService.ts — главный анализатор, НЕ менять сигнатуру analyzeProductLocally()
appStore.ts — Zustand persist с localStorage. Все mutations через actions
Что НЕ трогаем:
src/data/ingredientsDatabase.ts — legacy 604-entry fallback. Оставить для совместимости
scripts/scraper/ — legacy enrichment scripts
Supabase migrations — существующие миграции не удалять, новые добавлять отдельно
Тесты:
npx vitest run src/services/cosingResolver.test.ts  # 22 tests
npx vitest run  # all tests
npx playwright test  # e2e
Build:
npm run dev       # http://localhost:5173
npm run build     # production build → dist/ (PWA with COSING data)
npm run lint      # tsc + eslint

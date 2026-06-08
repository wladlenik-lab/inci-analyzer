# INCI Analyzer

**PWA-приложение для анализа косметических составов.**

Сканируй состав вручную, через OCR или штрих-код — и получай мгновенную детальную оценку ингредиентов. Собирай умную косметичку с AM/PM-рутиной, отслеживай прогресс ухода и строй персонализированную рутину через встроенный визард. Полная локализация (ru/en).

Никакого бэкенда, никаких AI-подписок — весь анализ работает прямо в браузере.

---

## Возможности

- **Анализ состава** — парсинг INCI, скоринг по типу кожи, комедогенный индекс, UV-фильтры, фунгальное акне, эндокринные дизрапторы, детекция концентраций
- **Structured Report** — `flash_verdict`, findings по ингредиентам, skin_match, conclusion, nextSteps
- **Product Profile** — функциональные оси (увлажнение, антиоксидант, SPF…), feature flags, bestFor/avoidIf
- **Умная косметичка** — AM/PM-распределение, архив, срок годности, анализ конфликтов и синергий рутины
- **Routine Wizard** — подбор рутины по целям и профилю кожи
- **Weekly Plan** — расписание рутины по дням недели
- **OCR** — Tesseract.js в браузере, нормализация INCI
- **Barcode** — сканирование штрих-кодов, fallback на ручной ввод при 404
- **История** — группировка по дате, поиск, фильтры, bulk-удаление
- **Дневник прогресса** — дневник ухода + Spirit-чат
- **PWA** — offline-режим, update banner, installable
- **Локализация** — полный i18n ru/en (`src/i18n.ts`), 0 хардкодов

---

## Архитектура

| Слой | Технология | Роль |
|---|---|---|
| **Frontend** | Vite 6 + React 19 + Tailwind CSS 4 | UI, локальный анализ, PWA |
| **База данных** | Supabase (PostgreSQL) | Пользователи, история, косметичка, прогресс |
| **Auth** | Supabase Auth | JWT, OAuth (Telegram, Email) |
| **Storage** | Supabase Storage | Фото составов |
| **OCR** | Tesseract.js (browser) | Распознавание состава с фото |
| **Ingredient DB** | `src/data/ingredientsDatabase.ts` + Supabase | 604 проверенных записей + pg_trgm fuzzy search |
| **Analyzer Suite** | TypeScript (чистый, без API) | Skin-type, comedogenic, UV, concentration, fungal acne, endocrine, routine, product-type, structured report |
| **Платежи** | Telegram Stars | Подписки Free / Pro / Premium |

---

## Быстрый старт

### 1. Клонирование и зависимости

```bash
git clone <repo>
cd inci-analyzer
npm install
```

### 2. Supabase

1. Создай проект на [supabase.com](https://supabase.com)
2. Скопируй `URL` и `anon key` из Settings → API
3. Применени миграции из `supabase/migrations/`:
   - `001_create_ingredients.sql` — таблица ингредиентов, pg_trgm, RPC, RLS
   - `002_create_shared_analysis.sql` — deep links, shared analysis

Минимальный DDL для быстрого старта:

```sql
create table public.profiles (
  id uuid references auth.users on delete primary key,
  display_name text, avatar_url text, skin_type text,
  concerns text[], language text default 'ru',
  theme text default 'system', haptics boolean default true,
  created_at timestamptz default now()
);

create table public.history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  text text, category text, result jsonb,
  created_at timestamptz default now()
);

create table public.cosmetic_bag (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  name text, brand text, product_type text,
  time_of_day text, composition text,
  created_at timestamptz default now()
);

create table public.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  date date, morning jsonb, evening jsonb, notes text,
  created_at timestamptz default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  tier text default 'free', expires_at timestamptz,
  created_at timestamptz default now()
);
```

RLS: см. `supabase/migrations/001_create_ingredients.sql`.

### 3. Переменные окружения

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...

# Telegram Stars (опционально)
TELEGRAM_BOT_TOKEN=...
TELEGRAM_PAYMENT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...
```

### 4. Запуск

```bash
npm run dev        # http://localhost:5173
npm run build      # production build → dist/
npm run lint       # tsc + eslint
npm test           # vitest (все тесты)
```

---

## Структура проекта

```
src/
  screens/
    HomeScreen.tsx               # Главная — скан, история, персональные советы
    InputScreen.tsx              # Ввод состава (ручной / OCR / штрих-код)
    ResultScreen.tsx             # Результат анализа — score, ингредиенты, отчёт
    HistoryScreen.tsx            # История с группировкой, фильтрами, bulk-удалением
    CosmeticBagScreen.tsx        # Умная косметичка (AM/PM), рутина, анализ конфликтов
    CosmeticBagResultScreen.tsx  # Детальный анализ косметички
    ProfileScreen.tsx            # Профиль, подписки, PIN, экспорт
    ProgressScreen.tsx           # Дневник ухода + Spirit-чат
    OnboardingScreen.tsx         # Онбординг (dots, skip, guest CTA)
    LoginScreen.tsx              # Вход (email, Telegram, OAuth)
    SharedAnalysisScreen.tsx     # Shared analysis по deep link
  components/
    analysis/                    # Карточки результата: OverallScoreCard, ProductProfileCard,
    │                            #   SafetySummaryCard, IngredientsList, ComedogenicCard,
    │                            #   UVFilterCard, FungalAcneCard, EndocrineCard,
    │                            #   ConcentrationCard, RoutineCard, ProductFitCard, SkinTypeFitCard
    auth/                        # GuestPrompt, PinLockScreen, RequireAuth
    common/                      # OfflineBanner, ToastContainer, UpdateBanner, EmptyState
    layout/                      # MobileContainer, BottomTabs
    scanner/                     # ScannerModal, PhotoScannerModal (OCR)
    spirit/                      # SpiritChat, ProgressDiary
    routine/                     # RoutineBoard, RoutineWizard, WeeklyPlan,
                                 #   RoutineIntelligenceCard, AddProductModal, EditProductModal
  services/
    apiClient.ts                 # HTTP-клиент: auth, history, cosmeticBag, progress
    ingredientDbService.ts       # Supabase: batch resolve, fuzzy search, LRU cache
    localAnalysisService.ts      # Локальный анализ (Analyzer Suite, KNOWN_DB fallback)
    reportBuilder.ts             # generateStructuredReport, generateProductProfile, generateNextSteps
    routineProfileAnalysis.ts    # Анализ рутины с учётом профиля + weekly schedule
    autoDetectProductType.ts     # Автоопределение типа продукта по составу
    sharedAnalysisService.ts     # Сохранение/загрузка shared analysis
    offlineQueue.ts              # Очередь запросов при офлайн
  utils/
    inciParser.ts                # Нормализация OCR → INCI-список
    retry.ts                     # withRetry для network calls
  hooks/                         # usePWA, useIOSKeyboard, useOnlineStatus
  i18n.ts                        # Полная локализация ru/en (все ключи)
  store/
    appStore.ts                  # Zustand: экраны, профиль, подписка, косметичка, история
  types.ts                       # TypeScript-типы всего проекта
  data/
    ingredientsDatabase.ts       # 604 проверенных ингредиентов (локальный fallback)
  constants/
    legal.ts                     # Privacy policy, Terms of service
    categories.ts                # FACE_CATEGORIES, HAIR_CATEGORIES
    tips.ts                      # getTips(language) — советы через i18n
  supabase/
    migrations/
      001_create_ingredients.sql       # Schema + pg_trgm + RPC + RLS
      002_create_shared_analysis.sql   # Deep links
scripts/
  scraper/
    known-database.ts            # Master KNOWN DB Tier 1 (~604 entries, hand-curated)
    enricher.ts                  # Pipeline: keyword rules + KNOWN_DB → RawIngredient
    export-known.ts              # Export → SQL + JSON + stats
    normalizer.ts                # INCI name normalization
    analyzer/
      skin-type.ts               # P1.1: Skin-type scoring
      comedogenic.ts             # P1.2: Comedogenic analysis
      uv-filter.ts               # P1.3: UV filter analysis
      concentration.ts           # P1.4: Concentration detection
      fungal-acne.ts             # P1.5: Fungal acne safety
      endocrine.ts               # P1.6: Endocrine disruptor flags
      routine.ts                 # P1.7: Routine conflicts & synergies
      product-type.ts            # P1.8: Product-type scoring
      report.ts                  # P1.9: Structured report generator
      analyzer.test.ts           # 23 vitest tests, 100% pass
    tier2/
      pubchem.ts                 # PubChem PUG REST client
      cir.ts                     # CIR safety summary scraper
      enrich-tier2.ts            # Batch Tier 2 enrichment
```

---

## Ingredient Database

Файл: `scripts/scraper/known-database.ts` + `src/data/ingredientsDatabase.ts`

**604** полностью размеченных, верифицированных ингредиентов с источниками CIR, PubChem, EWG и дерматологической литературы.

| Поле | Описание |
|---|---|
| `rating` | `good` / `warning` / `bad` |
| `category` | active, emollient, humectant, antioxidant, uv_filter, surfactant, silicone, preservative, botanical, peptide, other |
| `pregnancySafe` | `true` / `false` / `null` |
| `comedogenic` | 0–5 |
| `functions` | `brightening`, `sebum_control`, `uv_protection`, `hydration`… |
| `skinTypeFit` | oily / dry / sensitive / acne: −1..+1 |
| `fungalAcneSafe` | `true` / `false` |
| `endocrineDisruptor` | `true` / `false` |
| `carcinogenFlag` / `allergenFlag` | флаги риска |
| `typicalConcentration` / `minEffectivePct` / `maxSafePct` | концентрации |
| `conflicts` / `synergies` | известные взаимодействия |

**Экспорт:**
```bash
npx tsx scripts/scraper/export-known.ts
# → output/known_database_tier1.sql  (Supabase INSERT)
# → output/known_database_tier1.json (frontend)
# → output/known_database_stats.json (coverage report)
```

**Tier 2 enrichment:**
```bash
npx tsx scripts/scraper/tier2/enrich-tier2.ts 20
# Обогащает 20 ингредиентов через PubChem + CIR
```

---

## Analyzer Suite

Чистый TypeScript, без внешних API.

| Модуль | Файл | Что делает |
|---|---|---|
| **Skin-type** | `analyzer/skin-type.ts` | Скоринг по 4 типам кожи (−1..+1), weighted contributors |
| **Comedogenic** | `analyzer/comedogenic.ts` | Продуктовый индекс 0–5, flagged ingredients |
| **UV filters** | `analyzer/uv-filter.ts` | UVA/UVB coverage, stability, reef-safe, endocrine risk |
| **Concentration** | `analyzer/concentration.ts` | Парсер %, ppm, mg/g + валидация диапазонов |
| **Fungal acne** | `analyzer/fungal-acne.ts` | Безопасность для Malassezia-prone skin |
| **Endocrine** | `analyzer/endocrine.ts` | Детекция дизрапторов, severity score 0–10 |
| **Routine** | `analyzer/routine.ts` | Конфликты (retinol+BHA), дубли активов, синергии |
| **Product-type** | `analyzer/product-type.ts` | Соответствие категории 0–100 |
| **Report** | `src/services/reportBuilder.ts` | `generateStructuredReport`, `generateProductProfile`, `generateNextSteps` |

```bash
npm test
# vitest run — все тесты (73+)
```

---

## Подписки

| Тариф | Анализов/мес | Косметичка | Spirit чат | Цена |
|---|---|---|---|---|
| **Free** | 10 | ✓ | Локальный | Бесплатно |
| **Pro** | Безлимит | ✓ | Локальный | 50 ⭐ / мес |
| **Premium** | Безлимит | ✓ + AI-советы | Приоритет | 100 ⭐ / мес |

Оплата — **Telegram Stars**. Webhook → Supabase Edge Function (`supabase/functions/telegram-webhook/`).

---

## Офлайн-режим

Если Supabase недоступен — приложение полностью работает офлайн:

- **Анализ** — локально через `localAnalysisService.ts` + `KNOWN_DATABASE` (604 entries)
- **История / Косметичка / Прогресс** — `localStorage` (Zustand persistence)
- **Очередь** — `offlineQueue.ts` синхронизирует при восстановлении сети

---

## Деплой

```bash
npm run build
# Загрузи dist/ на Netlify / Vercel / Cloudflare Pages / Telegram WebApp
```

Supabase — в облаке, дополнительный деплой не требуется.

---

## Технологический стек

| | |
|---|---|
| **Vite 6** | Сборка, PWA (vite-plugin-pwa), code-splitting |
| **React 19** + **TypeScript 5.8** | UI + типобезопасность |
| **Tailwind CSS 4** | Стили, CSS-переменные, тёмная тема |
| **Zustand 5** | Глобальное состояние (localStorage persistence) |
| **Supabase JS 2** | БД, Auth, Storage, Edge Functions |
| **Lucide React** | Иконки (tree-shakeable) |
| **react-router-dom 6** | Навигация, lazy loading |
| **Motion 12** | Анимации (onboarding, transitions) |
| **Tesseract.js 5** | OCR в браузере |
| **html5-qrcode** | Barcode / QR сканер |
| **date-fns 4** | Форматирование дат |
| **Vitest 4** | Юнит-тесты |
| **Playwright** | E2E тесты |
| **tsx** | Запуск TypeScript-скриптов |

---

## Лицензия

MIT

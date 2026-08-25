# INCI Analyzer

**PWA application for cosmetic ingredient analysis.**

Scan ingredient lists manually, via OCR, or barcode — and get an instant, detailed breakdown of every ingredient. Build a smart cosmetic bag with AM/PM routines, track skincare progress, and get personalized recommendations through the built-in Spirit AI expert system. Fully localized (RU/EN).

No backend required for analysis — everything runs locally in the browser.

---

## Features

- **Ingredient Analysis** — INCI parsing, skin-type scoring, comedogenic index, UV filters, fungal acne detection, endocrine disruptors, concentration estimation
- **Structured Report** — flash verdict, per-ingredient findings, skin match score, conclusion, next steps
- **Product Profile** — functional axes (hydration, antioxidant, SPF…), feature flags, bestFor / avoidIf recommendations
- **22 Specialized Analyzers** — Serum, Cleanser, Cream, Toner, SPF, Retinol, Eye Cream, Face Oil, Mask, Exfoliant, Shampoo, Conditioner, Hair Mask, Hair Oil, Hair SPF, Hair Serum, Scalp Care, Scalp Scrub, Leave-In, Styling, Spot Treatment, Essence
- **Spirit AI Expert System** — local rule-based consultant with 11 intent types, 73 curated ingredient knowledge entries, combination compatibility checker, and usage timing advisor
- **Smart Cosmetic Bag** — AM/PM distribution, archive, expiry tracking, routine conflict & synergy analysis
- **Routine Wizard** — goal-based routine builder with weekly plan scheduling
- **Progress Diary** — skincare journal with trend tracking
- **OCR** — Tesseract.js in-browser text recognition from product photos
- **Barcode Scanner** — QR/barcode scanning with manual fallback
- **History** — date grouping, search, filters, bulk delete
- **PWA** — offline-first, installable, update banner
- **Localization** — full i18n RU/EN via `src/i18n.ts`

---

## Architecture

| Layer | Technology | Role |
|---|---|---|
| **Frontend** | Vite 6 + React 19 + Tailwind CSS 4 | UI, local analysis, PWA |
| **Ingredient DB** | COSING 2026 (EU Commission) | 36,492 ingredients bundled in PWA |
| **Knowledge Overlay** | Static JSON (73 curated entries) | Deep expert data: conflicts, synergies, concentrations, timing |
| **Spirit AI** | Rule-based expert system | Intent classification, entity extraction, knowledge overlay, response builder |
| **Database** | Supabase (PostgreSQL) | Auth, profiles, history, cosmetic bag, progress |
| **Auth** | Supabase Auth | JWT, OAuth (Telegram, Email) |
| **OCR** | Tesseract.js (browser) | Photo-to-text recognition |
| **Annex Data** | Embedded in cosing-compiled.json | Rating, allergen, and safety flags per entry (built from Annex II–VI) |
| **Analyzer Suite** | TypeScript (pure, no API) | 22 specialized analyzers + universal router |
| **Payments** | Telegram Stars | Free / Pro / Premium subscriptions |

---

## Quick Start

### 1. Clone & Install

```bash
git clone <repo>
cd inci-analyzer
npm install
```

### 2. Supabase Setup

1. Create a project at [supabase.com](https://supabase.com)
2. Copy `URL` and `anon key` from Settings → API
3. Apply migration from `supabase/migrations/001_consolidated_schema.sql`

### 3. Environment Variables

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...

# Telegram Stars (optional)
TELEGRAM_BOT_TOKEN=...
TELEGRAM_PAYMENT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...
```

### 4. Run

```bash
npm run dev        # http://localhost:5173
npm run build      # production build → dist/
npm run lint       # tsc + eslint
npm test           # vitest (all tests)
```

---

## Project Structure

```
src/
  screens/
    HomeScreen.tsx               # Home — scan, history, personalized tips
    InputScreen.tsx              # Input (manual / OCR / barcode)
    ResultScreen.tsx             # Analysis result — score, ingredients, report
    HistoryScreen.tsx            # History with grouping, filters, bulk delete
    CosmeticBagScreen.tsx        # Smart cosmetic bag (AM/PM), routine analysis
    ComparisonScreen.tsx         # Side-by-side product comparison
    ProfileScreen.tsx            # Profile, subscriptions, PIN, export
    ProgressScreen.tsx           # Skincare diary + Spirit chat
    SearchScreen.tsx             # Ingredient search
    IngredientDetailScreen.tsx   # Detailed ingredient view
    OnboardingScreen.tsx         # Onboarding wizard (skin/hair profile)
    LoginScreen.tsx              # Auth (email, Telegram, OAuth)
    RegistrationScreen.tsx       # Registration
    AdminScreen.tsx              # Admin panel
    SharedAnalysisScreen.tsx     # Shared analysis via deep link
    SubcategoryScreen.tsx        # Category browser

  components/
    analysis/                    # Result cards: OverallScoreCard, ProductProfileCard,
    │                            #   SafetySummaryCard, IngredientsList, ComedogenicCard,
    │                            #   UVFilterCard, FungalAcneCard, EndocrineCard,
    │                            #   ConcentrationCard, RoutineCard, ProductFitCard,
    │                            #   SkinTypeFitCard, AIConclusionCard, DewPointCard,
    │                            #   ExpertTipCard, HiddenPitfallsCard, GoalBadge
    auth/                        # GuestPrompt, PinLockScreen, RequireAuth
    common/                      # OfflineBanner, ToastContainer, UpdateBanner, EmptyState,
    │                            #   ErrorBoundary, ConfirmModal
    layout/                      # MobileContainer, BottomTabs
    scanner/                     # ScannerModal, PhotoScannerModal (OCR)
    spirit/                      # ChatMessage, ProgressDiary, QuickPrompts,
    │                            #   SpiritIcon, TypingIndicator
    routine/                     # RoutineBoard, RoutineWizard, WeeklyPlan,
    │                            #   RoutineIntelligenceCard, AddProductModal,
    │                            #   EditProductModal, ScenarioSwitcher, AnalysisDetailSheet
    subscription/                # SubscriptionPlans
    pwa/                         # UpdateBanner

  services/
    spirit/                      # Spirit AI Expert System
    │   intentClassifier.ts      #   11 intent types with regex patterns (RU + EN)
    │   entityExtractor.ts       #   N-gram fuzzy entity extraction
    │   knowledgeOverlay.ts      #   COSING + static overlay merge
    │   responseBuilder.ts       #   Formatted markdown response per intent
    │   spiritService.ts         #   Main orchestrator pipeline
    analyzers/                   # 22 specialized product analyzers
    │   index.ts                 #   Registry + router helpers
    │   SerumAnalyzer.ts         #   Face serum scoring
    │   CleanserAnalyzer.ts      #   Cleanser evaluation
    │   SPFAnalyzer.ts           #   UV filter analysis
    │   CreamAnalyzer.ts         #   Cream/moisturizer analysis
    │   TonerAnalyzer.ts         #   Toner analysis
    │   ... (17 more)
    ProductAnalyzerRouter.ts     # Routes composition to best-fit analyzer
    apiClient.ts                 # HTTP client: auth, history, cosmeticBag, progress, spirit
    cosingResolver.ts            # Local COSING: exact match → Levenshtein fuzzy fallback
    cosingLoader.ts              # COSING data loader for PWA bundle
    ingredientDbService.ts       # Thin wrapper → cosingResolver (backward compat)
    localAnalysisService.ts      # Local analysis orchestrator (Analyzer Suite)
    reportBuilder.ts             # Structured report, product profile, next steps
    profileContextAnalysis.ts    # Profile-aware product/context analysis (goals, pregnancy, focus)
    autoDetectProductType.ts     # Auto-detect product type from composition
    sharedAnalysisService.ts     # Save/load shared analysis via deep links
    offlineQueue.ts              # Queues requests when offline, syncs on reconnect
    profileSyncService.ts        # Profile sync between local and Supabase
    ratingService.ts             # Community product ratings
    concentrationService.ts     # Concentration parsing (% / ppm / mg/g)
    phService.ts                 # pH-related analysis
    productArchetypeService.ts   # Product archetype classification
    analysisDb.ts                # Analysis persistence layer
    routine/                     # Mentor routine planning engine
    │   scheduleEngine.ts        #   buildRoutinePlan: AM/PM slots, weekly plan, warnings, tips
    │   ingredientTags.ts        #   Active-ingredient tagging (classifyItem/classifyBag)
    │   spfGuard.ts              #   UV-index aware SPF checks
    hair/                        # Hair-specific services
    │   curlAnalysisService.ts   #   Curl pattern analysis
    │   dewPointService.ts       #   Dew point / humidity advisor
    │   weatherService.ts        #   Weather-based hair recommendations

  utils/
    inciParser.ts                # INCI string normalization and parsing
    retry.ts                     # withRetry wrapper for network calls
    tipsRotation.ts              # Deterministic daily tips rotation (day-of-year pools)
  hooks/                         # usePWA, useIOSKeyboard, useOnlineStatus, useRoutinePlan
  i18n.ts                        # Full RU/EN localization
  store/
    appStore.ts                  # Zustand: screens, profile, subscription, cosmetic bag, history
  types.ts                       # TypeScript types for the entire project
  data/
    cosing-compiled.json         # 36,492 COSING 2026 ingredients (compact format, ~5.7 MB)
    ingredient-knowledge.json    # 73 curated expert entries (conflicts, synergies, timing)
    goalSynergy.ts               # Goal synergy/conflict knowledge base for the mentor engine
    ingredientsDatabase.ts       # TypeScript type definitions for ingredient data
    wizardData.ts                # Onboarding wizard options and steps

scripts/
  build-cosing-json.ts           # Build compact COSING JSON from raw API data
  build-annexes-json.ts          # Build annexes JSON from COSING Annex CSV exports
  enrich-cosing-knowledge.ts     # Build-time enrichment for ingredient knowledge
  scraper/                       # Data scraping and enrichment pipeline
  db-enrichment/                 # Database enrichment utilities

supabase/
  migrations/
    001_consolidated_schema.sql    # Single authoritative schema: profiles, shared_analysis, payments
  functions/
    delete-user/index.ts         # Account deletion edge function
    telegram-webhook/index.ts    # Telegram Stars payment webhook
```

---

## Ingredient Database (COSING 2026)

**Source:** EU Commission COSING Database (2026) — loaded via Search API + Annex CSV exports.

| File | Size | Records | Description |
|---|---|---|---|
| `src/data/cosing-compiled.json` | 5.7 MB | 36,492 | Compact format with per-entry safety flags (rating, allergen, pregnancy, comedogenic, UV gen) |
| `src/data/ingredient-knowledge.json` | 76 KB | 73 | Curated expert overlay: descriptions, concentrations, conflicts, synergies, timing |

### Resolution Pipeline

```
INCI name → normalize (lowercase, trim, deaccent) → exact index match → substring fuzzy search → null
```

- **Exact match**: O(1) lookup by normalized name or alias in memory Map
- **Deaccent fallback**: Strips diacritics (é→e, ö→o) for accent-insensitive matching
- **Fuzzy fallback**: Substring search across names, aliases, and descriptions
- **Zero network requests**: All resolution is client-side via `cosingResolver.ts`

### Rating Logic

| Rating | Rules |
|---|---|
| **bad** | Annex II (prohibited), endocrine disruptors, mercury, hydroquinone |
| **warning** | Annex III (restricted), EU fragrance allergens, harsh surfactants, fragrance-only |
| **good** | Everything else (humectants, emollients, antioxidants, etc.) |

---

## Spirit AI Expert System

A fully local, rule-based AI consultant — no LLM or external API required. Operates through a 4-stage pipeline:

```
User question → Intent Classifier → Entity Extractor → Knowledge Overlay → Response Builder
```

### Intent Types (11)

| Intent | Priority | Example Questions |
|---|---|---|
| `INGREDIENT_CONCENTRATION` | 90 | "рабочая концентрация ниацинамида?", "what % of retinol?" |
| `USAGE_TIMING` | 85 | "когда наносить ретинол?", "when to apply vitamin C?", "morning or evening?" |
| `INGREDIENT_COMBINE` | 82 | "можно ли сочетать ретинол и ниацинамид?", "can I use X with Y?" |
| `INGREDIENT_SAFETY` | 80 | "ретинол безопасен?", "is it safe during pregnancy?" |
| `INGREDIENT_COMPARE` | 75 | "ретинол vs ниацинамид", "AHA или BHA что лучше?" |
| `ROUTINE_ANALYSIS` | 70 | "анализ моей рутины", "what's in my routine?" |
| `CATEGORY_SEARCH` | 60 | "найди антиоксиданты", "show all UV filters" |
| `SEASONAL_ADVICE` | 55 | "зимние советы", "summer skincare tips" |
| `GENERAL_SKINCARE` | 40 | "как бороться с акне?", "how to protect from sun?" |
| `INGREDIENT_INFO` | 30 | "что такое ретинол?", "what is niacinamide?" |
| `HELP` | 10 | "помощь", "what can you do?" |

### Knowledge Overlay

73 hand-curated ingredient entries with deep expert data:
- Bilingual descriptions (RU/EN)
- Working concentrations (min/max/typical)
- Comedogenic rating & pregnancy safety
- Conflict pairs with severity (high/medium/low)
- Synergy pairs with explanations
- Best-for / avoid-if concern lists
- Usage timing (morning/evening, SPF requirements)
- Fun facts & alternatives

### Response Capabilities

- **Ingredient cards**: Full profile with description, concentration, safety, conflicts, synergies
- **Combination checker**: Cross-references two ingredients for conflicts (with severity icons) and synergies
- **Usage timing**: Per-ingredient timing advice or full AM/PM routine guide
- **Routine analysis**: Cross-product conflict detection from cosmetic bag
- **Seasonal advice**: Season-aware skincare recommendations
- **Comparison table**: Side-by-side ingredient comparison with conflict detection

---

## Analyzer Suite

22 specialized product-type analyzers + universal router. Pure TypeScript, no external API.

| Analyzer | File | Focus |
|---|---|---|
| Serum | `SerumAnalyzer.ts` | Active concentration, penetration, stability |
| Cleanser | `CleanserAnalyzer.ts` | Surfactant mildness, pH compatibility |
| Cream | `CreamAnalyzer.ts` | Moisturization balance, occlusive/humectant ratio |
| Toner | `TonerAnalyzer.ts` | Astringent detection, hydration focus |
| SPF | `SPFAnalyzer.ts` | UVA/UVB coverage, reef-safe, photostability |
| Retinol | `RetinolAnalyzer.ts` | Concentration tier, irritation potential |
| Eye Cream | `EyeCreamAnalyzer.ts` | Gentle actives, peptide focus |
| Face Oil | `FaceOilAnalyzer.ts` | Comedogenic profile, fatty acid balance |
| Mask | `MaskAnalyzer.ts` | Intensive treatment evaluation |
| Exfoliant | `ExfoliantAnalyzer.ts` | AHA/BHA concentration, frequency guidance |
| Spot Treatment | `SpotTreatmentAnalyzer.ts` | Targeted acne treatment scoring |
| Essence | `EssenceAnalyzer.ts` | Lightweight hydration evaluation |
| Shampoo | `ShampooAnalyzer.ts` | Sulfate detection, scalp compatibility |
| Conditioner | `ConditionerAnalyzer.ts` | Silicone load, detangling efficacy |
| Hair Mask | `HairMaskAnalyzer.ts` | Deep conditioning evaluation |
| Hair Oil | `HairOilAnalyzer.ts` | Oil blend assessment |
| Hair SPF | `HairSPFAnalyzer.ts` | UV protection for hair |
| Hair Serum | `HairSerumAnalyzer.ts` | Leave-in treatment scoring |
| Scalp Care | `ScalpCareAnalyzer.ts` | Scalp health evaluation |
| Scalp Scrub | `ScalpScrubAnalyzer.ts` | Exfoliation assessment |
| Leave-In | `LeaveInAnalyzer.ts` | Leave-in treatment evaluation |
| Styling | `StylingAnalyzer.ts` | Styling product safety |

```bash
npm test
# vitest run — 855 tests across 71 test files
```

---

## Subscriptions

| Tier | Analyses/month | Cosmetic Bag | Spirit Chat | Price |
|---|---|---|---|---|
| **Free** | 10 | Yes | Local expert | Free |
| **Pro** | Unlimited | Yes | Local expert | 50 Stars/mo |
| **Premium** | Unlimited | Yes + AI tips | Priority | 100 Stars/mo |

Payment via **Telegram Stars**. Webhook → Supabase Edge Function (`supabase/functions/telegram-webhook/`).

---

## Offline Mode

INCI analysis works fully offline — the entire 36,492-ingredient database is bundled in the PWA:

- **Analysis** — local via `cosingResolver.ts` (36,492 COSING entries with embedded safety flags + conflict/synergy rules)
- **Spirit AI** — local expert system (73 curated entries, 11 intents)
- **Safety flags** — per-entry rating, allergen, pregnancy, comedogenic, endocrine data (built from COSING Annex II–VI)
- **History / Cosmetic Bag / Progress** — `localStorage` (Zustand persistence)
- **Supabase** — only for auth and user data sync
- **Queue** — `offlineQueue.ts` syncs when connection is restored

---

## Deploy

```bash
npm run build
# Upload dist/ to Netlify / Vercel / Cloudflare Pages / Telegram WebApp
```

Supabase runs in the cloud — no additional deployment needed.

---

## Tech Stack

| | |
|---|---|
| **Vite 6** | Build tool, PWA (vite-plugin-pwa), code-splitting |
| **React 19** + **TypeScript 5.8** | UI + type safety |
| **Tailwind CSS 4** | Styling, CSS variables, dark theme |
| **Zustand 5** | Global state (localStorage persistence) |
| **Supabase JS 2** | DB, Auth, Storage, Edge Functions |
| **Lucide React** | Icons (tree-shakeable) |
| **react-router-dom 6** | Navigation, lazy loading |
| **Motion 12** | Animations (onboarding, transitions) |
| **Tesseract.js 5** | In-browser OCR |
| **html5-qrcode** | Barcode / QR scanner |
| **date-fns 4** | Date formatting |
| **Vitest 4** | Unit tests (855 tests) |
| **Playwright** | E2E tests (11 spec files) |
| **tsx** | TypeScript script runner |

---

## License

MIT

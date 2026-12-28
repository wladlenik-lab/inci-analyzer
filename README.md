# INCI Analyzer

**PWA application for cosmetic ingredient analysis.**

Scan ingredient lists manually, via OCR, or barcode — and get an instant, detailed breakdown of every ingredient. Build a smart cosmetic bag with AM/PM routines, let «Подобрать рутину» pick real products per step, find a worthwhile next purchase in Match, track skincare progress, and ask the built-in Spirit AI expert system. Fully localized (RU/EN).

No backend required for analysis — everything runs locally in the browser.

---

## Features

- **Ingredient Analysis** — INCI parsing, skin-type scoring, comedogenic index, UV filters, fungal acne detection, endocrine disruptors, concentration estimation
- **Structured Report** — flash verdict, per-ingredient findings, skin match score, conclusion, next steps
- **Product Profile** — functional axes (hydration, antioxidant, SPF…), feature flags, bestFor / avoidIf recommendations
- **22 Specialized Analyzers** — Serum, Cleanser, Cream, Toner, SPF, Retinol, Eye Cream, Face Oil, Mask, Exfoliant, Shampoo, Conditioner, Hair Mask, Hair Oil, Hair SPF, Hair Serum, Scalp Care, Scalp Scrub, Leave-In, Styling, Spot Treatment, Essence
- **Spirit AI Expert System** — local rule-based consultant with 11 intent types, 73 curated ingredient knowledge entries, combination compatibility checker, and usage timing advisor
- **Smart Cosmetic Bag** — AM/PM distribution, archive, expiry tracking, routine conflict & synergy analysis
- **Routine Wizard** — goals → mini-guide → **real catalog picks per step** → assembly preview; marked picks are written into the card (idempotent on re-run), plus weekly plan scheduling
- **Match (product finder)** — free-text + facet search over a 6,480-card catalog (1,900+ brands): honest demand score, brand/shelf diversification, up to 240 results paged by 20, shareable URL state, «copy product name» instead of purchase links (see [Match](#match-product-finder))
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
| **Annex Data** | cosing-compiled.json + prohibited-names.json | Rating, allergen and safety flags per entry; the Annex II ban list is generated from the CSV export and applied at load time |
| **Analyzer Suite** | TypeScript (pure, no API) | 22 specialized analyzers + universal router |
| **Match catalog** | Static JSON: 6,480 compiled cards + 14 curated overlays; grown from the Open Beauty Facts dump by `scripts/import-obf-dump.ts` (ODbL) | Pure, deterministic product finder (no LLM, no network) — see [Match](#match-product-finder) |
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
npm test           # vitest (all tests, incl. migrations and Telegram sign-in on a real Postgres via PGlite)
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
    match/                       # MatchFinder, MatchSearch, FilterSheet, ResultsList,
    │                            #   ProductDetailSheet, FaceEvidence, RoutineStage
    │                            #   (shared by Match and the bag wizard), CompareTray,
    │                            #   WishlistSection, ProductImage, brandInitials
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
    match/                       # «Мэтч» — offline product finder engine
    │   productDb.ts             #   lazy loader + category/ingredient/trait indexes
    │   productsCompile.ts       #   demand (`dem`), duplicate collapse, price class, firstSeen
    │   curatedCatalog.ts        #   provenance gate + merge of the curated overlays
    │   goalEngine.ts            #   goal support evidence & match percent
    │   routineBuilder.ts        #   step picks (ladder order) + catalog → bag item
    │   routineProducts.ts       #   draft / selection / per-step rebuild shared by bag & Match
    │   shoppingPreferences.ts   #   price class + retailers (localStorage, never the profile)
    │   clipboard.ts             #   «copy product name» — the replacement for purchase links
    │   query/                   #   parseMatchQuery → searchProducts → refineQuery
    │       lexicon.ts           #     RU/EN stems, brand aliases, hyponyms
    │       transliterate.ts     #     Cyrillic → Latin folding («косрикс» → kosriks)
    │       queryCodec.ts        #   full screen state in the URL (share / reload)
    productEngagementService.ts  # Anonymous aggregate events (views, adds, copies) → demand evidence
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
    ingredient-knowledge.json    # 689 curated expert entries (conflicts, synergies, timing)
    goalSynergy.ts               # Goal synergy/conflict knowledge base for the mentor engine
    ingredientsDatabase.ts       # TypeScript type definitions for ingredient data
    wizardData.ts                # Onboarding wizard options and steps

scripts/
  build-cosing-json.ts           # Build compact COSING JSON from raw API data
  build-annexes-json.ts          # Build annexes JSON from COSING Annex CSV exports
  build-prohibited-set.ts        # Generate prohibited-names.json from the Annex II CSV export
  enrich-cosing-knowledge.ts     # Build-time enrichment for ingredient knowledge
  enrich-products-compiled.ts    # Recompute derived Match fields (demand, hero, firstSeen, dedup)
  qa-match-quality.ts            # 24 fixed Russian queries + ranking gates (CI)
  mine-product-engagement.ts     # Roll up anonymous engagement events for the demand score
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
| `src/data/ingredient-knowledge.json` | 967 KB | 689 | Curated expert overlay: descriptions, concentrations, conflicts, synergies, timing |
| `src/data/prohibited-names.json` | 89 KB | 1,880 | Generated from `data/cosing-annex-II.csv` by `npm run build:prohibited` — substances banned in EU cosmetics |

### Rating Logic (what the code actually does — verified 18.10.2026)

| Signal | Where it comes from | Effect |
|---|---|---|
| `prohibitedFlag` | registry name matches COSING **Annex II** (`src/data/prohibitedRules.ts` + generated list) | a `good` rating is downgraded to `warning`, score capped at 35, dedicated attention card naming the substances |
| `carcinogenFlag` | curated knowledge journal (IARC Group 1, formaldehyde releasers) | score capped at 55 |
| `endocrineDisruptor` | curated journal + UV registry | UI caution only — deliberately no penalty, it would crush SPF scores |
| `allergenFlag` | COSING fragrance allergens that must be declared | attention card with the names |
| `rating` | derived from presence in COSING | `bad` never occurs in real data, so the `rating === 'bad'` branches are dead by construction |

> The previous version of this table promised `bad = Annex II (prohibited), mercury,
> hydroquinone`. None of that worked: COSING is the full substance inventory, so a
> banned substance arrives with the same `good` rating as glycerin — measured on
> 18.10.2026, 2,094 registry entries were prohibited by Annex II and rated `good`.
> Prohibition is now its own signal, sourced from the regulator's own export, and
> conditional rows («Petrolatum, except if the full refining history is known…»)
> are deliberately excluded so legal petroleum products are not branded banned
> (`scripts/prohibited-artifact.test.ts` keeps the generated list equal to the CSV).

### Resolution Pipeline

```
INCI name → normalize (lowercase, trim, deaccent) → exact index match → substring fuzzy search → null
```

- **Exact match**: O(1) lookup by normalized name or alias in memory Map
- **Deaccent fallback**: Strips diacritics (é→e, ö→o) for accent-insensitive matching
- **Fuzzy fallback**: Substring search across names, aliases, and descriptions
- **Zero network requests**: All resolution is client-side via `cosingResolver.ts`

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
# vitest run — 2,571 tests across 191 files (включая тесты скриптов: миграции,
# покрытие парсера, artifact-сверка запрета, quality-гейты)

npm run test:e2e -- --project=chromium --project=offline-production
# playwright — 125 e2e-сценариев: критические пути, вёрстка на 320/375/390 и
# холодная офлайн-загрузка собранного бандла
```

---

## Match (product finder)

Pure and deterministic: the same query always yields the same list, so a shared link reproduces the exact screen (no LLM, no network call anywhere in the pipeline).

- **Demand, not popularity** — `dem` (0..100) is compiled from factors we can verify: retail breadth 0.25, bestseller flag 0.10, seed provenance 0.10, brand depth 0.15, formula evidence 0.20, observed in-app engagement 0.20. A factor we do not have is **absent, not zero** — its weight is redistributed over the known ones; treating unknown as 0 collapsed 44% of the catalog into one bucket and sorting degenerated into “by id”. The UI says «востребованность в каталоге», never «популярность», and the detail sheet lists which factors built the score (`demSrc`).
- **Engagement events** — `product_engagement` (migration `20261013000014_product_engagement.sql`) keeps daily aggregates only: no user id, no query text, RLS with no read policies. `observed` starts counting only at ≥ 50 events over ≥ 20 products (`OBSERVED_EVENT_GATE`); until then its weight goes back to formula and retail.
- **Diversity** — ties are broken by `hash(query + product id)` (stable per query, different across queries), then the head of the list (60 cards) is re-picked MMR-lite: `score − 14 × Σ similarity` over the last 12 placed cards, similarity on brand + shelf + descriptor set. A single-brand query skips it — there repetition is the answer.
- **Ranking is layered** — relevance first, then goodness. `Scored` keeps `relevance` (how well the card matches the request) and `bonus` (formula hygiene, demand, curated provenance) apart, and `byScore` compares relevance before bonus. Before that, the ~10 bonus points could outvote a 4-point text-weight step, i.e. a card that matched the words less well ranked higher because it was more popular.
- **Duplicates** — collapsed at compile time (`dedupKeyOf`: brand + name with `crème|cream|creme` unified and units normalized; digits stay significant, so `Niacinamide 10%` ≠ `15%`). The richer card wins (`duplicateWorth`, curated overlays beat raw copies); report in `data/match-dedup-report.json`.
- **Shelf hygiene** — the routine `cream` step never accepts a sunscreen (64 SPF cards used to sit on the cream shelf), `serum` excludes hair cards.
- **Only care products are offered** — one predicate (`isNonCareProduct`) removes decorative cosmetics, perfumery, permanent hair dye and, since 15.10.2026, depilatory creams and oral-care products: measured on live answers, “Veet Tüy Dökücü Krem Sprey” sat on the `cream` shelf and “MAXIM Zahncreme Kräuter” (toothpaste — German `Zahncreme` contains “creme”) led the answer to “a German pharmacy cream for atopic skin”. A hair mist named “Hair Perfume” stays (it is a care product); a “Hair & Body” perfume mist does not.
- **Every goal the catalog can actually serve is a facet** — «жирный блеск» had no goal id in the search vocabulary, so the phrase lost its meaning and returned the same list as a bare “крем”; `shine` is now a real goal backed by 257 cards carrying the `oily` descriptor. `blackheads` gave up `oily`/`sebum` so the two goals stop answering with one identical list.
- **Words that name a shelf can also describe the product** — `кудр/локон/букле/curl` map to the hair shelf *and* stay in the text terms (with synonyms curl/curly), otherwise “всё для ухода за кудрями” returned an empty screen while the catalog holds seven curl products.
- **Hair steps are recognised in the languages the catalog actually ships** — `hc` comes from brand + label name in Turkish, Polish, Spanish, German, French, Italian and Russian. Adding the missing inflections (`saç bakım kremi`, `durulanmayan`, `saç jölesi`, `saç köpüğü`, `conditionner`, `crema para peinar`, `spuma per capelli`) tagged 19 more cards and grew the answers: «бальзам для волос» 31 → 45, «несмываемый крем для волос» 3 → 7, «укладка для волос» → 8.
- **Sunscreen does not lead a care request** — a card whose purpose is SPF is on the `cream` shelf by label wording, and its `cf` tags confirm “dry” and “sensitive” too; without a −10 relevance step for non-sun requests, «крем для атопичной кожи» opened with sun sprays. It stays in the answer, below the moisturizers.
- **No prices, no purchase links — on any surface.** Observed prices existed on 14 of 1,423 cards, so “everywhere or nowhere” is nowhere: the answer list, the detail sheet and the compare view all speak in price *classes* (`p.t`: budget / mid / premium / luxury); a typed ruble budget is converted to a class and that conversion is announced. What stayed is «copy product name» → `brand + name + volume`, available on the card, in the sheet and in the comparison columns.
- **Routine picks are the same engine.** `routineProducts.ts` builds a draft (5 alternates per step), the person excludes / swaps / asks (“from COSRX”) per step, and both surfaces — the bag wizard and Match’s «Собрать рутину» — render one shared `RoutineStage`. A named brand that has no product for that step is answered as such (the step’s shelf and the named brand are protected from the relaxation ladder), and an empty step always offers “back to the suggested one”.
- **Russian brands** — `косрикс` resolves to COSRX (alias → transliteration → Cyrillic-only fuzzy, which never beats an exact hit and never runs on vocabulary stems); an unknown brand gets a “not in this catalog” banner plus a request-the-brand action instead of an empty screen.
- **Size and density** — up to 240 results, delivered 20 per page, with refinement counts computed on the full ranked set. The mode switch lives in the section header (no separate band above the list), so the first card starts at y≈250 on a 390 px screen; “worth comparing / usually used together” are two one-row rails of 4 cards.

```bash
npm run validate:match    # catalog shape + ranking baseline (data/match-ranking-baseline.json)
npm run qa:match          # 24 fixed Russian queries + diversity/demand/routine gates
npm run enrich:products   # recompute dem / hero / hc / firstSeen + brand fixes + collapse duplicates
```

Catalog data hygiene is curated, not guessed: `data/brand-fixes.json` holds the only allowed brand corrections (each must state which part of the record itself names the brand) plus the reviewed-and-accepted observations; `audit:match` fails the pipeline if a listed fix stops being applied. Dirty brand fields are never normalized automatically — that would invent a trademark.

Measured on the live catalog (14.10.2026), so "better" is a number and not a claim: `dem` distinguishes 66 values across 21–91 for all 1,423 cards (the old synthetic `pop` gave 932 cards the same value 40 — that is exactly what made every list identical); a top-20 answer holds 17–20 distinct brands with no brand repeated more than twice; different requests overlap by 4–13 of 20 cards; the same request is byte-stable, so a shared link reproduces the order.

`e2e/critical-path-13-match-language.spec.ts` is the standing version of a live language check: 25 everyday Russian descriptions were run through the real pipeline, the failures found there (lost goal, empty screen for curls, toothpaste in a cream answer, raw INCI in a chip) are each pinned by a test that types the phrase into the actual search box.

`audit:match` reports indistinguishable goal pairs twice on purpose: `SAME_ANSWER` measures the legacy questionnaire engine (`rankByGoal`, no longer rendered), `SAME_ANSWER_SEARCH` measures the answer a person actually gets. Both stay observations because the reason is data, not code: `pores` and `oily` hang on the same ingredients (niacinamide, zinc PCA, witch hazel, salicylic acid), so the catalog cannot separate “blackheads” from “shine” until the ingredient knowledge base is re-curated per ingredient with a source.

The QA numbers that CI compares against are committed on purpose in `data/match-quality-baseline.json`; refresh them with `tsx scripts/qa-match-quality.ts --write` only when the change is intended.

Real in-app engagement reaches the score only through `.github/workflows/engagement.yml`: weekly (and on demand) it exports `data/product-engagement-scores.json` from the `product_engagement` table and opens a pull request — never a direct push, because that file moves the order of the catalog. Below the trust gate the export writes nothing at all.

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
- **Safety flags** — per-entry rating, allergen, pregnancy, comedogenic, endocrine data, plus the Annex II ban list (`prohibited-names.json`, applied in `cosingDecode.ts`)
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

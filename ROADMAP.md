# INCI Analyzer — Project Roadmap & AI Context

> This document serves as the primary reference for the current state of the INCI Analyzer project, its architecture, and future development goals. It is designed to provide context for AI development agents.

---

## 🏗 Architecture Overview

### 1. Core Analysis Engine
- **Parsing**: `normalizeInci` utility splits and cleans raw composition strings.
- **Resolution**: `cosingResolver.ts` matches names against **36,518 local COSING 2026 entries** (exact index → Levenshtein fuzzy fallback). Zero network requests.
- **Annex Data**: `annexes.json` provides EU regulatory data (Annex II–VI: prohibited, restricted, colorants, preservatives, UV filters).
- **Conflict/Synergy Detection**: 8 conflict rules + 10 synergy rules in `cosingResolver.ts`.
- **Analyzers**: Specialized logic for different product types (Serum, Cleanser, Hair, etc.) via `localAnalysisService.ts`.
- **Router**: `ProductAnalyzerRouter` directs compositions to the best-fit specialized analyzer or falls back to the universal one.

### 2. State Management
- **Zustand**: Primary store (`appStore.ts`) handles profile, history, cosmetic bag, and auth state.
- **Persistence**: Persisted to `localStorage` with hydration logic in `App.tsx`.
- **Sync**: Automatic profile and history synchronization with Supabase when authenticated.

### 3. Frontend Stack
- **React 19 + Vite 6**: Modern, fast rendering.
- **Tailwind CSS 4**: Unified design system using CSS variables for theme support.
- **Framer Motion**: Smooth transitions and onboarding animations.
- **i18next**: Multi-language support (RU primary, EN ready).

---

## 🚦 Current Status & Gaps

### ✅ Completed Recently
- **COSING 2026 Migration**: Replaced 604-entry Supabase ingredient DB with 36,518-entry local COSING database from EU Commission API.
  - `cosing.json` (10.4 MB) + `cosing-index.json` (1.8 MB) + `annexes.json` (284 KB) bundled into PWA
  - `cosingResolver.ts` — full client-side resolution with exact match, fuzzy fallback, conflict/synergy detection
  - Primary INCI name alias protection (AQUA/WATER collision fix)
  - Fragrance rating fix (secondary PERFUMING no longer triggers false warning)
  - 8 conflict rules + 10 synergy rules for ingredient interaction analysis
  - PWA build with isolated `cosing-data` chunk (12.8 MB, gzip: 1.9 MB)
  - 22/22 vitest tests passing
- **Stabilized Analyzers**: Fixed `genId` and `dbMap` errors; implemented strict logic for serums and cleansers.
- **Design System**: Unified colors via Tailwind variables; full support for Light/Dark themes in Profile.
- **Onboarding 2.0**: Expanded to include hair density, curl type, and strict mode preferences.
- **Auth Integration**: Supabase Auth connected with profile/history auto-sync.
- **Monetization & Depth**: Implemented Premium-only Routine Synergy Analysis and Product Ratings.
- **Engine Intelligence**: Added AI-powered "Bottom Line" verdicts and seasonal recommendations.
- **UX Improvements**: Enhanced OCR stability with low-light detection and improved historical trend graphs.
- **Localization**: Full Russian/English localization for Admin and Auth screens.

### ⚠️ Technical Debt
- **Offline Parity**: `offlineQueue` works for saves but needs better conflict resolution on reconnect.
- **COSING Data Enrichment**: Expand conflict/synergy rules, add more allergen detection, improve comedogenic scoring with clinical data.

---

## 🗺 Future Roadmap

### Phase 1: UX & Monetization (Completed 🚀)
- [x] **Subscription Prominence**: Premium-only HealthBar features and deep routine analysis.
- [x] **Auth Flow Refinement**: One-click sync for Guest-to-User migration including Cosmetic Bag.
- [x] **Community Features**: Product ratings system integrated with Supabase.

### Phase 2: COSING Architecture (Completed ✅)
- [x] **COSING 2026 Download**: 36,518 ingredients from EU Commission Search API.
- [x] **Compact JSON Build**: `build-cosing-json.ts` — short keys, 18 category rules, rating logic, safety flags.
- [x] **Annex Data Build**: `build-annexes-json.ts` — Annex II–VI CSV parser → `annexes.json`.
- [x] **Local Resolver**: `cosingResolver.ts` — exact match, Levenshtein fuzzy, conflict/synergy detection.
- [x] **PWA Bundling**: Isolated `cosing-data` chunk (12.8 MB), `maximumFileSizeToCacheInBytes` adjusted.
- [x] **Alias Protection**: Primary INCI names protected from alias overwrites (AQUA/WATER fix).
- [x] **Tests**: 22/22 vitest tests passing (resolution, fuzzy search, data quality).

### Phase 3: Engine Intelligence (In Progress 🧠)
- [x] **Routine Synergy**: Complex conflict/synergy analysis (Retinol, Vitamin C, Acids, etc.).
- [x] **Historical Trends**: Visualized skin/hair progress graphs in Diary.
- [x] **AI-Powered Summary**: LLM-generated verdicts for all analyzed products.
- [ ] **Spirit AI Awareness**: Integrate user's current routine into AI consultant context.

### Phase 4: Content & Growth (Next Steps 📈)
- [ ] **Expert Articles**: Integration of dermatological tips into the Result screen.
- [ ] **Partner API**: Allowing 3rd party apps to use the INCI analysis engine.
- [ ] **Advanced Search**: Filter products by concern and "Spirit-approved" status.

---

## 🤖 Context for AI Agents
- **DB Keys**: Always use lowercase for ingredient matching. COSING data uses compact short keys (n, cas, fn, cat, rat).
- **Resolution**: `cosingResolver.ts` is the primary resolution path. `ingredientDbService.ts` is a thin wrapper for backward compatibility.
- **Icons**: Use `lucide-react`.
- **Styling**: Use Tailwind classes. Avoid hardcoded hex colors; use variables like `bg-surface` or `text-text-primary`.
- **Logic**: Prefer `appStore` actions over local state for global data (profile, history).
- **Safety**: The disclaimer is mandatory on the Result screen.

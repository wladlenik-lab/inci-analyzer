# COSING 2026 Migration — Architecture Change Log

> Дата: Июнь 2026
> Статус: **Завершено ✅** (Tasks 1–3 + документация)

---

## Что изменилось

Полная замена Supabase-heavy архитектуры ингредиентов на локальную COSING-базу в PWA-бандле.

| Было | Стало |
|---|---|
| 604 hand-curated записей в Supabase | **36,518** COSING 2026 записей локально |
| Supabase RPC + pg_trgm fuzzy search | `cosingResolver.ts` — zero network requests |
| ~790 MB Supabase (лимит 500 MB) | Supabase auth-only (~50 MB на ~7,000 пользователей) |
| `ingredientDbService.ts` → Supabase | `ingredientDbService.ts` → thin wrapper → `cosingResolver.ts` |

---

## Новые файлы

### Data (src/data/)

| Файл | Размер | Записей | Описание |
|---|---|---|---|
| `cosing.json` | 10.4 MB | 36,518 | Compact format: short keys (n, cas, fn, cat, rat, ann, mc, alg, edc, cmd, psa, dsc) |
| `cosing-index.json` | 1.8 MB | 49,859 | Index: INCI name + aliases + CAS → array index |
| `annexes.json` | 284 KB | 3,858 | EU Annexes II–VI regulatory data |

### Services (src/services/)

| Файл | Описание |
|---|---|
| `cosingResolver.ts` (684 lines) | Основной resolver: exact match → Levenshtein fuzzy → null. Конфликты, синергии, категории, рейтинги |
| `cosingResolver.test.ts` (220 lines) | 22 теста: resolution, fuzzy search, data quality. **22/22 pass** |
| `ingredientDbService.ts` (87 lines) | Thin wrapper для обратной совместимости — делегирует в cosingResolver |

### Build Scripts (scripts/)

| Файл | Описание |
|---|---|
| `build-cosing-json.ts` (403 lines) | Transform raw COSING API data → compact JSON + index |
| `build-annexes-json.ts` (323 lines) | Parse COSING Annex CSV files (II–VI) → annexes.json |

---

## COSING Annexes Breakdown

| Annex | Тип | Записей |
|---|---|---|
| **II** | Запрещённые вещества | 2,429 |
| **III** | Ограниченные (max%, warnings) | 969 |
| **IV** | Разрешённые красители | 252 |
| **V** | Разрешённые консерванты | 175 |
| **VI** | Разрешённые UV-фильтры | 33 |
| **Всего** | | **3,858** |

---

## Rating Logic

| Rating | Правила |
|---|---|
| **bad** | Annex II (prohibited), endocrine disruptors (14 веществ), mercury, hydroquinone |
| **warning** | Annex III (restricted), 28 EU fragrance allergens, harsh surfactants (5), fragrance-only ingredients |
| **good** | Всё остальное (humectants, emollients, antioxidants, peptides, etc.) |

**Важный фикс:** Secondary PERFUMING/FRAGRANCE функция больше не триггерит warning для ингредиентов с primary функциями (HUMECTANT, EMOLLIENT, ANTIOXIDANT, etc.). Пример: GLYCERIN имел PERFUMING как secondary → теперь корректно rated как 'good'.

---

## Conflict & Synergy Rules

### 8 Conflict Rules
1. Retinoids + Acids (AHA/BHA) — irritation, pH neutralization
2. Vitamin C + Niacinamide — reduced efficacy at low pH
3. Benzoyl Peroxide + Retinoids — BPO oxidizes retinoids
4. Retinoids + Vitamin C — pH conflict and irritation
5. AHA/BHA + Retinoids — double exfoliation, barrier damage
6. Copper Peptides + Vitamin C — copper inactivates ascorbic acid
7. Copper Peptides + Strong Actives — may degrade peptide complex
8. Niacinamide + Vitamin C — potential flushing at high concentrations

### 10 Synergy Rules
1. Niacinamide + Hyaluronic Acid — enhanced hydration and barrier
2. Vitamin C + E + Ferulic — antioxidant boost, photoprotection
3. Ceramide + Cholesterol + Fatty Acid — triple lipid barrier repair
4. Retinol + Peptides — peptides soothe retinoid irritation
5. Retinoids + HA/Panthenol — hydration buffers irritation
6. Niacinamide + Ceramide/Peptides — barrier strengthening
7. BHA + Niacinamide — pore clearing + anti-inflammatory
8. HA + Ceramide/Squalane — deep hydration + barrier sealing
9. AHA + HA/Ceramide — exfoliation + barrier repair post-peel
10. Zinc + Niacinamide + BHA — acne-fighting trio

---

## Bug Fixes

### AQUA/WATER Identity Collision
- **Проблема:** Оба существовали как отдельные COSING записи с одинаковым CAS. Alias WATER→'aqua' перезаписывал AQUA's собственный index entry.
- **Фикс:** Primary INCI names собираются в Set, и при построении индекса alias/CAS никогда не перезаписывают primary name.
- **Результат:** AQUA → свой entry (index 3455), WATER → отдельный (index 36141).

### GLYCERIN False-Positive Fragrance Warning
- **Проблема:** COSING lists PERFUMING и FRAGRANCE как secondary functions для GLYCERIN (humectant). Старая логика флажила ЛЮБОЙ ингредиент с PERFUMING как 'warning'.
- **Фикс:** Проверяем наличие primary non-fragrance функций (HUMECTANT, EMOLLIENT, ANTIOXIDANT, etc.) перед warning.
- **Результат:** GLYCERIN корректно rated как 'good' с category 'humectant'.

---

## Vite PWA Build

### Изменения в vite.config.ts

```typescript
// COSING data isolated into its own chunk
manualChunks(id) {
  if (id.includes('src/data/cosing') || id.includes('src/data/annexes')) {
    return 'cosing-data';
  }
  // ... rest of chunking logic
}

// Increased limits for COSING data
maximumFileSizeToCacheInBytes: 15 * 1024 * 1024  // 15 MB (was 3 MB)
chunkSizeWarningLimit: 15000                       // 15 MB (was 700 KB)
```

### Build Output
```
cosing-data-C8-mbXu0.js         12,782 kB │ gzip: 1,938 kB   ← isolated COSING chunk
ingredientDbService-BwM3L6NZ.js     10 kB │ gzip:     4 kB   ← was 12.8 MB before!
PWA precache: 95 entries (15.5 MB)
```

---

## Resolution Pipeline

```
User input: "GLYCERIN"
    ↓
normalize: "glycerin"
    ↓
cosing-index.json exact match → index 18423
    ↓
cosing.json[18423] → { n: "GLYCERIN", cas: "56-81-5", fn: ["HUMECTANT", ...], cat: "humectant", rat: "good", ... }
    ↓
compactToResolved() → full ResolvedIngredient with:
    - category: "humectant"
    - rating: "good"
    - functions: ["hydration", "humectant"]
    - conflicts: []
    - synergies: []
    - pregnancySafe: true
    - comedogenic: 0
    - ...
    ↓
cached in Map<string, ResolvedIngredient>
```

**Fallback (fuzzy):**
```
"GLYCERINE" → normalize → "glycerine"
    ↓
exact match → NOT FOUND
    ↓
Levenshtein scan (≤2 for short names, ≤3 for longer)
    ↓
"glycerin" → distance 1 → match (confidence: 0.7)
```

---

## Verification

### Test Results
```
✓ src/services/cosingResolver.test.ts (22 tests) 373ms

  Test Files  1 passed (1)
       Tests  22 passed (22)
```

### Spot Checks
- ✅ GLYCERIN → rating: 'good', category: 'humectant'
- ✅ AQUA → own entry (not WATER's)
- ✅ SALICYLIC ACID → Annex III (restricted)
- ✅ PHENOXYETHANOL → Annex V (preservative)
- ✅ ZINC OXIDE → Annex VI (UV filter)
- ✅ BENZOPHENONE-3 → Annex VI + rating: 'bad' (endocrine disruptor)
- ✅ METHYLPARABEN → Annex V (preservative)

---

## Как обновить данные

```bash
# Rebuild COSING JSON (если обновили raw data)
npx tsx scripts/build-cosing-json.ts

# Rebuild Annexes (если обновили CSV файлы)
npx tsx scripts/build-annexes-json.ts

# Run tests
npx vitest run src/services/cosingResolver.test.ts

# Verify PWA build
npx vite build
```

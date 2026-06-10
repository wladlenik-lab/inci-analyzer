# Task 7: Testing Checklist

> Dev server running on http://localhost:5173

## ✅ What's Ready

- ✅ New Supabase project created (aruqajvwpilrwnhihpgh.supabase.co)
- ✅ Migration 012 applied (auth-only schema)
- ✅ .env updated with new credentials
- ✅ Dev server started

---

## 🧪 Test Plan

### 1. Guest Mode Test (No Auth)

**URL:** http://localhost:5173

**Test Steps:**
1. Open in browser
2. Click "Начать анализ" or "Универсальный анализ"
3. Enter test INCI composition:
   ```
   AQUA, GLYCERIN, NIACINAMIDE, BUTYLENE GLYCOL, SODIUM HYALURONATE, PANTHENOL, ALLANTOIN
   ```
4. Click "Анализировать"
5. **Expected:** Result screen with score 80-95 (all good ingredients)

**What to check:**
- ✅ Analysis works WITHOUT login (local COSING data)
- ✅ Result shows instantly (<1 second)
- ✅ No network errors in console
- ✅ Ingredient details displayed
- ✅ Score breakdown visible

---

### 2. Registration Test

**URL:** http://localhost:5173/registration

**Test Steps:**
1. Enter email (use temporary email if needed)
2. Enter password (min 6 chars)
3. Click "Зарегистрироваться"
4. **Expected:** Email confirmation sent

**What to check:**
- ✅ Supabase auth works
- ✅ No errors in console
- ✅ Redirect to onboarding or confirmation screen

---

### 3. Onboarding Test

**URL:** http://localhost:5173/onboarding (after registration)

**Test Steps:**
1. Fill in profile:
   - Name: "Test User"
   - Age: 25
   - Skin type: "combination"
   - Concerns: ["acne", "hydration"]
2. Complete all 8 steps
3. Accept terms & privacy
4. Click "Завершить"
5. **Expected:** Redirect to Home screen

**What to check:**
- ✅ All form inputs work
- ✅ Data saves to Supabase (user_profiles table)
- ✅ Navigation works
- ✅ Onboarding completes successfully

---

### 4. Analysis + Save Test (Logged In)

**URL:** http://localhost:5173/input

**Test Steps:**
1. Enter INCI composition (same as step 1):
   ```
   AQUA, NIACINAMIDE, GLYCERIN, RETINOL, HYALURONIC ACID
   ```
2. Select product type: "Serum"
3. Click "Анализировать"
4. On result screen, click "Сохранить в историю"
5. **Expected:** Saved to history

**What to check:**
- ✅ Analysis works while logged in
- ✅ Save to history works (user_analyses table)
- ✅ Can navigate to /history and see saved analysis
- ✅ Profile data affects recommendations

---

### 5. Cosmetic Bag Test

**URL:** http://localhost:5173/cosmeticbag

**Test Steps:**
1. Click "Добавить продукт"
2. Select "Из истории" OR "Ввести новый"
3. Add product with composition
4. Set time of day: "AM"
5. Save
6. **Expected:** Product added to cosmetic bag

**What to check:**
- ✅ Add product works
- ✅ Data saves to Supabase (user_routines table)
- ✅ Routine analysis shows conflicts/synergies
- ✅ Can drag-and-drop to reorder
- ✅ Can edit/delete products

---

### 6. Offline Mode Test

**Test Steps:**
1. Open Chrome DevTools (F12)
2. Go to Network tab
3. Check "Offline" checkbox
4. Navigate to http://localhost:5173/input
5. Enter composition and analyze
6. **Expected:** Analysis still works!

**What to check:**
- ✅ Analysis works offline (local COSING data)
- ✅ No network errors
- ✅ Score calculated
- ✅ Only Supabase requests fail (auth/sync)

---

### 7. History Sync Test

**Test Steps:**
1. Log out
2. Log in again
3. Navigate to /history
4. **Expected:** All saved analyses are there

**What to check:**
- ✅ Analyses persist after logout/login
- ✅ Supabase sync works
- ✅ RLS policies allow user to see own data

---

### 8. Profile Persistence Test

**Test Steps:**
1. Go to /profile
2. Change skin type to "oily"
3. Save
4. Refresh page
5. Go back to /profile
6. **Expected:** Skin type still "oily"

**What to check:**
- ✅ Profile updates save to Supabase
- ✅ localStorage sync works
- ✅ Data persists across page refresh

---

## 🔍 Browser Console Checks

Open DevTools Console (F12) and verify:

### ✅ No Critical Errors

Should NOT see:
- ❌ "Failed to fetch"
- ❌ "COSING data not loaded"
- ❌ "Supabase connection failed"
- ❌ TypeScript errors (in dev mode)

### ✅ Expected Logs

May see (OK):
- ℹ️ "COSING resolver initialized"
- ℹ️ "Profile loaded from localStorage"
- ℹ️ "Analysis completed in Xms"

---

## 🎯 Success Criteria

### Must Pass (Critical)

- ✅ Analysis works WITHOUT login (guest mode)
- ✅ Analysis works OFFLINE (no network)
- ✅ Analysis is FAST (<1 second)
- ✅ Registration/login works
- ✅ Profile saves to Supabase
- ✅ History saves to Supabase

### Should Pass (Important)

- ✅ Cosmetic bag works
- ✅ Routine analysis shows conflicts/synergies
- ✅ Onboarding completes
- ✅ Data persists after logout/login

### Nice to Have

- ✅ Smooth animations
- ✅ No TypeScript warnings in console
- ✅ Fast page transitions

---

## 🐛 Known Issues (Non-Blocking)

1. **TypeScript errors in build** — некритичные типовые несоответствия (ProductType, HairDensity)
2. **Annex III/V/VI missing** — не влияет на основной анализ
3. **Some trendy ingredients missing** — 76.3% coverage is acceptable

---

## 📊 Performance Benchmarks

Expected performance on modern browser:

| Metric | Target | Notes |
|--------|--------|-------|
| Analysis time | <100ms | Local COSING lookup |
| Initial load | <2s | First visit, no cache |
| PWA cache load | <500ms | Subsequent visits |
| COSING data parse | <300ms | On first import |

---

## 🚀 Next: Production Build

If all tests pass:

```bash
# Stop dev server
Ctrl+C

# Build production
npm run build

# Preview production build
npm run preview

# Deploy (choose one)
netlify deploy --prod --dir=dist
# OR
vercel --prod
# OR
npx wrangler pages deploy dist
```

---

## 📝 Report Issues

If you find any issues during testing:

1. Check browser console for errors
2. Check Network tab for failed requests
3. Check Supabase Dashboard → Table Editor → Verify data
4. Note the exact steps to reproduce

---

_Ready to test? Open http://localhost:5173 in your browser!_

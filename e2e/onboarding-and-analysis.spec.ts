import { test, expect } from '@playwright/test';

/**
 * E2E Test Suite: Critical User Journeys for INCI Analyzer
 *
 * Covers:
 * 1. Onboarding completion
 * 2. Input → Analyze → Result flow
 * 3. Result screen elements and share button
 * 4. History persistence after save
 * 5. Navigation via BottomTabs
 * 6. Basic offline handling
 */

test.describe('Onboarding & First Analysis', () => {
  test.beforeEach(async ({ page }) => {
    // Clear localStorage so onboarding starts fresh
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
  });

  test('completes onboarding and lands on home', async ({ page }) => {
    await page.goto('/');
    
    // Total 7 slides
    for (let i = 0; i < 6; i++) {
      await page.locator('button:has-text("Далее")').first().click();
    }
    
    // On the last slide, we need to check checkboxes and click Finish
    await page.locator('text=Я принимаю условия').click();
    await page.locator('text=Я подтверждаю, что приложение').click();
    await page.locator('text=Я соглашаюсь на обработку').click();
    
    await page.locator('button:has-text("Готово")').first().click();
    
    await expect(page).toHaveURL(/.*home/);
    await expect(page.locator('text=INCI Analyzer')).toBeVisible();
  });

  test('navigates Face → Serum → inputs composition → gets result', async ({ page }) => {
    // Skip onboarding via localStorage hack for speed
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({ state: { onboardingCompleted: true, profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false, concerns: [], allergies: [], strictMode: false, showUnknownIngredients: true, concentrationUnit: 'percent', showConflicts: true, theme: 'system', notificationsEnabled: true, haptics: true, appLockEnabled: false, appLockPinHash: '' }, history: [], currentAnalysis: null, selectedCategory: null, selectedSubcategory: null, currentScreen: 'home', cosmeticBag: [], cosmeticBagAnalysis: null, account: null, isAuthenticated: false, toasts: [], privacyAccepted: true, privacyAcceptedDate: new Date().toISOString(), privacyVersion: '1.0' } }));
    });
    await page.reload();

    // Tap Face category
    await page.locator('text=Лицо').first().click();
    await expect(page).toHaveURL(/.*subcategory/);

    // Tap Serum
    await page.locator('text=Сыворотка').first().click();
    await expect(page).toHaveURL(/.*input/);

    // Type composition
    const textarea = page.locator('textarea').first();
    await textarea.fill('Water, Niacinamide, Hyaluronic Acid, Glycerin');

    // Click Analyze
    await page.locator('button:has-text("Анализировать")').click();

    // Result screen should appear
    await expect(page).toHaveURL(/.*result/);
    await expect(page.locator('text=Анализ')).toBeVisible();
    await expect(page.locator('text=Сыворотка')).toBeVisible();
  });

  test('share button copies link to clipboard', async ({ page, context }) => {
    // Grant clipboard permissions
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({ state: { onboardingCompleted: true, profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false, concerns: [], allergies: [], strictMode: false, showUnknownIngredients: true, concentrationUnit: 'percent', showConflicts: true, theme: 'system', notificationsEnabled: true, haptics: true, appLockEnabled: false, appLockPinHash: '' }, history: [], currentAnalysis: null, selectedCategory: null, selectedSubcategory: null, currentScreen: 'home', cosmeticBag: [], cosmeticBagAnalysis: null, account: null, isAuthenticated: false, toasts: [], privacyAccepted: true, privacyAcceptedDate: new Date().toISOString(), privacyVersion: '1.0' } }));
    });
    await page.reload();

    await page.locator('text=Лицо').first().click();
    await page.locator('text=Сыворотка').first().click();
    await page.locator('textarea').first().fill('Water, Retinol, Glycerin');
    await page.locator('button:has-text("Анализировать")').click();

    await expect(page).toHaveURL(/.*result/);

    // Click share
    const shareBtn = page.locator('button[aria-label="Поделиться анализом"]').first();
    await shareBtn.click();

    // If navigator.share unavailable, clipboard fallback should show toast
    await expect(page.locator('text=Ссылка на анализ скопирована')).toBeVisible({ timeout: 5000 });

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toContain('/analysis/');
  });

  test('saves analysis and persists in history', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({ state: { onboardingCompleted: true, profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false, concerns: [], allergies: [], strictMode: false, showUnknownIngredients: true, concentrationUnit: 'percent', showConflicts: true, theme: 'system', notificationsEnabled: true, haptics: true, appLockEnabled: false, appLockPinHash: '' }, history: [], currentAnalysis: null, selectedCategory: null, selectedSubcategory: null, currentScreen: 'home', cosmeticBag: [], cosmeticBagAnalysis: null, account: null, isAuthenticated: false, toasts: [], privacyAccepted: true, privacyAcceptedDate: new Date().toISOString(), privacyVersion: '1.0' } }));
    });
    await page.reload();

    await page.locator('text=Лицо').first().click();
    await page.locator('text=Крем').first().click();
    await page.locator('textarea').first().fill('Water, Shea Butter, Dimethicone');
    await page.locator('button:has-text("Анализировать")').click();

    await expect(page).toHaveURL(/.*result/);

    // Click Save
    await page.locator('text=Сохранить').first().click();

    // Go to history via bottom tabs
    await page.locator('text=История').first().click();
    await expect(page).toHaveURL(/.*history/);
    await expect(page.locator('text=Крем')).toBeVisible();
  });

  test('bottom tabs navigate correctly', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({ state: { onboardingCompleted: true, profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false, concerns: [], allergies: [], strictMode: false, showUnknownIngredients: true, concentrationUnit: 'percent', showConflicts: true, theme: 'system', notificationsEnabled: true, haptics: true, appLockEnabled: false, appLockPinHash: '' }, history: [], currentAnalysis: null, selectedCategory: null, selectedSubcategory: null, currentScreen: 'home', cosmeticBag: [], cosmeticBagAnalysis: null, account: null, isAuthenticated: false, toasts: [], privacyAccepted: true, privacyAcceptedDate: new Date().toISOString(), privacyVersion: '1.0' } }));
    });
    await page.reload();
    
    const tabs = [
      { label: 'Косметичка', url: '/cosmeticbag' },
      { label: 'История', url: '/history' },
      { label: 'Профиль', url: '/profile' },
      { label: 'Анализ', url: '/' },
    ];

    for (const tab of tabs) {
      await page.locator(`button:has-text("${tab.label}")`).first().click({ force: true });      
      await expect(page).toHaveURL(new RegExp(`.*${tab.url.replace('/', '')}`));
    }
  });
});

test.describe('InputScreen edge cases', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({ state: { onboardingCompleted: true, profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false, concerns: [], allergies: [], strictMode: false, showUnknownIngredients: true, concentrationUnit: 'percent', showConflicts: true, theme: 'system', notificationsEnabled: true, haptics: true, appLockEnabled: false, appLockPinHash: '' }, history: [], currentAnalysis: null, selectedCategory: null, selectedSubcategory: null, currentScreen: 'home', cosmeticBag: [], cosmeticBagAnalysis: null, account: null, isAuthenticated: false, toasts: [], privacyAccepted: true, privacyAcceptedDate: new Date().toISOString(), privacyVersion: '1.0' } }));
    });
    await page.reload();
    await page.locator('text=Лицо').first().click();
    await page.locator('text=Тонер').first().click();
  });

  test('paste button works when clipboard has text', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.evaluate(async () => {
      await navigator.clipboard.writeText('Water, Glycerin');
    });

    await page.locator('button:has-text("Вставить")').click();
    const textarea = page.locator('textarea').first();
    await expect(textarea).toHaveValue(/Water, Glycerin/);
  });

  test('analyze button disabled when textarea empty', async ({ page }) => {
    const btn = page.locator('button:has-text("Анализировать")').first();
    await expect(btn).toBeDisabled();
  });

  test('clear button empties textarea', async ({ page }) => {
    const textarea = page.locator('textarea').first();
    await textarea.fill('Water, Glycerin');
    await page.locator('button:has-text("Очистить")').click();
    await expect(textarea).toHaveValue('');
  });
});

test.describe('Offline handling', () => {
  test('shows offline banner when network is down', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({ state: { onboardingCompleted: true, profile: { language: 'ru', skinType: 'normal', sensitivity: 'low', pregnancy: false, concerns: [], allergies: [], strictMode: false, showUnknownIngredients: true, concentrationUnit: 'percent', showConflicts: true, theme: 'system', notificationsEnabled: true, haptics: true, appLockEnabled: false, appLockPinHash: '' }, history: [], currentAnalysis: null, selectedCategory: null, selectedSubcategory: null, currentScreen: 'home', cosmeticBag: [], cosmeticBagAnalysis: null, account: null, isAuthenticated: false, toasts: [], privacyAccepted: true, privacyAcceptedDate: new Date().toISOString(), privacyVersion: '1.0' } }));
    });
    await page.reload();

    await page.context().setOffline(true);
    await page.reload();

    await expect(page.locator('text=Нет подключения')).toBeVisible({ timeout: 10000 });

    await page.context().setOffline(false);
  });
});

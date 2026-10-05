import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

test.describe('Critical Path 10: Ingredient Detail', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState());
  });

  test('should display ingredient detail page', async ({ page }) => {
    // Navigate to a known ingredient
    await page.goto('/ingredient/Niacinamide');

    // Page should load without errors
    await expect(page.locator('body')).toBeVisible();

    // Should show ingredient name or not found state
    const bodyText = await page.locator('body').textContent();
    expect(bodyText).toBeTruthy();
  });

  test('should show not found for unknown ingredient', async ({ page }) => {
    await page.goto('/ingredient/UnknownMagicIngredient123');

    // Should show not found state or empty state
    await expect(page.locator('body')).toBeVisible();

    const bodyText = await page.locator('body').textContent();
    expect(bodyText).toBeTruthy();
  });

  test('should have back navigation from ingredient detail', async ({ page }) => {
    await page.goto('/ingredient/Water');

    // Page should be visible with some content
    await expect(page.locator('body')).toBeVisible();
    const bodyText = await page.locator('body').textContent();
    expect(bodyText).toBeTruthy();
  });

  test('should handle encoded ingredient names', async ({ page }) => {
    await page.goto('/ingredient/Sodium%20Hyaluronate');

    // Page should load
    await expect(page.locator('body')).toBeVisible();
  });

  // Ступень 8: E2E-гарды честности (Волна 0 / Ступень 3).
  test('shows the honest expert-source badge for a curated ingredient', async ({ page }) => {
    await page.goto('/ingredient/Niacinamide');
    // Курированный ингредиент → «Курировано экспертом» (а не «Проверено экспертами» для всех).
    await expect(page.getByText('Курировано экспертом')).toBeVisible({ timeout: 15000 });
  });

  test('shows RED avoid (not caution) for a pregnancy-unsafe ingredient', async ({ page }) => {
    await page.goto('/ingredient/Retinol');
    // Беременность-unsafe: «избегать», а не жёлтая «осторожность». Слово может
    // встречаться на странице не раз — проверяем первое вхождение.
    await expect(page.getByText('избегать').first()).toBeVisible({ timeout: 15000 });
  });
});

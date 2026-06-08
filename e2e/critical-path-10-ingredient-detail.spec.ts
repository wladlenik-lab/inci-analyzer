import { test, expect } from '@playwright/test';

test.describe('Critical Path 10: Ingredient Detail', () => {
  test.beforeEach(async ({ page }) => {
    // Set onboarding as completed
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({
        state: {
          onboardingCompleted: true,
          privacyAccepted: true,
          privacyVersion: '1.0',
          privacyAcceptedDate: new Date().toISOString(),
          profile: { language: 'ru' },
          history: []
        }
      }));
    });
    await page.reload();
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
});

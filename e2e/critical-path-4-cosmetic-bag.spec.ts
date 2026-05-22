import { test, expect } from '@playwright/test';

test.describe('Critical Path 4: Cosmetic Bag', () => {
  test.beforeEach(async ({ page }) => {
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

  test('should navigate to cosmetic bag and add a product', async ({ page }) => {
    // Navigate to cosmetic bag
    await page.goto('/cosmeticbag');

    // Check that cosmetic bag screen is visible
    await expect(page.locator('text=Косметичка')).toBeVisible({ timeout: 5000 });

    // Click add product button
    await page.click('button[class*="bg-primary"]:has(.lucide-plus)');

    // Fill product form
    await page.fill('input[placeholder*="название" i]', 'Test Serum');
    await page.selectOption('select', { label: 'Сыворотка' });

    // Save product
    await page.click('text=Добавить');

    // Verify product appears in the list
    await expect(page.locator('text=Test Serum')).toBeVisible();
  });

  test('should analyze cosmetic bag and show conflicts', async ({ page }) => {
    await page.goto('/cosmeticbag');

    // Add first product
    await page.click('button[class*="bg-primary"]:has(.lucide-plus)');
    await page.fill('input[placeholder*="название" i]', 'Retinol Cream');
    await page.selectOption('select', { label: 'Крем' });
    await page.click('text=Добавить');

    // Add second product with potential conflict
    await page.click('button[class*="bg-primary"]:has(.lucide-plus)');
    await page.fill('input[placeholder*="название" i]', 'AHA Toner');
    await page.selectOption('select', { label: 'Тонер' });
    await page.click('text=Добавить');

    // Run analysis
    await page.click('text=Анализ рутины');

    // Check for conflict warning
    await expect(page.locator('text=конфликт')).toBeVisible({ timeout: 10000 });
  });
});

import { test, expect } from '@playwright/test';

test.describe('Critical Path 1: Text Analysis', () => {
  test.beforeEach(async ({ page }) => {
    // Set onboarding as completed in localStorage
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
    // Reload to apply the storage state
    await page.reload();
  });

  test('should analyze text and show result with Niacinamide', async ({ page }) => {
    // Navigate to home screen
    await page.goto('/');
    
    // Select universal analysis
    await page.click('text=Универсальный анализ');
    
    // Wait for input screen
    await expect(page.locator('textarea')).toBeVisible();
    
    // Insert test text
    const testText = 'Aqua, Glycerin, Niacinamide, Panthenol, Hyaluronic Acid';
    await page.fill('textarea', testText);
    
    // Click analyze button
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');
    
    // Wait for result screen
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });

    // Expand ingredients list
    await page.click('button:has-text("Показать полный состав")');
    
    // Check that Niacinamide is in the ingredient list
    await expect(page.locator('text=Niacinamide')).toBeVisible();
    
    // Check that overall score is displayed
    await expect(page.locator('[class*="score"]')).toBeVisible();
  });
});

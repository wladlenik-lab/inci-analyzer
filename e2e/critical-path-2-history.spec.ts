import { test, expect } from '@playwright/test';

test.describe('Critical Path 2: History', () => {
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

  test('should save and display analysis in history', async ({ page }) => {
    // Navigate to home screen
    await page.goto('/');
    
    // Select universal analysis
    await page.click('text=Универсальный анализ');
    
    // Insert test text
    const testText = 'Aqua, Glycerin, Niacinamide';
    await page.fill('textarea', testText);
    
    // Click analyze button
    await page.click('text=АНАЛИЗИРОВАТЬ СОСТАВ');
    
    // Wait for result screen
    await expect(page.locator('text=Анализ состава')).toBeVisible({ timeout: 30000 });
    
    // Navigate to history screen
    // Wait for hydration and navigation
    await page.waitForTimeout(1000);
    await page.click('text=/История/i');
    await expect(page).toHaveURL(/\/history/);
    
    // Wait for history screen
    await expect(page.locator('h1')).toContainText(/История/i);
    
    // Check that the analysis is saved in history
    await expect(page.locator('text=Niacinamide')).toBeVisible();
    
    // Test filtering by category
    await page.click('text=Лицо');
    // Should still show the analysis
    await expect(page.locator('text=Niacinamide')).toBeVisible();
  });
});

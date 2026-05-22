import { test, expect } from '@playwright/test';

test.describe('Critical Path 5: Spirit AI & Progress Diary', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({
        state: {
          onboardingCompleted: true,
          privacyAccepted: true,
          privacyVersion: '1.0',
          privacyAcceptedDate: new Date().toISOString(),
          profile: { language: 'ru', skinType: 'normal' },
          history: []
        }
      }));
    });
    await page.reload();
  });

  test('should open Spirit chat and get a response', async ({ page }) => {
    await page.goto('/spirit');

    // Check landing state
    await expect(page.locator('text=Spirit AI')).toBeVisible({ timeout: 5000 });

    // Start chat
    await page.click('text=Начать диалог');

    // Type a question
    await page.fill('textarea[placeholder*="Спроси"]', 'что такое ниацинамид');
    await page.keyboard.press('Enter');

    // Wait for response
    await expect(page.locator('text=Ниацинамид')).toBeVisible({ timeout: 15000 });
  });

  test('should switch to Progress Diary tab', async ({ page }) => {
    await page.goto('/spirit');

    // Click Diary tab
    await page.click('text=Дневник');

    // Check diary form is visible
    await expect(page.locator('text=Новая запись')).toBeVisible();
    await expect(page.locator('text=Настроение')).toBeVisible();
    await expect(page.locator('text=Симптомы')).toBeVisible();
  });

  test('should show quick prompts on landing', async ({ page }) => {
    await page.goto('/spirit');

    // Check quick prompts exist
    await expect(page.locator('button:has-text("Ретинол")')).toBeVisible();
    await expect(page.locator('button:has-text("Ниацинамид")')).toBeVisible();
  });
});

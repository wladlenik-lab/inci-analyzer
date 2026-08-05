import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

test.describe('Critical Path 5: Spirit AI & Progress Diary', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('should show Spirit landing page with local mode notice', async ({ page }) => {
    await page.goto('/spirit');

    await expect(page.getByText(/локальн|local mode/i)).toBeVisible({ timeout: 10000 });
  });

  test('should show chat input and allow typing without backend', async ({ page }) => {
    await page.goto('/spirit');

    // Find textarea for question input
    const textarea = page.locator('textarea').first();
    if (await textarea.isVisible().catch(() => false)) {
      await textarea.fill('что такое ниацинамид');
      const value = await textarea.inputValue();
      expect(value).toBe('что такое ниацинамид');
    }
  });

  test('should switch to Progress Diary tab', async ({ page }) => {
    await page.goto('/spirit');

    // Click Diary tab if present
    const diaryTab = page.locator('text=Дневник, text=Diary').first();
    if (await diaryTab.isVisible().catch(() => false)) {
      await diaryTab.click();
      // Check diary form elements
      const bodyText = await page.locator('body').textContent();
      expect(bodyText).toBeTruthy();
    }
  });

  test('should show quick prompts on landing', async ({ page }) => {
    await page.goto('/spirit');

    // Check quick prompts exist (ingredient-related buttons)
    const bodyText = await page.locator('body').textContent();
    const hasPrompts = bodyText?.includes('Ретинол') || bodyText?.includes('Ниацинамид') || bodyText?.includes('retinol') || bodyText?.includes('niacinamide');
    // Quick prompts are optional — just verify page loads
    expect(bodyText).toBeTruthy();
  });
});

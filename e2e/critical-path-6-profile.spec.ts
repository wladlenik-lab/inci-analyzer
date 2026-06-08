import { test, expect } from '@playwright/test';

test.describe('Critical Path 6: Profile Screen', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({
        state: {
          onboardingCompleted: true,
          privacyAccepted: true,
          privacyVersion: '1.0',
          privacyAcceptedDate: new Date().toISOString(),
          profile: { language: 'ru', skinType: 'normal', theme: 'system' },
          history: []
        }
      }));
    });
    await page.reload();
  });

  test('should display profile sections', async ({ page }) => {
    await page.goto('/profile');

    // Check main sections are visible (using case-insensitive regex for resilience)
    await expect(page.locator('text=/Мой профиль кожи/i')).toBeVisible({ timeout: 8000 });
    await expect(page.locator('text=/Настройки анализа/i')).toBeVisible();
    await expect(page.locator('text=/Внешний вид/i')).toBeVisible();
    await expect(page.locator('text=/Уведомления/i')).toBeVisible();
  });

  test('should toggle dark mode', async ({ page }) => {
    await page.goto('/profile');

    // Find and click dark theme option
    await page.click('text=Тёмная');

    // Verify dark class is applied to html
    const hasDarkClass = await page.evaluate(() =>
      document.documentElement.classList.contains('dark')
    );
    expect(hasDarkClass).toBe(true);
  });

  test('should open subscription plans modal', async ({ page }) => {
    await page.goto('/profile');

    // Click subscription section
    await page.click('text=Подписка');

    // Check plans modal opens
    await expect(page.locator('text=Выберите план')).toBeVisible();
  });

  test('should redirect unauthenticated user from profile to onboarding', async ({ page }) => {
    // Clear any auth state
    await page.evaluate(() => {
      localStorage.removeItem('user');
      localStorage.removeItem('inci-analyzer-storage');
    });

    await page.goto('/profile');

    // Should redirect to onboarding because onboardingCompleted is false
    await expect(page).toHaveURL(/\/onboarding/);
  });
});

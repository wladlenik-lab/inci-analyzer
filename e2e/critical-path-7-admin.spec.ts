import { test, expect } from '@playwright/test';

test.describe('Critical Path 7: Admin Panel', () => {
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
          history: [],
          isAuthenticated: true,
          account: { id: 1, email: 'admin@test.com', authProvider: 'email', isPremium: true, isAdmin: true, createdAt: new Date().toISOString() }
        }
      }));
      localStorage.setItem('user', JSON.stringify({ id: 'admin-user', email: 'admin@test.com' }));
    });
    await page.reload();
  });

  test('should display admin dashboard with stats', async ({ page }) => {
    await page.goto('/admin');

    // Check admin panel loads
    await expect(page.locator('text=Админ-панель')).toBeVisible({ timeout: 5000 });

    // Check stat cards
    await expect(page.locator('text=Пользователи')).toBeVisible();
    await expect(page.locator('text=Premium')).toBeVisible();
    await expect(page.locator('text=Анализов')).toBeVisible();
    await expect(page.locator('text=Сегодня')).toBeVisible();
  });

  test('should redirect non-admin user to home', async ({ page }) => {
    // Set non-admin account
    await page.evaluate(() => {
      localStorage.setItem('inci-analyzer-storage', JSON.stringify({
        state: {
          onboardingCompleted: true,
          privacyAccepted: true,
          privacyVersion: '1.0',
          privacyAcceptedDate: new Date().toISOString(),
          profile: { language: 'ru' },
          history: [],
          isAuthenticated: true,
          account: { id: 2, email: 'user@test.com', authProvider: 'email', isPremium: false, isAdmin: false, createdAt: new Date().toISOString() }
        }
      }));
    });
    await page.reload();

    await page.goto('/admin');

    // Should redirect to home
    await expect(page).toHaveURL('/', { timeout: 5000 });
  });
});

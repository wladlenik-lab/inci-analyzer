import { test, expect } from '@playwright/test';

test.describe('Critical Path 3: Authentication', () => {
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

  test('should show error on invalid login credentials', async ({ page }) => {
    // Navigate to login screen
    await page.goto('/login');
    
    // Fill in invalid credentials
    await page.fill('input[type="email"]', 'invalid@test.com');
    await page.fill('input[type="password"]', 'wrongpassword');
    
    // Click login button
    await page.click('text=Войти');
    
    // Wait for error message
    await expect(page.locator('text=Ошибка входа')).toBeVisible({ timeout: 5000 });
  });

  test('should successfully login with valid credentials and save token', async ({ page }) => {
    // Navigate to login screen
    await page.goto('/login');
    
    // Fill in valid credentials (assuming test user exists)
    await page.fill('input[type="email"]', 'test@example.com');
    await page.fill('input[type="password"]', 'testpassword123');
    
    // Click login button
    await page.click('text=Войти');
    
    // Wait for successful redirect to home
    await expect(page).toHaveURL('/', { timeout: 10000 });
    
    // Check that token is saved in localStorage
    const accessToken = await page.evaluate(() => localStorage.getItem('access_token'));
    expect(accessToken).toBeTruthy();
  });
});

import { test, expect } from '@playwright/test';

test.describe('Critical Path 8: PWA & Offline Behavior', () => {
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

  test('should have PWA manifest link', async ({ page }) => {
    await page.goto('/');

    // Check manifest is present (injected by vite-plugin-pwa)
    const manifestLink = await page.locator('link[rel="manifest"]').count();
    expect(manifestLink).toBeGreaterThan(0);
  });

  test('should have theme-color meta tags', async ({ page }) => {
    await page.goto('/');

    const themeColor = await page.locator('meta[name="theme-color"]').count();
    expect(themeColor).toBeGreaterThan(0);
  });

  test('should show offline banner when network is offline', async ({ page, context }) => {
    await page.goto('/');

    // Simulate offline
    await context.setOffline(true);

    // Check offline banner appears
    await expect(page.locator('text=офлайн')).toBeVisible({ timeout: 5000 });

    // Restore online
    await context.setOffline(false);
  });

  test('should have apple-touch-icon links for iOS', async ({ page }) => {
    await page.goto('/');

    const appleIcons = await page.locator('link[rel="apple-touch-icon"]').count();
    expect(appleIcons).toBeGreaterThan(0);
  });

  test('should have viewport meta with viewport-fit=cover', async ({ page }) => {
    await page.goto('/');

    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
    expect(viewport).toContain('viewport-fit=cover');
  });

  test('should have CSP meta tag', async ({ page }) => {
    await page.goto('/');

    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').count();
    expect(csp).toBe(1);
  });
});

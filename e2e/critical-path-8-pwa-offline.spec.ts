import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState, waitForAppBoot } from './helpers';

test.describe('Critical Path 8: PWA & Offline Behavior', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState());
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

    // The webServer runs `npm run dev`, where the service worker is NOT
    // registered (main.tsx registers it only in PROD). Reloading while
    // offline therefore fails with ERR_INTERNET_DISCONNECTED, so we rely on
    // the `offline` event instead: OfflineBanner (useOnlineStatus) listens to
    // it directly and renders without a navigation.
    //
    // Wait for a FULL boot first: cutting the network while lazy chunks are
    // still importing crashes the app into the ErrorBoundary ("Importing a
    // module script failed") instead of showing the banner — seen on the
    // slower mobile projects.
    await waitForAppBoot(page);
    await context.setOffline(true);

    // Banner copy: 'Нет сети — приложение работает в офлайн-режиме'.
    await expect(page.getByText(/офлайн-режиме|Нет сети/)).toBeVisible({ timeout: 5000 });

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

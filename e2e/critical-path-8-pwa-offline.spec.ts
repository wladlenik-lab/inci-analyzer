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
    // Настоящая офлайн-загрузка (precache, ленивые чанки, база знаний) проверяется
    // отдельно — на собранном бандле за `vite preview`: e2e/offline-cold-load.spec.ts.
    // Здесь же остаётся только событийная часть, недоступная там на WebKit.
    //
    // Wait for a FULL boot first: cutting the network while lazy chunks are
    // still importing crashes the app into the ErrorBoundary ("Importing a
    // module script failed") instead of showing the banner — seen on the
    // slower mobile projects.
    await waitForAppBoot(page);
    await context.setOffline(true);

    // Собственно гонка, из-за которой тест плыл на WebKit: `setOffline` применяет
    // смену состояния не мгновенно, а `useOnlineStatus` по событию focus читает
    // `navigator.onLine` ровно один раз. Если дёрнуть focus раньше, чем движок
    // перевернул флаг, safety-net перечитывает «онлайн» — и баннер не появляется
    // никогда. Поэтому сначала ждём, что движок правда перевернул onLine, и
    // только потом дёргаем событие.
    await expect.poll(() => page.evaluate(() => navigator.onLine), { timeout: 10_000 }).toBe(false);

    // Chromium/Gecko dispatch a window 'offline' event on setOffline; WebKit
    // flips navigator.onLine WITHOUT firing the event. useOnlineStatus re-reads
    // navigator.onLine on focus/pageshow/visibilitychange (the missed-event safety
    // net for backgrounded mobile tabs) — dispatch focus to exercise that path so
    // the banner is cross-engine reliable, not dependent on a synthetic event.
    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('pageshow'));
    });

    // Banner copy: 'Нет сети — приложение работает в офлайн-режиме'.
    await expect(page.getByText(/офлайн-режиме|Нет сети/)).toBeVisible({ timeout: 10_000 });

    // Restore online — и тем же путём убедиться, что safety-net работает в
    // обе стороны: баннер обязан уйти, когда перечитанный флаг снова «онлайн».
    await context.setOffline(false);
    await expect.poll(() => page.evaluate(() => navigator.onLine), { timeout: 10_000 }).toBe(true);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(page.getByText(/офлайн-режиме/)).toBeHidden({ timeout: 10_000 });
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

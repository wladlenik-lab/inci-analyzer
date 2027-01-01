import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

test.describe('Critical Path 2: History', () => {
  test.beforeEach(async ({ page }) => {
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState());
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

    // Автосейв — эффект на монтировании + persist с debounce ~300 мс. Под
    // нагрузкой полного прогона «назад» уходил раньше записи, и история
    // оставалась пустой (флейк webkit 23.10.2026). Ждём ИМЕННО записанную мету,
    // а не «наверное, успело».
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            try {
              const raw = localStorage.getItem('inci-analyzer-storage');
              const parsed = raw ? JSON.parse(raw) : null;
              return parsed?.state?.historyMeta?.length ?? 0;
            } catch {
              return 0;
            }
          }),
        { timeout: 15_000, message: 'анализ не попал в persisted historyMeta' },
      )
      .toBeGreaterThan(0);

    // ResultScreen auto-saves the analysis on mount. The header back button
    // returns to the previous SPA entry (the input screen), so go home directly
    // to reach the bottom tabs.
    await page.goto('/');
    await expect(page).toHaveURL('/');

    await page
      .locator('button:visible')
      .filter({ hasText: /^История$/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/history/);

    // Wait for history screen
    await expect(page.locator('h1')).toContainText(/История/i);

    // Stage 5: local retention policy is disclosed on the screen.
    await expect(page.getByTestId('history-retention-policy')).toBeVisible();

    // History cards show the product-type title (not the INCI list), so the
    // entry for a universal analysis is «Универсальный анализ».
    await expect(page.getByText('Универсальный анализ').first()).toBeVisible();

    // Test filtering by category: universal analyses are NOT face products,
    // so the «Лицо» filter must hide the entry and «Все» bring it back.
    await page.getByRole('button', { name: 'Лицо', exact: true }).click();
    await expect(page.getByText('Универсальный анализ')).toHaveCount(0);
    await page.getByRole('button', { name: 'Все', exact: true }).click();
    await expect(page.getByText('Универсальный анализ').first()).toBeVisible();
  });
});

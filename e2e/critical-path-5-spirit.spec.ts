import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Critical Path 5 (repurposed, plan «Мэтч» Step 4): the Spirit/Progress routes
 * are gone — legacy deep links must land on «Мэтч», and the picker renders.
 */
test.describe('Critical Path 5: «Мэтч» replaces Spirit', () => {
  test.beforeEach(async ({ page }) => {
    // Disable motion animations (validates the reduced-motion MotionConfig) so
    // stage transitions are instant and clicks are stable across browsers.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2026-09-21T12:00:00Z'));
    // Seed onboarding-completed state (versioned envelope, race-proof).
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('legacy /spirit redirects to /match', async ({ page }) => {
    await page.goto('/spirit');
    await expect(page).toHaveURL(/\/match$/, { timeout: 10000 });
  });

  test('legacy /progress redirects to /match', async ({ page }) => {
    await page.goto('/progress');
    await expect(page).toHaveURL(/\/match$/, { timeout: 10000 });
  });

  test('match picker renders launchable categories', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-mode-discovery').click();
    await expect(page.getByTestId('match-cat-serum')).toBeVisible({ timeout: 15000 });
    // Каталог вырос: все категории выше своих порогов запуска (порог тонера
    // снижен до 40, в каталоге 48; см. productDb LAUNCH_GATES) → все активны.
    await expect(page.getByTestId('match-cat-serum')).toBeEnabled();
    await expect(page.getByTestId('match-cat-toner')).toBeEnabled();
    await expect(page.getByTestId('match-cat-cream')).toBeEnabled();
  });

  test('one click produces sourced recommendations without a quiz', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-quick-start').click();
    await expect(page.getByTestId('match-quick-results')).toBeVisible();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
    await expect(page.getByTestId('match-answer-yes')).toHaveCount(0);
    await expect(page.locator('[data-testid^="match-metric-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="match-retailer-"]').first()).toHaveAttribute(
      'href',
      /^https:\/\/(hollyshop\.ru|cream\.shop|goldapple\.ru)\//,
    );
  });

  test('quick results support comparison, product details, bag and wishlist', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-quick-goal-dryness').click();
    const cards = page.locator('[data-testid^="match-result-"]');
    await expect(cards.first()).toBeVisible();
    await cards.first().locator('button[data-testid^="match-wishlist-"]').click();
    await cards.nth(0).locator('button[data-testid^="match-compare-"]').click();
    await cards.nth(1).locator('button[data-testid^="match-compare-"]').click();
    await page.getByTestId('match-open-compare').click();
    await expect(page.getByTestId('match-compare-tray')).toBeVisible();
    await page.getByTestId('match-compare-tray').locator('button').first().click();
    await cards.first().click();
    await expect(page.getByTestId('match-product-sheet')).toBeVisible();
    await page.getByTestId('match-sheet-addbag').click();
    await expect(page.getByTestId('match-sheet-addbag')).toBeDisabled();
    await page.getByTestId('match-product-sheet').locator('button').first().click();
    await page.getByTestId('match-wishlist-entry').click();
    await expect(page.getByTestId('match-wishlist-sheet')).toBeVisible();
    await expect(page.getByText(/Убрать|Remove/).first()).toBeVisible();
  });

  test('unknown refinement, strict budget and unavailable retailer remain honest', async ({
    page,
  }) => {
    await page.goto('/match');
    await page.getByTestId('match-quick-refine').locator('summary').click();
    await page.getByTestId('match-comfort-unknown').click();
    await page.getByTestId('match-reactive-unknown').click();
    await page.getByTestId('match-budget-1500').click();
    await page.getByTestId('match-quick-start').click();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
    await page.getByLabel('Предпочитаемые магазины').selectOption('goldapple');
    await expect(
      page.getByText('Для этих условий пока нет проверенного направленного варианта.'),
    ).toBeVisible();
    await expect(page.locator('[data-testid^="match-result-"]')).toHaveCount(0);
  });

  test('cached catalog works offline and expired offers are separated', async ({
    page,
    context,
  }) => {
    await page.goto('/match');
    await page.getByTestId('match-quick-start').click();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
    await context.setOffline(true);
    await page.getByTestId('match-quick-goal-sun').click();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible();
    await page.clock.setFixedTime(new Date('2026-10-01T12:00:00Z'));
    await page.getByTestId('match-quick-start').click();
    await expect(page.getByTestId('match-check-offers')).toBeVisible();
    await context.setOffline(false);
  });
});

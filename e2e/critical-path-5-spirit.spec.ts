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

  test('match picker renders categories with launch gate', async ({ page }) => {
    await page.goto('/match');
    await expect(page.getByTestId('match-cat-serum')).toBeVisible({ timeout: 15000 });
    // Toner is below the 80-product launch gate → disabled with «Скоро»
    await expect(page.getByTestId('match-cat-toner')).toBeDisabled();
    await expect(page.getByText('Скоро')).toBeVisible();
  });

  test('full goal session reaches results', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-start').click();
    // goal stage
    await page.getByTestId('match-goal-blackheads').waitFor({ timeout: 10000 });
    await page.getByTestId('match-goal-blackheads').click();
    // wait for the first question to enter before answering
    await page.getByTestId('match-answer-yes').waitFor({ timeout: 5000 });
    // answer yes/no questions until the adaptive selector stops
    for (let i = 0; i < 16; i++) {
      const yes = page.getByTestId('match-answer-yes');
      if (!(await yes.count())) break;
      await yes.click();
      await page.waitForTimeout(450);
    }
    await expect(page.getByTestId('match-open-wishlist')).toBeVisible({ timeout: 10000 });
    // retail availability chip is shown for buyable products
    await expect(page.getByText(/Можно купить|Available at/).first()).toBeVisible();
  });

  test('happy path: goal → questions → results → wishlist', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-cat-cream').click();
    await page.getByTestId('match-start').click();
    await page.getByTestId('match-goal-dryness').waitFor({ timeout: 10000 });
    await page.getByTestId('match-goal-dryness').click();

    // yes, no, then finish remaining questions
    await page.getByTestId('match-answer-yes').click();
    await page.waitForTimeout(450);
    const no = page.getByTestId('match-answer-no');
    if (await no.count()) await no.click();
    await page.waitForTimeout(450);
    for (let i = 0; i < 16; i++) {
      const yes = page.getByTestId('match-answer-yes');
      if (!(await yes.count())) break;
      await yes.click();
      await page.waitForTimeout(450);
    }
    await expect(page.getByTestId('match-open-wishlist')).toBeVisible({ timeout: 10000 });

    // save the first result to the wishlist
    await page.locator('[data-testid^="match-wishlist-obf:"], [data-testid^="match-wishlist-seed:"]').first().click();
    await page.waitForTimeout(300);

    // open the wishlist sheet and see the saved item
    await page.getByTestId('match-open-wishlist').click();
    await expect(page.getByTestId('match-wishlist-sheet')).toBeVisible({ timeout: 5000 });
    await expect(page.getByText(/Убрать|Remove/).first()).toBeVisible();
  });
});

import { expect, test } from '@playwright/test';
import { baseSeedState, seedAppState } from './helpers';

/** Избранные активы: отметил в «Компонентах» — нашёл по ним в подборе и топах. */
test.describe('избранные активы и «Что с чем»', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState());
  });

  test('сердечко у актива открывает фильтр в топах и в подборе', async ({ page }) => {
    await page.goto('/ingredient/niacinamide');
    await page.getByTestId('favorite-active-niacinamide').first().click();
    await expect(page.getByTestId('favorite-active-niacinamide').first()).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.goto('/tops?mine=niacinamide');
    const first = page.locator('[data-testid^="match-details-"]').first();
    await expect(first).toBeVisible({ timeout: 30000 });
    await first.click();
    await page.goto('/tops');
    await expect(page.getByTestId('tops-set-mine')).toBeVisible({ timeout: 30000 });
  });

  test('у консерванта сердечка нет', async ({ page }) => {
    await page.goto('/ingredient/phenoxyethanol');
    await expect(page.locator('h1')).toBeVisible({ timeout: 30000 });
    await expect(page.locator('[data-testid^="favorite-active-"]')).toHaveCount(0);
  });

  test('пара активов даёт ответ с главной', async ({ page }) => {
    await page.getByTestId('home-tool-pairs').click();
    const option = (name: RegExp) =>
      page.getByTestId('pairs-option').filter({ hasText: name }).first();
    await option(/^Ретинол$/).click({ timeout: 30000 });
    await option(/^Ниацинамид$/).click();
    await expect(page.getByTestId('pairs-answer')).toHaveAttribute('data-verdict', 'boost');
    await page.reload();
    await expect(page.getByTestId('pairs-answer')).toBeVisible({ timeout: 30000 });
  });
});

import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/** Критический путь 15: лента статей «Хайп и состав». */
test.describe('Critical Path 15: Articles', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState());
    await page.goto('/tops?tab=hype');
    await expect(page.getByTestId('article-card').first()).toBeVisible({ timeout: 20000 });
  });

  const ids = (page: import('@playwright/test').Page) =>
    page
      .getByTestId('article-card')
      .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-id')));

  test('лента догружается при прокрутке и меняется по «Обновить»', async ({ page }) => {
    const before = await ids(page);
    await page.getByTestId('article-card').last().scrollIntoViewIfNeeded();
    await expect.poll(async () => (await ids(page)).length).toBeGreaterThan(before.length);
    await page.getByTestId('article-refresh').scrollIntoViewIfNeeded();
    await page.getByTestId('article-refresh').click();
    await expect.poll(() => ids(page)).not.toEqual(before);
  });

  test('статья открывается, сохраняется и помнит заметку', async ({ page }) => {
    const card = page.getByTestId('article-card').first();
    const title = await card.locator('h3').innerText();
    await card.getByTestId('article-open').click();
    await expect(page.locator('h1')).toHaveText(title);
    await expect(page.getByTestId('article-body').locator('p').first()).toBeVisible();

    await page.getByTestId('article-note-open').click();
    await page.getByTestId('article-note').fill('Попробовать осенью');
    await page.getByTestId('article-back').click();

    // Заметка сама сохраняет статью; лента стоит там же.
    await expect(page.getByTestId('article-card').first().locator('h3')).toHaveText(title);
    await page.getByTestId('article-filter-saved').click();
    await expect(page.getByTestId('article-card')).toHaveCount(1);
    await page.getByTestId('article-open').click();
    await expect(page.getByTestId('article-note')).toHaveValue('Попробовать осенью');
  });

  test('из статьи о средстве открывается его карточка', async ({ page }) => {
    await page.getByTestId('article-filter-product').click();
    await page.getByTestId('article-open').first().click();
    await page.getByTestId('article-product').locator('button').first().click();
    await expect(page).toHaveURL(/\/product\//);
    await page.getByTestId('product-back').click();
    await expect(page.getByTestId('article-screen')).toBeVisible();
  });
});

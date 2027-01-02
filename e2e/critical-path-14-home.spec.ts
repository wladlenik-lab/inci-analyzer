import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Критический путь 14: подборка «Для вас» и островок ухода.
 *
 * Подборка живёт только в «Подборе», обязана меняться и слушаться человека:
 * на место скрытого средства встаёт другое. Островок ухода на главной
 * убирается и возвращается.
 */
const names = (page: Page) =>
  page
    .getByTestId('match-pick')
    .evaluateAll((cards) =>
      cards.map((card) => card.querySelector('button')?.getAttribute('aria-label') ?? ''),
    );

const PROFILE = { language: 'ru', personalized: true, skinType: 'combination', concerns: ['acne'] };

const openMatch = async (page: Page) => {
  await page.goto('/match');
  await expect(page.getByTestId('match-pick').first()).toBeVisible({ timeout: 30000 });
};

test.describe('Critical Path 14: For you and home', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: PROFILE }));
  });

  test('«Обновить» приносит другие средства, а возврат из карточки — те же', async ({ page }) => {
    await openMatch(page);
    const before = await names(page);
    expect(before.length).toBeGreaterThanOrEqual(6);

    await page.getByTestId('match-pick').nth(1).locator('button').first().click();
    await expect(page).toHaveURL(/\/product\//);
    await page.getByTestId('product-back').click();
    await expect(page.getByTestId('match-pick').first()).toBeVisible();
    expect(await names(page)).toEqual(before);

    await page.getByTestId('picks-refresh').click();
    await expect.poll(() => names(page), { timeout: 20000 }).not.toEqual(before);
    const after = await names(page);
    expect(after.filter((name) => before.includes(name))).toHaveLength(0);
  });

  test('на место скрытого встаёт другое, «Вернуть» возвращает прежнее', async ({ page }) => {
    await openMatch(page);
    const before = await names(page);
    await page.getByTestId('pick-hide').first().click();
    await expect.poll(() => names(page)).not.toContain(before[0]);
    const after = await names(page);
    expect(after).toHaveLength(before.length);
    expect(after.slice(1)).toEqual(before.slice(1));
    await page.getByRole('button', { name: 'Вернуть' }).click();
    await expect.poll(() => names(page)).toContain(before[0]);
  });

  test('сколько ни скрывай, подборка не пустеет', async ({ page }) => {
    await openMatch(page);
    const size = (await names(page)).length;
    const gone: string[] = [];
    for (let i = 0; i < size + 4; i++) {
      gone.push((await names(page))[0]);
      await page.getByTestId('pick-hide').first().click();
      await expect.poll(async () => (await names(page))[0]).not.toBe(gone[i]);
    }
    await expect.poll(async () => (await names(page)).length).toBe(size);
    expect((await names(page)).filter((name) => gone.includes(name))).toEqual([]);
  });

  test('на главной подборки нет', async ({ page }) => {
    await expect(page.getByTestId('care-island')).toBeVisible();
    await expect(page.getByTestId('match-picks')).toHaveCount(0);
  });

  test('островок ухода сворачивается в полоску на том же месте и помнит это', async ({ page }) => {
    const island = page.getByTestId('care-island');
    await expect(island).toHaveAttribute('data-open', 'true');
    const top = (await island.boundingBox())!.y;
    await page.getByTestId('care-island-toggle').click();
    await expect(island).toHaveAttribute('data-open', 'false');
    const strip = (await island.boundingBox())!;
    expect(Math.abs(strip.y - top)).toBeLessThan(2);
    expect(strip.height).toBeLessThan(64);

    await page
      .locator('button:visible')
      .filter({ hasText: /^Профиль$/ })
      .first()
      .click();
    await page
      .locator('button:visible')
      .filter({ hasText: /^Анализ$/ })
      .first()
      .click();
    await expect(island).toHaveAttribute('data-open', 'false');
    await page.getByTestId('care-island-toggle').click();
    await expect(island).toHaveAttribute('data-open', 'true');
  });
});

import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Критический путь 14: главный экран.
 *
 * Подборка «Для вас» обязана меняться и слушаться человека, а островок ухода —
 * убираться и возвращаться. Раньше лента годами показывала одни и те же средства.
 */
const names = (page: Page) =>
  page
    .getByTestId('match-pick')
    .evaluateAll((cards) =>
      cards.map((card) => card.querySelector('button')?.getAttribute('aria-label') ?? ''),
    );

const PROFILE = { language: 'ru', personalized: true, skinType: 'combination', concerns: ['acne'] };

test.describe('Critical Path 14: Home', () => {
  test.beforeEach(async ({ page }) => {
    await seedAppState(page, baseSeedState({ profile: PROFILE }));
    await expect(page.getByTestId('match-pick').first()).toBeVisible({ timeout: 30000 });
  });

  test('«Обновить» приносит другие средства, а возврат из карточки — те же', async ({ page }) => {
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

  test('«Не показывать» убирает средство, «Вернуть» возвращает', async ({ page }) => {
    const [first] = await names(page);
    await page.getByTestId('pick-hide').first().click();
    await expect.poll(() => names(page)).not.toContain(first);
    await page.getByRole('button', { name: 'Вернуть' }).click();
    await expect.poll(() => names(page)).toContain(first);
  });

  test('островок ухода убирается в значок и возвращается из профиля', async ({ page }) => {
    await page.getByTestId('care-island-hide').click();
    await expect(page.getByTestId('care-island')).toHaveCount(0);
    await page.getByTestId('home-care-shortcut').click();
    await expect(page).toHaveURL(/cosmeticbag/);
    await page.getByRole('button', { name: 'Назад' }).click();

    await page
      .locator('button:visible')
      .filter({ hasText: /^Профиль$/ })
      .first()
      .click();
    await page.getByRole('switch', { name: 'Уход на главной' }).click();
    await page
      .locator('button:visible')
      .filter({ hasText: /^Анализ$/ })
      .first()
      .click();
    await expect(page.getByTestId('care-island')).toBeVisible();
  });
});

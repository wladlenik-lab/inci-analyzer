import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Critical Path 12: «Уход целиком» — лента средств на каждый шаг утра и вечера.
 *
 * Один и тот же этап живёт в «Подборе» и в мастере ухода: если они разъедутся, тест это
 * поймает. Человек листает, выбирает сам, своё и скрытое ему больше не предлагают.
 */
const GOALS = ['hydration', 'acne', 'pore_minimizing', 'antiaging', 'brightening'] as const;

/** Цели → экскурс → ленты мастера. */
async function toWizardShelves(page: Page, goals: string[]) {
  await page.goto('/cosmeticbag');
  await page.getByTestId('cosmetic-bag-wizard').click();
  // Мастер открывается на наборе с историей: прошлые цели снимаем.
  for (const goal of GOALS) {
    const chip = page.getByTestId(`routine-wizard-goal-${goal}`);
    if ((await chip.getAttribute('aria-pressed')) === 'true') await chip.click();
  }
  for (const goal of goals) await page.getByTestId(`routine-wizard-goal-${goal}`).click();
  await page.getByTestId('routine-wizard-next').click();
  await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
  await page.getByTestId('routine-wizard-next').click();
  await expect(tiles(page, 'am:cleanser').first()).toBeVisible({ timeout: 20000 });
}

async function toMatchShelves(page: Page, goal: string) {
  await page.goto('/match');
  await page.getByTestId('match-mode-routine').click();
  const card = page.getByTestId(`match-rgoal-${goal}`);
  for (const other of GOALS) {
    const chosen = page.getByTestId(`match-rgoal-${other}`);
    if (other !== goal && (await chosen.getAttribute('aria-pressed')) === 'true')
      await chosen.click();
  }
  if ((await card.getAttribute('aria-pressed')) !== 'true') await card.click();
  await page.getByTestId('match-routine-start').click();
  await expect(tiles(page, 'am:cleanser').first()).toBeVisible({ timeout: 20000 });
}

const shelf = (page: Page, id: string) => page.getByTestId(`shelf-${id}`);
const tiles = (page: Page, id: string) => shelf(page, id).getByTestId('shelf-product');
const nameOf = async (page: Page, id: string, index = 0) =>
  (await tiles(page, id).nth(index).locator('button').first().getAttribute('aria-label')) ?? '';

test.describe('Critical Path 12: уход целиком', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('утро и вечер по порядку, средства не повторяются, базовое отсылает к утру', async ({
    page,
  }) => {
    await toMatchShelves(page, 'hydration');
    await expect(tiles(page, 'weekly:mask').first()).toBeVisible({ timeout: 30000 });

    const order = await page
      .locator('[data-testid^="shelf-am:"], [data-testid^="shelf-pm:"]')
      .evaluateAll((all) => all.map((one) => one.getAttribute('data-testid')));
    expect(order.indexOf('shelf-am:cleanser')).toBeLessThan(order.indexOf('shelf-am:cream'));
    expect(order.indexOf('shelf-am:cream')).toBeLessThan(order.indexOf('shelf-am:spf'));
    expect(order.indexOf('shelf-am:spf')).toBeLessThan(order.indexOf('shelf-pm:remover'));
    await expect(shelf(page, 'pm:cleanser')).toHaveCount(0);

    expect(await tiles(page, 'am:cleanser').count()).toBeGreaterThanOrEqual(10);
    const labels = await page
      .getByTestId('shelf-product')
      .evaluateAll((all) => all.map((one) => one.querySelector('button')?.ariaLabel));
    expect(new Set(labels).size).toBe(labels.length);
  });

  test('дизлайк заменяет средство, а «показать другие» меняет ленту', async ({ page }) => {
    await toMatchShelves(page, 'hydration');
    const count = await tiles(page, 'am:cleanser').count();
    const first = await nameOf(page, 'am:cleanser');
    await tiles(page, 'am:cleanser').first().getByTestId('pick-hide').click();
    await expect.poll(() => nameOf(page, 'am:cleanser')).not.toBe(first);
    expect(await tiles(page, 'am:cleanser').count()).toBe(count);

    await expect(tiles(page, 'weekly:mask').first()).toBeVisible({ timeout: 30000 });
    const before = await nameOf(page, 'am:cleanser');
    await page.getByTestId('shelf-refresh-am:cleanser').click();
    await expect.poll(() => nameOf(page, 'am:cleanser'), { timeout: 15000 }).not.toBe(before);
  });

  test('выбранное ждёт после карточки средства и уходит в уход', async ({ page }) => {
    await toMatchShelves(page, 'hydration');
    const name = await nameOf(page, 'am:cleanser');
    await tiles(page, 'am:cleanser').first().getByTestId('shelf-choose').click();
    await expect(page.getByTestId('routine-count')).toContainText('1');

    await tiles(page, 'am:cleanser').nth(1).locator('button').first().click();
    await expect(page).toHaveURL(/\/product\//);
    await page.getByTestId('product-back').click();
    await expect(tiles(page, 'am:cleanser').first()).toBeVisible();
    expect(await nameOf(page, 'am:cleanser')).toBe(name);
    await expect(page.getByTestId('routine-count')).toContainText('1');

    await page.getByTestId('match-routine-add-all').click();
    await page.getByTestId('bag-dest-submit').click();
    await expect(page.getByTestId('routine-count')).toHaveCount(0);
    // Теперь оно в уходе, и предлагать его незачем.
    await expect.poll(() => nameOf(page, 'am:cleanser')).not.toBe(name);
  });

  test('в мастере ухода те же ленты: выбранное попадает в набор, остальное нет', async ({
    page,
  }) => {
    await toWizardShelves(page, ['pore_minimizing', 'acne']);
    const productName = async (index: number) =>
      (
        (await tiles(page, 'am:cleanser')
          .nth(index)
          .getByTestId('shelf-choose')
          .getAttribute('aria-label')) ?? ''
      ).replace(/^[^:]+: /, '');
    const [chosen, other] = [await productName(0), await productName(1)];
    await tiles(page, 'am:cleanser').first().getByTestId('shelf-choose').click();
    await page.getByTestId('routine-wizard-next').click();
    await expect(page.getByTestId('routine-preview-title')).toBeVisible();
    await page.getByTestId('routine-wizard-add').click();
    await expect(page.getByTestId('routine-wizard-dialog')).toBeHidden();
    await expect(page.getByText(/^Добавлено в «[^{}]+»$/)).toBeVisible();

    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByText(chosen).first()).toBeVisible({ timeout: 8000 });
    expect((await page.getByTestId('item-row').allInnerTexts()).join('\n')).not.toContain(other);
  });
});

/** Приложение не советует то, что само же называет «Не подходит». */
test('Critical Path 12: беременной в лентах только подходящее', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seedAppState(
    page,
    baseSeedState({
      profile: { language: 'ru', skinType: 'normal', pregnancy: true, concerns: ['aging'] },
    }),
  );
  await toMatchShelves(page, 'antiaging');
  await expect(tiles(page, 'am:spf').first()).toBeVisible({ timeout: 40000 });
  const stage = page.getByTestId('routine-shelves');
  for (const verdict of ['Не подходит', 'С оговорками'])
    await expect(stage.getByText(verdict, { exact: true })).toHaveCount(0);
  await expect(stage.getByText('Подходит', { exact: true }).first()).toBeVisible();
});

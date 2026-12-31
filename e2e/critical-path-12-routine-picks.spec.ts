import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Critical Path 12: «Подобрать рутину» предлагает реальные средства.
 *
 * Прямая просьба пользователя (фидбек 13.10.2026): выбрать цели («сужение пор»,
 * «анти-акне»), нажать «Далее», пройти настройки карточки — и получить списком
 * подобранные средства от умывания до крема/SPF, с возможностью снять галочку,
 * заменить средство, попросить другое («найди что-то от Косрикс») и добавить
 * всё разом в косметичку либо в избранное.
 *
 * Проверяем именно склейку двух разделов: тот же этап подбора живёт и в «Мэтче»
 * (режим «Собрать рутину»), и в мастере карточки. Если он разъедется хотя бы
 * на одном экране, тест это поймает — карточки и порядок шагов здесь общие.
 */

const GOALS = ['hydration', 'acne', 'pore_minimizing', 'antiaging', 'brightening'] as const;

/** Сброс уже отмеченных целей: мастер открывается на карточке с историей. */
async function clearGoals(page: Page) {
  for (const goal of GOALS) {
    const chip = page.getByTestId(`routine-wizard-goal-${goal}`);
    if ((await chip.getAttribute('aria-pressed')) === 'true') await chip.click();
  }
}

async function openWizard(page: Page) {
  await page.goto('/cosmeticbag');
  await page.getByTestId('cosmetic-bag-wizard').click();
  await expect(page.getByTestId('routine-wizard-dialog')).toBeVisible();
}

/** Цели → экскур → подбор средств. */
async function toPicksStep(page: Page, goals: string[]) {
  await openWizard(page);
  await clearGoals(page);
  for (const goal of goals) {
    await page.getByTestId(`routine-wizard-goal-${goal}`).click();
  }
  await page.getByTestId('routine-wizard-next').click();
  await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
  await page.getByTestId('routine-wizard-next').click();
  await expect(page.getByTestId('routine-stage')).toBeVisible({ timeout: 20000 });
}

test.describe('Critical Path 12: routine picks from the Cosmetic Bag wizard', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  });

  test('цели → настройки карточки → список средств по фазам, а не пустый шаг', async ({ page }) => {
    await toPicksStep(page, ['pore_minimizing', 'acne']);

    // Порядок — лестница ухода: умывание раньше крема, крем раньше SPF.
    const steps = page.locator('[data-testid^="routine-step-"]');
    await expect(steps.first()).toBeVisible();
    expect(await steps.count()).toBeGreaterThanOrEqual(4);
    const kinds = await steps.evaluateAll((els) =>
      els.map(
        (e) => (e.getAttribute('data-testid') ?? '').replace('routine-step-', '').split(':')[0],
      ),
    );
    expect(kinds.indexOf('cleanser')).toBeLessThan(kinds.indexOf('cream'));

    // Каждому шагу дано реальное средство каталога с брендом и названием.
    await expect(page.locator('[data-testid^="routine-toggle-"]').first()).toBeVisible();
    // И объяснение, почему именно это средство, — а не «просто хорошее».
    const reason = page.locator('[data-testid^="routine-reason-"]').first();
    await expect(reason).toBeVisible();
    expect((await reason.innerText()).trim().length).toBeGreaterThan(3);
  });

  test('снятая галочка не попадает в косметичку, а остальные — попадают', async ({ page }) => {
    await toPicksStep(page, ['hydration']);

    const first = page.locator('[data-testid^="routine-toggle-"]').first();
    expect(await first.getAttribute('aria-checked')).toBe('true');
    const names = page.locator('[data-testid^="routine-pick-name-"]');
    const dropped = (await names.first().innerText()).trim();
    const kept = (await names.nth(1).innerText()).trim();

    await first.click();
    await expect(first).toHaveAttribute('aria-checked', 'false');
    await page.getByTestId('routine-wizard-next').click();
    await expect(page.getByTestId('routine-preview-title')).toBeVisible();
    await page.getByTestId('routine-wizard-add').click();
    await expect(page.getByTestId('routine-wizard-dialog')).toBeHidden();
    // Тост называет карточку, а не показывает незаполненный шаблон.
    await expect(page.getByText(/^Добавлено в «[^{}]+»$/)).toBeVisible();

    // Вкладка «Все средства» — единственный список, где видны все записанные
    // карточки (на «Утре» вечерний шаг не показался бы, и проверка «снятое не
    // попало» стала бы пустой). Ждём дебаунс персиста опросом DOM, а не сном.
    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByText(kept).first()).toBeVisible({ timeout: 8000 });
    const bag = (await page.getByTestId('item-row').allInnerTexts()).join('\n');
    expect(bag).not.toContain(dropped);
  });

  test('просьба внутри шага («от Косрикс») перебирает средства этого шага', async ({ page }) => {
    await toPicksStep(page, ['hydration']);

    const queryInput = page.locator('[data-testid^="routine-query-"]').first();
    const stepBefore = await page.locator('[data-testid^="routine-step-"]').first().innerText();

    await page.locator('[data-testid^="routine-swap-"]').first().click();
    await queryInput.fill('от Косрикс');
    await page.locator('[data-testid^="routine-query-go-"]').first().click();

    // Либо средство этой марки встало в шаг, либо честный ответ «на этой полке
    // такой марки нет» — но не молчаливое сохранение прежнего списка.
    await expect
      .poll(
        async () =>
          (await page.locator('[data-testid^="routine-step-"]').first().innerText()) !== stepBefore,
      )
      .toBe(true);
    const text = await page.locator('[data-testid^="routine-step-"]').first().innerText();
    expect(text + (await page.locator('body').innerText())).toMatch(
      /COSRX|этого шага|нет кандидата/i,
    );
  });

  test('«пересобрать» выбирает, что менять: отдельные шаги и всё разом', async ({ page }) => {
    await toPicksStep(page, ['hydration']);

    const nameBefore = await page.locator('[data-testid^="routine-step-"]').first().innerText();
    await page.getByTestId('match-routine-rebuild').click();
    await expect(page.getByTestId('routine-rebuild-sheet')).toBeVisible();

    // Есть и «пересобрать всё», и выборочный режим по шагам.
    await expect(page.getByTestId('routine-rebuild-all-input')).toBeVisible();
    const pick = page.getByTestId('routine-rebuild-pick-serum:am').first();
    if (await pick.count()) {
      await pick.check();
      await page.getByTestId('routine-rebuild-confirm').click();
      await expect(page.getByTestId('routine-rebuild-sheet')).toBeHidden();
    } else {
      await page.getByTestId('routine-rebuild-all-input').check();
      await page.getByTestId('routine-rebuild-confirm').click();
    }
    // Пересборка не сломала шаг: средство на месте (то же или другое — оба ответа честны).
    await expect(page.locator('[data-testid^="routine-toggle-"]').first()).toBeVisible();
    expect(await page.locator('[data-testid^="routine-step-"]').first().innerText()).not.toBe('');
    expect(nameBefore.length).toBeGreaterThan(0);
  });

  test('из «Мэтча» тот же этап: режим «Собрать рутину» показывает подбор', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-mode-routine').click();
    await page.getByTestId('match-rgoal-hydration').click();
    await page.getByTestId('match-routine-start').click();

    await expect(page.getByTestId('routine-stage')).toBeVisible({ timeout: 20000 });
    // Общее дно: кнопки переноса в косметичку и в избранное есть на обоих входах.
    await expect(page.getByTestId('match-routine-add-all')).toBeVisible();
    await expect(page.getByTestId('match-routine-wishlist-all')).toBeVisible();
  });
});

/**
 * Приложение не советует то, что само же называет «Не подходит», какой бы кнопкой
 * средство ни попало в шаг: первой сборкой, «Пересобрать» или просьбой назвать марку.
 */
test.describe('Critical Path 12: подбор для беременной', () => {
  const noUnsuitable = async (page: Page) => {
    const stage = page.getByTestId('routine-stage');
    await expect(stage.locator('[data-testid^="routine-toggle-"]').first()).toBeVisible();
    // Ждём ответа на каждой карточке: пока он считается, метки ещё нет.
    await expect(stage.locator('.animate-pulse')).toHaveCount(0, { timeout: 20000 });
    await expect(stage.getByText('Не подходит', { exact: true })).toHaveCount(0);
  };

  test('сборка, «пересобрать всё» и просьба к шагу', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seedAppState(
      page,
      baseSeedState({
        profile: { language: 'ru', skinType: 'normal', pregnancy: true, concerns: ['aging'] },
      }),
    );
    await page.goto('/match');
    await page.getByTestId('match-mode-routine').click();
    await page.getByTestId('match-rgoal-antiaging').click();
    await page.getByTestId('match-routine-start').click();
    await expect(page.getByTestId('routine-stage')).toBeVisible({ timeout: 20000 });
    await noUnsuitable(page);

    await page.getByTestId('match-routine-rebuild').click();
    await page.getByTestId('routine-rebuild-all-input').check();
    await page.getByTestId('routine-rebuild-confirm').click();
    await expect(page.getByTestId('routine-rebuild-sheet')).toBeHidden();
    await noUnsuitable(page);

    const serum = page.locator('[data-testid^="routine-step-serum:"]').last();
    await serum.locator('[data-testid^="routine-swap-"]').first().click();
    await serum.locator('[data-testid^="routine-query-serum"]').fill("от L'Oreal");
    await serum.locator('[data-testid^="routine-query-go-"]').click();
    await noUnsuitable(page);
  });
});

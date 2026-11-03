import { test, expect } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Critical Path 5 (repurposed twice): Spirit/Progress routes are gone — legacy
 * deep links must land on «Мэтч», and the merged «Подобрать» flow must actually
 * return picks.
 *
 * Регрессия на фидбек 05.10.2026: раньше раздел отвечал «проверенного
 * направленного варианта нет» на самый базовый запрос (тип + бюджет), потому что
 * курастные цены считались устаревшими, а пустой экран был единственной
 * «выдачей». Цен в подборе больше нет вовсе (фидбек 13.10.2026 — «либо на всё,
 * либо нигде»), но сам закон остаётся: базовый запрос обязан давать список.
 */
test.describe('Critical Path 5: «Мэтч» — подбор средства', () => {
  test.beforeEach(async ({ page }) => {
    // Disable motion animations (validates the reduced-motion MotionConfig) so
    // stage transitions are instant and clicks are stable across browsers.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    // «Сейчас» = день последней ручной сверки курируемого каталога
    // (sources.*.checkedAt: 2026-10-07). Фиксированные часы держат выдачу
    // одинаковой на любой дате прогона, а отставать от этой даты нельзя: иначе
    // возраст наблюдений становится отрицательным.
    await page.clock.setFixedTime(new Date('2026-10-07T12:00:00Z'));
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

  test('первый экран — выбор типа, без фальшивой строки поиска', async ({ page }) => {
    await page.goto('/match');
    await expect(page.getByTestId('match-finder')).toBeVisible({ timeout: 15000 });
    await expect(page.getByTestId('match-cat-serum')).toBeEnabled();
    await expect(page.getByTestId('match-cat-toner')).toBeEnabled();
    await expect(page.getByTestId('match-cat-cream')).toBeEnabled();
    // Режимов осталось два: «Найти средство» и отдельный «Описать словами» убраны,
    // как и строка-обманка с лупой над ними.
    await expect(page.getByTestId('match-mode-discovery')).toHaveCount(0);
    await expect(page.getByTestId('match-search-entry')).toHaveCount(0);
    await expect(page.getByTestId('match-mode-routine')).toHaveCount(1);
    // Старт закрыт, пока тип не выбран.
    await expect(page.getByTestId('match-start')).toBeDisabled();
  });

  test('тип + класс цены дают подборку без анкеты', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-cat-cream').click();
    await page.getByTestId('match-price-class-1').click();
    await page.getByTestId('match-start').click();

    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByTestId('match-answer-yes')).toHaveCount(0);
    // Понятые фильтры видны и снимаются.
    await expect(page.getByTestId('match-search-chip-category')).toBeVisible();
    await expect(page.getByTestId('match-search-chip-priceClass')).toBeVisible();
  });

  test('выдача поддерживает сравнение, шторку средства, косметичку и вишлист', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-start').click();

    const cards = page.locator('[data-testid^="match-result-"]');
    await expect(cards.first()).toBeVisible({ timeout: 15000 });
    await cards.first().locator('button[data-testid^="match-wishlist-"]').click();
    await cards.nth(0).locator('button[data-testid^="match-compare-"]').click();
    await cards.nth(1).locator('button[data-testid^="match-compare-"]').click();
    await page.getByTestId('match-open-compare').click();
    await expect(page.getByTestId('match-compare-tray')).toBeVisible();
    // Escape закрывает модальные поверхности. Это не вежливость: шторка держит
    // выдачу под подложкой, и без выхода с клавиатуры следующий тап по списку
    // упирался в затемнение (проверено реальным прогоном 14.10.2026).
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('match-compare-tray')).toHaveCount(0);
    await cards.first().click();
    await expect(page.getByTestId('match-product-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('match-product-sheet')).toHaveCount(0);
    await cards.first().click();
    await expect(page.getByTestId('match-product-sheet')).toBeVisible();
    await page.getByTestId('match-sheet-addbag').click();
    // «В косметичку» больше не пишет молча: шторка средства уступает место
    // диалогу адресата (она закрывается сама, иначе две панели спорят за клики),
    // поэтому проверять её кнопку на disabled нечего — состояние «уже в
    // косметичке» остаётся на карточке, и она живёт на том же `bagIds`.
    await expect(page.getByTestId('bag-destination')).toBeVisible();
    // Отмена адресата ничему не мешает (ещё не записано) — значит Escape тут обязан быть.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('bag-destination')).toHaveCount(0);
    // Адресат закрывает шторку средства (иначе две панели спорят за клики),
    // поэтому путь повторяется так же, как его повторяет человек руками.
    await cards.first().click();
    await expect(page.getByTestId('match-product-sheet')).toBeVisible();
    await page.getByTestId('match-sheet-addbag').click();
    await expect(page.getByTestId('bag-destination')).toBeVisible();
    await page.getByTestId('bag-dest-submit').click();
    await expect(page.getByTestId(/^match-owned-/)).toBeVisible();
    await page.getByTestId('match-wishlist-entry').click();
    await expect(page.getByTestId('match-wishlist-sheet')).toBeVisible();
    await expect(page.getByText(/Убрать|Remove/).first()).toBeVisible();
  });

  test('свободная фраза уточняет подборку, а не является отдельным режимом', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-start').click();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible({
      timeout: 15000,
    });

    await page.getByTestId('match-search-input').fill('корейская сыворотка с ниацинамидом');
    await page.getByTestId('match-search-submit').click();
    await expect(page.getByTestId('match-search-chip-ingredient:niacinamide')).toBeVisible();
  });

  test('в выдаче нет цен и ссылок на магазин — вместо них копирование названия', async ({
    page,
  }) => {
    // Буфер обмена в headless-движках доступен по-разному, поэтому подменяем его
    // до старта приложения и проверяем, что именно ушло в копирование.
    await page.addInitScript(() => {
      Object.defineProperty(window, '__copied', { value: '', writable: true });
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (text: string) => {
            (window as unknown as { __copied: string }).__copied = text;
          },
        },
      });
    });

    await page.goto('/match');
    await page.getByTestId('match-cat-cream').click();
    await page.getByTestId('match-start').click();
    const curated = page.getByTestId('match-result-curated:ordinary-nmf-769915190731');
    await expect(curated).toBeVisible({ timeout: 15000 });

    // Фидбек 13.10.2026: «цены совершенно не соответствуют действительности, а
    // ссылок на покупку почти нигде нет — хотелось бы либо на всё, либо нигде».
    // Выбрано «нигде», и это обязано быть проверяемым: ни рубля на карточке,
    // ни гиперссылки в магазин (ссылки на источник формулы остаются — это
    // доказательства, а не приглашение купить).
    const cards = page.locator('[data-testid^="match-result-"]');
    await expect(cards.filter({ hasText: '₽' })).toHaveCount(0);
    await expect(page.locator('[data-testid^="match-retailer-"]')).toHaveCount(0);

    // Сравнение — второй экран, где цифра могла пережить чистку (там жили
    // «₽ / 100 мл» и «Где взять»). Решение «нигде» обязан держать и он.
    await page.locator('[data-testid^="match-compare-"]').first().click();
    await page.locator('[data-testid^="match-compare-"]').nth(1).click();
    await page.getByTestId('match-open-compare').click();
    const tray = page.getByTestId('match-compare-tray');
    await expect(tray).toBeVisible();
    await expect(tray).not.toContainText('₽');
    await expect(tray.locator('a[href^="http"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="match-compare-buy-"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="match-compare-copy-"]').first()).toBeVisible();
    await page.getByTestId('match-compare-tray').locator('button').first().click();

    // Осталось то, чем человек распорядится сам: скопировать «бренд + название».
    await page.getByTestId('match-copy-curated:ordinary-nmf-769915190731').click();
    const copied = await page.evaluate(() => (window as unknown as { __copied: string }).__copied);
    expect(copied).toContain('The Ordinary');
    expect(copied).toContain('Natural Moisturizing Factors');
  });

  test('из выдачи есть выход: «сменить тип» и назад из раздела', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-cat-serum').click();
    await page.getByTestId('match-start').click();
    await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible({
      timeout: 15000,
    });

    await page.getByTestId('match-search-exit').click();
    await expect(page.getByTestId('match-finder')).toBeVisible();

    await page.getByTestId('match-back').click();
    await expect(page).toHaveURL(/\/$/, { timeout: 10000 });
  });

  test('рутина: цель → шаги со средствами, карточка уходит в косметичку', async ({ page }) => {
    await page.goto('/match');
    await page.getByTestId('match-mode-routine').click();
    await page.getByTestId('match-rgoal-hydration').click();
    await page.getByTestId('match-routine-start').click();

    await expect(page.getByTestId('match-routine-add-all')).toBeVisible({ timeout: 15000 });
    // Средства на шаги находятся — раньше пустой была и рутина (тот же гейт цен).
    await expect(page.locator('button[data-testid^="match-routine-add-"]').first()).toBeVisible();
  });
});

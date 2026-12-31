import { test, expect, type Page } from '@playwright/test';
import { blockThirdPartyHosts } from './helpers';

const NOW = new Date().toISOString();

const DEFAULT_SCENARIO = {
  id: 'default-card',
  name: 'Основная',
  items: [] as unknown[],
  goals: [] as string[],
  manualOverrides: {},
  createdAt: NOW,
};

const BAG_ITEM = {
  id: 'e2e-cleanser-1',
  name: 'E2E Cleanser',
  productType: 'cleanser',
  ingredients: [{ name: 'Aqua' }],
  rawComposition: 'Aqua, Glycerin',
  addedAt: NOW,
  timeOfDay: 'am',
};

/**
 * Stage 3 model: Today shows both AM and PM; Products, Week, Customize and
 * Archive are separate secondary destinations.
 * - the wizard creates/edits a routine CARD (name + 1–2 goals → mini-guide →
 *   catalog picks → engine assembly preview) and writes the MARKED catalog picks
 *   into the card; placeholder products are gone;
 * - moveItemTimeOfDay simply changes the item's time of day (no duplication).
 */
function bootstrapState(overrides: Record<string, unknown> = {}) {
  const state: Record<string, unknown> = {
    onboardingCompleted: true,
    privacyAccepted: true,
    privacyVersion: '1.0',
    privacyAcceptedDate: NOW,
    profile: { language: 'ru', skinType: 'normal', concerns: [] },
    history: [],
    cosmeticBag: [],
    scenarios: [{ ...DEFAULT_SCENARIO }],
    activeScenarioId: DEFAULT_SCENARIO.id,
    ...overrides,
  };
  // Ключевая согласованность: активная карточка владеет теми же предметами, что
  // и общая полка. Если рассинхронизировать (bag заполнен, scenario.items пуст),
  // бут-реконсиляция перезатрёт cosmeticBag из карточки → сид «не выживает».
  // Явно заданные scenarios (свои items) не трогаем.
  if (!overrides.scenarios) {
    const bag = Array.isArray(state.cosmeticBag) ? state.cosmeticBag : [];
    state.scenarios = [{ ...DEFAULT_SCENARIO, items: bag }];
  }
  return {
    state,
    // Должно совпадать с текущей версией persist стора (appStore version: 8).
    // Меньшая версия гоняет needless миграции и рассинхронизирует сид.
    version: 8,
  };
}

async function setup(page: Page, overrides: Record<string, unknown> = {}) {
  const expectedBagLength = (overrides.cosmeticBag as unknown[] | undefined)?.length ?? 0;
  const seedAlive = (expected: number) => {
    const raw = localStorage.getItem('inci-analyzer-storage');
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      return (
        parsed?.state?.onboardingCompleted === true &&
        (parsed?.state?.cosmeticBag?.length ?? 0) === expected
      );
    } catch {
      return false;
    }
  };

  // Сидим localStorage ДО загрузки приложения. Безусловно: setup() может
  // вызываться дважды (beforeEach + тело теста с своим сидом) — тогда на
  // навигации оба init-скрипта идут по порядку и ПОСЛЕДНИЙ (сид теста)
  // побеждает. SPA-навигация (react-router) init-скрипт не перезапускает,
  // поэтому состояние внутри теста не сбрасывается.
  await page.addInitScript((bootstrap) => {
    localStorage.setItem('inci-analyzer-storage', JSON.stringify(bootstrap));
  }, bootstrapState(overrides));

  await page.goto('/');
  // Routes render only after hydration, so an <h1> means the boot finished.
  // 30с: под полной параллельной нагрузкой гидрация не укладывалась в 15с.
  await page.waitForFunction(() => !!document.querySelector('h1'), undefined, {
    timeout: 30000,
  });
  // Сид должен выжить после бута: onboardingCompleted + ожидаемая длина косметички.
  await page.waitForFunction(seedAlive, expectedBagLength, { timeout: 30000 });
  await page.goto('/cosmeticbag');
  await page.waitForFunction(() => !!document.querySelector('h1'), undefined, {
    timeout: 30000,
  });
}

function readBagCount(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('inci-analyzer-storage');
    const parsed = raw ? JSON.parse(raw) : null;
    const state = parsed?.state;
    if (!state) return -1;
    // Stage 5 single-copy persist: active items live inside scenarios when scenarios exist.
    if (Array.isArray(state.scenarios) && state.scenarios.length > 0) {
      const active =
        state.scenarios.find((s: { id?: string }) => s.id === state.activeScenarioId) ??
        state.scenarios[0];
      return Array.isArray(active?.items) ? active.items.length : 0;
    }
    return Array.isArray(state.cosmeticBag) ? state.cosmeticBag.length : -1;
  });
}

/** Total unique items across the active bag and all routine cards. */
function readTotalItems(page: Page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('inci-analyzer-storage');
    const parsed = raw ? JSON.parse(raw) : null;
    const ids = new Set<string>();
    const collect = (items: { id?: string }[] | undefined) => {
      (items ?? []).forEach((i) => i.id && ids.add(i.id));
    };
    collect(parsed?.state?.cosmeticBag);
    (parsed?.state?.scenarios ?? []).forEach((s: { items?: { id?: string }[] }) =>
      collect(s.items),
    );
    return ids.size;
  });
}

/** Runs the wizard to completion (name + goal → guide → picks → preview → confirm).
    Opens the header «Подобрать рутину» button which edits the active card —
    «Новая» now just creates an empty card without opening the wizard.
    Clears any pre-selected goals first so the flow is idempotent for both
    edit-mode (card with existing goals) and create-mode runs. */
async function runCardWizard(page: Page, cardName: string) {
  await page.getByTestId('cosmetic-bag-wizard').click();
  await expect(page.getByTestId('routine-wizard-dialog')).toBeVisible();
  await page.getByTestId('routine-wizard-name').fill(cardName);

  // Reset: toggle off every currently-selected goal so we start clean.
  const goalTestIds = [
    'routine-wizard-goal-hydration',
    'routine-wizard-goal-acne',
    'routine-wizard-goal-antiaging',
    'routine-wizard-goal-brightening',
    'routine-wizard-goal-pore_minimizing',
    'routine-wizard-goal-barrier_repair',
    'routine-wizard-goal-even_tone',
    'routine-wizard-goal-soothing',
    'routine-wizard-goal-firming',
  ];
  for (const tid of goalTestIds) {
    const btn = page.getByTestId(tid);
    if ((await btn.getAttribute('aria-pressed')) === 'true') {
      await btn.click();
    }
  }

  await page.getByTestId('routine-wizard-goal-hydration').click();
  await page.getByTestId('routine-wizard-next').click();
  // Step 2 is the mini-guide excursion — pass through it
  await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
  await page.getByTestId('routine-wizard-next').click();
  // Step 3 offers catalog picks and loads the product DB lazily: the wait is on
  // an actual step card, not on the container — clicking «Далее» over an empty
  // draft would save zero products and the idempotence check below would be
  // comparing nothing.
  await expect(page.getByTestId('routine-stage')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('[data-testid^="routine-step-"]').first()).toBeVisible();
  await page.getByTestId('routine-wizard-next').click();
  await expect(page.getByTestId('routine-wizard-add')).toBeVisible();
  await page.getByTestId('routine-wizard-add').click();
  await expect(page.getByTestId('routine-wizard-dialog')).toHaveCount(0, { timeout: 5000 });
}

test.describe('Critical Path 4: Smart Cosmetic Bag', () => {
  test.beforeEach(async ({ page }) => {
    // Сторонние хосты не должны влиять на событие `load` (см. helpers).
    await blockThirdPartyHosts(page);
    await setup(page);
  });

  test('«Уход» открывается на сегодня, рядом полка, желания и настройка', async ({ page }) => {
    await expect(
      page.getByTestId('bag-today-tab').or(page.getByTestId('bag-empty-today')),
    ).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('cosmetic-bag-wizard')).toBeVisible();
    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByTestId('bag-products-seg')).toBeVisible();
    await expect(page.getByTestId('bag-seg-active')).toBeVisible();
    await expect(page.getByTestId('bag-tab-archive')).toBeVisible();
    await page.getByTestId('shelf-tab-wishlist').click();
    await expect(page.getByTestId('shelf-wishlist-tab')).toBeVisible();
    // Вкладка живёт в адресе: перезагрузка возвращает туда же.
    await page.reload();
    await expect(page.getByTestId('shelf-wishlist-tab')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('bag-tab-customize').click();
    await expect(page.getByTestId('scenario-switcher')).toBeVisible();
  });

  test('should open card wizard with name and goals, gate Next and close it', async ({ page }) => {
    // Wizard is opened via the header «Подобрать рутину» button — «Новая»
    // just creates an empty card and does not launch the wizard.
    await page.getByTestId('cosmetic-bag-wizard').click();

    await expect(page.getByTestId('routine-wizard-dialog')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-goal-hydration')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-goal-acne')).toBeVisible();

    // Next is gated until at least one goal is selected
    await expect(page.getByTestId('routine-wizard-next')).toBeDisabled();
    await page.getByTestId('routine-wizard-goal-hydration').click();
    await expect(page.getByTestId('routine-wizard-next')).toBeEnabled();

    await page.getByTestId('routine-wizard-close').click();
    await expect(page.getByTestId('routine-wizard-close')).toHaveCount(0);
  });

  test('scenario-create instantly creates an empty card (no wizard)', async ({ page }) => {
    const before = await page.evaluate(() => {
      const raw = localStorage.getItem('inci-analyzer-storage');
      const parsed = raw ? JSON.parse(raw) : null;
      return (parsed?.state?.scenarios ?? []).length;
    });
    await page.getByTestId('bag-tab-customize').click();
    await page.getByTestId('scenario-create').click();
    // A new card pill appears in the switcher
    await expect(page.getByText('Новая карточка')).toBeVisible();
    // Wizard must NOT be opened
    await expect(page.getByTestId('routine-wizard-dialog')).toHaveCount(0);
    // Персист дебаунсится (~300мс), поэтому счётчик сценариев читаем опросом,
    // а не мгновенно: ровно одна новая карточка создана.
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            const raw = localStorage.getItem('inci-analyzer-storage');
            const parsed = raw ? JSON.parse(raw) : null;
            return (parsed?.state?.scenarios ?? []).length;
          }),
        { timeout: 5000 },
      )
      .toBe(before + 1);
  });

  test('should create a routine card with goals, guide, picks and assembly preview', async ({
    page,
  }) => {
    // Use the header «Подобрать рутину» button — «Новая» only creates an empty card.
    await page.getByTestId('cosmetic-bag-wizard').click();
    await page.getByTestId('routine-wizard-name').fill('Утро E2E');
    await page.getByTestId('routine-wizard-goal-hydration').click();
    await page.getByTestId('routine-wizard-next').click();

    // Step 2 shows the mini-guide excursion for the chosen goal
    await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-guide-about')).toBeVisible();
    // Back returns to goal selection
    await page.getByTestId('routine-wizard-back').click();
    await expect(page.getByTestId('routine-wizard-goal-hydration')).toBeVisible();
    await page.getByTestId('routine-wizard-next').click();
    await expect(page.getByTestId('routine-wizard-guide')).toBeVisible();
    await page.getByTestId('routine-wizard-next').click();

    // Step 3 — подбор реальных средств: ровно то, ради чего кнопку переделывали
    // (пользователь ждал списка от умывания до крема, а не рассказа о целях).
    await expect(page.getByTestId('routine-stage')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('[data-testid^="routine-step-"]').first()).toBeVisible();
    await page.getByTestId('routine-wizard-next').click();

    // Step 4 shows the engine assembly preview instead of placeholder stubs
    await expect(page.getByText('Что соберёт наставник из ваших средств')).toBeVisible();
    // Empty bag + отмеченные подборные средства → сборка не пустая, и подсказка
    // «в карточке пока нет средств» обязана исчезнуть: она была бы обманом.
    await expect(page.getByText(/В карточке пока нет средств/)).toHaveCount(0);
    await expect(page.getByTestId('plan-slot-item')).not.toHaveCount(0, { timeout: 5000 });

    await page.getByTestId('routine-wizard-add').click();
    await expect(page.getByTestId('routine-wizard-dialog')).toHaveCount(0, { timeout: 5000 });

    // The new card appears in the scenario switcher with its name
    await page.getByTestId('bag-tab-customize').click();
    await expect(page.getByText('Утро E2E')).toBeVisible();
  });

  test('wizard runs are idempotent: no product duplication on re-save', async ({ page }) => {
    // Start with one real product in the bag (owned by the active card)
    await setup(page, { cosmeticBag: [{ ...BAG_ITEM }] });
    expect(await readTotalItems(page)).toBe(1);

    // First wizard run configures the active card with goals AND writes the
    // offered catalog picks — that is what «Подобрать рутину» means now.
    // Персист дебаунсится (~300 мс), поэтому ждём роста счётчика опросом:
    // мгновенное чтение вернуло бы прошлый снимок и «удвоения нет» было бы
    // верно даже тогда, когда мастер реально продублировал средства.
    await runCardWizard(page, 'С настройками');
    await expect.poll(() => readTotalItems(page), { timeout: 8000 }).toBeGreaterThan(1);
    const afterFirst = await readTotalItems(page);

    // Second wizard run re-saves the same card: the same picks must not be
    // written twice (`toBagItem` gives each copy a fresh id, so the guard is
    // `catalogProductId`, not the item id).
    await runCardWizard(page, 'С настройками v2');
    await page.waitForTimeout(800);
    expect(await readTotalItems(page)).toBe(afterFirst);
    await page.getByTestId('bag-tab-customize').click();
    await expect(page.getByText('С настройками v2')).toBeVisible();

    // Creating empty cards via the «Новая» pill also does not duplicate
    await page.getByTestId('scenario-create').click();
    expect(await readTotalItems(page)).toBe(afterFirst);
  });

  test('moving an item between AM/PM just changes the time, no duplication', async ({ page }) => {
    await setup(page, { cosmeticBag: [{ ...BAG_ITEM }] });

    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByText('E2E Cleanser')).toBeVisible();
    // Scope badge checks to the product row: the AM/PM tab buttons also say Утро/Вечер
    await expect(page.getByTestId('item-row').getByText('Утро', { exact: true })).toBeVisible();

    // Open the row menu (kebab — последняя кнопка; первые — быстрый перенос Утро/Вечер)
    const row = page.getByTestId('item-row').filter({ hasText: 'E2E Cleanser' });
    await row.getByRole('button').last().click();
    await page.getByText('В вечер').click();

    // Still exactly one item, now with a PM badge
    expect(await readTotalItems(page)).toBe(1);
    await expect(page.getByTestId('item-row').getByText('Вечер', { exact: true })).toBeVisible();
  });

  test('неделя: выбор дня, отметки шагов и ручной вечер', async ({ page }) => {
    // Календарь разблокируется только у РАЗОБРАННОЙ карточки (analyzedAt) со
    // средствами в полке; на пустой полке — дисклеймер «сначала соберите средства».
    // Сидим готовую разобранную карточку, чтобы проверить сам календарь.
    const items = [
      { ...BAG_ITEM, id: 'w-clean', name: 'Cleanser', productType: 'cleanser', timeOfDay: 'both' },
      {
        ...BAG_ITEM,
        id: 'w-serum',
        name: 'Hydra Serum',
        productType: 'serum',
        ingredients: [{ name: 'Hyaluronic Acid' }, { name: 'Panthenol' }],
        timeOfDay: 'both',
      },
      { ...BAG_ITEM, id: 'w-cream', name: 'Cream', productType: 'cream', timeOfDay: 'both' },
    ];
    await setup(page, {
      cosmeticBag: items,
      scenarios: [{ ...DEFAULT_SCENARIO, goals: ['hydration'], items, analyzedAt: NOW }],
    });
    // Неделя видна сразу, выбран сегодняшний день.
    const week = page.getByTestId('care-week');
    await expect(week.getByRole('button')).toHaveCount(7);
    const today = (new Date().getDay() + 6) % 7;
    await expect(page.getByTestId(`weekly-day-${today}`)).toHaveAttribute('aria-pressed', 'true');

    // Отметка «сделано» переживает перезагрузку.
    await page.getByTestId('care-phase-am').click();
    await expect(page.getByTestId('care-step')).toHaveCount(3);
    await page.getByTestId('care-step-check').first().click();
    await expect(page.getByText('Готово: 1 из 3')).toBeVisible();
    await page.reload();
    await page.getByTestId('care-phase-am').click();
    await expect(page.getByText('Готово: 1 из 3')).toBeVisible({ timeout: 15000 });

    // Чужой день можно посмотреть, но отметить нельзя.
    await page.getByTestId(`weekly-day-${(today + 1) % 7}`).click();
    await expect(page.getByTestId('care-step').first()).toBeVisible();
    await expect(page.getByTestId('care-step-check')).toHaveCount(0);

    // Вечер меняется вручную и называется по выбранному.
    await page.getByTestId('care-phase-pm').click();
    await page.getByTestId('care-evening-change').click();
    await page.getByTestId('weekly-edit-rest').click();
    await expect(page.getByTestId('bag-today-progress')).toContainText('День восстановления');
  });

  test('should rename the active card via the wizard', async ({ page }) => {
    await runCardWizard(page, 'Летняя');
    await page.getByTestId('bag-tab-customize').click();
    await expect(page.getByText('Летняя')).toBeVisible();
  });

  test('header wizard button edits the active card', async ({ page }) => {
    await page.getByTestId('cosmetic-bag-wizard').click();
    // Active card exists → edit mode with the card name prefilled
    await expect(page.getByText('Настройка карточки')).toBeVisible();
    await expect(page.getByTestId('routine-wizard-name')).toHaveValue('Основная');
    await page.getByTestId('routine-wizard-close').click();
  });

  test('premium upsell CTA navigates to Profile and auto-opens the plans modal', async ({
    page,
  }) => {
    // Start with a free-tier user so the upsell card is visible on the bag screen.
    await setup(page, { subscriptionTier: 'free', subscriptionExpiry: null });
    await page.getByTestId('bag-tab-customize').click();
    await expect(page.getByTestId('bag-premium-upsell')).toBeVisible();

    // Click «Подробнее» — must navigate to /profile.
    await page.getByTestId('bag-premium-cta').click();
    await expect(page).toHaveURL(/\/profile/);

    // Profile screen auto-opens the plans modal because of the location.state.openPlans flag.
    await expect(page.getByText('Подписки', { exact: true })).toBeVisible({ timeout: 5000 });

    // Подписка стала платёжной (Telegram Stars): вместо бесплатного «Выбрать» —
    // тариф Premium с оплатой. Проверяем наличие Premium-оффера и кнопки оплаты
    // (сам платёж в E2E не завершается — для этого нужен мок Telegram Stars).
    await expect(page.getByRole('heading', { name: 'Premium' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Оплатить/ })).toBeVisible();
  });

  test('template card is editable: per-slot edit/remove controls render and work', async ({
    page,
  }) => {
    // Seed: active card has hydration goal + 3 items of different product
    // types, each matching a goal slot.
    const card = {
      ...DEFAULT_SCENARIO,
      goals: ['hydration'],
      items: [
        { ...BAG_ITEM, id: 'e2e-cleanser', name: 'Soft Cleanser', productType: 'cleanser' },
        {
          ...BAG_ITEM,
          id: 'e2e-serum',
          name: 'Hydra Serum',
          productType: 'serum',
          ingredients: [{ name: 'Hyaluronic Acid' }, { name: 'Panthenol' }],
        },
        { ...BAG_ITEM, id: 'e2e-cream', name: 'Barrier Cream', productType: 'cream' },
      ],
    };
    await setup(page, {
      scenarios: [card],
      cosmeticBag: card.items,
    });

    // Full editing lives in Customize; Today intentionally hides these controls.
    await expect(page.getByTestId('bag-today-tab')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('plan-slot-edit')).toHaveCount(0);
    await page.getByTestId('bag-tab-customize').click();
    // RoutineBoard renders 3 item-slots in ladder order (cleanser → serum → cream),
    // each with edit/remove controls. No manual reorder: the ladder owns the order.
    await expect(page.getByTestId('routine-board-am')).toBeVisible({ timeout: 8000 });
    await expect(page.getByTestId('plan-slot-item')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-edit')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-remove')).toHaveCount(3);
    await expect(page.getByTestId('plan-slot-move-up')).toHaveCount(0);
    await expect(page.getByTestId('plan-slot-move-down')).toHaveCount(0);

    // Remove the second slot via ConfirmModal (replaces native window.confirm for Telegram WebView).
    const beforeCount = await readTotalItems(page);
    expect(beforeCount).toBe(3);
    const secondSlot = page.getByTestId('plan-slot-item').nth(1);
    await secondSlot.hover();
    await secondSlot.getByTestId('plan-slot-remove').click();
    await expect(page.getByTestId('confirm-modal')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('confirm-modal-confirm').click();

    // Wait until the total unique items drops to 2 (both bag and scenario).
    await expect(async () => {
      expect(await readTotalItems(page)).toBe(2);
    }).toPass({ timeout: 5000 });
    await expect(page.getByTestId('plan-slot-item')).toHaveCount(2);
  });

  test('should clear cosmetic bag after confirmation', async ({ page }) => {
    await setup(page, { cosmeticBag: [{ ...BAG_ITEM }] });

    // «Очистить» больше не живёт в шапке рядом с «добавить»: необратимое
    // действие переехало во вкладку «Все средства», где чистят список.
    await page.getByTestId('bag-tab-products').click();
    await expect(page.getByTestId('cosmetic-bag-clear')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('cosmetic-bag-clear').click();
    await expect(page.getByTestId('confirm-modal')).toBeVisible({ timeout: 5000 });
    await page.getByTestId('confirm-modal-confirm').click();

    await expect(async () => {
      expect(await readBagCount(page)).toBe(0);
    }).toPass({ timeout: 5000 });
  });

  test('archived item shows Unarchive button and clicking it restores the item', async ({
    page,
  }) => {
    const archivedItem = {
      ...BAG_ITEM,
      id: 'e2e-archived',
      name: 'Archived Cream',
      archived: true,
      timeOfDay: 'shelf',
    };
    await setup(page, {
      cosmeticBag: [{ ...BAG_ITEM }, archivedItem],
      scenarios: [{ ...DEFAULT_SCENARIO, goals: [], items: [{ ...BAG_ITEM }, archivedItem] }],
    });

    // Archive is a segment inside «Мои средства» (редизайн 13.12.2026),
    // и содержит только архивные средства.
    await page.getByTestId('bag-tab-products').click({ timeout: 5000 });
    await page.getByTestId('bag-tab-archive').click({ timeout: 5000 });
    await expect(page.getByTestId('item-row')).toHaveCount(1, { timeout: 5000 });
    await page.getByTestId('item-row').getByRole('button').last().click();

    const unarchiveBtn = page.getByText('Вернуть из архива');
    await expect(unarchiveBtn).toBeVisible({ timeout: 3000 });
    // The fixed menu must remain above the bottom navigation.
    const viewport = page.viewportSize()!;
    const menuBox = (await unarchiveBtn.boundingBox())!;
    expect(menuBox.y + menuBox.height).toBeLessThan(viewport.height - 80);
    await unarchiveBtn.click();

    // The restored item leaves Archive and reappears in Products without its badge.
    await expect(page.getByText('Здесь пока пусто')).toBeVisible({ timeout: 3000 });
    await page.getByTestId('bag-seg-active').click();
    const itemRow = page.getByTestId('item-row').filter({ hasText: 'Archived Cream' });
    await expect(itemRow).toBeVisible();
    await expect(itemRow.locator('span:has-text("Архив")')).not.toBeVisible({ timeout: 3000 });
  });
});

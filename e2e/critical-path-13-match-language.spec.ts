import { test, expect, type Page } from '@playwright/test';
import { seedAppState, baseSeedState } from './helpers';

/**
 * Critical Path 13: «Мэтч» понимает описание продукта живым языком.
 *
 * Раздел существует для того, чтобы человек набрал «крем от жирного блеска» или
 * «всё для ухода за кудрями» — как он и говорит, — а не выбирал фильтры из
 * анкеты. Проверка родом из живой выборки 15.10.2026 (25 бытовых формулировок):
 * тогда «жирный блеск» терял цель целиком, «кудри» давали пустой экран, зубная
 * паста стояла в ответе на «крем для атопичной кожи», а чип актива показывал
 * сырой `niacinamide`. Каждый тест ниже — на одном из этих провалов.
 *
 * Здесь проверяется связка, которую юнит-тесты не видят: разбор фразы → чипы
 * понятых ограничений → порядок выдачи → подпись на карточке.
 */

async function search(page: Page, phrase: string) {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedAppState(page, baseSeedState({ profile: { language: 'ru', skinType: 'normal' } }));
  await page.goto('/match');
  await expect(page.getByTestId('match-finder')).toBeVisible({ timeout: 20000 });
  await page.getByTestId('match-phrase-input').fill(phrase);
  await page.getByTestId('match-start').click();
  await expect(page.locator('[data-testid^="match-result-"]').first()).toBeVisible({
    timeout: 25000,
  });
  // Появление карточек анимировано со stagger — ждём конца, иначе скриншот и
  // текст внутри ещё пустые.
  await page.waitForTimeout(900);
}

test('бытовая цель «жирный блеск» понимается и подписывается, а не теряется', async ({ page }) => {
  await search(page, 'крем от жирного блеска');
  const chips = page.getByTestId('match-search-chips');
  await expect(chips).toContainText('Крем');
  await expect(chips).toContainText('Жирный блеск');
  // Мусор в подборе ухода — то, за что человек перестаёт доверять разделу.
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/зубн|Zahncreme|депиляц|Tüy Dökücü|парфюм/i);
});

test('«уход за кудрями» ведёт каталог к curl-средствам, а не к пустому экрану', async ({
  page,
}) => {
  await search(page, 'всё для ухода за кудрями');
  await expect(page.getByTestId('match-search-chips')).toContainText(/волос/i);
  const first = page.locator('[data-testid^="match-result-"]').first();
  await expect(first).toContainText(/curl|кудр|buckle|bukle/i);
});

test('марка, названная по-русски, становится чипом и фильтром', async ({ page }) => {
  await search(page, 'умывалка косрикс');
  // «косрикс» — выученный алиас, а не догадка по опечатке: строка «имели в
  // виду» нужна только там, где мы действительно угадывали.
  await expect(page.getByTestId('match-search-chips')).toContainText('COSRX');
  await expect(page.locator('[data-testid^="match-result-"]').first()).toContainText('COSRX');
});

test('названный актив и названная сумма показываются по-человечески', async ({ page }) => {
  await search(page, 'сыворотка с ниацинамидом до 3000 рублей');
  const chips = page.getByTestId('match-search-chips');
  // Подпись актива — из словаря русских имён; сырой INCI-id в интерфейсе делать
  // нечего (тот же словарь, что в строке «Активы под цель»).
  await expect(chips).toContainText(/ниацинамид/i);
  await expect(chips).not.toContainText('niacinamide');
  // Рубли человек назвал — рублями и обязаны вернуть, но как границу класса.
  await expect(chips).toContainText('3000');
});

test('личная причина и уверенность видны вместо бейджа востребованности', async ({ page }) => {
  await search(page, 'сыворотка с ниацинамидом');
  const card = page.locator('[data-testid^="match-result-"]').first();
  await expect(card.locator('[data-testid^="match-reason-"]')).toBeVisible();
  await expect(card.locator('[data-testid^="match-confidence-"]')).toBeVisible();
  await expect(card.locator('[data-testid^="match-completeness-"]')).toBeVisible();
  await expect(page.locator('[data-testid^="match-demand-"]')).toHaveCount(0);
});

test('шаг для волос назван по-русски и ведёт себя как фильтр, а не как текст', async ({ page }) => {
  await search(page, 'шампунь от перхоти');
  const chips = page.getByTestId('match-search-chips');
  await expect(chips).toContainText(/шампунь/i);
  const body = await page.locator('body').innerText();
  expect(body).not.toMatch(/депиляц|Tüy Dökücü/i);
});

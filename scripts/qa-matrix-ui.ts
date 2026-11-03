/**
 * Физический UI-прогон матрицы: выбираем тип, вставляем INCI, нажимаем
 * «Анализировать» и сохраняем то, что реально видит пользователь.
 *
 * В отличие от headless-харнесса этот скрипт ловит разъезды, которые видны
 * только на экране: выбранный тип не доехал до анализатора, текст обрезан,
 * верстка сломана, кнопка «Полный состав» не раскрывается.
 *
 * Запуск (dev-сервер уже поднят на 5173):
 *   npx tsx scripts/qa-matrix-ui.ts
 *   npx tsx scripts/qa-matrix-ui.ts --only=cosrx-aha-bha-toner
 */

import { chromium, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { QA_MATRIX, type MatrixProduct } from '../src/data/qaBrandMatrix';
import { productTypeById } from '../src/constants/categories';
import { baseSeedState, blockThirdPartyHosts, seedAppState } from '../e2e/helpers';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';
const ROOT = path.resolve(process.cwd(), 'qa', 'matrix');
const onlyArg = process.argv.find((a) => a.startsWith('--only='));
const onlyId = onlyArg ? onlyArg.slice('--only='.length) : null;

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9а-я]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function capture(page: Page, product: MatrixProduct): Promise<void> {
  const sub = productTypeById(product.categoryId);
  if (!sub) throw new Error(`неизвестный тип ${product.categoryId}`);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE_URL}/`);
  await page
    .getByRole('button', { name: sub.type === 'hair' ? /Уход за волосами/ : /Уход за лицом/ })
    .first()
    .click();
  await page.waitForURL(/\/subcategory/, { timeout: 15_000 }).catch(() => {
    throw new Error(`не открылся выбор типа, URL=${page.url()}`);
  });
  // Ищем именно плитку с заголовком типа: у плитки «Уход за лицом» в подписи
  // тоже есть «Тонеры, сыворотки…», и фильтр по подстроке кликал не туда.
  const tile = page
    .locator('button')
    .filter({ has: page.getByRole('heading', { name: sub.title, exact: true }) })
    .first();
  await tile.click();
  await page.waitForURL(/\/input/, { timeout: 15_000 }).catch(() => {
    throw new Error(`после выбора «${sub.title}» остались на ${page.url()}`);
  });

  await page.locator('textarea').waitFor({ timeout: 30_000 });
  // Имя средства — не украшение: из него берётся заявленное назначение.
  await page.locator('[data-testid="input-product-name"]').fill(`${product.brand} ${product.name}`);
  await page.locator('textarea').fill(product.inci);
  await page.getByRole('button', { name: /АНАЛИЗИРОВАТЬ/ }).click();

  await page.getByText('Итог для вас').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(400);

  const readText = async () => (await page.locator('body').innerText()).trim();

  // Полный состав и вкладка профиля: пользователь читает и их.
  const fullComposition = page.getByRole('button', { name: /Полный состав/ });
  if ((await fullComposition.count()) > 0) {
    await fullComposition.first().click().catch(() => {});
    await page.waitForTimeout(200);
  }
  const textWithComposition = await readText();

  const profileTab = page.getByRole('button', { name: 'Профиль средства' });
  if ((await profileTab.count()) > 0) {
    await profileTab.first().click().catch(() => {});
    await page.waitForTimeout(300);
  }
  const textWithProfile = await readText();

  const dir = path.join(ROOT, slug(product.brand), slug(product.name));
  await mkdir(dir, { recursive: true });

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: path.join(dir, 'screenshot-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(dir, 'screenshot-mobile.png'), fullPage: true });

  await writeFile(
    path.join(dir, 'visible-text-ui.md'),
    [
      `# UI: ${product.brand} — ${product.name}`,
      '',
      `- тип: \`${product.categoryId}\` (в интерфейсе «${sub.title}»)`,
      `- URL: ${page.url()}`,
      `- INCI: ${product.inci}`,
      '',
      '## Текст после раскрытия состава',
      '',
      textWithComposition,
      '',
      '## Текст на вкладке «Профиль средства»',
      '',
      textWithProfile,
    ].join('\n'),
    'utf8',
  );
}

async function main(): Promise<void> {
  const products = onlyId ? QA_MATRIX.filter((p) => p.id === onlyId) : QA_MATRIX;
  if (products.length === 0) throw new Error(`средство «${onlyId}» не найдено`);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      baseURL: BASE_URL,
      viewport: { width: 390, height: 844 },
      permissions: ['geolocation'],
      geolocation: { latitude: 55.7558, longitude: 37.6173 },
      locale: 'ru-RU',
    });
    const page = await context.newPage();
    await blockThirdPartyHosts(page);
    await seedAppState(page, baseSeedState());

    let failed = 0;
    for (const product of products) {
      process.stdout.write(`\n▸ UI ${product.brand} — ${product.name} … `);
      try {
        await capture(page, product);
        console.log('OK');
      } catch (error) {
        failed += 1;
        const message = error instanceof Error ? error.message : String(error);
        console.log('FAIL');
        console.log(`   ${message}`);
        const dir = path.join(ROOT, slug(product.brand), slug(product.name));
        await mkdir(dir, { recursive: true });
        await page.screenshot({ path: path.join(dir, 'ui-fail.png'), fullPage: true }).catch(() => {});
        await writeFile(
          path.join(dir, 'ui-error.txt'),
          `${message}\nURL: ${page.url()}\n`,
          'utf8',
        );
      }
    }

    console.log(`\nUI-прогон: ${products.length - failed}/${products.length} OK`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

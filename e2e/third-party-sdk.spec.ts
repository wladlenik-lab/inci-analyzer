import { test, expect } from '@playwright/test';
import { waitForAppBoot, blockThirdPartyHosts } from './helpers';

/**
 * Сторонний SDK не должен решать, открывается ли приложение.
 *
 * История: `index.html` грузил telegram-web-app.js синхронным тегом, и пока
 * telegram.org был недоступен, браузер держал загрузку до TCP-таймаута (замер:
 * ~21 с) — белый экран у всех, кто открыл сайт не в Telegram, включая
 * офлайн-PWA. Теперь SDK инжектится из `services/telegram/sdkLoader.ts` только
 * при признаках Mini App. Первый тест стережёт «снаружи запроса нет», второй —
 * «внутри Telegram интеграция не потеряна»: молчаливое удаление SDK было бы
 * регрессией для основного канала распространения.
 */
test.describe('Third-party SDK loading', () => {
  test('в обычном браузере не обращается к telegram.org', async ({ page }) => {
    const seen: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('telegram.org')) seen.push(request.url());
    });

    await page.goto('/');
    await waitForAppBoot(page);
    // Даём загрузке завершиться: инъекция происходит из эффекта после монтажа.
    await page.waitForLoadState('load');
    await page.waitForTimeout(1500);

    expect(seen, 'приложение не должно тянуть Telegram SDK вне Telegram').toEqual([]);
  });

  test('внутри Telegram (хэш tgWebAppData) SDK по-прежнему запрашивается', async ({ page }) => {
    const seen: string[] = [];
    // Перехватываем, чтобы не зависеть от доступности хоста: важно само намерение.
    await page.route('https://telegram.org/**', (route) => {
      seen.push(route.request().url());
      return route.abort();
    });

    await page.goto('/#tgWebAppData=test&tgWebAppVersion=7.10');
    await waitForAppBoot(page);
    await page.waitForTimeout(2000);

    expect(seen.length).toBeGreaterThan(0);
  });

  test('офлайн-холодная загрузка не ждёт сторонних хостов', async ({ page }) => {
    await blockThirdPartyHosts(page);
    const started = Date.now();
    await page.goto('/');
    await waitForAppBoot(page);
    await page.waitForLoadState('load');
    const elapsed = Date.now() - started;

    // Запас щедрый: смысл в том, что загрузка не упирается в TCP-таймаут
    // стороннего хоста (тот самый ~21 с), а проходит за доли секунды.
    expect(elapsed, `загрузка заняла ${elapsed} мс`).toBeLessThan(15000);
  });
});

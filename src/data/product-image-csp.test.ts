/**
 * Данные каталога и CSP обязаны договариваться.
 *
 * Фото товаров приходят из привезённых данных (`img`: URL ритейлера), а
 * `img-src` в index.html жёсткий. Новый ритейлер в данных без строки в CSP
 * даёт не ошибку, а тихий серый placeholder — то есть «фича работает, картинок
 * нет», что замечается только руками. Тест сверяет множество хостов из данных
 * со списком разрешённых.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function cspImgHosts(): Set<string> {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
  const meta = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html);
  expect(meta, 'в index.html нет мета-тега CSP').not.toBeNull();
  const directive = meta![1]
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith('img-src'));
  expect(directive, 'в CSP нет директивы img-src').toBeTruthy();
  const hosts = new Set<string>();
  for (const source of directive!.split(/\s+/).slice(1)) {
    const url = /^https?:\/\/(.+)$/.exec(source);
    if (url) hosts.add(url[1].toLowerCase());
  }
  return hosts;
}

/** Хосты из поля `img` во всех данных, которые уезжают в бандл. */
function dataImgHosts(): Set<string> {
  const hosts = new Set<string>();
  for (const name of readdirSync(join(process.cwd(), 'src', 'data'))) {
    if (!name.endsWith('.json')) continue;
    const raw = readFileSync(join(process.cwd(), 'src', 'data', name), 'utf8');
    for (const m of raw.matchAll(/"img"\s*:\s*"https?:\/\/([^/"]+)\//g)) {
      hosts.add(m[1].toLowerCase());
    }
  }
  return hosts;
}

describe('CSP img-src ↔ картинки каталога', () => {
  it('каждый хост картинок из данных разрешён в index.html', () => {
    const allowed = cspImgHosts();
    const used = dataImgHosts();
    // Санити: тест не должен «проходить» на пустых данных.
    expect(used.size).toBeGreaterThan(0);
    const blocked = [...used].filter((h) => !allowed.has(h));
    expect(
      blocked,
      `CSP блокирует картинки с: ${blocked.join(', ')} — добавьте эти хосты в img-src index.html`,
    ).toEqual([]);
  });
});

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

function cspImgSources(): Set<string> {
  const html = readFileSync(join(process.cwd(), 'index.html'), 'utf8');
  const meta = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html);
  expect(meta, 'в index.html нет мета-тега CSP').not.toBeNull();
  const directive = meta![1]
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith('img-src'));
  expect(directive, 'в CSP нет директивы img-src').toBeTruthy();
  const sources = new Set<string>();
  for (const source of directive!.split(/\s+/).slice(1)) {
    sources.add(source.toLowerCase());
  }
  return sources;
}

function cspImgHosts(): Set<string> {
  const hosts = new Set<string>();
  for (const source of cspImgSources()) {
    const url = /^https?:\/\/(.+)$/.exec(source);
    if (url) hosts.add(url[1]);
  }
  return hosts;
}

/** Хосты (https://) и локальные пути (/products/...) из полей `img`/`imgs` в src/data/*.json. */
function dataImgRefs(): { hosts: Set<string>; localCount: number } {
  const hosts = new Set<string>();
  let localCount = 0;
  for (const name of readdirSync(join(process.cwd(), 'src', 'data'))) {
    if (!name.endsWith('.json')) continue;
    const raw = readFileSync(join(process.cwd(), 'src', 'data', name), 'utf8');
    for (const m of raw.matchAll(/"https?:\/\/([^/"]+)\//g)) {
      // Игнорируем ссылки-источники; проверяем только поля картинок ниже.
      void m;
    }
    const items = JSON.parse(raw) as unknown;
    if (!Array.isArray(items)) continue;
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as { img?: unknown; imgs?: unknown };
      const urls = [
        ...(typeof obj.img === 'string' && obj.img ? [obj.img] : []),
        ...(Array.isArray(obj.imgs)
          ? obj.imgs.filter((u): u is string => typeof u === 'string' && u.length > 0)
          : []),
      ];
      for (const u of urls) {
        if (u.startsWith('/')) {
          localCount++;
        } else {
          const m = /^https?:\/\/([^/]+)\//i.exec(u);
          if (m) hosts.add(m[1].toLowerCase());
        }
      }
    }
  }
  return { hosts, localCount };
}

describe('CSP img-src ↔ картинки каталога', () => {
  it('каждый хост картинок из данных разрешён в index.html', () => {
    const sources = cspImgSources();
    const allowed = cspImgHosts();
    const { hosts: used, localCount } = dataImgRefs();
    // Санити: тест не должен «проходить» на пустом каталоге без картинок.
    expect(used.size + localCount).toBeGreaterThan(0);
    if (localCount > 0) {
      expect(
        sources.has("'self'"),
        "CSP img-src должен содержать 'self' для локальных картинок",
      ).toBe(true);
    }
    const blocked = [...used].filter((h) => !allowed.has(h));
    expect(
      blocked,
      `CSP блокирует картинки с: ${blocked.join(', ')} — добавьте эти хосты в img-src index.html`,
    ).toEqual([]);
  });
});

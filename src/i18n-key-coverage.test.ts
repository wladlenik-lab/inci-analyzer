/**
 * i18n key coverage guard (Ступень 2).
 *
 * t() из useTranslation возвращает САМ КЛЮЧ, если перевода нет, поэтому идиома
 * `t('key') || 'фолбэк'` никогда не срабатывает и пропущенный ключ рендерится как
 * сырая строка «a.b.c». Этот тест statically извлекает все литеральные ключи
 * t('...')/tt('...') из src и требует, чтобы каждый присутствовал в ru И en.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';
import { translations } from './i18n';

function resolve(obj: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((acc, k) => {
    if (acc == null || typeof acc !== 'object') return undefined;
    return (acc as Record<string, unknown>)[k];
  }, obj);
}

function walk(dir: string, files: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name !== 'node_modules') walk(p, files);
    } else if (
      /\.(ts|tsx)$/.test(name) &&
      !/\.test\.(ts|tsx)$/.test(name) &&
      !/i18n\.ts$/.test(name)
    ) {
      files.push(p);
    }
  }
  return files;
}

describe('i18n key coverage (ноль сырых ключей)', () => {
  it('все статические t()/tt() ключи присутствуют в ru и en', () => {
    const files = walk('src');
    const keyRe = /\btt?\(\s*['"]([a-zA-Z0-9_.]+)['"]/g;
    const used = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      let m: RegExpExecArray | null;
      while ((m = keyRe.exec(src))) used.add(m[1]);
    }

    const missingRu: string[] = [];
    const missingEn: string[] = [];
    for (const k of used) {
      if (resolve(translations.ru, k) === undefined) missingRu.push(k);
      if (resolve(translations.en, k) === undefined) missingEn.push(k);
    }

    expect(missingRu, `Ключи отсутствуют в ru: ${missingRu.join(', ')}`).toEqual([]);
    expect(missingEn, `Ключи отсутствуют в en: ${missingEn.join(', ')}`).toEqual([]);
    // Санити: тест реально проверил существенное число ключей.
    expect(used.size).toBeGreaterThan(100);
  });

  /**
   * Динамические ключи: `t(reasonKey)` невидим для предыдущей проверки, а
   * ошибочный префикс в union-типе рендерится в UI как сырой ключ (реальный
   * случай: 'search.pair.nextStep' вместо 'match.search.pair.nextStep').
   * Собираем все строковые литералы union-типов `type *Key = …`, похожие на
   * путь i18n (с точками), и требуем их наличие в ru и en.
   */
  it('литералы union-типов *Key, похожие на пути i18n, переведены в ru и en', () => {
    const typeRe = /export\s+type\s+\w*Key\w*\s*=[^;]+;/g;
    const literalRe = /['"]([a-zA-Z0-9_]+(?:\.[a-zA-Z0-9_]+)+)['"]/g;
    const dynamic = new Set<string>();
    for (const f of walk('src')) {
      const src = readFileSync(f, 'utf8');
      for (const decl of src.match(typeRe) ?? []) {
        let m: RegExpExecArray | null;
        while ((m = literalRe.exec(decl))) dynamic.add(m[1]);
      }
    }

    const missingRu: string[] = [];
    const missingEn: string[] = [];
    for (const k of dynamic) {
      if (typeof resolve(translations.ru, k) !== 'string') missingRu.push(k);
      if (typeof resolve(translations.en, k) !== 'string') missingEn.push(k);
    }

    expect(missingRu, `Динамические ключи отсутствуют в ru: ${missingRu.join(', ')}`).toEqual([]);
    expect(missingEn, `Динамические ключи отсутствуют в en: ${missingEn.join(', ')}`).toEqual([]);
    // Санити: механизм реально находит хотя бы проверяемый union-тип.
    expect(dynamic.size).toBeGreaterThan(0);
  });
});

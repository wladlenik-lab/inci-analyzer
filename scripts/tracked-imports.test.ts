/**
 * Инвариант: дерево коммита не должно ссылаться на файлы, которых нет в git.
 *
 * ЗАЧЕМ. CI собирает только commited-состояние, а на машине разработчика рядом
 * лежат игнорируемые входы (`data/*-found.json`, `data/*.csv`, крупные дампы).
 * `tsc` с этим справляется локально и падает в CI с TS2307: 03.11.2026 пуш
 * покраснел именно так — `scripts/check-missing-trendy.ts` и
 * `scripts/verify-trendy-ingredients.ts` импортировали
 * `data/trendy-ingredients-found.json`, который в `.gitignore` (строка
 * `data/*-found.json`). Локальные прогоны ничего не обещали, потому что файл
 * был на диске.
 *
 * КАК. Разрешаем каждый относительный импорт отслеживаемого файла по дереву HEAD
 * (не по диску!) и требуем совпадения. Тест сознательно работает через `git`, а
 * не через fs: только так он проверяет ровно то, что увидит сборочный агент.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Расширения, которые TypeScript подставляет к относительному импорту. */
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.json', '.css', ''];

/**
 * Импорты, записанные внутри шаблонных строк генераторов. Это текст будущих
 * файлов, а не зависимости текущего: разрешать их относительно самого
 * генератора ошибочно.
 */
const TEMPLATE_LITERAL_SPECIFIERS = new Map<string, string>([
  // scripts/qa-build-corpus.ts пишет заголовок в src/data/qaBrandMatrixData.ts,
  // где `./qaBrandMatrix` резолвится уже от src/data/.
  ['scripts/qa-build-corpus.ts', './qaBrandMatrix'],
]);

function gitLines(args: string[]): string[] {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  })
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

/** Полное дерево HEAD: именно его клонирует CI. */
function trackedTree(): Set<string> {
  return new Set(gitLines(['ls-tree', '-r', '--name-only', 'HEAD']));
}

/** Относительные спецификаторы импорта в начале строки (реальные операторы). */
function relativeSpecifiers(source: string): string[] {
  const found: string[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!/^\s*(?:import|export)\b/.test(line)) continue;
    const match = /['"](\.[^'"]+)['"]/.exec(line);
    if (match) found.push(match[1]);
  }
  return found;
}

function resolves(tracked: Set<string>, fromFile: string, spec: string): boolean {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  if (/\.[a-z]+$/.test(spec)) return tracked.has(base);
  const candidates = [
    ...EXTENSIONS.map((extension) => base + extension),
    ...EXTENSIONS.filter((extension) => extension !== '').map((extension) => `${base}/index${extension}`),
  ];
  return candidates.some((candidate) => tracked.has(candidate));
}

describe('дерево commit самодостататочно по импортам', () => {
  const tracked = trackedTree();
  const sources = [...tracked].filter((file) => /\.tsx?$/.test(file));

  it('git отдал непустое дерево', () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  it('каждый относительный импорт ссылается на файл из того же дерева', () => {
    const broken: string[] = [];
    for (const file of sources) {
      const allowed = TEMPLATE_LITERAL_SPECIFIERS.get(file);
      let source = '';
      try {
        source = execFileSync('git', ['show', `HEAD:${file}`], {
          encoding: 'utf8',
          maxBuffer: 256 * 1024 * 1024,
        });
      } catch {
        continue;
      }
      for (const spec of relativeSpecifiers(source)) {
        if (allowed && spec === allowed) continue;
        if (!resolves(tracked, file, spec)) broken.push(`${file} -> ${spec}`);
      }
    }
    // Пустой список — иначе CI поймает TS2307 на чистом клоне.
    expect(broken).toEqual([]);
  });
});

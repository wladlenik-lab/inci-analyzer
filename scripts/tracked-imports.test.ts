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
 * КАК. Каждый относительный импорт отслеживаемого ts/tsx-файла должен резолвиться
 * в том же дереве коммита. Содержимое читается с диска, если файл не изменён
 * относительно HEAD (тогда он идентичен коммиту), и через `git show` для
 * изменённых — так проверка не зависит от незакоммиченных правок и при этом не
 * порождает процесс `git show` на каждый из 600+ файлов (первая версия укладывалась
 * в 17 с в изоляции и не успевала под нагрузкой общего прогона).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Расширения, которые TypeScript подставляет к относительному импорту. */
export const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.json', '.css', ''];

/**
 * Импорты, записанные внутри шаблонных строк генераторов. Это текст будущих
 * файлов, а не зависимости текущего: разрешать их относительно самого
 * генератора ошибочно.
 */
export const TEMPLATE_LITERAL_SPECIFIERS = new Map<string, string>([
  // scripts/qa-build-corpus.ts пишет заголовок в src/data/qaBrandMatrixData.ts,
  // где `./qaBrandMatrix` резолвится уже от src/data/.
  ['scripts/qa-build-corpus.ts', './qaBrandMatrix'],
]);

function git(args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
}

/** Полное дерево HEAD: именно его клонирует CI. */
export function trackedTree(): Set<string> {
  return new Set(
    git(['ls-tree', '-r', '--name-only', 'HEAD'])
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
  );
}

/** Пути, изменённые или удалённые в рабочем дереве (NUL-разделители — без quoting-ловушек). */
export function dirtyPaths(): Set<string> {
  const raw = execFileSync('git', ['status', '--porcelain', '-z'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const found = new Set<string>();
  for (const record of raw.split('\0')) {
    if (!record) continue;
    // Формат: '<XY> <path>' (для переименований — '<XY> <from>\0<to>').
    found.add(record.slice(3).split('\0')[0].trim());
  }
  return found;
}

/**
 * Относительные спецификаторы импорта.
 *
 * Правила, и каждое обосновано реальным ложным срабатыванием:
 *  1) строка начинается с import/export — иначе текст внутри шаблонной строки
 *     (`const t = \`import y from "./x"\``) сойдёт за зависимость;
 *  2) но не любая такая строка: `export const EXTENSIONS = ['.ts', …]` — это
 *     литерал, а не реэкспорт, поэтому требуется явный `from '…'` или
 *     side-effect-форма `import '…'`.
 *
 * Динамические `import('./x')` сознательно НЕ разбираются: замер по дереву
 * коммита даёт 0 относительных динамических импортов, а отложенная загрузка
 * ресурсов идёт через `new URL(...)`, где TS2307 невозможен. Первая попытка
 * добавить это правило, заставляло гейт флагать собственную фикстуру.
 */
export function relativeSpecifiers(source: string): string[] {
  const found: string[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!/^\s*(?:import|export)\b/.test(line)) continue;
    const fromMatch = /\bfrom\s+['"](\.[^'"]+)['"]/.exec(line);
    if (fromMatch) {
      found.push(fromMatch[1]);
      continue;
    }
    const bareMatch = /^\s*import\s+['"](\.[^'"]+)['"]/.exec(line);
    if (bareMatch) found.push(bareMatch[1]);
  }
  return found;
}

/** Резолвится ли спецификатор внутри дерева `tracked` относительно файла `fromFile`. */
export function resolves(tracked: Set<string>, fromFile: string, spec: string): boolean {
  const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
  if (/\.[a-z]+$/.test(spec)) return tracked.has(base);
  const candidates = [
    ...EXTENSIONS.map((extension) => base + extension),
    ...EXTENSIONS.filter((extension) => extension !== '').map((extension) => `${base}/index${extension}`),
  ];
  return candidates.some((candidate) => tracked.has(candidate));
}

/** Содержимое файла так, как его увидит CI: из коммита, а не из черновика на диске. */
function committedSource(file: string, dirty: Set<string>): string | null {
  if (!dirty.has(file)) {
    try {
      return readFileSync(file, 'utf8');
    } catch {
      return null;
    }
  }
  try {
    return git(['show', `HEAD:${file}`]);
  } catch {
    return null;
  }
}

export function findBrokenImports(): string[] {
  const tracked = trackedTree();
  const dirty = dirtyPaths();
  const broken: string[] = [];
  for (const file of [...tracked].filter((f) => /\.tsx?$/.test(f)).sort()) {
    const allowed = TEMPLATE_LITERAL_SPECIFIERS.get(file);
    const source = committedSource(file, dirty);
    if (source === null) continue;
    for (const spec of relativeSpecifiers(source)) {
      if (allowed && spec === allowed) continue;
      if (!resolves(tracked, file, spec)) broken.push(`${file} -> ${spec}`);
    }
  }
  return broken;
}

describe('дерево commit самодостаточно по импортам', () => {
  it('git отдал непустое дерево', () => {
    const tracked = trackedTree();
    expect([...tracked].filter((f) => /\.tsx?$/.test(f)).length).toBeGreaterThan(100);
  });

  it('каждый относительный импорт ссылается на файл из того же дерева', () => {
    // Пустой список — иначе CI поймает TS2307 на чистом клоне.
    expect(findBrokenImports()).toEqual([]);
  });
});

describe('разбор импортов (фикстуры)', () => {
  const tree = new Set([
    'src/a.ts',
    'src/b/deep.ts',
    'src/b/index.ts',
    'data/x.json',
    'src/styles.css',
  ]);

  it('файл с явным расширением ищется по точному пути', () => {
    expect(resolves(tree, 'src/a.ts', '../data/x.json')).toBe(true);
    expect(resolves(tree, 'src/a.ts', '../data/absent.json')).toBe(false);
  });

  it('без расширения перебираются известные суффиксы и index-файлы', () => {
    expect(resolves(tree, 'src/a.ts', './b')).toBe(true); // src/b/index.ts
    expect(resolves(tree, 'src/a.ts', './b/deep')).toBe(true); // src/b/deep.ts
    expect(resolves(tree, 'src/a.ts', './styles.css')).toBe(true);
    expect(resolves(tree, 'src/a.ts', './ghost')).toBe(false);
  });

  it('берутся только операторы импорта, а не любые строки в кавычках', () => {
    const source = [
      "import x from './real';",
      "export * from './re-exported';",
      "const label = 'from ./not-an-import';",
      'const t = `import y from "./template"`;',
      "const dyn = await import('./not-scanned-dynamically');",
      "import './side-effect';",
    ].join('\n');
    expect(relativeSpecifiers(source)).toEqual(['./real', './re-exported', './side-effect']);
  });

  it('литералы в export-е не принимаются за реэкспорт (реальная ловушка)', () => {
    // Первая версия гейта считала спецификатором '.ts' в этой строке и
    // ругалась на сам себя: проверка должна видеть именно `from`.
    expect(relativeSpecifiers("export const EXTENSIONS = ['.ts', '.tsx', ''];")).toEqual([]);
    expect(relativeSpecifiers("export type { A } from './types';")).toEqual(['./types']);
  });

  it('пути нормализуются через ../', () => {
    expect(resolves(tree, 'src/b/deep.ts', '../../data/x.json')).toBe(true);
  });
});

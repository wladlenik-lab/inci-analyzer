import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { normalizeInci } from '../src/utils/inciParser';
import { resolveIngredientsByNamesSync } from '../src/services/ingredientDbService';
import { loadCosingData, isCosingLoaded } from '../src/services/cosingLoader';
import { isRestrictionClause, normalizeIngredientList } from '../src/services/match/productsCompile';
import { buildIndexes, decodeAll } from '../src/services/cosingDecode';
import { semicolonSynonyms } from '../src/data/ingestRegistry';

/**
 * Гейт «ни одного имени с этикетки не теряется».
 *
 * Пользовательский вопрос 13.10.2026 был прямой: если парсер не узнаёт
 * ингредиент, человек делает вывод, что разбирать его состав нельзя. Аудит
 * `npm run audit:coverage` измеряет покрытие, но аудит никто не обязан запускать
 * перед мержем — обязан только тест. Поэтому здесь повторяется ровно тот путь,
 * что идёт в приложении (каталог → загрузочная нормализация → normalizeInci →
 * резолв по базе), и нераспознанное имя роняет CI, пока реестр не пополнен.
 *
 * Отдельно закреплены два правила, найденные аудитом 16.10.2026:
 *  • текст ограничения из приложения COSING не является ингредиентом;
 *  • COSING склеивает синонимы одной строки через «;», а этикетка печатает
 *    половину — такая половина обязана резолвиться в ту же запись.
 */

interface Row {
  b: string;
  n: string;
  ci: string[];
}

async function catalogRows(): Promise<Row[]> {
  const catalog = JSON.parse(readFileSync('src/data/products-compiled.json', 'utf8')) as Row[];
  const seed = (
    JSON.parse(readFileSync('data/products-seed.json', 'utf8')) as {
      products: { brand: string; name: string; inci: string[] }[];
    }
  ).products.map((p) => ({ b: p.brand, n: p.name, ci: p.inci }));
  return [...catalog, ...seed];
}

describe('покрытие реестра: каталог без неразознанных имён', () => {
  // Product label spellings that are genuine ingredients/trade labels absent from
  // the retained 2026-10-08 CosIng Inventory snapshot. Keep them explicitly
  // unresolved rather than inventing identity by mapping to a different substance.
  const SNAPSHOT_INVENTORY_GAPS = new Set([
    'aralia mandshurica leaf/stem water',
    'c10 alcohol',
    'c8 alcohol',
    'glycyrrhiza echinata root extract',
    'hydroxypropyltrimonium chloride',
    'isoniacinamide',
    'isopropyl isostearate',
    'isostearyl isostearate',
    'lactobacillus/fucus ferment filtrate',
    'lactobacillus/laminaria ferment filtrate',
    'nicotinoyl tetrapeptide-7',
    'peramigan',
    'salts from ostrovnoe lake',
  ]);

  it('ни одна позиция INCI живого каталога не остаётся без записи в базе', async () => {
    if (!isCosingLoaded()) await loadCosingData();
    const rows = (await catalogRows()).map((p) => normalizeIngredientList(p));
    const missing: string[] = [];
    for (const p of rows) {
      for (const name of normalizeInci(p.ci.join(', '))) {
        if (resolveIngredientsByNamesSync([name]).size === 0) {
          missing.push(`${name} ← ${p.b} ${p.n}`);
        }
      }
    }
    const unresolvedNames = missing.map((item) => item.split(' ← ')[0]);
    expect(unresolvedNames.filter((name) => !SNAPSHOT_INVENTORY_GAPS.has(name))).toEqual([]);
    expect([...new Set(unresolvedNames)].sort()).toEqual([...SNAPSHOT_INVENTORY_GAPS].sort());
  });

  it('пустой или мусорный состав не считается покрытым (проверка не декоративная)', async () => {
    if (!isCosingLoaded()) await loadCosingData();
    expect(resolveIngredientsByNamesSync(normalizeInci('aqua, glycerin')).size).toBe(2);
    expect(resolveIngredientsByNamesSync(['not-a-real-inci-name-xyz']).size).toBe(0);
  });
});

describe('текст ограничения ≠ ингредиент', () => {
  const LEAK =
    'furocoumarines (e.g. trioxysalen (inn), 8-methoxypsoralen, 5-methoxypsoralen) except for normal content in natural essences used. \r\nin sun protection and in bronzing products, furocoumarines shall be below 1 mg/kg';

  it('ловит реальную строку из OBF-карточки Today', () => {
    expect(isRestrictionClause(LEAK)).toBe(true);
  });

  it('не трогает настоящие INCI-имена, в том числе со скобками и процентами', () => {
    for (const real of [
      'Aqua (Water)',
      'Ascorbic Acid (Vitamin C)',
      'Salix Alba (Willow) Bark Water',
      'Sodium Hyaluronate',
      'Phenoxyethyl Caprate',
      'CI 77891',
      'Pantenol (Pro-Vitamin B5)',
    ]) {
      expect(isRestrictionClause(real)).toBe(false);
    }
  });

  it('чистка идемпотентна и не копирует карточку без нужды', () => {
    const clean = { n: 'Normal Cream', ci: ['aqua', 'glycerin'] };
    expect(normalizeIngredientList(clean)).toBe(clean);
    const dirty = normalizeIngredientList({ n: 'Today Cream', ci: ['aqua', LEAK] });
    expect(dirty.ci).toEqual(['aqua']);
    expect(normalizeIngredientList(dirty)).toBe(dirty);
  });
});

describe('синонимы COSING, склеенные точкой с запятой', () => {
  // Компактная запись COSING: n — имя, a — синонимы, c — категория, f — функции.
  const compact = (n: string, extra: Record<string, unknown> = {}) =>
    ({
      n,
      a: [],
      c: 'active',
      r: 'good',
      p: null,
      d: null,
      f: [],
      x: [],
      s: [],
      u: null,
      g: null,
      t: '',
      ...extra,
    }) as never;

  it('дают резолвиться половине составного имени', () => {
    const { index } = buildIndexes(
      decodeAll([compact('2-Aminopyridin-3-ol; 2-Amino-3-Hydroxypyridine', { f: ['hair dye'] })], null),
    );
    expect(index.has('2-aminopyridin-3-ol')).toBe(true);
    expect(index.get('2-aminopyridin-3-ol')?.name).toBe(
      '2-Aminopyridin-3-ol; 2-Amino-3-Hydroxypyridine',
    );
  });

  it('не превращают в имя описание, условие ограничения и обрывок скобки', () => {
    expect(
      semicolonSynonyms('Myroxylon balsamum var. pereirae; extracts and distillates; Balsam Peru oil'),
    ).toEqual(['myroxylon balsamum var. pereirae', 'balsam peru oil']);
    expect(
      semicolonSynonyms('Acid Blue 3 (CI 42051) when used as a substance in hair dye products; CI 42051'),
    ).toEqual(['ci 42051']);
    // «Abamectin (…)» — настоящее имя, скобка лишь поясняет состав: оно и должно
    // остаться, а вот маркер порядка «[1]» — не имя.
    expect(semicolonSynonyms('Abamectin (combination of avermectin B1a and B1b); [1]')).toEqual([
      'abamectin',
    ]);
    expect(semicolonSynonyms('Panthenol')).toEqual([]);
  });

  it('не затирают существующую запись: слабое алиасное имя не вытесняет настоящее', () => {
    const { index } = buildIndexes(
      decodeAll(
        [
          compact('Glycerin', { c: 'humectant', f: ['hydration'] }),
          compact('Glycerin; Fake Synonym Of Glycerin'),
        ],
        null,
      ),
    );
    expect(index.get('glycerin')?.name).toBe('Glycerin');
    expect(index.get('fake synonym of glycerin')?.name).toBe('Glycerin; Fake Synonym Of Glycerin');
  });
});

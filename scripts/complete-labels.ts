/**
 * Правило каталога: этикетка целиком или карточки нет.
 *
 *   npx tsx scripts/complete-labels.ts <en.openbeautyfacts.org.products.csv.gz> [--dry-run]
 *   npx tsx scripts/enrich-products-compiled.ts
 *   npm run cache:version
 *
 * Раньше карточка хранила только имена, которые нашлись в справочнике сразу, и
 * приложение честно, но бесполезно предупреждало: «в каталоге не вся этикетка».
 * Здесь каждый состав собирается заново из полного текста: у карточек Open Beauty
 * Facts это `ingredients_text` из выгрузки, у остальных `data/products-seed.json`.
 * Если хоть один ингредиент прочесть нельзя, средство уходит из каталога.
 */
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';
import {
  buildInciNameIndex,
  isHairDyeFormula,
  isNonCareProduct,
  normalizeProductCategories,
  repairSplitNames,
  type CompactProduct,
  type SeedProduct,
} from '../src/services/match/productsCompile';
import { isBundleTitle } from '../src/services/match/productTitle';
import { filtersMissing } from '../src/services/scoring/hiddenFilters';
import { LabelResolver } from './lib/labelResolver';
import { missingClaim } from './lib/labelClaims';

const CATALOG = 'src/data/products-compiled.json';
const COSING = 'src/data/cosing-compiled.json';
const REPORT = 'data/label-report.json';

interface CosingEntry {
  n: string;
  a?: string[];
  r?: string;
}

const load = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

/**
 * Имена с этикеток, которых нет в выгрузке CosIng (data/cosing-supplement.json).
 * Если имя там есть, но без оценки, берём оценку и роли из нашего дополнения.
 */
function withSupplement(cosing: CosingEntry[]): { list: CosingEntry[]; added: number } {
  const known = new Map(cosing.map((entry, i) => [entry.n.toLowerCase(), i]));
  const aliases = new Set(cosing.flatMap((entry) => entry.a ?? []).map((a) => a.toLowerCase()));
  const list = [...cosing];
  let added = 0;
  for (const entry of load<CosingEntry[]>('data/cosing-supplement.json')) {
    const at = known.get(entry.n.toLowerCase());
    if (at === undefined && !aliases.has(entry.n.toLowerCase())) {
      list.push(entry);
      added++;
    } else if (at !== undefined && list[at].r === 'unknown') {
      list[at] = { ...list[at], ...entry };
      added++;
    }
  }
  return { list, added };
}

async function readLabels(dump: string, wanted: ReadonlySet<string>): Promise<Map<string, string>> {
  const labels = new Map<string, string>();
  const lines = createInterface({
    input: createReadStream(dump).pipe(createGunzip()),
    crlfDelay: Infinity,
  });
  let code = -1;
  let text = -1;
  for await (const line of lines) {
    const cells = line.split('\t');
    if (code < 0) {
      code = cells.indexOf('code');
      text = cells.indexOf('ingredients_text');
      continue;
    }
    const id = `obf:${cells[code]}`;
    if (wanted.has(id) && cells[text]?.trim()) labels.set(id, cells[text]);
  }
  return labels;
}

async function main() {
  const [dump, ...flags] = process.argv.slice(2);
  if (!dump) throw new Error('Укажите путь к en.openbeautyfacts.org.products.csv.gz');

  const catalog = load<CompactProduct[]>(CATALOG);
  const cosing = withSupplement(load<CosingEntry[]>(COSING));
  const knowledge = load<
    Record<string, { bestFor?: string[]; pregnancySafe?: boolean | null }>
  >('src/data/ingredient-knowledge.json');
  const facts = new Map(Object.entries(knowledge).map(([name, v]) => [name.toLowerCase(), v]));
  const index = buildInciNameIndex(cosing.list, Object.keys(knowledge), [
    ['fragrance', 'parfum'],
    ['vitamin e', 'tocopherol'],
  ]);

  const seen = new Map<string, number>();
  for (const name of catalog.flatMap((p) => p.ci)) seen.set(name, (seen.get(name) ?? 0) + 1);
  const resolver = new LabelResolver(
    index,
    [...seen].filter(([, n]) => n >= 3).map(([name]) => name),
    load('data/label-fixes.json'),
  );

  const labels = await readLabels(dump, new Set(catalog.map((p) => p.i)));
  const overrides = load<Record<string, string[]>>('data/label-overrides.json');
  const seeds = new Map(
    load<{ products: SeedProduct[] }>('data/products-seed.json').products.map((s) => [
      `seed:${s.id}`,
      s,
    ]),
  );

  // Средство есть в исходнике, а карточки нет: когда-то её вытеснил дубль с худшим составом.
  const known = new Set(catalog.map((p) => p.i));
  const restored = [...seeds]
    .filter(([id]) => !known.has(id))
    .map(
      ([i, seed]): CompactProduct => ({
        i,
        b: seed.brand,
        n: seed.name,
        c: seed.categories,
        ci: [],
        tr: [],
        t: seed.tier ?? 1,
        img: seed.img ?? '',
        src: 'seed',
      }),
    );

  const dropped: Array<{ id: string; title: string; why: string }> = [];
  const kept: CompactProduct[] = [];
  let changed = 0;
  let gained = 0;
  for (const card of [...catalog, ...restored]) {
    const drop = (why: string) => dropped.push({ id: card.i, title: `${card.b} ${card.n}`, why });
    if (isNonCareProduct({ b: card.b, n: card.n })) {
      drop('не уход: декоративное, краска, зубная паста или гигиена');
      continue;
    }
    if (isBundleTitle(card.n)) {
      drop('набор из нескольких средств');
      continue;
    }
    let names: string[];
    const seed = seeds.get(card.i);
    const typed = card.src === 'seed' ? seed?.inci : overrides[card.i];
    if (card.src === 'seed' && !typed) {
      drop('нет исходного состава в data/products-seed.json');
      continue;
    }
    if (typed) {
      const parts = typed.map((raw) => ({ raw, hit: resolver.token(raw) }));
      const bad = parts.filter(({ hit }) => !hit).map(({ raw }) => raw);
      if (bad.length > 0) {
        drop(`не читается: ${bad.join(' | ')}`);
        continue;
      }
      names = [...new Set(parts.flatMap(({ hit }) => hit!.names))];
    } else {
      const label = labels.get(card.i);
      if (!label) {
        drop('в источнике нет текста этикетки');
        continue;
      }
      const result = resolver.resolve(label);
      if (result.unresolved.length > 0) {
        drop(`не читается: ${result.unresolved.slice(0, 3).join(' | ')}`);
        continue;
      }
      names = result.names;
      if (names.length < 3) {
        drop('на этикетке меньше трёх ингредиентов');
        continue;
      }
    }
    const ci = repairSplitNames(names, index);
    if (isHairDyeFormula(ci)) {
      drop('не уход: краска для волос');
      continue;
    }
    const claim = missingClaim(card.n, ci);
    if (claim) {
      drop(`в названии ${claim}, а в тексте этикетки его нет`);
      continue;
    }
    const c = normalizeProductCategories({ ...card, ...(seed && { n: seed.name, c: seed.categories }) }).c;
    if (filtersMissing({ c, ci })) {
      drop('солнцезащитное без фильтров в списке');
      continue;
    }
    if (ci.length !== card.ci.length || ci.some((name, i) => name !== card.ci[i])) {
      changed++;
      gained += Math.max(0, ci.length - card.ci.length);
    }
    const known = ci.map((name) => facts.get(name)).filter((fact) => fact !== undefined);
    const cf = [...new Set(known.flatMap((fact) => fact.bestFor ?? []))];
    // Название и полка наших карточек тоже живут в исходнике.
    const next: CompactProduct = { ...card, ...(seed && { n: seed.name }), c, ci };
    delete next.p;
    delete next.cf;
    delete (next as { cmp?: number }).cmp;
    if (known.some((fact) => fact.pregnancySafe === false)) next.p = 1;
    if (cf.length > 0) next.cf = cf;
    kept.push(next);
  }

  const reasons: Record<string, number> = {};
  for (const { why } of dropped) {
    const key = why.split(':')[0].replace(/в названии .+, а/, 'в названии актив, а');
    reasons[key] = (reasons[key] ?? 0) + 1;
  }
  console.log(`карточек ${catalog.length} → ${kept.length}; составов изменено ${changed}, имён добавлено ${gained}`);
  console.log(`справочник: +${cosing.added} имён`);
  console.table(reasons);
  if (flags.includes('--dry-run')) {
    for (const d of dropped.filter((d, i) => flags.includes('--seeds') ? d.id.startsWith('seed') || d.why.includes('без фильтров') || d.why.includes('в названии') : i % Math.ceil(dropped.length / 60) === 0)) {
      console.log(`${d.id} ${d.title} — ${d.why}`);
    }
    return;
  }
  if (cosing.added > 0) writeFileSync(COSING, JSON.stringify(cosing.list));
  writeFileSync(CATALOG, JSON.stringify(kept));
  writeFileSync(
    REPORT,
    `${JSON.stringify({ kept: kept.length, dropped: dropped.length, reasons, cards: dropped }, null, 1)}\n`,
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

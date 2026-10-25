/**
 * Обновление формул корпуса (путь «актуальная формула → два источника»).
 *
 * Часть записей корпуса описывает редакции составов, которые бренд уже не
 * публикует: официальный сайт, INCIDecoder и OBF показывают новый состав, и
 * второго подтверждения именно старого INCI не существует. Такой продукт нельзя
 * честно сделать «подтверждённым» — зато можно перевести корпус на актуальную
 * публикацию, которую подтверждают два независимых домена.
 *
 * Что делает скрипт для каждого продукта без двух независимых доменов:
 *   1) собирает кандидатов со всех площадок (collectProbes: INCIDecoder, OBF,
 *      Shopify-каталог бренда, поиск по вебу);
 *   2) группирует кандидатов по совпадению составов (тот же порог, что и в
 *      qa-second-source.ts);
 *   3) берёт группу, которую подтверждают ≥2 разных домена, и выбирает из неё
 *      эталонный текст (страница бренда > ритейлер > база; при равенстве — самый
 *      полный список);
 *   4) пишет отчёт qa/corpus/refresh-report.json с диффом к старой строке;
 *   5) с --apply записывает qa/corpus/refreshed.json, который генератор корпуса
 *      применит как источник истины (см. qa-build-corpus.ts → refreshes).
 *
 * Запуск:
 *   npx tsx scripts/qa-refresh-formulas.ts            # разбор, ничего не меняет
 *   npx tsx scripts/qa-refresh-formulas.ts --only=id  # один продукт
 *   npx tsx scripts/qa-refresh-formulas.ts --apply    # записать refreshed.json
 */

import { readFile, writeFile } from 'fs/promises';
import path from 'path';
import { QA_MATRIX, provenanceTierOf } from '../src/data/qaBrandMatrix';
import {
  collectProbes,
  compare,
  hostOf,
  inciFromSourceUrl,
  isAccepted,
  tokens,
  type Probe,
} from './qa-second-source';
import { isPlausibleInci, normalizeInci } from './lib/inciText';

interface RefreshSource {
  url: string;
  kind: string;
  accessedAt: string;
  note: string;
}

interface RefreshRecord {
  /** Новое название, если публикация относится к другой редакции/продукту бренда. */
  name?: string;
  inci: string;
  sources: RefreshSource[];
  previousInci: string;
  agreement: number;
  drift: number;
  tokensBefore: number;
  tokensAfter: number;
  added: string[];
  removed: string[];
}

interface ReportRow {
  id: string;
  brand: string;
  name: string;
  tier: string;
  candidates: number;
  clusters: Array<{ hosts: string[]; probes: number }>;
  ready: boolean;
  reason: string;
  record?: RefreshRecord;
}

const ACCESSED = '2026-10-25';
const ORIGIN_RANK: Record<Probe['origin'], number> = {
  'brand-site': 0,
  web: 1,
  incidecoder: 2,
  openbeautyfacts: 3,
};

function sameFormula(a: string, b: string): boolean {
  const metric = compare(a, b);
  return isAccepted(metric.containment, metric.overlap, metric.prefix);
}

/**
 * Эталон группы: список с длиной, ближе всего к медиане группы (профессиональные
 * «литровые» и урезанные пробники расходятся по хвосту), при равенстве —
 * страница бренда, потом ритейлер, потом базы.
 */
function representative(cluster: Probe[]): Probe {
  const sizes = cluster.map((probe) => tokens(probe.inci).length).sort((a, b) => a - b);
  const median = sizes[Math.floor(sizes.length / 2)];
  return [...cluster].sort(
    (a, b) =>
      Math.abs(tokens(a.inci).length - median) - Math.abs(tokens(b.inci).length - median) ||
      ORIGIN_RANK[a.origin] - ORIGIN_RANK[b.origin] ||
      b.score - a.score,
  )[0];
}

function clusterProbes(probes: Probe[]): Probe[][] {
  const used = new Set<string>();
  const clusters: Probe[][] = [];
  const ordered = [...probes].sort(
    (a, b) => ORIGIN_RANK[a.origin] - ORIGIN_RANK[b.origin] || b.score - a.score,
  );
  for (const probe of ordered) {
    if (used.has(probe.url)) continue;
    const group = [probe];
    used.add(probe.url);
    for (const other of ordered) {
      if (used.has(other.url)) continue;
      if (sameFormula(probe.inci, other.inci)) {
        group.push(other);
        used.add(other.url);
      }
    }
    clusters.push(group);
  }
  return clusters.sort((a, b) => b.length - a.length);
}

function pickSources(cluster: Probe[], limit: number): RefreshSource[] {
  const byHost = new Map<string, Probe>();
  for (const probe of [...cluster].sort(
    (a, b) => ORIGIN_RANK[a.origin] - ORIGIN_RANK[b.origin] || b.score - a.score,
  )) {
    const host = hostOf(probe.url);
    if (!host || byHost.has(host)) continue;
    byHost.set(host, probe);
  }
  return [...byHost.values()]
    .sort((a, b) => ORIGIN_RANK[a.origin] - ORIGIN_RANK[b.origin])
    .slice(0, limit)
    .map((probe) => ({
      url: probe.url,
      kind: probe.kind,
      accessedAt: ACCESSED,
      note:
        probe.origin === 'brand-site'
          ? 'актуальная публикация бренда'
          : probe.origin === 'web'
            ? `актуальная публикация: ${hostOf(probe.url)}`
            : probe.origin === 'incidecoder'
              ? 'актуальная база: INCIDecoder'
              : 'актуальная база: Open Beauty Facts',
    }));
}

function diffTokens(before: string, after: string): { added: string[]; removed: string[] } {
  const a = new Set(tokens(before));
  const b = new Set(tokens(after));
  return {
    added: [...b].filter((token) => !a.has(token)).slice(0, 20),
    removed: [...a].filter((token) => !b.has(token)).slice(0, 20),
  };
}

/** Кандидат по явному URL — для продуктов, где поиск молчит, а ссылка известна. */
async function probeFromUrl(url: string, brand: string): Promise<Probe | null> {
  const inci = await inciFromSourceUrl(url);
  if (!inci) return null;
  const host = hostOf(url);
  const isBrand = host.replace(/[^a-z0-9]/g, '').includes(brand.toLowerCase().slice(0, 5));
  const slug = decodeURIComponent(url.split('/').filter(Boolean).pop() ?? host)
    .replace(/[-_.]/g, ' ')
    .slice(0, 80);
  return {
    url,
    kind: isBrand ? 'brand' : 'retailer',
    origin: 'web',
    name: slug,
    inci,
    score: 1,
  };
}

async function loadCurated(): Promise<{
  urls: Record<string, string[]>;
  names: Record<string, string>;
}> {
  const file = JSON.parse(
    await readFile(path.resolve('qa/corpus/refresh-candidates.json'), 'utf8').catch(() => '{}'),
  ) as { urls?: Record<string, string[]>; names?: Record<string, string> };
  const names = file.names ?? {};
  // Значение вида "obf:<штрихкод>" — карточка Open Beauty Facts по коду: для
  // масс-маркета это самый надёжный второй домен, когда название в OBF и в
  // корпусе расходится и поиск по тексту ничего не даёт.
  const urls = Object.fromEntries(
    Object.entries(file.urls ?? {}).map(([id, list]) => [
      id,
      list.map((entry) =>
        entry.startsWith('obf:')
          ? `https://world.openbeautyfacts.org/product/${entry.slice('obf:'.length).trim()}`
          : entry,
      ),
    ]),
  );
  return { urls, names };
}

/**
 * Перепроверка готовых записей (в том числе записанных вручную): каждый источник
 * должен открываться, отдавать список ингредиентов и совпадать с эталоном,
 * а доменов должно быть не меньше двух.
 */
async function verifyRecords(records: Record<string, RefreshRecord>): Promise<void> {
  let ok = 0;
  let orphan = 0;
  for (const [id, record] of Object.entries(records)) {
    const product = QA_MATRIX.find((item) => item.id === id);
    if (!product) {
      // Кандидат, который не попал в выборку корпуса: проверять нечего, и это
      // не сгнивший источник — отдельный счётчик, чтобы недельный CI краснел
      // только на настоящие расхождения.
      console.log(`· ${id}: нет в выборке корпуса (кандидат)`);
      orphan += 1;
      continue;
    }
    const live: Probe[] = [];
    for (const source of record.sources) {
      const probe = await probeFromUrl(source.url, product.brand);
      if (!probe) {
        console.log(`   · ${id}: ${source.url} — INCI не получен`);
        continue;
      }
      live.push(probe);
    }
    const hosts = new Set(live.map((probe) => hostOf(probe.url)));
    const agree = live.length >= 2 && live.every((probe) => sameFormula(record.inci, probe.inci));
    const passed = hosts.size >= 2 && agree;
    if (passed) ok += 1;
    console.log(
      `${passed ? '✓' : '✗'} ${id}: доменов ${hosts.size}, источники согласуются: ${agree}, совпадение с текущим корпусом ${Math.round(compare(product.inci, record.inci).containment * 100)}%`,
    );
  }
  const checked = Object.keys(records).length - orphan;
  console.log(`\nподтверждено записей: ${ok}/${checked}${orphan ? ` (ещё ${orphan} вне выборки)` : ''}`);
  if (ok < checked) process.exitCode = 1;
}

async function main(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const check = process.argv.includes('--check');
  const noWeb = process.argv.includes('--no-web');
  // Квартальный прогон (см. .github/workflows/qa-formula-drift.yml) обязан
  // переспрашивать и подтверждённые записи: бренд мог переиздать формулу там,
  // где два домена ещё вчера согласовались между собой.
  const all = process.argv.includes('--all');
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const limit = limitArg ? Number.parseInt(limitArg.slice('--limit='.length), 10) : 0;
  const onlyArg = process.argv.find((arg) => arg.startsWith('--only='));
  const only = new Set(
    onlyArg
      ? onlyArg
          .slice('--only='.length)
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : [],
  );
  const aliasPath = path.resolve('qa/corpus/source-aliases.json');
  const aliases = (
    JSON.parse(await readFile(aliasPath, 'utf8')) as { aliases?: Record<string, string> }
  ).aliases ?? {};
  const existingPath = path.resolve('qa/corpus/refreshed.json');
  const existing =
    JSON.parse(
      await readFile(existingPath, 'utf8').catch(() => '{"records":{}}'),
    ).records ?? {};
  const records: Record<string, RefreshRecord> = { ...existing };

  if (check) {
    await verifyRecords(records);
    return;
  }

  const curated = await loadCurated();
  let targets = QA_MATRIX.filter(
    (product) =>
      (all || provenanceTierOf(product) !== 'confirmed') &&
      (only.size === 0 || only.has(product.id)),
  );
  if (Number.isFinite(limit) && limit > 0) targets = targets.slice(0, limit);
  console.log(
    all
      ? `targets: весь корпус (${targets.length}) — квартальная сверка редакций`
      : `targets (нет двух независимых доменов): ${targets.length}`,
  );

  const report: ReportRow[] = [];
  for (const product of targets) {
    process.stdout.write(`\n▸ ${product.brand} — ${product.name} … `);
    const searchName = aliases[product.id] ?? product.name;
    let probes: Probe[] = [];
    try {
      probes = await collectProbes({
        brand: product.brand,
        searchName,
        sources: noWeb ? ['incidecoder', 'openbeautyfacts', 'brand-site'] : undefined,
      });
      for (const url of curated.urls[product.id] ?? []) {
        const probe = await probeFromUrl(url, product.brand);
        if (probe) probes.push(probe);
      }
    } catch (error) {
      console.log(`ERR ${error instanceof Error ? error.message : String(error)}`);
    }

    const relevant = probes.filter(
      (probe) => probe.score >= 0.3 || ORIGIN_RANK[probe.origin] === 0 || tokens(probe.inci).length >= 6,
    );
    const clusters = clusterProbes(relevant);
    const best = clusters.find((cluster) => new Set(cluster.map((p) => hostOf(p.url))).size >= 2) ?? [];
    const hosts = [...new Set(best.map((probe) => hostOf(probe.url)))];
    const row: ReportRow = {
      id: product.id,
      brand: product.brand,
      name: product.name,
      tier: provenanceTierOf(product),
      candidates: relevant.length,
      clusters: clusters.slice(0, 3).map((cluster) => ({
        hosts: [...new Set(cluster.map((probe) => hostOf(probe.url)))],
        probes: cluster.length,
      })),
      ready: hosts.length >= 2,
      reason:
        hosts.length >= 2
          ? `группу подтверждают ${hosts.length} домена`
          : relevant.length === 0
            ? 'кандидатов не найдено'
            : 'ни одна группа кандидатов не подтверждена двумя доменами',
    };

    if (hosts.length >= 2) {
      const lead = representative(best);
      const leadInci = normalizeInci(lead.inci);
      if (!isPlausibleInci(leadInci)) {
        // Кандидат отвергается на этом этапе, а не молча теряется при сборке
        // корпуса: генератор применяет тот же фильтр.
        row.ready = false;
        row.reason = 'эталонный список не проходит фильтр пригодности INCI';
        console.log(`нет — ${row.reason}`);
        report.push(row);
        continue;
      }
      const metric = compare(product.inci, leadInci);
      const record: RefreshRecord = {
        ...(curated.names[product.id] ? { name: curated.names[product.id] } : {}),
        inci: leadInci,
        sources: pickSources(best, 3),
        previousInci: product.inci,
        agreement: Math.round(
          (best.length > 1
            ? best.reduce((acc, p) => acc + compare(leadInci, p.inci).containment, 0) / best.length
            : 1) * 100,
        ),
        drift: Math.round(metric.containment * 100),
        tokensBefore: tokens(product.inci).length,
        tokensAfter: tokens(leadInci).length,
        ...diffTokens(product.inci, leadInci),
      };
      row.record = record;
      records[product.id] = record;
      console.log(
        `READY ${hosts.length} домена, согласие ${record.agreement}%, совпадение со старым ${record.drift}% (${record.tokensBefore}→${record.tokensAfter} токенов)`,
      );
    } else {
      console.log(`нет — ${row.reason}`);
    }
    report.push(row);
  }

  const reportPath = path.resolve('qa/corpus/refresh-report.json');
  await writeFile(
    reportPath,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), rows: report }, null, 2)}\n`,
    'utf8',
  );

  const ready = report.filter((row) => row.ready).length;
  console.log(`\nготово к обновлению: ${ready}/${report.length}`);
  console.log(`отчёт: ${reportPath}`);

  if (apply) {
    await writeFile(
      existingPath,
      `${JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          note: 'Актуальные публикации состава вместо недоступных старых редакций. Применяется qa-build-corpus.ts; каждый запись подтверждают ≥2 домена.',
          records,
        },
        null,
        2,
      )}\n`,
      'utf8',
    );
    console.log(`записано: ${existingPath} (${Object.keys(records).length} записей)`);
  } else {
    console.log('файл refreshed.json не трогался (без --apply)');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

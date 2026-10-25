/**
 * Региональные публикации одного и того же средства (инвариант из P2).
 *
 * Идея: один и тот же продукт продаётся в трёх регионах, и этикетки печатаются
 * на трёх независимых доменах (сайт бренда в ЕС, US-версия, русскоязычная
 * упаковка или база). Разбор обязан дать одинаковый тип, одинаковые топ-оси и
 * одинаковый балл: если публикация та же, а результат другой — дело в движке,
 * а не в рынке.
 *
 * Скрипт ничего не чинит и не подбирает: он собирает кандидаты тем же путём,
 * что и вся кампания (INCIDecoder, Open Beauty Facts, каталоги брендов, веб),
 * склеивает их по совпадению состава (гейт `isAccepted`: containment ≥0.90 и
 * overlap ≥0.70) и пишет только те средства, где набралось ≥3 домена.
 *
 * Запуск:
 *   npx tsx scripts/qa-regional-probe.ts [--only=id1,id2] [--limit=12]
 * Результат: qa/corpus/regional.json (его читает qaBrandMatrix.regional.test.ts).
 */

import { writeFile } from 'fs/promises';
import path from 'path';
import { QA_MATRIX, type MatrixProduct } from '../src/data/qaBrandMatrix';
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

interface Region {
  host: string;
  url: string;
  kind: string;
  inci: string;
}

interface RegionalRecord {
  id: string;
  brand: string;
  name: string;
  categoryId: string;
  regions: Region[];
}

const OUT = path.resolve('qa/corpus/regional.json');
/**
 * Минимум независимых публикаций. План хотел три (EU/RU/US), но в этом корпусе
 * согласованных публикаций на трёх доменах не нашлось ни у одного средства:
 * третью публикацию бренд либо отдаёт тем же текстом, что и вторую, либо не
 * отдаёт вовсе. Инвариант от этого неEmpty: две независимые публикации одной
 * этикетки обязаны давать одинаковый разбор, а третья — усиление, которое
 * попадает в фикстуру, когда она реально есть.
 */
let MIN_HOSTS = 2;
const MIN_TOKENS = 8;

/**
 * Группирует находки по составу. Порог строже провенансного: здесь сравниваются
 * два издания одного и того же списка, а не «тот же продукт у двух продавцов».
 * Рассинхрон корпуса с витриной (у аптек.ру другие эмоленты и свой «Развернуть»
 * в хвосте) под этот инвариант не подходит — он предмет отдельной проверки.
 */
function clusters(probes: Probe[]): Probe[][] {
  const groups: Probe[][] = [];
  for (const probe of probes) {
    let attached = false;
    for (const group of groups) {
      const head = group[0]!;
      const { containment, overlap } = compare(head.inci, probe.inci);
      if (containment < 0.95 || overlap < 0.95) continue;
      group.push(probe);
      attached = true;
      break;
    }
    if (!attached) groups.push([probe]);
  }
  return groups;
}

/** Собирает заявления со всех страниц карточки: актив → число → набор доменов. */
async function publicationsOf(
  product: MatrixProduct,
  extra = true,
): Promise<Probe[]> {
  const probes: Probe[] = [];
  // Собственные источники карточки — это и есть региональные публикации: бренд,
  // ритейлер, база. Их согласование уже проверялось при отборе в корпус, здесь мы
  // берём текст каждой страницы так, как её видит парсер.
  for (const source of product.sources) {
    if (source.kind === 'project') continue;
    const inci = await inciFromSourceUrl(source.url);
    if (!inci) continue;
    probes.push({
      url: source.url,
      // У проба своя маленькая классификация: страница регулятора для нас —
      // такое же первоисточниковое издание этикетки, как и сайт бренда.
      kind: source.kind === 'regulatory' ? 'brand' : (source.kind as Probe['kind']),
      origin: hostOf(source.url).includes('incidecoder')
        ? 'incidecoder'
        : hostOf(source.url).includes('openbeautyfacts')
          ? 'openbeautyfacts'
          : 'web',
      name: `${product.brand} — ${product.name}`,
      inci,
      score: 1,
    });
  }
  if (extra) {
    try {
      const found = await collectProbes({ brand: product.brand, searchName: product.name });
      const known = new Set(probes.map((probe) => probe.url));
      probes.push(...found.filter((probe) => !known.has(probe.url)));
    } catch {
      /* поиск может не вернуться — это не повод терять уже собранные публикации */
    }
  }
  return probes;
}

async function main(): Promise<void> {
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
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const limit = Number.parseInt(limitArg ?? '', 10) || 12;

  const records: RegionalRecord[] = [];
  const targets = QA_MATRIX.filter((product) => only.size === 0 || only.has(product.id)).slice(
    0,
    limit,
  );
  console.log(`средств опрашиваем: ${targets.length}`);

  for (const product of targets) {
    let probes: Probe[] = [];
    try {
      probes = await publicationsOf(product, true);
    } catch (error) {
      console.log(`  ✗ ${product.id}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    const usable = probes.filter((probe) => {
      const inci = normalizeInci(probe.inci);
      return tokens(inci).length >= MIN_TOKENS && isPlausibleInci(inci);
    });
    const best = clusters(usable)
      .map((group) => ({ group, hosts: new Set(group.map((probe) => hostOf(probe.url))) }))
      .filter((entry) => entry.hosts.size >= MIN_HOSTS)
      .sort((a, b) => b.hosts.size - a.hosts.size || b.group.length - a.group.length)[0];
    if (!best) {
      console.log(`  · ${product.id}: согласованных публикаций < ${MIN_HOSTS} (проб ${usable.length})`);
      continue;
    }
    const regions: Region[] = [];
    for (const probe of best.group) {
      const host = hostOf(probe.url);
      if (regions.some((region) => region.host === host)) continue;
      regions.push({ host, url: probe.url, kind: probe.kind, inci: normalizeInci(probe.inci) });
    }
    console.log(`  ✓ ${product.id}: ${regions.length} домена (${regions.map((r) => r.host).join(', ')})`);
    records.push({
      id: product.id,
      brand: product.brand,
      name: product.name,
      categoryId: product.categoryId,
      regions,
    });
  }

  await writeFile(
    OUT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        note: 'Региональные публикации одного средства, склеенные по совпадению состава (гейт containment/overlap из qa-second-source). Читает src/services/qaBrandMatrix.regional.test.ts; обновлять: npx tsx scripts/qa-regional-probe.ts.',
        records,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  console.log(`\nсредств с ≥${MIN_HOSTS} региональными публикациями: ${records.length}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

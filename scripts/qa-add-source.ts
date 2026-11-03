/**
 * Добавляет второй источник, найденный вручную, но только после машинной
 * проверки: страница скачивается, INCI извлекается и сравнивается с корпусом.
 * Источник записывается, если совпадение проходит тот же порог, что и в
 * qa-second-source.ts.
 *
 * Режимы:
 *   npx tsx scripts/qa-add-source.ts --id=product-id --url=https://...
 *   npx tsx scripts/qa-add-source.ts --file=qa/corpus/source-candidates.json
 *
 * Формат файла:
 *   { "candidates": { "product-id": ["https://...", "https://..."] } }
 */

import { readFile, writeFile } from 'fs/promises';
import path from 'path';
import { QA_MATRIX } from '../src/data/qaBrandMatrix';
import { compare, inciFromSourceUrl, isAccepted, tokens } from './qa-second-source';
import { classifySourceReach, describeReach, fetchPage } from './lib/sourceRot';

interface SourceRef {
  url: string;
  kind: string;
  accessedAt: string;
  note?: string;
}

const ACCESSED = '2026-10-25';

/**
 * Домены изготовителя, которые не содержат имени марки в URL. Это не витрины:
 * Belita — производитель Vitex, и страница на belita.by есть страница изготовителя.
 * Перечисляются явно, чтобы «brand» не назначался по умолчанию для любого
 * неизвестного хоста.
 */
const MAKER_DOMAINS: Record<string, string[]> = {
  vitex: ['belita.by'],
  'natura siberica': ['pro-natura-siberica.com'],
};

/**
 * Кто стоит за страницей.
 *
 * «brand» — только домен, в имени которого живёт имя самого бренда, либо то, что
 * человек подтвердил явно через `--kind=brand`. Раньше любой неизвестный хост
 * получал метку «brand», и случайная витрина получала право в одиночку
 * легализовать число: харнесс принимает одиночное заявление бренда без второго
 * домена (дефект D-47 — ровно тот класс ошибки, что убрал pH 6.5 COSRX, взятый
 * со страницы пересказчика).
 */
export function kindOf(url: string, brand = '', forced = ''): string {
  if (forced) return forced;
  let host: string;
  try {
    host = new URL(url).host.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'retailer';
  }
  if (/incidecoder|openbeautyfacts/.test(host)) return 'database';
  if (/legislation\.gov|eur-lex|ec\.europa|sccn\.|cir-safety/.test(host)) return 'regulatory';
  const brandKey = deaccent(brand.toLowerCase());
  const hostKey = deaccent(host.replace(/\.[a-z.]{2,8}$/, ''));
  if (brandKey.length >= 3 && hostKey.includes(brandKey)) {
    return 'brand';
  }
  const makers = MAKER_DOMAINS[brand.toLowerCase()] ?? [];
  if (makers.some((maker) => host === maker || host.endsWith(`.${maker}`))) {
    return 'brand';
  }
  return 'retailer';
}

/**
 * Домен и имя сравниваются в одной нормализации: с ударениями («Avène» →
 * «avene», а не «avne») и без пунктуации. Короткие имена тоже узнаём: K18 живёт
 * на k18hair.com, и правило «не короче четырёх букв» понижало бы настоящий
 * сайт бренда до пересказчика.
 */
function deaccent(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/** INCI по URL: у баз (INCIDecoder, Open Beauty Facts) свои форматы страниц. */
async function inciForUrl(url: string): Promise<string | null> {
  return inciFromSourceUrl(url);
}

async function addSource(
  id: string,
  urls: string[],
  sources: Record<string, SourceRef>,
  force: boolean,
  forceKind = '',
): Promise<boolean> {
  const product = QA_MATRIX.find((item) => item.id === id);
  if (!product) {
    console.log(`\n▸ ${id}: нет в корпусе`);
    return false;
  }
  console.log(`\n▸ ${id} — ${product.brand} ${product.name}`);
  let best: { url: string; containment: number; overlap: number } | null = null;
  for (const url of urls) {
    console.log(`  ${url}`);
    const inci = await inciForUrl(url);
    if (!inci) {
      console.log('    INCI не извлечён');
      continue;
    }
    const metric = compare(product.inci, inci);
    console.log(
      `    совпадение ${Math.round(metric.containment * 100)}%, overlap ${Math.round(metric.overlap * 100)}%, токенов ${tokens(inci).length}`,
    );
    if (!best || metric.containment > best.containment) {
      best = { url, containment: metric.containment, overlap: metric.overlap };
    }
    if (!isAccepted(metric.containment, metric.overlap, metric.prefix)) continue;
    if (sources[id] && !force) {
      console.log(`    уже есть источник: ${sources[id].url} (используйте --force для замены)`);
      return true;
    }
    sources[id] = {
      url,
      kind: kindOf(url, product.brand, forceKind),
      accessedAt: ACCESSED,
      note: `ручная проверка; состав совпадает на ${Math.round(metric.containment * 100)}%`,
    };
    console.log('    ПРИНЯТ');
    return true;
  }
  if (best) {
    console.log(`  лучший кандидат ${Math.round(best.containment * 100)}% не прошёл порог`);
  }
  return false;
}

async function verifyAll(
  sources: Record<string, SourceRef>,
  prune: boolean,
): Promise<{ failed: number; blocked: number }> {
  const failed: string[] = [];
  const blocked: string[] = [];
  const orphans: string[] = [];
  for (const [id, source] of Object.entries(sources)) {
    const product = QA_MATRIX.find((item) => item.id === id);
    if (!product) {
      // Запись реестра может относиться к кандидату, который не попал в выборку
      // (квоты типов/брендов). Это не сгнивший источник: проверять нечего, но
      // и краснить CI из-за лишней строки в реестре нельзя — orphan отдельно.
      console.log(`· ${id}: нет в выборке корпуса (запись кандидата)`);
      orphans.push(id);
      continue;
    }
    const inci = await inciForUrl(source.url);
    if (!inci) {
      // «Не получилось прочитать» — это два разных диагноза. Мёртвая ссылка
      // делает утверждение «второй домен подтверждает состав» ложным, и гейт
      // обязан краснеть. Страница, закрытая от бота (WAF/челлендж), никуда не
      // делась: машинная сверка невозможна, и это отдельная, видимая строка
      // отчёта — тот же класс, что витрины из D-25 (дефект D-42).
      const page = await fetchPage(source.url);
      const reach = classifySourceReach(page.status, page.body);
      if (reach === 'blocked') {
        console.log(`⚠ ${id}: ${describeReach(reach, page.status)} (${source.url})`);
        blocked.push(id);
      } else {
        console.log(`✗ ${id}: INCI не получен — ${describeReach(reach, page.status)} (${source.url})`);
        failed.push(id);
      }
      continue;
    }
    const metric = compare(product.inci, inci);
    const ok = isAccepted(metric.containment, metric.overlap, metric.prefix);
    console.log(
      `${ok ? '✓' : '✗'} ${id}: ${Math.round(metric.containment * 100)}% / overlap ${Math.round(metric.overlap * 100)}%`,
    );
    if (!ok) failed.push(id);
  }
  if (prune) {
    // Записи, закрытые от бота, не удаляем: источник живой, а строка в реестре —
    // единственное напоминание, что сверка слепа на этом домене.
    for (const id of [...failed, ...orphans]) delete sources[id];
    console.log(`\nудалено записей: ${failed.length + orphans.length}`);
  } else if (orphans.length > 0) {
    console.log(`\nзаписей вне выборки корпуса (не ошибка): ${orphans.length}`);
  }
  if (blocked.length > 0) {
    console.log(`записей вне машинной сверки (страница закрыта от бота): ${blocked.length}`);
  }
  return { failed: failed.length, blocked: blocked.length };
}

async function main(): Promise<void> {
  const force = process.argv.includes('--force');
  const prune = process.argv.includes('--prune');
  const verify = process.argv.includes('--verify');
  const idArg = process.argv.find((arg) => arg.startsWith('--id='));
  const urlArg = process.argv.find((arg) => arg.startsWith('--url='));
  const fileArg = process.argv.find((arg) => arg.startsWith('--file='));
  // Явное подтверждение человека: «это домен бренда», даже если имя домена
  // совпадения с брендом не содержит.
  const kindArg = process.argv.find((arg) => arg.startsWith('--kind='));
  const forceKind = kindArg ? kindArg.slice('--kind='.length) : '';
  const configPath = path.resolve('qa/corpus/second-sources.json');
  const existing = JSON.parse(await readFile(configPath, 'utf8')) as {
    sources: Record<string, SourceRef>;
  };
  const sources = { ...(existing.sources ?? {}) };

  if (verify) {
    const { failed, blocked } = await verifyAll(sources, prune);
    // CI (`.github/workflows/qa-provenance.yml`) запускает проверку в режиме
    // «только прочитать»: ссылка могла устареть, но автоматом переписывать
    // реестр источников не надо — это делает человек или --prune локально.
    const dryRun = process.argv.includes('--dry-run');
    if (!dryRun) {
      await writeFile(
        configPath,
        `${JSON.stringify({ generatedAt: new Date().toISOString(), sources }, null, 2)}\n`,
        'utf8',
      );
    }
    console.log(`\nосталось подтверждённых вторых источников: ${Object.keys(sources).length}`);
    if (blocked > 0) {
      console.warn(`вне машинной сверки (страница закрыта от бота): ${blocked}`);
    }
    if (failed > 0) {
      console.error(`устаревших/неподтверждённых источников: ${failed}`);
      process.exitCode = 1;
    }
    return;
  }

  let added = 0;
  if (idArg && urlArg) {
    if (
      await addSource(
        idArg.slice('--id='.length),
        [urlArg.slice('--url='.length)],
        sources,
        force,
        forceKind,
      )
    ) {
      added += 1;
    }
  } else if (fileArg) {
    const file = JSON.parse(await readFile(path.resolve(fileArg.slice('--file='.length)), 'utf8')) as {
      candidates: Record<string, string[]>;
    };
    for (const [id, urls] of Object.entries(file.candidates)) {
      if (await addSource(id, urls, sources, force, forceKind)) added += 1;
    }
  } else {
    console.error('Укажите --id и --url либо --file');
    process.exitCode = 1;
    return;
  }

  await writeFile(
    configPath,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), sources }, null, 2)}\n`,
    'utf8',
  );
  console.log(`\nдобавлено источников: ${added}; всего: ${Object.keys(sources).length}`);
}

// Модуль импортируют тесты (kindOf) — режим добавления запускаем только прямо.
if (process.argv[1] && process.argv[1].includes('qa-add-source')) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

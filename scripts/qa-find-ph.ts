/**
 * Поиск опубликованного pH (закрывает остаток O-11 честным способом).
 *
 * Харнесс требует: число в карточке существует только если оно напечатано
 * продавцом товара и подтверждено вторым независимым доменом. `qa-harvest-doses`
 * умеет читать только те страницы, которые уже записаны у карточки в
 * `sources`. Этот инструмент делает шаг назад: находит страницу средства у
 * бренда или официального ритейлера, проверяет, что там тот же состав
 * (containment ≥0.90 и overlap ≥0.70 — тот же гейт, что у всего провенанса),
 * и только потом ищет на ней заявление о pH.
 *
 * Ничего не угадывается: без fragment-доказательства строка не пишется.
 *
 * Запуск:
 *   npx tsx scripts/qa-find-ph.ts                     # все карточки без pH
 *   npx tsx scripts/qa-find-ph.ts --only=id1,id2      # точечно
 *   npx tsx scripts/qa-find-ph.ts --limit-per-card=3  # сколько страниц читать
 * Результат: qa/corpus/ph-candidates.json — пары (карточка, страница, цитата),
 * годятся как вход для `qa-add-source.ts --id=… --url=…`.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { QA_MATRIX } from '../src/data/qaBrandMatrix';
import { compare, hostOf, inciFromSourceUrl, isAccepted, probesFromWeb } from './qa-second-source';
import { normalizeInci } from './lib/inciText';

const OUT = path.resolve('qa/corpus/ph-candidates.json');

/**
 * Слова, в соседстве с которыми pH — про формулу, а не про воду/кожу в целом.
 */
const CONTEXT_MARKERS = [
  'formula',
  'product',
  'skin',
  'slightly acidic',
  'acidic',
  'balanced',
  'physiological',
  'dermatolog',
  'solution',
  'toner',
  'cleanser',
  'состав',
  'кожи',
];

/**
 * «Чистая» ячейка спецификации: «pH: 5.5», «pH 4.0-5.0». В таблицах состава
 * контекстных слов нет вообще, и требовать их означало бы потерять настоящие
 * заявления бренда. Проза с лишними словами («pH 9.0 of the rinse water»)
 * под это правило не попадает.
 */
const BARE_PH_CELL = /^p\.?\s*h\s*(?:level|value)?\s*(?:of|:|=|≈|~)?\s*\d{1,2}(?:[.,]\d{1,2})?(?:\s*(?:[–—~至-]\s*\d{1,2}(?:[.,]\d{1,2})?))?\s*(?:units?)?\.?$/i;

/**
 * Число pH внутри сегмента. Сегмент — предложение, а не скользящее окно:
 * окно в ±90 символов переносило слово «formula» из следующего предложения и
 * принимало «pH 9.0 of the rinse water» за заявление о продукте (поймано
 * контроль-тестом).
 */
const PH_IN_SEGMENT = /p\.?\s*h\s*(?:level|value)?\s*(?:of|:|=|≈|~)?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:[–—~至-]\s*(\d{1,2}(?:[.,]\d{1,2})?))?/i;

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
}

/**
 * Ищет заявление о pH по предложениям и возвращает его с fragment-доказательством.
 * Годится только сегмент, где число pH стоит либо в явном контексте формулы,
 * либо в одиночной ячейке спецификации.
 */
export function findPhStatement(text: string): { ph: string; fragment: string } | null {
  const segments = text
    .split(/(?<=[.!?;])\s+|\s*\|\s*/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  for (const segment of segments) {
    const match = PH_IN_SEGMENT.exec(segment);
    if (!match) continue;
    const low = segment.toLowerCase();
    const hasContext = CONTEXT_MARKERS.some((marker) => low.includes(marker));
    const isBareCell = BARE_PH_CELL.test(segment);
    if (!hasContext && !isBareCell) continue;
    const second = match[2] ? `–${match[2].replace(',', '.')}` : '';
    return { ph: `${match[1].replace(',', '.')}${second}`, fragment: segment };
  }
  return null;
}

interface Candidate {
  id: string;
  brand: string;
  name: string;
  url: string;
  host: string;
  ph: string;
  fragment: string;
  containment: number;
  overlap: number;
  alreadyRecorded: boolean;
}

function argNumber(flag: string, fallback: number): number {
  const arg = process.argv.find((item) => item.startsWith(`${flag}=`));
  return arg ? Number.parseInt(arg.slice(flag.length + 1), 10) || fallback : fallback;
}

async function main(): Promise<void> {
  const onlyArg = process.argv.find((item) => item.startsWith('--only='));
  const only = onlyArg
    ? new Set(
        onlyArg
          .slice('--only='.length)
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
      )
    : null;
  const perCard = argNumber('--limit-per-card', 3);

  const targets = QA_MATRIX.filter((p) => (only ? only.has(p.id) : p.ph === null));
  console.log(`карточек к проверке: ${targets.length}`);

  const found: Candidate[] = [];
  for (const product of targets) {
    const knownHosts = product.sources.map((s) => hostOf(s.url));
    let probes: Awaited<ReturnType<typeof probesFromWeb>> = [];
    try {
      probes = await probesFromWeb(product.brand, product.name, knownHosts);
    } catch (error) {
      console.log(`· ${product.id}: поиск не удался (${String(error).slice(0, 60)})`);
      continue;
    }
    const seen = new Set<string>();
    for (const probe of probes.slice(0, perCard)) {
      if (seen.has(probe.url)) continue;
      seen.add(probe.url);
      const pageInci = await inciFromSourceUrl(probe.url);
      if (!pageInci) continue;
      const metric = compare(product.inci, normalizeInci(pageInci));
      if (!isAccepted(metric.containment, metric.overlap, metric.prefix)) continue;
      const html = await fetchText(probe.url);
      if (!html) continue;
      const statement = findPhStatement(stripTags(html));
      if (!statement) continue;
      const candidate: Candidate = {
        id: product.id,
        brand: product.brand,
        name: product.name,
        url: probe.url,
        host: hostOf(probe.url),
        ph: statement.ph,
        fragment: statement.fragment,
        containment: Math.round(metric.containment * 100) / 100,
        overlap: Math.round(metric.overlap * 100) / 100,
        alreadyRecorded: knownHosts.includes(hostOf(probe.url)),
      };
      found.push(candidate);
      console.log(`+ ${product.id}: pH ${candidate.ph} на ${candidate.host}`);
      break; // одна подтверждённая страница на карточку достаточно
    }
  }

  mkdirSync(path.dirname(OUT), { recursive: true });
  const previous: { candidates?: Candidate[] } = existsSync(OUT)
    ? (JSON.parse(readFileSync(OUT, 'utf8')) as { candidates?: Candidate[] })
    : {};
  const merged = new Map<string, Candidate>();
  for (const row of previous.candidates ?? []) merged.set(row.id, row);
  for (const row of found) merged.set(row.id, row);

  writeFileSync(
    OUT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        note: 'Страницы, где бренд или официальный ритейлер печатает pH средства. Приняты только те, где состав страницы совпадает с корпусом по гейту двух доменов (containment ≥0.90, overlap ≥0.70); fragment — цитата-доказательство. Источник числа — эта страница, поэтому перед использованием её надо записать вторым источником (qa-add-source.ts --id=… --url=…) и перечитать сборщиком (qa-harvest-doses.ts --only=…).',
        candidates: [...merged.values()].sort((a, b) => a.id.localeCompare(b.id)),
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  console.log(`\nнайдено заявлений о pH: ${found.length}; реестр: ${OUT}`);
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        'accept-language': 'en-US,en;q=0.9',
      },
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

// Модуль импортирует тест парсера — сетевой обход делаем только при прямом запуске.
if (process.argv[1] && process.argv[1].includes('qa-find-ph')) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

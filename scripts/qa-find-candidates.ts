/**
 * Поиск кандидатов для тонких классов формул (этап P2 кампании аудита).
 *
 * Карточка попадает в подборку только если тот же состав найден на двух
 * независимых доменах и проходит тот же гейт, что и весь корпус: containment
 * ≥0.90 и overlap ≥0.70 (`isAccepted` из qa-second-source.ts). Никаких «нашёл
 * название, INCI допишем потом»: без второго домена кандидат не печатается.
 *
 * Запуск:
 *   npx tsx scripts/qa-find-candidates.ts --query="La Roche-Posay retinal serum" [--limit=6]
 */

import { writeFile } from 'fs/promises';
import {
  compare,
  collectProbes,
  hostOf,
  isAccepted,
  tokens,
  type Probe,
} from './qa-second-source';
import { isPlausibleInci, normalizeInci } from './lib/inciText';

const MIN_TOKENS = 8;

function argValue(flag: string): string {
  const arg = process.argv.find((item) => item.startsWith(`${flag}=`));
  // Пробел в параметре дохнет в половине шеллов, поэтому запрос можно писать
  // через «+»: --query=Some+By+Mi+Retinol+Serum.
  return arg ? arg.slice(flag.length + 1).replace(/\+/g, ' ') : '';
}

/**
 * Насколько название находки похоже на запрос: пересечение значимых слов.
 * Знаменатель — БОЛЬШЕЕ из двух имён: иначе «The Ordinary Glycolic Acid»
 * проходило на запрос про «Hyaluronic Acid 2% + B5» (совпали бренд и слово
 * «acid»), и в пару становилось совершенно другое средство.
 */
function nameOverlap(query: string, candidate: string): number {
  const stop = new Set([
    'the', 'a', 'and', 'de', 'la', 'le', 'for', 'with', 'ml', 'oz', 'spf', 'pa',
  ]);
  const words = (value: string): Set<string> =>
    new Set(
      value
        .toLowerCase()
        .replace(/[^a-zа-я0-9]+/gi, ' ')
        .split(' ')
        .filter((word) => word.length > 2 && !stop.has(word)),
    );
  const left = words(query);
  const right = words(candidate);
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  for (const word of left) if (right.has(word)) shared += 1;
  return shared / Math.max(left.size, right.size);
}

function brandOf(probe: Probe): string {
  return probe.name.split('—')[0]?.trim() ?? '';
}

/** Группирует находки по совпадению состава, а не по совпадению названия. */
function pairByComposition(
  probes: Probe[],
  minNameOverlap = 0.4,
): Array<{ base: Probe; twin: Probe }> {
  const out: Array<{ base: Probe; twin: Probe }> = [];
  for (let i = 0; i < probes.length; i += 1) {
    for (let j = i + 1; j < probes.length; j += 1) {
      const a = probes[i]!;
      const b = probes[j]!;
      if (hostOf(a.url) === hostOf(b.url)) continue;
      // Обе находки должны называться этим средством: две соседние редакции
      // (SPF30 и SPF50+) имеют почти одинаковый INCI, и без этой проверки
      // состав одного продукта подтверждается страницей другого.
      if (nameOverlap(a.name, b.name) < minNameOverlap) continue;
      const { containment, overlap, prefix } = compare(a.inci, b.inci);
      if (!isAccepted(containment, overlap, prefix)) continue;
      out.push({ base: a, twin: b });
    }
  }
  return out;
}

/**
 * Фильтр класса формул. `--require` требует, чтобы в составе была нужная строка
 * («(nano)», «bakuchiol»), `--forbid` — чтобы не было («uv filter» для класса
 * «заящено, но фильтра нет»). Класс задается содержанием состава, а не
 * предположением о том, что у такого продукта бывает.
 */
function argRegex(flag: string): RegExp | undefined {
  const raw = argValue(flag);
  if (!raw) return undefined;
  try {
    return new RegExp(raw.replace(/\+/g, ' '), 'i');
  } catch {
    console.error(`${flag} — непригодный регэксп: ${raw}`);
    return undefined;
  }
}

interface AcceptedPair {
  query: string;
  name: string;
  inci: string;
  urls: Array<{ url: string; host: string; kind: string }>;
  containment: number;
  overlap: number;
  tokens: number;
  ean: string | null;
}

async function main(): Promise<void> {
  const query = argValue('--query');
  const many = argValue('--queries');
  const limit = Number.parseInt(argValue('--limit'), 10) || 6;
  const requireRe = argRegex('--require');
  const forbidRe = argRegex('--forbid');
  const outFile = argValue('--json');
  const list = (many || query).split(';').map((item) => item.trim()).filter(Boolean);
  if (list.length === 0) {
    console.error('нужен --query="Бренд Название" (или --queries="a;b;c")');
    process.exitCode = 1;
    return;
  }
  const accepted: AcceptedPair[] = [];
  for (const item of list) {
    accepted.push(...(await search(item, limit, requireRe, forbidRe)));
  }
  if (outFile) {
    await writeFile(outFile, `${JSON.stringify({ accepted }, null, 2)}\n`, 'utf8');
    console.log(`\nпринятых пар: ${accepted.length}, записано в ${outFile}`);
  } else {
    console.log(`\nпринятых пар: ${accepted.length} (без --json файл не пишется)`);
  }
}

async function search(
  query: string,
  limit: number,
  requireRe?: RegExp,
  forbidRe?: RegExp,
): Promise<AcceptedPair[]> {
  console.log(`\n=== ${query} ===`);
  // Бренд — первые два слова запроса: у каталога бренда поиск именно по нему,
  // а название ищется полностью.
  const brandGuess = query.split(/\s+/).slice(0, 2).join(' ');
  let probes: Probe[] = [];
  try {
    probes = await collectProbes({ brand: brandGuess, searchName: query });
  } catch (error) {
    console.log(`сбор проб не удался: ${error instanceof Error ? error.message : String(error)}`);
  }

  const usable = probes.filter((probe) => {
    const inci = normalizeInci(probe.inci);
    // Имя должно совпадать с запросом: без этого «два домена» означали бы
    // согласие двух РАЗНЫХ продуктов, найденных одним поиском.
    if (probe.score < 0.5) return false;
    // --require=regex: класс формул задаётся содержанием состава («(nano)»,
    // «bakuchiol»), а не фантазией о том, что бывает у такого продукта.
    if (requireRe && !requireRe.test(inci)) return false;
    if (forbidRe && forbidRe.test(inci)) return false;
    return (
      inci.length > 20 &&
      tokens(inci).length >= MIN_TOKENS &&
      isPlausibleInci(inci) &&
      nameOverlap(query, probe.name) >= 0.4
    );
  });
  console.log(
    `проб: ${probes.length}, годных по INCI: ${usable.length} (${[...new Set(usable.map((p) => hostOf(p.url)))].join(', ')})`,
  );

  const pairs = pairByComposition(usable).slice(0, limit);
  const accepted: AcceptedPair[] = [];
  if (pairs.length === 0) {
    console.log('двухдоменных совпадений нет — кандидата отбрасываем');
    for (const probe of usable.slice(0, 4)) {
      console.log(`  · одиночный: ${probe.name} [${hostOf(probe.url)}] ${tokens(probe.inci)} токенов`);
    }
    return accepted;
  }

  for (const { base, twin } of pairs) {
    const { containment, overlap } = compare(base.inci, twin.inci);
    accepted.push({
      query,
      name: base.name,
      inci: normalizeInci(base.inci),
      urls: [
        { url: base.url, host: hostOf(base.url), kind: base.kind },
        { url: twin.url, host: hostOf(twin.url), kind: twin.kind },
      ],
      containment: Math.round(containment * 1000) / 10,
      overlap: Math.round(overlap * 1000) / 10,
      tokens: tokens(base.inci).length,
      ean: /product\/(\d+)/.exec(base.url)?.[1] ?? /product\/(\d+)/.exec(twin.url)?.[1] ?? null,
    });
    console.log(
      `\n✓ ${base.name}\n` +
        `  бренд: ${brandOf(base)}\n` +
        `  домены: ${hostOf(base.url)} + ${hostOf(twin.url)}\n` +
        `  urls: ${base.url}\n        ${twin.url}\n` +
        `  containment=${(containment * 100).toFixed(1)}% overlap=${(overlap * 100).toFixed(1)}% токенов=${tokens(base.inci).length}\n` +
        `  ean: ${/product\/(\d+)/.exec(base.url)?.[1] ?? /product\/(\d+)/.exec(twin.url)?.[1] ?? '—'}\n` +
        `  inci: ${normalizeInci(base.inci).slice(0, 300)}`,
    );
  }
  return accepted;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

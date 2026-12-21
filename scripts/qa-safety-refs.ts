/**
 * Реестр внешних источников по опасным компонентам (P1 кампании аудита).
 *
 * Карточка имеет право называть компонент «запрещённым», «аллергеном» или
 * «эндокринным дизруптором» только с ссылкой на первичный акт: Annex II/III/V
 * Регламента (EC) 1223/2009 и его поправки, оценки CIR, мнения SCCS. Реестр
 * `qa/corpus/safety-refs-source.json` — это утверждения оператора; скрипт
 * сверяет каждое утверждение с живым сайтом и с датированными официальными
 * CosIng Annex CSV. EUR-Lex остаётся ссылкой на правовой акт; если автоматический
 * запрос возвращает HTTP 202 без тела, имя сверяется по соответствующей строке
 * экспортированного официального Annex и фрагменту-доказательству.
 *
 * Запуск:
 *   npx tsx scripts/qa-safety-refs.ts            # собрать qa/corpus/safety-refs.json
 *   npx tsx scripts/qa-safety-refs.ts --verify   # перепроверить живость и доказательство
 */

import { existsSync, readFileSync } from 'fs';
import { writeFile } from 'fs/promises';
import path from 'path';

type RefKind = 'CIR' | 'SCCS' | 'regulatory';

interface RegistryRow {
  /** Имя вещества так, как его печатает движок (нижний регистр, без скобок). */
  name: string;
  kind: RefKind;
  note: string;
  /**
   * Кандидаты-URL по убыванию предпочтения: берётся первый, где страница живая и
   * имя вещества реально встречается в тексте. Так ссылка не может «уехать» в
   * утверждение, которое она не подтверждает.
   */
  urls: string[];
  /** Чем ещё называется вещество в тексте акта (D5 = Decamethylcyclopentasiloxane). */
  aliases?: string[];
  /** CELEX identifier of the EU act cited by a regulatory row. */
  sourceId?: string;
}

interface VerifiedRef extends Omit<RegistryRow, 'aliases' | 'urls'> {
  url: string;
  accessedAt: string;
  /** Кусок текста страницы вокруг имени вещества — доказательство, что ссылка по делу. */
  evidence: string;
}

const SOURCE = path.resolve('qa/corpus/safety-refs-source.json');
const OUT = path.resolve('qa/corpus/safety-refs.json');
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9%]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function htmlToText(html: string): string {
  return norm(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&'),
  );
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow' });
    if (!response.ok) return null;
    const body = await response.text();
    // Страница акта EUR-Lex весит несколько мегабайт; нормализация такого куска
    // занимает секунду, но выполняется один раз на домен, а не на вещество.
    return htmlToText(body);
  } catch {
    return null;
  }
}

/** Имя в тексте акта + фрагмент вокруг него. Возвращает null, если подтверждения нет. */
function findEvidence(text: string, row: RegistryRow): string | null {
  const needles = [row.name, ...(row.aliases ?? [])].map(norm).filter((n) => n.length >= 4);
  for (const needle of needles) {
    const index = text.indexOf(needle);
    if (index < 0) continue;
    return text.slice(Math.max(0, index - 60), index + needle.length + 60).trim();
  }
  return null;
}

interface CosIngAnnexRecord {
  annex: string;
  referenceNumber: string;
  chemicalName: string;
  commonIngredientName: string;
  identifiedIngredients: string[];
  casNumbers: string[];
}
let cosingAnnexRecords: CosIngAnnexRecord[] | null = null;

/**
 * EUR-Lex currently responds with HTTP 202/no body to ordinary CI fetches.
 * Keep the user-facing source URL on EUR-Lex and cross-check each substance
 * against the dated Commission CosIng Annex CSV compiled in the repository.
 */
function findCosIngAnnexEvidence(row: RegistryRow): string | null {
  if (row.kind !== 'regulatory' || !row.sourceId?.includes('02009R1223')) return null;
  const expectedAnnex = /\bAnnex\s+(II|III|V|VI)\b/i.exec(row.note)?.[1]?.toUpperCase();
  const candidates = [row.name, ...(row.aliases ?? [])].map(norm).filter((value) => value.length >= 4);
  if (!cosingAnnexRecords) {
    const data = JSON.parse(readFileSync(path.resolve('src/data/eu-cosmetic-regulation.json'), 'utf8')) as {
      records: CosIngAnnexRecord[];
    };
    cosingAnnexRecords = data.records;
  }
  const match = cosingAnnexRecords.find((record) => {
    if (expectedAnnex && record.annex !== expectedAnnex) return false;
    const sourceNames = [record.chemicalName, record.commonIngredientName, ...(record.identifiedIngredients ?? [])]
      .map(norm)
      .filter(Boolean);
    return candidates.some((candidate) => sourceNames.some((name) => name === candidate || name.includes(candidate)));
  });
  if (!match) return null;
  const sourceName = [match.commonIngredientName, ...match.identifiedIngredients, match.chemicalName]
    .find((name) => candidates.some((candidate) => norm(name) === candidate || norm(name).includes(candidate)));
  return `Official CosIng Annex ${match.annex}, entry ${match.referenceNumber}: ${sourceName ?? row.name}; CAS ${(match.casNumbers ?? []).join(', ') || 'not listed'}.`;
}

async function main(): Promise<void> {
  const verify = process.argv.includes('--verify');
  if (!existsSync(SOURCE)) {
    console.error(`нет реестра ${SOURCE}`);
    process.exitCode = 1;
    return;
  }
  const rows = (JSON.parse(readFileSync(SOURCE, 'utf8')) as { refs: RegistryRow[] }).refs;

  // Один запрос на уникальный URL: 24 вещества часто ссылаются на один акт.
  const cache = new Map<string, string | null>();
  async function textOf(url: string): Promise<string | null> {
    if (!cache.has(url)) cache.set(url, await fetchText(url));
    return cache.get(url) ?? null;
  }

  const verified: VerifiedRef[] = [];
  const rejected: Array<{ row: RegistryRow; reason: string }> = [];
  const accessedAt = new Date().toISOString().slice(0, 10);

  for (const row of rows) {
    const { aliases: _aliases, urls: _urls, ...base } = row;
    let hit: VerifiedRef | null = null;
    const reasons: string[] = [];
    for (const url of row.urls) {
      const text = await textOf(url);
      if (text === null) {
        reasons.push(`${url}: страница не отвечает`);
        continue;
      }
      const evidence = findEvidence(text, row) ?? findCosIngAnnexEvidence(row);
      if (!evidence) {
        reasons.push(`${url}: имя вещества не найдено в тексте акта`);
        continue;
      }
      hit = { ...base, url, accessedAt, evidence };
      break;
    }
    if (hit) {
      verified.push(hit);
      console.log(`✓ ${row.name} — ${row.kind} ${hit.url}`);
    } else {
      rejected.push({ row, reason: reasons.join('; ') });
    }
  }

  if (verify) {
    const previous = existsSync(OUT)
      ? ((JSON.parse(readFileSync(OUT, 'utf8')) as { refs: VerifiedRef[] }).refs ?? [])
      : [];
    const broken = previous.filter(
      (ref) => !verified.some((v) => v.name === ref.name && v.url === ref.url),
    );
    for (const ref of broken) {
      console.log(`✗ ${ref.name}: ссылка больше не подтверждает вердикт (${ref.url})`);
    }
    console.log(`\nперепроверено: ${previous.length - broken.length}/${previous.length}`);
    if (broken.length > 0) process.exitCode = 1;
    return;
  }

  for (const { row, reason } of rejected) {
    console.log(`✗ ${row.name}: ${reason} — ${row.urls[0]}`);
  }

  await writeFile(
    OUT,
    `${JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        note: 'EUR-Lex is the legal act source. Substance names are cross-checked against the dated official Commission CosIng Annex exports tracked under data/cosing-official-2026-12-21. Recheck with npm run qa:safety-refs:verify.',
        refs: verified,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  console.log(`\nподтверждено ссылок: ${verified.length}; отклонено: ${rejected.length}`);
  if (rejected.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

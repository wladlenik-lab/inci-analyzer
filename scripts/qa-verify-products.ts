/**
 * Верификация кандидатов корпуса по двум независимым источникам.
 *
 * 1) Open Beauty Facts (штрихкод из каталога) — ingredients_text.
 * 2) INCIDecoder (поиск по названию → страница → блок Ingredients overview).
 *
 * Скрипт не «доверяет» ни одному из них: он нормализует составы и считает
 * пересечение. Совпадение фиксируется как verified с двумя URL; расхождение —
 * как mismatch и уходит в ручной разбор, а не в корпус.
 *
 * Запуск: npx tsx scripts/qa-verify-products.ts
 */

import { readFile, writeFile } from 'fs/promises';
import path from 'path';

interface Candidate {
  id: string;
  brand: string;
  brandGroup: string;
  name: string;
  categoryId: string;
  barcode?: string;
  inci: string;
}

interface VerifiedEntry extends Candidate {
  inci: string;
  sources: Array<{ url: string; kind: string; accessedAt: string; note?: string }>;
  status: 'verified' | 'mismatch' | 'one-source' | 'not-found';
  comparison?: { obfCount: number; idCount: number; overlap: number; containment: number };
  obfInci?: string;
  idInci?: string;
  idUrl?: string;
}

const ACCESSED = '2026-10-24';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const deaccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function normalizeToken(raw: string): string {
  return deaccent(raw)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9%]+/g, ' ')
    .replace(/\b(aqua|water)\b/g, 'water')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokens(inci: string): string[] {
  return inci
    .split(/[,;•·]/)
    .map(normalizeToken)
    .filter((t) => t.length > 1 && !/^(and|plus|may contain)$/.test(t));
}

function compare(a: string, b: string) {
  const A = new Set(tokens(a));
  const B = new Set(tokens(b));
  const inter = [...A].filter((x) => B.has(x)).length;
  const union = new Set([...A, ...B]).size;
  const min = Math.min(A.size, B.size);
  return {
    obfCount: A.size,
    idCount: B.size,
    overlap: union === 0 ? 0 : inter / union,
    containment: min === 0 ? 0 : inter / min,
  };
}

async function fetchObf(barcode: string): Promise<string | null> {
  const url = `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json`;
  const r = await fetch(url, { headers: { 'user-agent': 'inci-analyzer-qa/1.0' } });
  if (!r.ok) return null;
  const j = (await r.json()) as { product?: { ingredients_text?: string } };
  const raw = j.product?.ingredients_text?.trim();
  if (!raw || raw.length < 20) return null;
  return cleanObfText(raw);
}

/**
 * OBF часто кладёт в ingredients_text маркетинговый текст и коды до состава.
 * Берём хвост после явного ярлыка, а если его нет — с первого «aqua/water».
 */
function cleanObfText(raw: string): string {
  let text = raw.replace(/\r/g, ' ').replace(/\s+/g, ' ').trim();
  const labelled = text.match(/(?:ingredients?|hgredients|ingrеdients)\s*[:\-]\s*([\s\S]+)/i);
  if (labelled) text = labelled[1];
  else {
    const start = text.search(/(?:^|[\s,;])(?:aqua|water)(?:\s*[/,]|\b)/i);
    if (start > 0) text = text.slice(start).replace(/^[\s,;]+/, '');
  }
  return text.replace(/^(?:\d{6,}\s*)/, '').trim();
}

/** Первые значимые токены совпадают — это тот же продукт, даже если хвост другой. */
function prefixAgrees(a: string, b: string, n = 6): boolean {
  const A = tokens(a).slice(0, n);
  const B = tokens(b).slice(0, n);
  if (A.length < n || B.length < n) return false;
  return A.every((t, i) => t === B[i]);
}

function extractInci(html: string): string[] | null {
  const start = html.indexOf('Ingredients overview');
  if (start < 0) return null;
  const end = html.indexOf('Highlights', start);
  const chunk = html.slice(start, end > start ? end : start + 15000);
  const names = [...chunk.matchAll(/href="\/ingredients\/[^"]+"[^>]*>([^<]+)<\/a>/g)].map((m) =>
    decode(m[1]),
  );
  const out: string[] = [];
  for (const name of names) {
    if (/^(more|less)$/i.test(name)) continue;
    const key = normalizeToken(name);
    if (!key || out.some((x) => normalizeToken(x) === key)) continue;
    out.push(name);
  }
  return out.length >= 3 ? out : null;
}

function scoreName(query: string, link: string): number {
  const q = new Set(tokens(query).flatMap((t) => t.split(' ')).filter((w) => w.length > 2));
  const l = new Set(tokens(link.replace(/-/g, ' ')).flatMap((t) => t.split(' ')));
  let hit = 0;
  for (const w of q) if (l.has(w)) hit += 1;
  return hit;
}

async function findIncidecoder(candidate: Candidate): Promise<{ url: string; inci: string } | null> {
  const query = `${candidate.brand} ${candidate.name}`;
  const r = await fetch(`https://incidecoder.com/search?query=${encodeURIComponent(query)}`, {
    headers: { 'user-agent': 'Mozilla/5.0' },
  });
  if (!r.ok) return null;
  const html = await r.text();
  const links = [...new Set([...html.matchAll(/href="(\/products\/[^"]+)"/g)].map((m) => m[1]))]
    .filter((l) => l !== '/products/create')
    .map((l) => ({ l, score: scoreName(query, l) }))
    .sort((a, b) => b.score - a.score);
  for (const { l, score } of links.slice(0, 3)) {
    if (score < 2) continue;
    const page = await fetch(`https://incidecoder.com${l}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
    if (!page.ok) continue;
    const inci = extractInci(await page.text());
    if (inci) return { url: `https://incidecoder.com${l}`, inci: inci.join(', ') };
  }
  return null;
}

async function main(): Promise<void> {
  const fileArg = process.argv.find((a) => a.startsWith('--file='));
  const inputFile = fileArg ? fileArg.slice('--file='.length) : 'qa/corpus/candidates.json';
  const file = path.resolve(inputFile);
  const data = JSON.parse(await readFile(file, 'utf8')) as { candidates: Candidate[] };
  const out: VerifiedEntry[] = [];

  for (const candidate of data.candidates) {
    process.stdout.write(`\n▸ ${candidate.brand} — ${candidate.name} … `);
    const sources: VerifiedEntry['sources'] = [];
    let obfInci: string | null = null;
    if (candidate.barcode && /^\d+$/.test(candidate.barcode)) {
      obfInci = await fetchObf(candidate.barcode);
      if (obfInci) {
        sources.push({
          url: `https://world.openbeautyfacts.org/product/${candidate.barcode}`,
          kind: 'database',
          accessedAt: ACCESSED,
          note: 'Open Beauty Facts, карточка по штрихкоду',
        });
      }
    }
    await sleep(400);

    const id = await findIncidecoder(candidate);
    if (id) {
      sources.push({
        url: id.url,
        kind: 'database',
        accessedAt: ACCESSED,
        note: 'INCIDecoder, блок Ingredients overview',
      });
    }
    await sleep(400);

    const obfText = obfInci ?? '';
    const idText = id?.inci ?? '';
    const metric = obfText && idText ? compare(obfText, idText) : undefined;
    let status: VerifiedEntry['status'] = 'not-found';
    let inci = candidate.inci;

    if (obfText && idText && metric) {
      const exact =
        metric.containment >= 0.85 && metric.overlap >= 0.65; /* тот же состав */
      const sameProduct = prefixAgrees(obfText, idText) && metric.containment >= 0.75;
      if (exact || sameProduct) {
        status = 'verified';
        // INCIDecoder чище; OBF берём только если он заметно полнее.
        inci = idText.length >= obfText.length * 0.8 ? idText : obfText;
      } else {
        status = 'mismatch';
      }
    } else if (obfText || idText) {
      status = 'one-source';
      inci = obfText || idText;
    }

    const entry: VerifiedEntry = {
      ...candidate,
      inci,
      sources,
      status,
      comparison: metric,
      obfInci: obfText || undefined,
      idInci: idText || undefined,
      idUrl: id?.url,
    };
    out.push(entry);
    console.log(status, metric ? `overlap=${metric.overlap.toFixed(2)} containment=${metric.containment.toFixed(2)}` : '');
  }

  await writeFile(
    path.resolve(inputFile.replace('candidates', 'verified')),
    JSON.stringify({ generatedAt: new Date().toISOString(), entries: out }, null, 2),
    'utf8',
  );
  const counts = out.reduce<Record<string, number>>((acc, e) => {
    acc[e.status] = (acc[e.status] ?? 0) + 1;
    return acc;
  }, {});
  console.log('\nИТОГ:', counts);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

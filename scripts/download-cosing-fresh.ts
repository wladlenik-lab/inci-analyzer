/**
 * download-cosing-fresh.ts — COSING 2026 full downloader
 * Uses EU Search API with correct field names.
 * Adaptive prefix splitting to bypass 10k result limit.
 */
import https from 'https';
import fs from 'fs';
import path from 'path';

const API_KEY = '285a77fd-1257-4271-8507-f0c6b2961203';
const OUTPUT = path.resolve('data/cosing-raw-2026.json');
const PAGE_SIZE = 100;
const MAX_RESULTS = 10000;

interface Entry {
  inciName: string;
  casNo: string;
  ecNo: string;
  itemType: string;
  functions: string;
  annexNo: string;
  restriction: string;
  maxConcentration: string;
  sccsOpinion: string;
  chemicalDescription: string;
  [k: string]: any;
}

function apiCall(text: string, page: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const url = `https://api.tech.ec.europa.eu/search-api/prod/rest/search?apiKey=${API_KEY}&text=${encodeURIComponent(text)}&pageSize=${PAGE_SIZE}&pageNumber=${page}`;
    const body = 'lang=en&siteName=cosing';
    const req = https.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body) },
      timeout: 30000,
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        if (res.statusCode !== 200) return reject(new Error(`HTTP ${res.statusCode}`));
        try { resolve(JSON.parse(d)); } catch (e) { reject(e); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function getStr(meta: any, ...keys: string[]): string {
  for (const k of keys) {
    const v = meta[k];
    if (Array.isArray(v) && v.length) return v[0];
    if (typeof v === 'string' && v) return v;
  }
  return '';
}

function getJoined(meta: any, ...keys: string[]): string {
  for (const k of keys) {
    const v = meta[k];
    if (Array.isArray(v) && v.length) return v.join('; ');
    if (typeof v === 'string' && v) return v;
  }
  return '';
}

function extract(item: any): Entry | null {
  const m = item.metadata || {};
  const name = getStr(m, 'nameOfCommonIngredientsGlossary', 'inciName');
  if (!name) return null;
  return {
    inciName: name,
    casNo: getStr(m, 'casNo', 'casNumber'),
    ecNo: getStr(m, 'ecNo', 'ecNumber'),
    itemType: getStr(m, 'itemType'),
    functions: getJoined(m, 'functionName', 'function'),
    annexNo: getStr(m, 'annexNo'),
    restriction: getStr(m, 'cosmeticRestriction', 'otherRestrictions'),
    maxConcentration: getStr(m, 'maximumConcentration'),
    sccsOpinion: getStr(m, 'sccsOpinion'),
    chemicalDescription: getStr(m, 'chemicalDescription'),
  };
}

async function fetchQuery(query: string): Promise<{ items: Entry[]; total: number }> {
  const p1 = await apiCall(query, 1);
  const total = p1.totalResults || 0;
  const items: Entry[] = [];
  for (const it of (p1.results || [])) { const e = extract(it); if (e) items.push(e); }

  const totalPages = Math.min(Math.ceil(total / PAGE_SIZE), Math.ceil(MAX_RESULTS / PAGE_SIZE));
  for (let b = 2; b <= totalPages; b += 8) {
    const batchSize = Math.min(8, totalPages - b + 1);
    const batch = await Promise.all(
      Array.from({ length: batchSize }, (_, i) => apiCall(query, b + i).catch(() => null))
    );
    for (const p of batch) {
      if (!p) continue;
      for (const it of (p.results || [])) { const e = extract(it); if (e) items.push(e); }
    }
    await new Promise(r => setTimeout(r, 80));
  }
  return { items, total };
}

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const allEntries: Entry[] = [];
let apiCalls = 0;

async function fetchRecursive(prefix: string, depth: number): Promise<void> {
  const query = prefix + '*';
  const { items, total } = await fetchQuery(query);
  apiCalls++;

  if (total === 0) return;

  if (total <= MAX_RESULTS || depth >= 4) {
    allEntries.push(...items);
    if (total > MAX_RESULTS) {
      console.log(`  ⚠ ${query}: ${total} total, depth=${depth}, kept ${items.length}`);
    }
    return;
  }

  // Split deeper
  for (const c of CHARS) {
    await fetchRecursive(prefix + c, depth + 1);
    await new Promise(r => setTimeout(r, 15));
  }
}

async function main() {
  console.log('📡 COSING 2026 download (fixed)...\n');

  for (const c of CHARS) {
    const before = allEntries.length;
    await fetchRecursive(c, 1);
    const added = allEntries.length - before;
    console.log(`  ${c}: +${added} (total: ${allEntries.length}, calls: ${apiCalls})`);
    await new Promise(r => setTimeout(r, 20));
  }

  console.log(`\n📊 Raw: ${allEntries.length}, API calls: ${apiCalls}`);

  // Dedup
  const seen = new Set<string>();
  const deduped: Entry[] = [];
  for (const e of allEntries) {
    const k = e.inciName.toUpperCase().trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    deduped.push(e);
  }

  console.log(`   Unique: ${deduped.length}`);
  fs.writeFileSync(OUTPUT, JSON.stringify(deduped, null, 2));
  console.log(`\n💾 ${OUTPUT} (${(fs.statSync(OUTPUT).size / 1048576).toFixed(1)} MB)`);
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });

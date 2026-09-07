/**
 * qa-products-db.ts — QA report for the compiled «Мэтч» product DB.
 *
 * Checks (plan Step 0 acceptance):
 *   - total >= 1000 products
 *   - per-category counts; a category is launchable only at >= 80 products
 *   - INCI canonicalization coverage
 *   - sample image URL liveness (HEAD requests, 15 random products)
 *   - budget-tier coverage
 *
 * Run: npx tsx scripts/qa-products-db.ts
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CompactProduct } from '../src/services/match/productsCompile';

export {};

const TOTAL_GATE = 1000;
const CATEGORY_GATE = 80;
const IMAGE_SAMPLE = 15;
const UA = { 'User-Agent': 'INCIAnalyzer-MatchQA/1.0 (image liveness check)' };

interface CosingCompact {
  n: string;
  a?: string[];
}

async function main() {
  const products = JSON.parse(
    readFileSync(join('src', 'data', 'products-compiled.json'), 'utf-8'),
  ) as CompactProduct[];
  const cosing = JSON.parse(
    readFileSync(join('src', 'data', 'cosing-compiled.json'), 'utf-8'),
  ) as CosingCompact[];

  const cosingNames = new Set<string>();
  for (const e of cosing) {
    cosingNames.add(e.n.toLowerCase());
    for (const a of e.a ?? []) cosingNames.add(a.toLowerCase());
  }

  console.log('=== «Мэтч» products DB — QA report ===\n');
  console.log(`Total products: ${products.length}  (gate: >= ${TOTAL_GATE})`);

  // Categories
  const cats = ['serum', 'cream', 'spf', 'mask', 'toner', 'cleanser'] as const;
  const perCat: Record<string, number> = {};
  for (const p of products) for (const c of p.c) perCat[c] = (perCat[c] ?? 0) + 1;
  console.log('\nPer category (launch gate >= ' + CATEGORY_GATE + '):');
  for (const c of cats) {
    const n = perCat[c] ?? 0;
    console.log(`  ${c.padEnd(9)} ${String(n).padStart(4)}  ${n >= CATEGORY_GATE ? '✅ launch' : '⛔ below gate'}`);
  }

  // Tiers
  const tierNames = ['budget', 'mid', 'premium', 'luxury'];
  const perTier = [0, 0, 0, 0];
  for (const p of products) perTier[p.t]++;
  console.log('\nBudget tiers:');
  perTier.forEach((n, i) => console.log(`  ${tierNames[i].padEnd(8)} ${n}`));

  // Sources & images
  const seeds = products.filter((p) => p.src === 'seed');
  const withImage = products.filter((p) => p.img).length;
  console.log(`\nSources: obf=${products.length - seeds.length}  seed=${seeds.length}`);
  console.log(`Images: ${withImage}/${products.length} (${Math.round((100 * withImage) / products.length)}%)`);

  // Knowledge-derived fields (Step 1 filters consume these)
  const pregFlagged = products.filter((p) => p.p === 1).length;
  const withConcernFit = products.filter((p) => (p.cf ?? []).length > 0).length;
  console.log(
    `Pregnancy-flagged: ${pregFlagged}  (engine excludes them for pregnant users)\n` +
      `Concern-fit tags: ${withConcernFit}/${products.length} (${Math.round((100 * withConcernFit) / products.length)}%)`,
  );

  // INCI coverage
  let inciTotal = 0;
  let inciKnown = 0;
  const unknownFreq = new Map<string, number>();
  for (const p of products) {
    for (const ci of p.ci) {
      inciTotal++;
      if (cosingNames.has(ci)) inciKnown++;
      else unknownFreq.set(ci, (unknownFreq.get(ci) ?? 0) + 1);
    }
  }
  console.log(
    `\nINCI: ${inciKnown}/${inciTotal} canonical names in COSING (${Math.round((100 * inciKnown) / Math.max(inciTotal, 1))}%)`,
  );
  const topUnknown = [...unknownFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (topUnknown.length) {
    console.log('Top non-COSING names (knowledge-overlay or seed-curated):');
    for (const [name, n] of topUnknown) console.log(`  ${n}× ${name}`);
  }

  // Traits sanity
  const traitFreq = new Map<string, number>();
  for (const p of products) for (const t of p.tr) traitFreq.set(t, (traitFreq.get(t) ?? 0) + 1);
  console.log('\nTrait distribution:');
  for (const [t, n] of [...traitFreq.entries()].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${t.padEnd(20)} ${n}`);
  }

  // SPF parse
  const spfProducts = products.filter((p) => p.c.includes('spf'));
  const withSpfValue = spfProducts.filter((p) => p.spf != null).length;
  console.log(`\nSPF: ${spfProducts.length} products, ${withSpfValue} with parsed SPF value`);

  // Image liveness sample (HEAD)
  console.log(`\nImage liveness sample (${IMAGE_SAMPLE} random):`);
  const sample = products
    .filter((p) => p.img)
    .sort(() => Math.random() - 0.5)
    .slice(0, IMAGE_SAMPLE);
  let alive = 0;
  for (const p of sample) {
    try {
      const res = await fetch(p.img, { method: 'HEAD', headers: UA });
      if (res.ok) alive++;
      else console.log(`  ✗ HTTP ${res.status} ${p.n.slice(0, 40)}`);
    } catch {
      console.log(`  ✗ fetch error ${p.n.slice(0, 40)}`);
    }
  }
  console.log(`  alive: ${alive}/${sample.length}`);

  // Top brands
  const brandFreq = new Map<string, number>();
  for (const p of products) brandFreq.set(p.b, (brandFreq.get(p.b) ?? 0) + 1);
  console.log('\nTop 15 brands:');
  for (const [b, n] of [...brandFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) {
    console.log(`  ${String(n).padStart(3)}  ${b}`);
  }

  // Verdict
  const launchable = cats.filter((c) => (perCat[c] ?? 0) >= CATEGORY_GATE);
  console.log('\n=== VERDICT ===');
  console.log(
    `total gate: ${products.length >= TOTAL_GATE ? '✅ PASS' : '⛔ FAIL'} (${products.length}/${TOTAL_GATE})`,
  );
  console.log(`launchable categories: ${launchable.join(', ') || 'none'}`);
}

main().catch((e) => {
  console.error('❌ QA failed:', e);
  process.exit(1);
});

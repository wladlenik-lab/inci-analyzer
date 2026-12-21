/**
 * check-i18n-parity.ts — verifies the RU and EN translation trees in
 * src/i18n.ts have identical key sets (plan «Мэтч» Step 5).
 *
 * Run: npx tsx scripts/check-i18n-parity.ts
 * Exit code 1 when keys are missing in either locale.
 */
import { ensureLocaleLoaded, translations } from '../src/i18n';

export {};

await ensureLocaleLoaded('en');

type Tree = Record<string, unknown>;

function collectKeys(node: Tree, prefix: string, out: Set<string>): void {
  for (const [k, v] of Object.entries(node)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') collectKeys(v as Tree, path, out);
    else out.add(path);
  }
}

const ru = new Set<string>();
const en = new Set<string>();
collectKeys(translations.ru as Tree, '', ru);
collectKeys(translations.en as Tree, '', en);

const missingInEn = [...ru].filter((k) => !en.has(k)).sort();
const missingInRu = [...en].filter((k) => !ru.has(k)).sort();

if (missingInEn.length === 0 && missingInRu.length === 0) {
  console.log(`✅ i18n parity OK: ${ru.size} keys in RU, ${en.size} keys in EN`);
  process.exit(0);
}

console.error('❌ i18n parity broken');
for (const k of missingInEn) console.error(`  missing in EN: ${k}`);
for (const k of missingInRu) console.error(`  missing in RU: ${k}`);
process.exit(1);

/**
 * audit-accuracy.ts — аудит ДОСТОВЕРНОСТИ (не заполненности) журнала знаний.
 *
 * validate-knowledge.ts проверяет схему/целостность (min<=max, типы, наличие
 * provenance). Этот скрипт выгружает проверяемые человеком ФАКТЫ — рабочие
 * концентрации, комедогенность, беременность, уровень доказательности и наличие
 * конкретной ссылки — чтобы сверить их с авторитетными источниками
 * (CIR / SCCS / EU CosIng / PubMed). Цель — «анализатор, а не угадыватель».
 *
 * Запуск: npx tsx scripts/audit-accuracy.ts [--all]
 *   без флага — только активы с workingConcentrations, сперва без конкретной ссылки.
 */
import fs from 'fs';
import { CITATION_RE } from './lib/provenanceQuality';
import path from 'path';

const FILE = path.resolve(process.cwd(), 'src/data/ingredient-knowledge.json');
const data = JSON.parse(fs.readFileSync(FILE, 'utf-8')) as Record<string, any>;

interface Row {
  key: string;
  min: number | null;
  max: number | null;
  typical: string;
  comedo: number | null;
  preg: boolean | null;
  grade: string;
  cited: 'Y' | 'N';
  source: string;
}

const rows: Row[] = [];
for (const [key, e] of Object.entries(data)) {
  const wc = e.workingConcentrations;
  if (!wc) continue; // только активы с рабочими концентрациями
  rows.push({
    key,
    min: wc.min ?? null,
    max: wc.max ?? null,
    typical: wc.typical ?? '',
    comedo: e.comedogenic ?? null,
    preg: e.pregnancySafe ?? null,
    grade: e.evidenceGrade ?? '?',
    cited: CITATION_RE.test(e.source || '') ? 'Y' : 'N',
    source: (e.source || '').slice(0, 60),
  });
}

// Риск-сортировка: сначала без конкретной ссылки (выше риск недостоверности).
rows.sort((a, b) => (a.cited === b.cited ? a.key.localeCompare(b.key) : a.cited === 'N' ? -1 : 1));

const showAll = process.argv.includes('--all');
console.log(`Активов с workingConcentrations: ${rows.length}`);
const uncited = rows.filter((r) => r.cited === 'N');
const noMax = rows.filter((r) => r.max == null);
const pregUnsafe = rows.filter((r) => r.preg === false);
console.log(`  без конкретной ссылки (PMC/DOI/CIR/SCCS/IARC): ${uncited.length}`);
console.log(`  без верхней границы max (нужно для dose-guidance): ${noMax.length}`);
console.log(`  pregnancySafe=false (критично для безопасности): ${pregUnsafe.length}`);
console.log('');
console.log('key | min | max | typical | comedo | preg | grade | cited');
console.log('----|-----|-----|---------|--------|------|-------|------');
for (const r of showAll ? rows : rows.slice(0, 60)) {
  console.log(
    `${r.key} | ${r.min} | ${r.max} | ${r.typical} | ${r.comedo} | ${r.preg} | ${r.grade} | ${r.cited}`,
  );
}
if (!showAll && rows.length > 60) console.log(`... и ещё ${rows.length - 60} (запуск с --all)`);

// Красные флаги внутренней неконсистентности, которые стоит проверить вручную.
console.log('\n=== КРАСНЫЕ ФЛАГИ (внутренняя неконсистентность) ===');
let flags = 0;
for (const r of rows) {
  const issues: string[] = [];
  if (r.min != null && r.max != null && r.min > r.max) issues.push('min>max');
  if (r.grade === 'A' && r.cited === 'N') issues.push('grade=A но нет конкретной ссылки');
  if (r.preg === true && /retin|retinol|retinal|hydroquinone|salicylic/.test(r.key))
    issues.push('pregnancySafe=true при потенциально небезопасном имени');
  if (issues.length) {
    console.log(`  ${r.key}: ${issues.join('; ')}  [src: ${r.source}]`);
    flags++;
  }
}
console.log(flags === 0 ? '  (не найдено)' : `  всего: ${flags}`);

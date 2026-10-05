/**
 * audit-top-actives.ts — топ-N активов по РЕАЛЬНОЙ встречаемости (weightedPop из
 * data/ingredient-frequency.json) вместе с их workingConcentrations из журнала знаний.
 *
 * Назначение: поштучная сверка концентраций самых влияющих на анализ активов с
 * авторитетными источниками (CIR / SCCS / PubMed / derm-консенсус). Порядок — по
 * реальному весу в продуктах пользователей, а не произвольный.
 *
 * Запуск: npx tsx scripts/audit-top-actives.ts [N]   (N по умолчанию 40)
 */
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const freq = JSON.parse(
  fs.readFileSync(path.resolve(ROOT, 'data/ingredient-frequency.json'), 'utf-8'),
) as { ingredients: Array<{ name: string; count: number; weightedPop: number }> };
const knowledge = JSON.parse(
  fs.readFileSync(path.resolve(ROOT, 'src/data/ingredient-knowledge.json'), 'utf-8'),
) as Record<string, any>;

const CITATION_RE = /PMC\d|PubMed|doi|10\.\d{4}|\bCIR\b|SCCS|CosIng|IARC|Reg\.\s?\d|https?:/i;

interface Row {
  name: string;
  pop: number;
  count: number;
  min: number | null;
  max: number | null;
  typical: string;
  grade: string;
  cited: 'Y' | 'N';
}

const rows: Row[] = [];
for (const item of freq.ingredients) {
  const k = knowledge[item.name];
  if (!k || !k.workingConcentrations) continue; // только активы с рабочими концентрациями
  const wc = k.workingConcentrations;
  rows.push({
    name: item.name,
    pop: item.weightedPop,
    count: item.count,
    min: wc.min ?? null,
    max: wc.max ?? null,
    typical: wc.typical ?? '',
    grade: k.evidenceGrade ?? '?',
    cited: CITATION_RE.test(k.source || '') ? 'Y' : 'N',
  });
}

const N = Number(process.argv[2]) || 40;
console.log(
  `Топ-${N} активов по реальной встречаемости (weightedPop) с workingConcentrations: ${rows.length} всего\n`,
);
console.log('#  | name                          | pop   | cnt | min   | max  | typical      | gr | cit');
console.log('---|-------------------------------|-------|-----|-------|------|--------------|----|----');
rows.slice(0, N).forEach((r, i) => {
  console.log(
    `${String(i + 1).padStart(2)} | ${r.name.padEnd(30).slice(0, 30)} | ${String(r.pop).padStart(5)} | ${String(
      r.count,
    ).padStart(3)} | ${String(r.min).padStart(5)} | ${String(r.max).padStart(4)} | ${r.typical.padEnd(12).slice(
      0,
      12,
    )} | ${r.grade}  | ${r.cited}`,
  );
});

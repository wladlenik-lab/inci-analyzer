/**
 * Сводка headless-прогона в Markdown — чтобы матрица на 90 средств читалась
 * без открытия JSON. Источник: qa/matrix/results.json (пишет qa-brand-matrix.ts).
 *
 * Запуск: npx tsx scripts/qa-matrix-report.ts
 */

import { readFile, writeFile } from 'fs/promises';
import path from 'path';

interface CheckResult {
  id: string;
  status: 'pass' | 'warn' | 'open' | 'fail';
  detail: string;
}

interface ResultRow {
  id: string;
  brand: string;
  name: string;
  categoryId: string;
  score: number | null;
  pass: boolean;
  checks: CheckResult[];
}

interface ResultsFile {
  generatedAt: string;
  total: number;
  passed: number;
  results: ResultRow[];
}

function statusOf(row: ResultRow): string {
  if (!row.pass) return 'FAIL';
  return row.checks.some((c) => c.status === 'open') ? 'PASS (OPEN)' : 'PASS';
}

async function main(): Promise<void> {
  const root = path.resolve(process.cwd(), 'qa', 'matrix');
  const data = JSON.parse(await readFile(path.join(root, 'results.json'), 'utf8')) as ResultsFile;

  const lines: string[] = [
    '# Матрица: сводка прогона',
    '',
    `Сгенерировано: ${data.generatedAt}. PASS: ${data.passed}/${data.total}.`,
    '',
    '| Бренд | Средство | Тип | Балл | Статус | OPEN / предупреждения |',
    '|---|---|---|---:|---|---|',
  ];

  for (const row of data.results) {
    const open = row.checks.filter((c) => c.status === 'open' || c.status === 'warn');
    lines.push(
      `| ${row.brand} | ${row.name} | ${row.categoryId} | ${row.score ?? '—'} | ${statusOf(row)} | ${
        open.map((c) => c.id).join(', ') || '—'
      } |`,
    );
  }

  const failing = data.results.filter((r) => !r.pass);
  lines.push('', '## Провалы', '');
  if (failing.length === 0) {
    lines.push('Нет.');
  } else {
    for (const row of failing) {
      for (const c of row.checks.filter((x) => x.status === 'fail')) {
        lines.push(`- ${row.brand} ${row.name}: **${c.id}** — ${c.detail}`);
      }
    }
  }

  // Средние по категориям: нужны, чтобы видеть, не «съехала» ли целая форма
  // (например, все шампуни в 4) — это сигнал слоя, а не отдельного средства.
  const byCategory = new Map<string, { count: number; sum: number; failed: number }>();
  for (const row of data.results) {
    const bucket = byCategory.get(row.categoryId) ?? { count: 0, sum: 0, failed: 0 };
    bucket.count += 1;
    bucket.sum += row.score ?? 0;
    if (!row.pass) bucket.failed += 1;
    byCategory.set(row.categoryId, bucket);
  }
  lines.push('', '## Средние по категориям', '', '| Тип | Средства | Средний балл | Провалы |', '|---|---:|---:|---:|');
  for (const [category, bucket] of [...byCategory.entries()].sort((a, b) => b[1].sum / b[1].count - a[1].sum / a[1].count)) {
    lines.push(
      `| ${category} | ${bucket.count} | ${(bucket.sum / bucket.count).toFixed(1)} | ${bucket.failed} |`,
    );
  }

  const distribution = new Map<number, number>();
  for (const row of data.results) {
    if (row.score == null) continue;
    distribution.set(row.score, (distribution.get(row.score) ?? 0) + 1);
  }
  lines.push('', '## Распределение баллов', '', '| Балл | Средств |', '|---:|---:|');
  for (const [score, count] of [...distribution.entries()].sort((a, b) => a[0] - b[0])) {
    lines.push(`| ${score} | ${count} |`);
  }

  await writeFile(path.join(root, 'report-auto.md'), `${lines.join('\n')}\n`, 'utf8');
  console.log(`report-auto.md: ${data.results.length} средств, ${failing.length} провалов`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

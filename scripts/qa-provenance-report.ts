/**
 * Достаёт провенанс корпуса из машинных отчётов и пишет человекочитаемый список
 * `qa/matrix/provenance.md`: для каждого средства — tier, внешние домены, а если
 * независимых источников меньше двух — лучший найденный кандидат и причина отказа.
 *
 * Смысл: остаток пункта O-09 должен быть виден как перечень с доказательством,
 * а не как фраза в отчёте. Файл перегенерируется, вручную его править не нужно.
 *
 * Запуск: npx tsx scripts/qa-provenance-report.ts
 */

import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { writeFile } from 'fs/promises';
import {
  QA_MATRIX,
  EVIDENCE_STRONG_TARGET,
  evidenceStrength,
  evidenceSummary,
  externalSourceDomains,
  externalSourceRoles,
  provenanceSummary,
  provenanceTierOf,
  type EvidenceStrength,
  type ProvenanceTier,
} from '../src/data/qaBrandMatrix';

interface SecondSourceEntry {
  url: string;
  kind: string;
  note?: string;
}

interface RefreshCandidateHosts {
  hosts: string[];
  probes: number;
}

interface RefreshRow {
  id: string;
  candidates: number;
  clusters: RefreshCandidateHosts[];
  ready: boolean;
  reason: string;
}

const TIER_LABEL: Record<ProvenanceTier, string> = {
  confirmed: 'подтверждено (≥2 домена)',
  'single-source': 'один источник',
  unverified: 'нет внешнего источника',
};

function readJson<T>(file: string, fallback: T): T {
  const full = path.resolve(file);
  if (!existsSync(full)) return fallback;
  try {
    return JSON.parse(readFileSync(full, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

/** Домены, которые вторая проверка сочла достаточно близкими, но не приняла. */
function rejectedDomains(row: RefreshRow | undefined, accepted: string[]): string[] {
  if (!row) return [];
  const near = row.clusters.find((cluster) => cluster.hosts.some((host) => !accepted.includes(host)));
  if (!near) return [];
  return near.hosts.filter((host) => !accepted.includes(host));
}

function main(): void {
  const second = readJson<{ sources: Record<string, SecondSourceEntry> }>(
    'qa/corpus/second-sources.json',
    { sources: {} },
  ).sources;
  const refreshRows = readJson<{ rows: RefreshRow[] }>('qa/corpus/refresh-report.json', { rows: [] })
    .rows;
  const refreshed = readJson<{ records: Record<string, { agreement?: number }> }>(
    'qa/corpus/refreshed.json',
    { records: {} },
  ).records;
  const rowById = new Map(refreshRows.map((row) => [row.id, row]));

  const lines: string[] = [
    '# Провенанс корпуса (машинный отчёт)',
    '',
    'Генератор: `scripts/qa-provenance-report.ts`. Не редактировать вручную.',
    '',
  ];

  const summary = provenanceSummary();
  lines.push(
    `Итог: **${summary.confirmed}** подтверждены двумя независимыми доменами, ` +
      `**${summary['single-source']}** — одним, **${summary.unverified}** — без внешнего источника.`,
    '',
  );

  // Два домена — это не всегда два доказательства: обе базы могут копировать
  // одну и ту же этикетку. Отдельная разбивка показывает, где подтверждение
  // принадлежит самому бренду или ритейлеру.
  const evidence = evidenceSummary();
  const paired = QA_MATRIX.filter((product) => evidenceStrength(product) === 'paired-database');
  lines.push(
    `Сила доказательства из ${summary.confirmed}: **strong ${evidence.strong}** (бренд/ритейлер + подтверждение), ` +
      `**paired-database ${evidence['paired-database']}** (только базы), single ${evidence.single}, none ${evidence.none}. ` +
      `Цель квартала — strong ≥ ${EVIDENCE_STRONG_TARGET}.`,
    '',
  );
  if (paired.length > 0) {
    lines.push('## Требует brand-подтверждения (обе базы могут копировать одну этикетку)');
    lines.push('');
    lines.push('| Средство | Домены | Что нужно добавить |');
    lines.push('|---|---|---|');
    for (const product of paired) {
      const roles = externalSourceRoles(product);
      lines.push(
        `| ${product.brand} — ${product.name} | ${roles.database.join(', ')} | страница бренда или официального ритейлера |`,
      );
    }
    lines.push('');
  }

  const groups: ProvenanceTier[] = ['unverified', 'single-source', 'confirmed'];
  for (const tier of groups) {
    const products = QA_MATRIX.filter((product) => provenanceTierOf(product) === tier);
    if (products.length === 0) continue;
    lines.push(`## ${TIER_LABEL[tier]} — ${products.length}`);
    lines.push('');
    if (tier === 'confirmed') {
      lines.push('Все записи группы не требуют действий; перечень опущен — он в `src/data/qaBrandMatrixData.ts`.');
      lines.push('');
      continue;
    }
    lines.push('| Средство | Домены | Второй источник / лучший кандидат | Сила | Причина |');
    lines.push('|---|---|---|---|---|');
    for (const product of products) {
      const domains = externalSourceDomains(product);
      const extra = second[product.id];
      const row = rowById.get(product.id);
      const rejected = rejectedDomains(row, domains);
      const why = row?.ready
        ? `формула обновлена (согласие ${refreshed[product.id]?.agreement ?? 0}%)`
        : row && row.candidates > 0
          ? `${row.reason}${rejected.length ? `: ${rejected.join(', ')}` : ''}`
          : 'кандидатов не найдено';
      const strength: EvidenceStrength = evidenceStrength(product);
      lines.push(
        `| ${product.brand} — ${product.name} | ${domains.length ? domains.join(', ') : '—'} | ` +
          `${extra ? extra.url.replace(/^https?:\/\//, '') : '—'} | ${strength} | ${why} |`,
      );
    }
    lines.push('');
  }

  const out = path.resolve('qa/matrix/provenance.md');
  void writeFile(out, `${lines.join('\n')}\n`, 'utf8').then(() => {
    console.log(`provenance.md: ${QA_MATRIX.length} средств, ${summary.confirmed} подтверждено`);
  });
}

main();

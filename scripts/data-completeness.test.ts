/**
 * CI-гейт метрики полноты данных (Wave D6).
 * Гарантирует, что все применимые поля заполнены для всех записей.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { computeDataCompleteness, type CompletenessRecord } from './data-completeness';
import { classifyIngredient } from './lib/ingredientClass';
import { decodeAll, type CompactEntry, type KnowledgeOverlayEntry } from '../src/services/cosingDecode';

function buildRecords(): CompletenessRecord[] {
  const overlay = JSON.parse(
    readFileSync('src/data/ingredient-knowledge.json', 'utf8'),
  ) as Record<string, Record<string, unknown>>;
  const compact = JSON.parse(readFileSync('src/data/cosing-compiled.json', 'utf8')) as CompactEntry[];
  const decoded = decodeAll(compact, overlay as Record<string, KnowledgeOverlayEntry>);
  const byKey = new Map<string, (typeof decoded)[number]>();
  for (const entry of decoded) {
    byKey.set(entry.name.toLowerCase(), entry);
    for (const alias of entry.aliases ?? []) byKey.set(alias.toLowerCase(), entry);
  }

  return Object.keys(overlay).sort().map((key) => {
    const entry = overlay[key];
    const cls = classifyIngredient({ key, overlay: entry, decoded: byKey.get(key.toLowerCase()) ?? null });
    const has = {
      provenance:
        typeof entry.source === 'string' &&
        !!entry.source &&
        (entry.evidenceGrade === 'A' || entry.evidenceGrade === 'B' || entry.evidenceGrade === 'C') &&
        typeof entry.lastReviewed === 'string' &&
        !!entry.lastReviewed,
      workingConcentrations: (() => {
        const wc = entry.workingConcentrations as
          | { min?: number | null; max?: number | null; typical?: string }
          | undefined;
        return !!wc && (wc.min != null || wc.max != null || !!wc.typical);
      })(),
      comedogenic: typeof entry.comedogenic === 'number',
      mechanism:
        typeof entry.mechanismRu === 'string' &&
        !!entry.mechanismRu &&
        typeof entry.mechanismEn === 'string' &&
        !!entry.mechanismEn,
      bestFor: Array.isArray(entry.bestFor) && entry.bestFor.length > 0,
    };
    return { key, cls, has };
  });
}

describe('Data Completeness CI Gate', () => {
  it('overall completeness must be 100%', () => {
    const records = buildRecords();
    const report = computeDataCompleteness(records);
    expect(report.overallCompletenessPct).toBe(100);
  });

  it('provenance must be 100% for all records', () => {
    const records = buildRecords();
    const report = computeDataCompleteness(records);
    expect(report.totals.provenancePct).toBe(100);
    expect(report.totals.withProvenance).toBe(report.totals.records);
  });

  it('verified active fields must be filled; mechanisms may remain unknown', () => {
    const records = buildRecords();
    const report = computeDataCompleteness(records);

    const active = report.byClass.active;
    expect(active).toBeDefined();

    // Check all gaps are filled (100%)
    for (const field of ['workingConcentrations', 'bestFor', 'comedogenic']) {
      const gap = active.gaps[field];
      expect(gap, `active.${field}`).toBeDefined();
      expect(gap.pct, `active.${field}.pct`).toBe(100);
      expect(gap.missing, `active.${field}.missing`).toHaveLength(0);
    }
  });

  it('does not require or fabricate mechanism boilerplate', () => {
    const overlay = JSON.parse(readFileSync('src/data/ingredient-knowledge.json', 'utf8')) as
      Record<string, Record<string, unknown>>;
    for (const entry of Object.values(overlay)) {
      for (const field of ['mechanismRu', 'mechanismEn']) {
        const value = entry[field];
        expect(value == null || (typeof value === 'string' && value.trim().length > 0)).toBe(true);
      }
    }
  });

  it('comedogenic must be 100% for all face-relevant classes', () => {
    const records = buildRecords();
    const report = computeDataCompleteness(records);

    for (const cls of ['excipient', 'botanical', 'mineral_inert']) {
      const classReport = report.byClass[cls];
      if (classReport) {
        const gap = classReport.gaps.comedogenic;
        expect(gap, `${cls}.comedogenic`).toBeDefined();
        expect(gap.pct, `${cls}.comedogenic.pct`).toBe(100);
        expect(gap.missing, `${cls}.comedogenic.missing`).toHaveLength(0);
      }
    }
  });

  it('no missing keys in any applicable field', () => {
    const records = buildRecords();
    const report = computeDataCompleteness(records);

    // Check that all missing arrays are empty across all classes and fields
    for (const cls of Object.keys(report.byClass)) {
      const classReport = report.byClass[cls];
      for (const field of Object.keys(classReport.gaps)) {
        const gap = classReport.gaps[field];
        expect(gap.missing, `${cls}.${field}.missing`).toHaveLength(0);
      }
    }
  });
});

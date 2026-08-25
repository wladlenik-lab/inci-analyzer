import { describe, expect, it } from 'vitest';
import type { ActiveEvidenceSignal } from '../types';
import { buildCoverageSummary } from './concentrationService';

function makeSignal(overrides: Partial<ActiveEvidenceSignal>): ActiveEvidenceSignal {
  return {
    name: overrides.name || 'Signal',
    concentrationLabel: overrides.concentrationLabel || 'late inci',
    source: overrides.source || 'inci_position_estimate',
    confidence: overrides.confidence || 'medium',
    verdict: overrides.verdict || 'insufficient_data',
    note: overrides.note || '',
    minEffectivePct: overrides.minEffectivePct ?? null,
    estimatedPctValue: overrides.estimatedPctValue ?? null,
    overallEvidenceScore: overrides.overallEvidenceScore ?? 16,
    categoryRelevanceScore: overrides.categoryRelevanceScore ?? 0.7,
    concentrationEvidenceScore: overrides.concentrationEvidenceScore ?? 0.22,
    functionalEvidenceScore: overrides.functionalEvidenceScore ?? 0.82,
    prominenceScore: overrides.prominenceScore ?? 0.38,
    confidenceComponentScore: overrides.confidenceComponentScore ?? 0.64,
    role: overrides.role || 'supportive',
    tier: overrides.tier || 'medium',
    lowDoseActive: overrides.lowDoseActive ?? false,
    dbBacked: overrides.dbBacked ?? true,
    whyIncluded: overrides.whyIncluded || '',
    whyLimited: overrides.whyLimited,
  };
}

describe('buildCoverageSummary', () => {
  it('does not report strong confirmed coverage when no working-range actives are present', () => {
    const summary = buildCoverageSummary([
      makeSignal({ name: 'Bifida Ferment Lysate', overallEvidenceScore: 20, role: 'supportive' }),
      makeSignal({ name: 'Adenosine', overallEvidenceScore: 18, role: 'supportive' }),
      makeSignal({
        name: 'Copper Tripeptide-1',
        overallEvidenceScore: 9,
        role: 'weak',
        verdict: 'below_likely_threshold',
        confidence: 'low',
      }),
      makeSignal({
        name: 'Acetyl Hexapeptide-8',
        overallEvidenceScore: 7,
        role: 'trace',
        verdict: 'below_likely_threshold',
        confidence: 'low',
      }),
    ]);

    expect(summary.workingRangeActives).toBe(0);
    expect(summary.coverageLabel).not.toBe('strong');
    expect(summary.coverageScore).toBeLessThanOrEqual(64);
    expect(summary.summary).toContain('рабочих доз');
  });

  it('recognizes multiple supported low-dose signals as more meaningful than generic weak noise', () => {
    const summary = buildCoverageSummary([
      makeSignal({
        name: 'sh-Oligopeptide-1',
        overallEvidenceScore: 21,
        role: 'supportive',
        lowDoseActive: true,
      }),
      makeSignal({
        name: 'Copper Tripeptide-1',
        overallEvidenceScore: 20,
        role: 'supportive',
        lowDoseActive: true,
      }),
      makeSignal({
        name: 'Bifida Ferment Lysate',
        overallEvidenceScore: 18,
        role: 'supportive',
        lowDoseActive: true,
      }),
      makeSignal({
        name: 'Trace Botanical',
        overallEvidenceScore: 7,
        role: 'trace',
        verdict: 'below_likely_threshold',
        confidence: 'low',
      }),
    ]);

    expect(summary.workingRangeActives).toBe(0);
    expect(summary.coverageLabel).toBe('moderate');
    expect(summary.coverageScore).toBeLessThanOrEqual(72);
    expect(summary.summary).toContain('low-dose');
  });
});

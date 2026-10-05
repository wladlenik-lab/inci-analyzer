import { describe, it, expect } from 'vitest';
import { auditCosmeticBag } from './bagAudit';
import type { CosmeticBagItem } from '../../types';
import type { MentorProfile } from './types';

const profile: MentorProfile = {
  pregnancy: false,
  sensitivity: 'low',
  skinType: 'normal',
  allergies: [],
};

let seq = 0;
const item = (overrides: Partial<CosmeticBagItem>): CosmeticBagItem => ({
  id: `i${seq++}`,
  name: overrides.name ?? 'Product',
  productType: 'serum',
  ingredients: [],
  rawComposition: '',
  isFromCatalog: false,
  addedAt: '2024-01-01',
  timeOfDay: 'am',
  ...overrides,
});

describe('auditCosmeticBag', () => {
  it('flags a morning routine without SPF as critical', () => {
    const findings = auditCosmeticBag({
      bag: [item({ name: 'Cream', productType: 'cream', timeOfDay: 'am' })],
      profile,
      goals: [],
    });
    expect(findings.some((f) => f.id === 'missing-spf' && f.severity === 'critical')).toBe(true);
  });

  it('does not nag about SPF on an empty morning', () => {
    const findings = auditCosmeticBag({ bag: [], profile, goals: [] });
    expect(findings.some((f) => f.id === 'missing-spf')).toBe(false);
  });

  it('flags a phase with products but no cleanser', () => {
    const findings = auditCosmeticBag({
      bag: [
        item({ productType: 'serum', timeOfDay: 'pm', rawComposition: 'Aqua, Niacinamide' }),
        item({ productType: 'cream', timeOfDay: 'pm' }),
      ],
      profile,
      goals: [],
    });
    expect(findings.some((f) => f.id === 'missing-cleanser-pm')).toBe(true);
  });

  it('detects retinoid + acid in the same phase and offers a move action', () => {
    const ret = item({
      name: 'Retinol Night',
      timeOfDay: 'pm',
      rawComposition: 'Aqua, Retinol, Squalane',
    });
    const acid = item({
      name: 'Glycolic Toner',
      productType: 'toner',
      timeOfDay: 'pm',
      rawComposition: 'Aqua, Glycolic Acid',
    });
    const findings = auditCosmeticBag({ bag: [ret, acid], profile, goals: [] });
    const conflict = findings.find((f) => f.id === 'conflict-retinoid-acid-pm');
    expect(conflict).toBeTruthy();
    // Both are pm-only: the fix suggests moving one to the other phase.
    expect(conflict!.actions.some((a) => a.kind === 'move' && a.to === 'am')).toBe(true);
  });

  it('detects benzoyl peroxide + retinoid as critical', () => {
    const findings = auditCosmeticBag({
      bag: [
        item({ name: 'BPO Gel', timeOfDay: 'am', rawComposition: 'Aqua, Benzoyl Peroxide' }),
        item({ name: 'Retinol', timeOfDay: 'am', rawComposition: 'Aqua, Retinol' }),
      ],
      profile,
      goals: [],
    });
    expect(
      findings.some((f) => f.id === 'conflict-bpo-retinoid-am' && f.severity === 'critical'),
    ).toBe(true);
  });

  it('flags duplicate actives in one phase as info', () => {
    const findings = auditCosmeticBag({
      bag: [
        item({ name: 'Niacinamide 10', timeOfDay: 'am', rawComposition: 'Aqua, Niacinamide' }),
        item({
          name: 'Niacinamide Toner',
          productType: 'toner',
          timeOfDay: 'am',
          rawComposition: 'Aqua, Niacinamide, Zinc PCA',
        }),
      ],
      profile,
      goals: [],
    });
    expect(
      findings.some((f) => f.id.startsWith('duplicate-niacinamide') && f.severity === 'info'),
    ).toBe(true);
  });

  it('flags expired products with an archive action', () => {
    const findings = auditCosmeticBag({
      bag: [item({ name: 'Old Cream', productType: 'cream', expiryDate: '2020-01-01' })],
      profile,
      goals: [],
    });
    const expired = findings.find((f) => f.id.startsWith('expired-'));
    expect(expired).toBeTruthy();
    expect(expired!.actions.some((a) => a.kind === 'archive')).toBe(true);
  });

  it('pregnancy + retinoid is critical with shelf + search actions', () => {
    const findings = auditCosmeticBag({
      bag: [item({ name: 'Retinol', timeOfDay: 'pm', rawComposition: 'Aqua, Retinol' })],
      profile: { ...profile, pregnancy: true },
      goals: [],
    });
    const finding = findings.find((f) => f.id.startsWith('pregnancy-retinoid'));
    expect(finding?.severity).toBe('critical');
    expect(finding!.actions.some((a) => a.kind === 'shelf')).toBe(true);
    expect(finding!.actions.some((a) => a.kind === 'search')).toBe(true);
  });

  it('anti-age goal without a retinoid yields an idea with search action', () => {
    const findings = auditCosmeticBag({
      bag: [item({ name: 'Cream', productType: 'cream', timeOfDay: 'am' })],
      profile,
      goals: ['antiaging'],
    });
    const gap = findings.find((f) => f.id === 'goal-antiaging-no-retinoid');
    expect(gap?.severity).toBe('info');
    expect(gap!.actions).toEqual([{ kind: 'search', query: 'retinol' }]);
  });

  it('returns a clean result for a well-formed basic routine', () => {
    const findings = auditCosmeticBag({
      bag: [
        item({ name: 'Wash', productType: 'cleanser', timeOfDay: 'am', rawComposition: 'Aqua' }),
        item({ name: 'SPF', productType: 'spf', timeOfDay: 'am', rawComposition: 'Aqua' }),
        item({ name: 'Wash PM', productType: 'cleanser', timeOfDay: 'pm', rawComposition: 'Aqua' }),
        item({ name: 'Cream PM', productType: 'cream', timeOfDay: 'pm', rawComposition: 'Aqua' }),
      ],
      profile,
      goals: [],
    });
    expect(findings).toEqual([]);
  });

  it('sorts findings critical → warning → info', () => {
    const findings = auditCosmeticBag({
      bag: [
        item({ name: 'Retinol AM', timeOfDay: 'am', rawComposition: 'Aqua, Retinol' }),
        item({
          name: 'Glycolic AM',
          productType: 'toner',
          timeOfDay: 'am',
          rawComposition: 'Aqua, Glycolic Acid',
        }),
      ],
      profile,
      goals: ['antiaging'],
    });
    const order = findings.map((f) => f.severity);
    expect(order).toEqual(
      [...order].sort((a, b) => {
        const rank = { critical: 0, warning: 1, info: 2 } as const;
        return rank[a] - rank[b];
      }),
    );
    expect(order[0]).toBe('critical'); // missing SPF first
  });
});

import { describe, it, expect } from 'vitest';
import { mergeCosmeticBags, orphanBagItems, bagItemKey } from './bagMerge';
import type { CosmeticBagItem, RoutineScenario } from '../types';

const item = (id: string, name: string): CosmeticBagItem =>
  ({ id, name, addedAt: '2026-01-01T00:00:00.000Z', timeOfDay: 'am' }) as CosmeticBagItem;

describe('bagMerge', () => {
  it('uses id, not name, as the stable identity', () => {
    expect(bagItemKey(item('x', 'Same Name'))).toBe('x');
  });

  it('keeps two different products that share a display name', () => {
    const merged = mergeCosmeticBags([item('a', 'SPF 50')], [item('b', 'SPF 50')]);
    expect(merged.map((i) => i.id).sort()).toEqual(['a', 'b']);
  });

  it('local wins for the same id, cloud-only items survive', () => {
    const merged = mergeCosmeticBags(
      [item('a', 'Cloud Name'), item('cloud-only', 'Cloud Only')],
      [item('a', 'Local Rename')],
    );
    expect(merged.find((i) => i.id === 'a')?.name).toBe('Local Rename');
    expect(merged.some((i) => i.id === 'cloud-only')).toBe(true);
  });

  it('detects orphans by id across all cards', () => {
    const cards = [
      { id: 'c1', items: [item('a', 'A')] },
      { id: 'c2', items: [item('b', 'B')] },
    ] as RoutineScenario[];
    const orphans = orphanBagItems([item('a', 'A'), item('orphan', 'O')], cards);
    expect(orphans.map((i) => i.id)).toEqual(['orphan']);
  });
});

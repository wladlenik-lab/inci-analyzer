import { describe, expect, it } from 'vitest';
import knowledge from '../src/data/ingredient-knowledge.json';
import { KNOWLEDGE_OVERLAY_ALIASES } from '../src/data/knowledgeOverlayAliases';
import { checkProvenanceQuality } from './lib/provenanceQuality';

const data = knowledge as Record<string, Record<string, unknown>>;

describe('Stage 4 knowledge integrity', () => {
  it('removes all repeated template mechanisms', () => {
    const counts = new Map<string, number>();
    for (const entry of Object.values(data)) {
      if (typeof entry.mechanismRu === 'string') {
        counts.set(entry.mechanismRu, (counts.get(entry.mechanismRu) ?? 0) + 1);
      }
    }
    expect([...counts.values()].filter((count) => count > 1)).toEqual([]);
  });

  it('maps all 18 requested common names to one canonical key', () => {
    const requested = [
      'mineral oil', 'argan oil', 'alpha arbutin', 'oxybenzone', 'vitamin c', 'coconut oil',
      'jojoba oil', 'sunflower oil', 'rosehip oil', 'apricot kernel oil', 'olive oil', 'almond oil',
      'grapeseed oil', 'marula oil', 'castor oil', 'borage oil', 'evening primrose oil', 'shea butter',
    ];
    for (const alias of requested) {
      expect(KNOWLEDGE_OVERLAY_ALIASES[alias], alias).toBeTruthy();
      expect(data[KNOWLEDGE_OVERLAY_ALIASES[alias]], alias).toBeTruthy();
      expect(data[alias], `${alias} should not retain a duplicate overlay row`).toBeUndefined();
    }
  });

  it('keeps current EU restrictions with product scope and structured legal IDs', () => {
    expect((data.retinol.workingConcentrations as { max: number }).max).toBe(0.3);
    expect((data.retinol.regulatoryLimits as Array<{ maximumConcentration: string }>).map((x) => x.maximumConcentration)).toEqual([
      '0.05% RE', '0.3% RE',
    ]);
    expect((data['kojic acid'].workingConcentrations as { max: number }).max).toBe(1);
    expect((data.homosalate.workingConcentrations as { max: number }).max).toBe(7.34);
    expect((data.methylisothiazolinone.regulatoryLimits as Array<{ conditions: string }>)[0].conditions).toMatch(/Not allowed in leave-on/i);
    for (const key of ['retinol', 'kojic acid', 'homosalate', 'methylisothiazolinone']) {
      expect(data[key].regulatoryLimits).toBeDefined();
    }
  });

  it('contains no blocked source and uses structured IDs for every grade A row', () => {
    for (const [key, entry] of Object.entries(data)) {
      expect(checkProvenanceQuality(key, entry)).toEqual([]);
    }
  });
});

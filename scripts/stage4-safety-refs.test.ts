import { describe, expect, it } from 'vitest';
import refs from '../qa/corpus/safety-refs.json';

describe('Stage 4 regulatory QA source links', () => {
  it('uses the consolidated EUR-Lex CELEX:02009R1223 source for every citation', () => {
    expect(refs.refs.length).toBeGreaterThan(20);
    for (const reference of refs.refs) {
      expect(reference.url).toBe('https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02009R1223');
      expect(reference.sourceId).toBe('CELEX:02009R1223');
      expect(reference.evidence).toMatch(/^Official CosIng Annex /);
    }
  });
});

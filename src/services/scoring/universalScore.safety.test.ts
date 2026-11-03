/**
 * universalScore.safety.test.ts — A1: курируемые safety-флаги в скоринге.
 *
 * Регуляторный rating COSING (Active→good) не отражает опасность, а ветки
 * `rating === 'bad'` мертвы (COSING никогда не даёт 'bad'). Поэтому курируемый
 * канцероген (carcinogenFlag из safetyFlagRegistry) должен САМ ставить жёсткий
 * потолок балла — по образцу ограниченных ингредиентов (ZPT).
 *
 * endocrineDisruptor намеренно НЕ влияет на балл: это сигнал «под наблюдением»,
 * а штраф обрушил бы SPF-средства (homosalate/octinoxate в goldenDataset). Он
 * остаётся UI-caution (safetyTier 'caution'), не скоринговым пенальти.
 */
import { describe, it, expect } from 'vitest';
import { computeUniversalOverallScoreBreakdown } from './universalScore';
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';

function makeEntry(partial: Partial<IngredientDBEntry>): IngredientDBEntry {
  return {
    id: partial.name?.toLowerCase() || '',
    name: partial.name || '',
    aliases: [],
    category: (partial.category || 'other') as any,
    rating: (partial.rating || 'good') as any,
    pregnancySafe: partial.pregnancySafe ?? null,
    comedogenic: partial.comedogenic ?? null,
    functions: partial.functions || [],
    conflicts: [],
    synergies: [],
    skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
    uvFilterGeneration: null,
    minEffectivePct: null,
    maxSafePct: null,
    typicalConcentration: '',
    notes: '',
    fungalAcneSafe: null,
    endocrineDisruptor: null,
    carcinogenFlag: null,
    allergenFlag: null,
    source: 'mock',
    tier: 2,
    verified: true,
    description: '',
    ...partial,
  } as IngredientDBEntry;
}

const ing = (name: string, position: number) => ({ name, position, isMarketing: false }) as any;

const CLEAN = new Map<string, IngredientDBEntry>([
  ['water', makeEntry({ name: 'Water' })],
  ['glycerin', makeEntry({ name: 'Glycerin', category: 'humectant' })],
  ['niacinamide', makeEntry({ name: 'Niacinamide', category: 'active' })],
  ['panthenol', makeEntry({ name: 'Panthenol', category: 'soothing' })],
  ['ceramide np', makeEntry({ name: 'Ceramide NP', category: 'active' })],
]);

const BASE_ING = [
  ing('Water', 0),
  ing('Glycerin', 1),
  ing('Niacinamide', 2),
  ing('Panthenol', 3),
  ing('Ceramide NP', 4),
];

describe('A1: курируемый канцероген ставит жёсткий потолок балла', () => {
  it('чистая формула без канцерогена не получает потолок', () => {
    const r = computeUniversalOverallScoreBreakdown(BASE_ING, CLEAN);
    expect(r.notes).not.toContain('carcinogen cap');
    // Формула достаточно хороша, чтобы потолок был осмысленным (> CAP).
    expect(r.score).toBeGreaterThan(55);
  });

  it('формула с канцерогеном (DMDM Hydantoin) capped ≤ 55 и ниже чистой', () => {
    const base = computeUniversalOverallScoreBreakdown(BASE_ING, CLEAN);

    const dbMap = new Map(CLEAN);
    dbMap.set(
      'dmdm hydantoin',
      makeEntry({ name: 'DMDM Hydantoin', category: 'preservative', carcinogenFlag: true }),
    );
    const capped = computeUniversalOverallScoreBreakdown(
      [...BASE_ING, ing('DMDM Hydantoin', 5)],
      dbMap,
    );

    expect(capped.notes).toContain('carcinogen cap');
    expect(capped.score).toBeLessThanOrEqual(55);
    expect(capped.score).toBeLessThan(base.score);
  });

  it('endocrineDisruptor НЕ ставит канцероген-потолок (осознанно: только UI-caution)', () => {
    const dbMap = new Map(CLEAN);
    dbMap.set(
      'propylparaben',
      makeEntry({ name: 'Propylparaben', category: 'preservative', endocrineDisruptor: true }),
    );
    const r = computeUniversalOverallScoreBreakdown([...BASE_ING, ing('Propylparaben', 5)], dbMap);
    expect(r.notes).not.toContain('carcinogen cap');
  });
});

/**
 * A2: запрещённое в ЕС вещество (COSING Annex II).
 *
 * Потолок жёстче канцерогенного и не зависит от дозы: регулятор запрещает саму
 * позицию в составе. Пока флага не было, нелегальный крем с гидрохиноном
 * разбирался как «хороший состав» — реестр считал его обычным активом.
 */
describe('A2: запрещённое по Annex II ставит самый жёсткий потолок', () => {
  it('формула с запрещённым веществом capped ≤ 35 и помечена', () => {
    const dbMap = new Map(CLEAN);
    dbMap.set('hydroquinone', makeEntry({ name: 'Hydroquinone', prohibitedFlag: true }));
    const r = computeUniversalOverallScoreBreakdown([...BASE_ING, ing('Hydroquinone', 5)], dbMap);
    expect(r.notes).toContain('prohibited ingredient cap');
    expect(r.score).toBeLessThanOrEqual(35);
  });

  it('без запрещённых позиций потолок не срабатывает', () => {
    const r = computeUniversalOverallScoreBreakdown(BASE_ING, CLEAN);
    expect(r.notes).not.toContain('prohibited ingredient cap');
  });

  it('потолок ниже канцерогенного: запрет сильнее «под наблюдением»', () => {
    const dbMap = new Map(CLEAN);
    dbMap.set('hydroquinone', makeEntry({ name: 'Hydroquinone', prohibitedFlag: true }));
    const banned = computeUniversalOverallScoreBreakdown(
      [...BASE_ING, ing('Hydroquinone', 5)],
      dbMap,
    );

    const withCarcinogen = new Map(CLEAN);
    withCarcinogen.set(
      'dmdm hydantoin',
      makeEntry({ name: 'DMDM Hydantoin', category: 'preservative', carcinogenFlag: true }),
    );
    const carcinogen = computeUniversalOverallScoreBreakdown(
      [...BASE_ING, ing('DMDM Hydantoin', 5)],
      withCarcinogen,
    );
    expect(banned.score).toBeLessThanOrEqual(carcinogen.score);
  });
});

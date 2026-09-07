/**
 * ingredientDbService Tests
 *
 * The service now delegates to cosingResolver (local COSING JSON)
 * instead of Supabase RPC. We mock cosingResolver to test the thin wrappers.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock cosingResolver — the actual data layer
vi.mock('./cosingResolver', () => ({
  resolveIngredients: vi.fn(() => new Map()),
  resolveIngredientsByNames: vi.fn(async () => new Map()),
  searchIngredientFuzzy: vi.fn(async () => []),
  findIngredientByName: vi.fn(async () => null),
  advancedSearchIngredients: vi.fn(async () => []),
  clearCache: vi.fn(),
  initializeIngredientsCache: vi.fn(),
  adoptIngredientsCache: vi.fn(),
}));

import {
  resolveIngredientsByNames,
  resolveIngredientsByNamesSync,
  searchIngredientFuzzy,
  findIngredientByName,
  bulkInsertIngredients,
  clearCache,
} from './ingredientDbService';
import {
  resolveIngredients as cosingResolveSync,
  resolveIngredientsByNames as cosingResolveByNames,
  searchIngredientFuzzy as cosingSearchFuzzy,
  findIngredientByName as cosingFindByName,
  clearCache as clearCosingCache,
} from './cosingResolver';

const mockNiacinamide = {
  name: 'Niacinamide',
  aliases: ['Nicotinamide', 'Vitamin B3'],
  category: 'active' as const,
  rating: 'good' as const,
  pregnancySafe: true,
  comedogenic: 0,
  functions: ['brightening', 'barrier_repair'],
  conflicts: [],
  synergies: ['Zinc PCA'],
  skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
  uvFilterGeneration: null,
  minEffectivePct: null,
  maxSafePct: null,
  typicalConcentration: '5%',
  fungalAcneSafe: null,
  endocrineDisruptor: null,
  carcinogenFlag: null,
  allergenFlag: null,
  description: 'Brightening',
  notes: '',
  source: 'cosing' as const,
  tier: 2,
  verified: false,
};

const mockWater = {
  ...mockNiacinamide,
  name: 'Water',
  aliases: ['Aqua'],
  category: 'moisturizer' as const,
  functions: ['hydration'],
  description: '',
};

describe('resolveIngredientsByNames', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty map for empty input', async () => {
    (cosingResolveByNames as any).mockResolvedValue(new Map());
    const result = await resolveIngredientsByNames([]);
    expect(result.size).toBe(0);
  });

  it('resolves ingredients via cosingResolver and returns results', async () => {
    const map = new Map([['niacinamide', mockNiacinamide]]);
    (cosingResolveByNames as any).mockResolvedValue(map);

    const result = await resolveIngredientsByNames(['Niacinamide']);
    expect(result.size).toBe(1);
    expect(result.get('niacinamide')?.name).toBe('Niacinamide');
    expect(cosingResolveByNames).toHaveBeenCalledWith(['niacinamide']);
  });

  it('returns empty map when resolver finds nothing', async () => {
    (cosingResolveByNames as any).mockResolvedValue(new Map());
    const result = await resolveIngredientsByNames(['UnknownXYZ']);
    expect(result.size).toBe(0);
  });

  it('delegates deduplication to resolver', async () => {
    (cosingResolveByNames as any).mockResolvedValue(new Map());
    await resolveIngredientsByNames(['Water', 'Water', 'Glycerin']);
    expect(cosingResolveByNames).toHaveBeenCalledTimes(1);
  });
});

describe('resolveIngredientsByNamesSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls cosingResolveSync and returns map', () => {
    const map = new Map([['water', mockWater]]);
    (cosingResolveSync as any).mockReturnValue(map);

    const result = resolveIngredientsByNamesSync(['Water']);
    expect(result.size).toBe(1);
    expect(cosingResolveSync).toHaveBeenCalledWith(['water']);
  });
});

describe('searchIngredientFuzzy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns empty array for short query', async () => {
    // The service delegates to cosingResolver which handles short queries
    (cosingSearchFuzzy as any).mockResolvedValue([]);
    const result = await searchIngredientFuzzy('a');
    expect(result).toEqual([]);
  });

  it('returns fuzzy results from resolver', async () => {
    (cosingSearchFuzzy as any).mockResolvedValue([mockNiacinamide]);
    const result = await searchIngredientFuzzy('niacin', 5);
    expect(result.length).toBe(1);
    expect(result[0].name).toBe('Niacinamide');
    expect(cosingSearchFuzzy).toHaveBeenCalledWith('niacin', 5);
  });

  it('returns empty when resolver finds nothing', async () => {
    (cosingSearchFuzzy as any).mockResolvedValue([]);
    const result = await searchIngredientFuzzy('water');
    expect(result).toEqual([]);
  });
});

describe('findIngredientByName', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns exact match when available', async () => {
    (cosingFindByName as any).mockResolvedValue(mockWater);
    const result = await findIngredientByName('Water');
    expect(result).not.toBeNull();
    expect(result?.name).toBe('Water');
  });

  it('falls back to fuzzy when exact miss', async () => {
    (cosingFindByName as any).mockResolvedValue(mockNiacinamide);
    const result = await findIngredientByName('Glycerin');
    expect(result).not.toBeNull();
    expect(result?.name).toBe('Niacinamide');
  });

  it('returns null when nothing found', async () => {
    (cosingFindByName as any).mockResolvedValue(null);
    const result = await findIngredientByName('UnknownXYZ');
    expect(result).toBeNull();
  });
});

describe('bulkInsertIngredients', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns deprecated message (no longer inserts to Supabase)', async () => {
    const result = await bulkInsertIngredients([
      { name: 'Water', rating: 'good', category: 'moisturizer' } as any,
    ]);
    expect(result.inserted).toBe(0);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});

describe('clearCache', () => {
  it('delegates to cosingResolver clearCache', () => {
    clearCache();
    expect(clearCosingCache).toHaveBeenCalled();
  });
});

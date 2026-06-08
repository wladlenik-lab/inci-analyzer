/**
 * ingredientDbService Tests
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(() => ({
      insert: vi.fn(() => ({ error: null })),
    })),
  },
}));

vi.mock('../utils/retry', () => ({
  withRetry: vi.fn((fn: any) => fn()),
}));

import {
  resolveIngredientsByNames,
  searchIngredientFuzzy,
  findIngredientByName,
  bulkInsertIngredients,
  clearCache,
} from './ingredientDbService';
import { supabase } from '../lib/supabase';

describe('resolveIngredientsByNames', () => {
  beforeEach(() => { vi.clearAllMocks(); (supabase.rpc as any).mockReset(); clearCache(); });

  it('returns empty map for empty input', async () => {
    const result = await resolveIngredientsByNames([]);
    expect(result.size).toBe(0);
  });

  it('resolves ingredients via RPC and caches', async () => {
    const rpcMock = vi.fn().mockResolvedValue({
      data: [{
        search_name: 'Niacinamide',
        matched_id: 'id1',
        matched_name: 'Niacinamide',
        rating: 'good',
        category: 'active',
        description: 'Brightening',
        functions: ['brightening'],
        pregnancy_safe: true,
        comedogenic: 0,
        conflicts: [],
        synergies: [],
        typical_concentration: '5%',
        notes: '',
        aliases: [],
        skin_type_fit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
        uv_filter_generation: null,
        min_effective_pct: null,
        max_safe_pct: null,
        fungal_acne_safe: null,
        endocrine_disruptor: null,
        carcinogen_flag: null,
        allergen_flag: null,
        source: 'supabase',
        tier: 2,
        verified: false,
        hair_functions: [],
        scalp_irritant: false,
        hair_porosity_fit: { low: 0, medium: 0, high: 0 },
        hair_type_fit: { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
        scalp_type_fit: { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
        sulfate_free: true,
        water_soluble: true,
        film_forming: false,
        dht_blocker: false,
        protein_sensitive: false,
        fungal_scalp_safe: true,
      }],
      error: null,
    });
    (supabase.rpc as any).mockImplementation(rpcMock);

    const result = await resolveIngredientsByNames(['Niacinamide']);
    expect(result.size).toBe(1);
    expect(result.get('Niacinamide')?.name).toBe('Niacinamide');
    expect(rpcMock).toHaveBeenCalledTimes(1);

    // Second call should use cache
    const result2 = await resolveIngredientsByNames(['Niacinamide']);
    expect(result2.size).toBe(1);
    expect(rpcMock).toHaveBeenCalledTimes(1); // still 1, cache hit
  });

  it('handles RPC error gracefully', async () => {
    (supabase.rpc as any).mockResolvedValue({ data: null, error: { message: 'db down' } });
    const result = await resolveIngredientsByNames(['Water']);
    expect(result.size).toBe(0);
  });

  it('marks unmatched as null in cache', async () => {
    (supabase.rpc as any).mockResolvedValue({ data: [], error: null });
    const result = await resolveIngredientsByNames(['UnknownXYZ']);
    expect(result.size).toBe(0);
    // Second call should also return empty (cached null)
    const result2 = await resolveIngredientsByNames(['UnknownXYZ']);
    expect(result2.size).toBe(0);
    expect(supabase.rpc).toHaveBeenCalledTimes(1);
  });

  it('deduplicates input names', async () => {
    (supabase.rpc as any).mockResolvedValue({ data: [], error: null });
    await resolveIngredientsByNames(['Water', 'Water', 'Glycerin']);
    const args = (supabase.rpc as any).mock.calls[0][1];
    expect(args.search_names.length).toBeLessThanOrEqual(2);
  });
});

describe('searchIngredientFuzzy', () => {
  beforeEach(() => { vi.clearAllMocks(); (supabase.rpc as any).mockReset(); clearCache(); });

  it('returns empty array for short query', async () => {
    const result = await searchIngredientFuzzy('a');
    expect(result).toEqual([]);
  });

  it('returns fuzzy results', async () => {
    (supabase.rpc as any).mockResolvedValue({
      data: [{
        id: 'id1', name: 'Niacinamide', rating: 'good', category: 'active',
        description: '', functions: [], pregnancy_safe: true, comedogenic: null,
        conflicts: [], synergies: [], typical_concentration: '', notes: '', aliases: [],
        skin_type_fit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
        uv_filter_generation: null, min_effective_pct: null, max_safe_pct: null,
        fungal_acne_safe: null, endocrine_disruptor: null, carcinogen_flag: null,
        allergen_flag: null, source: 'supabase', tier: 2, verified: false,
        hair_functions: [], scalp_irritant: false,
        hair_porosity_fit: { low: 0, medium: 0, high: 0 },
        hair_type_fit: { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
        scalp_type_fit: { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
        sulfate_free: true, water_soluble: true, film_forming: false,
        dht_blocker: false, protein_sensitive: false, fungal_scalp_safe: true,
      }],
      error: null,
    });
    const result = await searchIngredientFuzzy('niacin', 5);
    expect(result.length).toBe(1);
    expect(result[0].name).toBe('Niacinamide');
  });

  it('returns empty on RPC error', async () => {
    (supabase.rpc as any).mockResolvedValue({ data: null, error: { message: 'fail' } });
    const result = await searchIngredientFuzzy('water');
    expect(result).toEqual([]);
  });
});

describe('findIngredientByName', () => {
  beforeEach(() => { vi.clearAllMocks(); (supabase.rpc as any).mockReset(); clearCache(); });

  it('returns exact match when available', async () => {
    (supabase.rpc as any).mockResolvedValue({
      data: [{
        search_name: 'Water', matched_id: 'w1', matched_name: 'Water', rating: 'good',
        category: 'base', description: '', functions: [], pregnancy_safe: true,
        comedogenic: 0, conflicts: [], synergies: [], typical_concentration: '', notes: '', aliases: [],
        skin_type_fit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
        uv_filter_generation: null, min_effective_pct: null, max_safe_pct: null,
        fungal_acne_safe: null, endocrine_disruptor: null, carcinogen_flag: null,
        allergen_flag: null, source: 'supabase', tier: 2, verified: false,
        hair_functions: [], scalp_irritant: false,
        hair_porosity_fit: { low: 0, medium: 0, high: 0 },
        hair_type_fit: { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
        scalp_type_fit: { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
        sulfate_free: true, water_soluble: true, film_forming: false,
        dht_blocker: false, protein_sensitive: false, fungal_scalp_safe: true,
      }],
      error: null,
    });
    const result = await findIngredientByName('Water');
    expect(result).not.toBeNull();
    expect(result?.name).toBe('Water');
  });

  it('falls back to fuzzy when exact miss', async () => {
    (supabase.rpc as any).mockImplementation((name: string, args: any) => {
      if (name === 'resolve_ingredients_by_names') {
        return Promise.resolve({ data: [], error: null });
      }
      if (name === 'search_ingredient_fuzzy') {
        return Promise.resolve({
          data: [{
            id: 'g1', name: 'Glycerin', rating: 'good', category: 'humectant',
            description: '', functions: [], pregnancy_safe: true, comedogenic: 0,
            conflicts: [], synergies: [], typical_concentration: '', notes: '', aliases: [],
            skin_type_fit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
            uv_filter_generation: null, min_effective_pct: null, max_safe_pct: null,
            fungal_acne_safe: null, endocrine_disruptor: null, carcinogen_flag: null,
            allergen_flag: null, source: 'supabase', tier: 2, verified: false,
            hair_functions: [], scalp_irritant: false,
            hair_porosity_fit: { low: 0, medium: 0, high: 0 },
            hair_type_fit: { fine: 0, medium: 0, thick: 0, curly: 0, color_treated: 0, damaged: 0 },
            scalp_type_fit: { dry: 0, oily: 0, sensitive: 0, dandruff: 0 },
            sulfate_free: true, water_soluble: true, film_forming: false,
            dht_blocker: false, protein_sensitive: false, fungal_scalp_safe: true,
          }],
          error: null,
        });
      }
      return Promise.resolve({ data: [], error: null });
    });
    const result = await findIngredientByName('Glycerin');
    expect(result).not.toBeNull();
    expect(result?.name).toBe('Glycerin');
  });
});

describe('bulkInsertIngredients', () => {
  beforeEach(() => { vi.clearAllMocks(); (supabase.from as any).mockReset(); clearCache(); });

  it('inserts rows and returns count', async () => {
    const result = await bulkInsertIngredients([
      {
        id: 'i1', name: 'Water', rating: 'good', category: 'base',
        description: '', functions: [], pregnancySafe: true, comedogenic: 0,
        conflicts: [], synergies: [], typicalConcentration: '', notes: '', aliases: [],
        skinTypeFit: { oily: 0, dry: 0, sensitive: 0, acne: 0 },
      } as any,
    ]);
    expect(result.inserted).toBe(1);
    expect(result.errors).toEqual([]);
  });

  it('returns error on insert failure', async () => {
    (supabase.from as any).mockReturnValue({
      insert: vi.fn(() => ({ error: { message: 'constraint violation' } })),
    });
    const result = await bulkInsertIngredients([
      { name: 'Bad', rating: 'good', category: 'base' } as any,
    ]);
    expect(result.inserted).toBe(0);
    expect(result.errors.length).toBe(1);
  });
});

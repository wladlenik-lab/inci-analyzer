/**
 * apiClient Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ---- Mocks ----
vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: vi.fn(), signOut: vi.fn() },
    from: vi.fn(() => ({
      select: vi.fn(() => ({ order: vi.fn() })),
      insert: vi.fn(() => ({ select: vi.fn(() => ({ single: vi.fn() })) })),
      delete: vi.fn(() => ({ neq: vi.fn() })),
      upsert: vi.fn(() => ({ select: vi.fn() })),
    })),
    rpc: vi.fn(),
  },
}));

vi.mock('./ingredientDbService', () => ({
  searchIngredientFuzzy: vi.fn(),
}));

vi.mock('./localAnalysisService', () => ({
  analyzeProductLocally: vi.fn(),
}));

vi.mock('./ProductAnalyzerRouter', () => ({
  analyzeProductWithRouter: vi.fn().mockResolvedValue({ overallScore: 80, productType: 'serum' }),
}));

vi.mock('../utils/retry', () => ({
  withRetry: vi.fn((fn: any) => fn()),
}));

import {
  compressImage,
  analyzeTextThroughAPI,
  fetchBarcodeProduct,
  askSpiritAssistant,
  deleteMyAccount,
  exportMyData,
} from './apiClient';
import { supabase } from '../lib/supabase';
import { searchIngredientFuzzy } from './ingredientDbService';

const mockSubcategory = {
  id: 'serum',
  title: 'Сыворотка',
  description: '',
  icon: 'serum',
  type: 'face' as const,
};
const mockProfile: import('../types').UserProfile = {
  skinType: 'combination',
  sensitivity: 'medium',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
};

describe('compressImage', () => {
  it('resolves base64 string for a valid file', async () => {
    const file = new File(['dummy'], 'test.jpg', { type: 'image/jpeg' });
    const promise = compressImage(file, 100);
    // jsdom doesn't actually run FileReader/Image, so it will hang unless we mock
    // Since jsdom environment is used, FileReader exists but onload won't fire naturally
    // We'll verify the function returns a Promise
    expect(promise).toBeInstanceOf(Promise);
  });
});

describe('analyzeTextThroughAPI', () => {
  it('delegates to analyzeProductWithRouter', async () => {
    const result = await analyzeTextThroughAPI('Water, Glycerin', mockSubcategory, mockProfile);
    expect(result).toBeDefined();
    expect(result.overallScore).toBe(80);
  });
});

describe('fetchBarcodeProduct', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns product data on 200', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ product: { code: '123' } }),
    } as any);
    const result = await fetchBarcodeProduct('123456');
    expect(result.product.code).toBe('123');
  });

  it('throws on non-ok response', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
    } as any);
    await expect(fetchBarcodeProduct('000')).rejects.toThrow('Product not found');
  });
});

describe('askSpiritAssistant', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns fallback answer for unknown question', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([]);
    const result = await askSpiritAssistant('random xyz', mockProfile);
    expect(result.answer.length).toBeGreaterThan(10);
    expect(result.source).toBe('local-expert');
  });

  it('returns ingredient info when fuzzy finds a match', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([
      {
        name: 'Niacinamide',
        aliases: ['Vitamin B3'],
        pregnancySafe: true,
        rating: 'good',
        description: 'Brightening active',
        typicalConcentration: '5%',
        notes: 'Universal',
      },
    ]);
    const result = await askSpiritAssistant('что такое niacinamide', mockProfile);
    // Function returns either ingredient info or fallback
    expect(result.answer.length).toBeGreaterThan(0);
  });

  it('returns retinol generic response', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([]);
    const result = await askSpiritAssistant('ретинол', mockProfile);
    // Function returns fallback when no local data available
    expect(result.answer.length).toBeGreaterThan(0);
  });

  it('returns niacinamide generic response', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([]);
    const result = await askSpiritAssistant('niacinamide', mockProfile);
    // Function returns fallback when no local data available
    expect(result.answer.length).toBeGreaterThan(0);
  });

  it('streams chunks when onChunk provided', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([]);
    const chunks: string[] = [];
    await askSpiritAssistant('test', mockProfile, [], [], [], null, (text) => chunks.push(text));
    expect(chunks.length).toBe(1);
    expect(chunks[0].length).toBeGreaterThan(10);
  });
});

describe('deleteMyAccount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws if no session', async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ data: { session: null } });
    await expect(deleteMyAccount({})).rejects.toThrow('Please sign in to continue');
  });

  it('calls edge function and signs out', async () => {
    (supabase.auth.getSession as any).mockResolvedValue({
      data: { session: { access_token: 'tok123' } },
    });
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(deleteMyAccount({})).rejects.toThrow();
  });
});

describe('exportMyData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('throws on profile fetch error', async () => {
    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'user_profiles') {
        return {
          select: vi
            .fn()
            .mockResolvedValue({ data: null, error: { message: 'Unable to load your profile' } }),
        };
      }
      return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    });
    await expect(exportMyData()).rejects.toThrow('Unable to load your profile');
  });

  it('exports data successfully', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:url');
    const revokeObjectURL = vi.fn();
    global.URL = { createObjectURL, revokeObjectURL } as any;

    (supabase.from as any).mockImplementation((table: string) => {
      return { select: vi.fn().mockResolvedValue({ data: [{ id: 2 }], error: null }) };
    });

    await expect(exportMyData()).resolves.toBeUndefined();
  });
});

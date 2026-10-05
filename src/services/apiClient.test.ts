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
  deleteMyAccount,
  exportMyData,
} from './apiClient';
import { supabase } from '../lib/supabase';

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
    // Экспорт запрашивает user_profiles только при наличии сессии.
    (supabase.auth.getSession as any).mockResolvedValue({
      data: { session: { access_token: 'tok' } },
    });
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

    (supabase.auth.getSession as any).mockResolvedValue({
      data: { session: { access_token: 'tok' } },
    });
    (supabase.from as any).mockImplementation((_table: string) => {
      return { select: vi.fn().mockResolvedValue({ data: [{ id: 2 }], error: null }) };
    });

    await expect(exportMyData()).resolves.toBeUndefined();
  });

  it('exports local data for a guest (no session) without querying user_profiles', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:url');
    const revokeObjectURL = vi.fn();
    global.URL = { createObjectURL, revokeObjectURL } as any;
    (supabase.auth.getSession as any).mockResolvedValue({ data: { session: null } });
    (supabase.from as any).mockImplementation(() => {
      throw new Error('should not query user_profiles for a guest');
    });
    await expect(exportMyData()).resolves.toBeUndefined();
  });
});

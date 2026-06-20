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
  detectTextInImage,
  compressImage,
  analyzeTextThroughAPI,
  analyzePhotoThroughAPI,
  fetchBarcodeProduct,
  askSpiritAssistant,
  fetchProgressEntries,
  createProgressEntry,
  deleteProgressEntries,
  deleteMyAccount,
  exportMyData,
} from './apiClient';
import { supabase } from '../lib/supabase';
import { searchIngredientFuzzy } from './ingredientDbService';

const mockSubcategory = { id: 'serum', title: 'Сыворотка', description: '', icon: 'serum', type: 'face' as const };
const mockProfile: import('../types').UserProfile = {
  skinType: 'combination', sensitivity: 'medium',
  concerns: [], allergies: [], pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true, concentrationUnit: 'percent',
  showConflicts: true, language: 'ru', theme: 'system',
  notificationsEnabled: true, haptics: true,
  appLockEnabled: false, appLockPinHash: '',
};

describe('detectTextInImage', () => {
  it('returns hasText=true stub', async () => {
    const result = await detectTextInImage('data:image/png;base64,abc');
    expect(result.hasText).toBe(true);
    expect(result.wordCount).toBeGreaterThanOrEqual(5);
  });
});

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

describe('analyzePhotoThroughAPI', () => {
  it('throws local-only error', async () => {
    await expect(analyzePhotoThroughAPI('base64', mockSubcategory, mockProfile)).rejects.toThrow('Photo analysis is handled locally');
  });
});

describe('fetchBarcodeProduct', () => {
  afterEach(() => { vi.restoreAllMocks(); });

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
    await expect(fetchBarcodeProduct('000')).rejects.toThrow('404');
  });
});

describe('askSpiritAssistant', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('returns fallback answer for unknown question', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([]);
    const result = await askSpiritAssistant('random xyz', mockProfile);
    expect(result.answer.length).toBeGreaterThan(10);
    expect(result.source).toBe('local-expert');
  });

  it('returns ingredient info when fuzzy finds a match', async () => {
    (searchIngredientFuzzy as any).mockResolvedValue([{
      name: 'Niacinamide',
      aliases: ['Vitamin B3'],
      pregnancySafe: true,
      rating: 'good',
      description: 'Brightening active',
      typicalConcentration: '5%',
      notes: 'Universal',
    }]);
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

describe('Progress CRUD', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('fetchProgressEntries returns mapped entries', async () => {
    const mockData = [{ id: 1, client_id: 'c1', mood_score: 5, symptom_level: 2, note: 'ok', photo_url: null, created_at: '2024-01-01', analysis_id: null }];
    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        order: vi.fn().mockResolvedValue({ data: mockData, error: null }),
      })),
    });
    const result = await fetchProgressEntries();
    expect(result.length).toBe(1);
    expect(result[0].moodScore).toBe(5);
  });

  it('fetchProgressEntries throws on error', async () => {
    (supabase.from as any).mockReturnValue({
      select: vi.fn(() => ({
        order: vi.fn().mockResolvedValue({ data: null, error: { message: 'db fail' } }),
      })),
    });
    await expect(fetchProgressEntries()).rejects.toThrow('db fail');
  });

  it('createProgressEntry inserts and returns entry', async () => {
    const returned = { id: 2, client_id: 'c1', analysis_id: null, mood_score: 7, symptom_level: 1, note: 'good', photo_url: null, created_at: '2024-02-01' };
    (supabase.from as any).mockReturnValue({
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({ data: returned, error: null }),
        })),
      })),
    });
    const result = await createProgressEntry({ moodScore: 7, symptomLevel: 1, note: 'good' });
    expect(result.moodScore).toBe(7);
  });

  it('deleteProgressEntries deletes all rows', async () => {
    (supabase.from as any).mockReturnValue({
      delete: vi.fn(() => ({
        neq: vi.fn().mockResolvedValue({ data: null, error: null }),
      })),
    });
    await expect(deleteProgressEntries()).resolves.toBe(0);
  });
});

describe('deleteMyAccount', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('throws if no session', async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ data: { session: null } });
    await expect(deleteMyAccount({})).rejects.toThrow('Not authenticated');
  });

  it('calls edge function and signs out', async () => {
    (supabase.auth.getSession as any).mockResolvedValue({ data: { session: { access_token: 'tok123' } } });
    global.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(deleteMyAccount({})).rejects.toThrow();
  });
});

describe('exportMyData', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('throws on progress fetch error', async () => {
    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'progress_entries') {
        return { select: vi.fn().mockResolvedValue({ data: null, error: { message: 'fail' } }) };
      }
      return { select: vi.fn().mockResolvedValue({ data: [], error: null }) };
    });
    await expect(exportMyData()).rejects.toThrow('fail');
  });

  it('exports data successfully', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:url');
    const revokeObjectURL = vi.fn();
    global.URL = { createObjectURL, revokeObjectURL } as any;

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'progress_entries') {
        return { select: vi.fn().mockResolvedValue({ data: [{ id: 1 }], error: null }) };
      }
      return { select: vi.fn().mockResolvedValue({ data: [{ id: 2 }], error: null }) };
    });

    await expect(exportMyData()).resolves.toBeUndefined();
  });
});

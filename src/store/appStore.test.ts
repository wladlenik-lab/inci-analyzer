/**
 * appStore (Zustand) Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ---- Mocks ----
const mockLocalStorage: Record<string, string> = {};
Object.defineProperty(window, 'localStorage', {
  value: {
    getItem: (key: string) => mockLocalStorage[key] ?? null,
    setItem: (key: string, value: string) => { mockLocalStorage[key] = value; },
    removeItem: (key: string) => { delete mockLocalStorage[key]; },
  },
  writable: true,
});

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getUser: vi.fn(), getSession: vi.fn(), signOut: vi.fn() },
    from: vi.fn(() => ({
      select: vi.fn(() => ({ eq: vi.fn(), order: vi.fn(), single: vi.fn() })),
      insert: vi.fn(() => ({ select: vi.fn(() => ({ single: vi.fn() })) })),
      upsert: vi.fn(() => ({ error: null })),
      delete: vi.fn(() => ({ neq: vi.fn() })),
    })),
  },
}));

vi.mock('../services/offlineQueue', () => ({
  offlineQueue: {
    addItem: vi.fn(),
    clearQueue: vi.fn(),
    isOnline: vi.fn().mockReturnValue(true),
  },
}));

vi.mock('../services/profileSyncService', () => ({
  saveProfileToSupabase: vi.fn().mockResolvedValue({ success: true }),
  loadProfileFromSupabase: vi.fn().mockResolvedValue(null),
  syncProfile: vi.fn(),
}));

vi.mock('../services/analysisDb', () => ({
  initAnalysisDB: vi.fn().mockResolvedValue(undefined),
  saveAnalysis: vi.fn().mockResolvedValue(undefined),
  getAnalysis: vi.fn().mockResolvedValue(null),
  getAllMeta: vi.fn().mockResolvedValue([]),
  deleteAnalysis: vi.fn().mockResolvedValue(undefined),
  deleteAllAnalyses: vi.fn().mockResolvedValue(undefined),
  pruneEntries: vi.fn().mockResolvedValue([]),
  migrateFromLocalStorage: vi.fn().mockResolvedValue(undefined),
  toMeta: (r: any) => ({
    id: r.id,
    date: r.date,
    productType: r.productType,
    productTypeRu: r.productTypeRu ?? '',
    overallScore: r.overallScore,
    algorithmVerdict: r.algorithmVerdict ?? '',
    rawComposition: r.rawComposition ?? '',
  }),
}));

import { useAppStore } from './appStore';

describe('appStore — basic actions', () => {
  beforeEach(() => {
    // Reset store to initial state
    const store = useAppStore.getState();
    store.setScreen('home');
    store.clearHistory();
    store.clearCosmeticBag();
    store.updateProfile({
      skinType: 'normal', sensitivity: 'low', concerns: [], allergies: [],
      pregnancy: false, strictMode: false, showUnknownIngredients: true,
      concentrationUnit: 'percent', showConflicts: true, language: 'ru',
      theme: 'system', notificationsEnabled: true, haptics: true,
      appLockEnabled: false, appLockPinHash: '', appLockTimeoutMinutes: 0,
    });
    store.setAccount(null);
    store.setCurrentAnalysis(null);
    store.acceptPrivacyPolicy('v0');
    // remove toasts
    store.toasts.forEach((t) => store.removeToast(t.id));
  });

  it('default screen is home', () => {
    expect(useAppStore.getState().currentScreen).toBe('home');
  });

  it('setScreen changes screen', () => {
    useAppStore.getState().setScreen('profile');
    expect(useAppStore.getState().currentScreen).toBe('profile');
  });

  it('completeOnboarding sets onboardingCompleted', () => {
    useAppStore.getState().completeOnboarding();
    expect(useAppStore.getState().onboardingCompleted).toBe(true);
    expect(useAppStore.getState().currentScreen).toBe('home');
    expect(useAppStore.getState().privacyAccepted).toBe(true);
  });

  it('selectCategory sets category and screen', () => {
    useAppStore.getState().selectCategory('face');
    expect(useAppStore.getState().selectedCategory).toBe('face');
    expect(useAppStore.getState().currentScreen).toBe('subcategory');
  });

  it('selectSubcategory sets subcategory and screen', () => {
    const sub = { id: 'serum', title: 'Сыворотка', description: '', icon: 'serum', type: 'face' as const };
    useAppStore.getState().selectSubcategory(sub);
    expect(useAppStore.getState().selectedSubcategory).toEqual(sub);
    expect(useAppStore.getState().currentScreen).toBe('input');
  });

  it('saveAnalysis adds to historyMeta', () => {
    const analysis = { id: 'a1', date: new Date().toISOString(), productType: 'serum', productTypeRu: 'Сыворотка', overallScore: 8 } as any;
    useAppStore.getState().saveAnalysis(analysis);
    expect(useAppStore.getState().historyMeta.length).toBe(1);
    expect(useAppStore.getState().historyMeta[0].id).toBe('a1');
  });

  it('saveAnalysis does not duplicate same id', () => {
    const analysis = { id: 'a1', date: new Date().toISOString(), productType: 'serum', productTypeRu: 'Сыворотка', overallScore: 8 } as any;
    useAppStore.getState().saveAnalysis(analysis);
    useAppStore.getState().saveAnalysis(analysis);
    expect(useAppStore.getState().historyMeta.length).toBe(1);
  });

  it('deleteAnalysis removes by id', () => {
    const a1 = { id: 'a1', date: new Date().toISOString(), productType: 'serum', productTypeRu: 'Сыворотка', overallScore: 8 } as any;
    const a2 = { id: 'a2', date: new Date().toISOString(), productType: 'cream', productTypeRu: 'Крем', overallScore: 7 } as any;
    useAppStore.getState().saveAnalysis(a1);
    useAppStore.getState().saveAnalysis(a2);
    useAppStore.getState().deleteAnalysis('a1');
    expect(useAppStore.getState().historyMeta.length).toBe(1);
    expect(useAppStore.getState().historyMeta[0].id).toBe('a2');
  });

  it('clearHistory empties historyMeta', () => {
    const analysis = { id: 'a1', date: new Date().toISOString(), productType: 'serum', productTypeRu: 'Сыворотка', overallScore: 8 } as any;
    useAppStore.getState().saveAnalysis(analysis);
    useAppStore.getState().clearHistory();
    expect(useAppStore.getState().historyMeta.length).toBe(0);
  });

  it('updateProfile merges updates', () => {
    useAppStore.getState().updateProfile({ skinType: 'oily' });
    expect(useAppStore.getState().profile.skinType).toBe('oily');
  });

  it('addToast and removeToast', () => {
    useAppStore.getState().addToast('Hello', 'info', 3000);
    expect(useAppStore.getState().toasts.length).toBe(1);
    const id = useAppStore.getState().toasts[0].id;
    useAppStore.getState().removeToast(id);
    expect(useAppStore.getState().toasts.length).toBe(0);
  });

  it('acceptPrivacyPolicy sets flags', () => {
    useAppStore.getState().acceptPrivacyPolicy('v2');
    expect(useAppStore.getState().privacyAccepted).toBe(true);
    expect(useAppStore.getState().privacyVersion).toBe('v2');
  });
});

function resetBagAndScenarios() {
  useAppStore.setState({
    cosmeticBag: [],
    scenarios: [],
    activeScenarioId: null,
    profile: { ...useAppStore.getState().profile, cosmeticBag: [] },
  });
}

const makeItem = (id: string, timeOfDay: any = 'am'): any => ({
  id, name: `Product ${id}`, timeOfDay, addedAt: new Date().toISOString(),
});

describe('appStore — cosmetic bag', () => {
  beforeEach(() => {
    resetBagAndScenarios();
    useAppStore.getState().ensureDefaultScenario();
  });

  it('addToCosmeticBag', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    expect(useAppStore.getState().cosmeticBag.length).toBe(1);
  });

  it('replaceWizardPlaceholders removes old placeholders and adds new items', () => {
    useAppStore.getState().addToCosmeticBag({ ...makeItem('real'), isPlaceholder: false } as any);
    useAppStore.getState().addToCosmeticBag({ ...makeItem('old-ph'), isPlaceholder: true } as any);
    useAppStore.getState().replaceWizardPlaceholders([
      { ...makeItem('new-ph-1'), isPlaceholder: true } as any,
      { ...makeItem('new-ph-2'), isPlaceholder: true } as any,
    ]);
    const bag = useAppStore.getState().cosmeticBag;
    expect(bag.length).toBe(3);
    expect(bag.some((i) => i.id === 'real')).toBe(true);
    expect(bag.some((i) => i.id === 'old-ph')).toBe(false);
    expect(bag.filter((i) => i.isPlaceholder).length).toBe(2);
  });

  it('removeFromCosmeticBag', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().addToCosmeticBag(makeItem('c2'));
    useAppStore.getState().removeFromCosmeticBag('c1');
    expect(useAppStore.getState().cosmeticBag.length).toBe(1);
    expect(useAppStore.getState().cosmeticBag[0].id).toBe('c2');
  });

  it('updateCosmeticBag', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().updateCosmeticBag('c1', { name: 'Updated' });
    expect(useAppStore.getState().cosmeticBag[0].name).toBe('Updated');
  });

  it('moveItemTimeOfDay simple move', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1', 'am'));
    useAppStore.getState().moveItemTimeOfDay('c1', 'pm');
    expect(useAppStore.getState().cosmeticBag[0].timeOfDay).toBe('pm');
  });

  it('duplicateCosmeticBagItem', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().duplicateCosmeticBagItem('c1');
    expect(useAppStore.getState().cosmeticBag.length).toBe(2);
    expect(useAppStore.getState().cosmeticBag[1].name).toContain('копия');
  });

  it('archiveCosmeticBagItem', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().archiveCosmeticBagItem('c1');
    expect((useAppStore.getState().cosmeticBag[0] as any).archived).toBe(true);
  });

  it('clearCosmeticBag empties active scenario items only', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().clearCosmeticBag();
    expect(useAppStore.getState().cosmeticBag.length).toBe(0);
    expect(useAppStore.getState().scenarios.length).toBe(1);
    expect(useAppStore.getState().scenarios[0].items.length).toBe(0);
  });
});

describe('appStore — scenarios', () => {
  beforeEach(() => {
    resetBagAndScenarios();
    useAppStore.getState().ensureDefaultScenario();
  });

  it('createScenario switches to a new empty routine', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().createScenario('Travel');
    expect(useAppStore.getState().scenarios.length).toBe(2);
    expect(useAppStore.getState().cosmeticBag.length).toBe(0);
    expect(useAppStore.getState().activeScenarioId).toBe(
      useAppStore.getState().scenarios[1].id,
    );
  });

  it('switchScenario loads selected routine products', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().createScenario('Travel');
    useAppStore.getState().addToCosmeticBag(makeItem('c2'));
    const travelId = useAppStore.getState().activeScenarioId!;
    const defaultId = useAppStore.getState().scenarios[0].id;

    useAppStore.getState().switchScenario(defaultId);
    expect(useAppStore.getState().cosmeticBag.map((i) => i.id)).toEqual(['c1']);

    useAppStore.getState().switchScenario(travelId);
    expect(useAppStore.getState().cosmeticBag.map((i) => i.id)).toEqual(['c2']);
  });

  it('deleteScenario removes routine and keeps at least one default', () => {
    useAppStore.getState().createScenario('Travel');
    const travelId = useAppStore.getState().activeScenarioId!;
    useAppStore.getState().deleteScenario(travelId);
    expect(useAppStore.getState().scenarios.length).toBe(1);
    expect(useAppStore.getState().scenarios[0].name).toBe('Основная');
  });

  it('updateScenario renames routine', () => {
    const id = useAppStore.getState().activeScenarioId!;
    useAppStore.getState().updateScenario(id, { name: 'Gym' });
    expect(useAppStore.getState().scenarios[0].name).toBe('Gym');
  });
});

describe('appStore — subscription', () => {
  it('setSubscriptionTier', () => {
    useAppStore.getState().setSubscriptionTier('premium', '2025-12-31');
    expect(useAppStore.getState().subscriptionTier).toBe('premium');
    expect(useAppStore.getState().subscriptionExpiry).toBe('2025-12-31');
  });
});

describe('appStore — analysis', () => {
  it('setCurrentAnalysis', () => {
    const analysis = { id: 'x1', overallScore: 9 } as any;
    useAppStore.getState().setCurrentAnalysis(analysis);
    expect(useAppStore.getState().currentAnalysis?.overallScore).toBe(9);
  });
});

describe('appStore — auth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('onLogin sets authenticated', async () => {
    const store = useAppStore.getState();
    await store.onLogin('token', { id: 'u1' });
    expect(useAppStore.getState().isAuthenticated).toBe(true);
  });
});

/**
 * appStore (Zustand) Tests
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// ---- Mocks ----
const mockLocalStorage: Record<string, string> = {};
Object.defineProperty(window, 'localStorage', {
  value: {
    getItem: (key: string) => mockLocalStorage[key] ?? null,
    setItem: (key: string, value: string) => {
      mockLocalStorage[key] = value;
    },
    removeItem: (key: string) => {
      delete mockLocalStorage[key];
    },
  },
  writable: true,
});

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getUser: vi.fn(), getSession: vi.fn(), signOut: vi.fn() },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn().mockResolvedValue({ data: null }),
          single: vi.fn(),
        })),
        order: vi.fn(),
        single: vi.fn(),
      })),
      insert: vi.fn(() => ({ select: vi.fn(() => ({ single: vi.fn() })) })),
      upsert: vi.fn(() => ({ error: null })),
      delete: vi.fn(() => ({ neq: vi.fn() })),
    })),
  },
}));

vi.mock('../services/profileSyncService', async (importOriginal) => ({
  toSyncPayload: (await importOriginal<typeof import('../services/profileSyncService')>())
    .toSyncPayload,
  saveProfileToSupabase: vi.fn().mockResolvedValue({ success: true, revision: 1 }),
  loadProfileFromSupabase: vi.fn().mockResolvedValue({ status: 'not-found' }),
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
  setAnalysisOwner: vi.fn(),
  adoptUnownedAnalyses: vi.fn().mockResolvedValue(0),
  toMeta: (r: any) => ({
    id: r.id,
    date: r.date,
    productType: r.productType,
    productTypeRu: r.productTypeRu ?? '',
    name: r.productName,
    overallScore: r.overallScore,
    algorithmVerdict: r.algorithmVerdict ?? '',
    rawComposition: r.rawComposition ?? '',
  }),
}));

import { useAppStore, migrateV4ToV5, concernsToGoals } from './appStore';
import { supabase } from '../lib/supabase';
import { loadProfileFromSupabase, saveProfileToSupabase } from '../services/profileSyncService';
import {
  saveAnalysis as idbSave,
  getAnalysis as idbGet,
  getAllMeta as idbGetAllMeta,
  deleteAnalysis as idbDelete,
  deleteAllAnalyses as idbDeleteAll,
  pruneEntries as idbPrune,
  setAnalysisOwner,
  adoptUnownedAnalyses,
} from '../services/analysisDb';

describe('appStore — basic actions', () => {
  beforeEach(async () => {
    // Reset store to initial state
    const store = useAppStore.getState();
    store.setScreen('home');
    (idbGetAllMeta as any).mockResolvedValue([]);
    await store.clearHistory();
    store.clearCosmeticBag();
    store.updateProfile({
      skinType: 'normal',
      sensitivity: 'low',
      concerns: [],
      allergies: [],
      pregnancy: false,
      strictMode: false,
      // Сброс тестов — не «осознанный выбор пользователя»: держим профиль
      // неперсонализированным, если конкретный тест не включил флаг сам.
      personalized: false,
      showUnknownIngredients: true,
      concentrationUnit: 'percent',
      showConflicts: true,
      language: 'ru',
      theme: 'system',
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
    const sub = {
      id: 'serum',
      title: 'Сыворотка',
      description: '',
      icon: 'serum',
      type: 'face' as const,
    };
    useAppStore.getState().selectSubcategory(sub);
    expect(useAppStore.getState().selectedSubcategory).toEqual(sub);
    expect(useAppStore.getState().currentScreen).toBe('input');
  });

  it('saveAnalysis adds to historyMeta', async () => {
    const analysis = {
      id: 'a1',
      date: new Date().toISOString(),
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      overallScore: 8,
    } as any;
    (idbGetAllMeta as any).mockResolvedValueOnce([
      {
        id: 'a1',
        date: analysis.date,
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        overallScore: 8,
        algorithmVerdict: '',
        rawComposition: '',
      },
    ]);
    await useAppStore.getState().saveAnalysis(analysis);
    expect(useAppStore.getState().historyMeta.length).toBe(1);
    expect(useAppStore.getState().historyMeta[0].id).toBe('a1');
  });

  it('saveAnalysis does not duplicate same id', async () => {
    const analysis = {
      id: 'a1',
      date: new Date().toISOString(),
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      overallScore: 8,
    } as any;
    (idbGetAllMeta as any).mockResolvedValueOnce([
      {
        id: 'a1',
        date: analysis.date,
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        overallScore: 8,
        algorithmVerdict: '',
        rawComposition: '',
      },
    ]);
    (idbGetAllMeta as any).mockResolvedValueOnce([
      {
        id: 'a1',
        date: analysis.date,
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        overallScore: 8,
        algorithmVerdict: '',
        rawComposition: '',
      },
    ]);
    await useAppStore.getState().saveAnalysis(analysis);
    await useAppStore.getState().saveAnalysis(analysis);
    expect(useAppStore.getState().historyMeta.length).toBe(1);
  });

  it('deleteAnalysis removes by id', async () => {
    const a1 = {
      id: 'a1',
      date: new Date().toISOString(),
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      overallScore: 8,
    } as any;
    const a2 = {
      id: 'a2',
      date: new Date().toISOString(),
      productType: 'cream',
      productTypeRu: 'Крем',
      overallScore: 7,
    } as any;
    (idbGetAllMeta as any).mockResolvedValueOnce([
      {
        id: 'a1',
        date: a1.date,
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        overallScore: 8,
        algorithmVerdict: '',
        rawComposition: '',
      },
    ]);
    (idbGetAllMeta as any).mockResolvedValueOnce([
      {
        id: 'a1',
        date: a1.date,
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        overallScore: 8,
        algorithmVerdict: '',
        rawComposition: '',
      },
      {
        id: 'a2',
        date: a2.date,
        productType: 'cream',
        productTypeRu: 'Крем',
        overallScore: 7,
        algorithmVerdict: '',
        rawComposition: '',
      },
    ]);
    await useAppStore.getState().saveAnalysis(a1);
    await useAppStore.getState().saveAnalysis(a2);
    await useAppStore.getState().deleteAnalysis('a1');
    expect(useAppStore.getState().historyMeta.length).toBe(1);
    expect(useAppStore.getState().historyMeta[0].id).toBe('a2');
  });

  it('clearHistory empties historyMeta', async () => {
    const analysis = {
      id: 'a1',
      date: new Date().toISOString(),
      productType: 'serum',
      productTypeRu: 'Сыворотка',
      overallScore: 8,
    } as any;
    (idbGetAllMeta as any).mockResolvedValueOnce([
      {
        id: 'a1',
        date: analysis.date,
        productType: 'serum',
        productTypeRu: 'Сыворотка',
        overallScore: 8,
        algorithmVerdict: '',
        rawComposition: '',
      },
    ]);
    await useAppStore.getState().saveAnalysis(analysis);
    await useAppStore.getState().clearHistory();
    expect(useAppStore.getState().historyMeta.length).toBe(0);
  });

  it('updateProfile merges updates', () => {
    useAppStore.getState().updateProfile({ skinType: 'oily' });
    expect(useAppStore.getState().profile.skinType).toBe('oily');
  });

  it('осознанный выбор типа кожи включает profile.personalized (и зеркало в сторе)', () => {
    useAppStore.getState().updateProfile({ skinType: 'dry' });
    expect(useAppStore.getState().profile.personalized).toBe(true);
    expect(useAppStore.getState().profilePersonalized).toBe(true);
  });

  it('прочие правки профиля сами по себе персонализацию не включают', () => {
    useAppStore.getState().updateProfile({ theme: 'dark' });
    expect(useAppStore.getState().profile.personalized).toBe(false);
    expect(useAppStore.getState().profilePersonalized).toBe(false);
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
  id,
  name: `Product ${id}`,
  timeOfDay,
  addedAt: new Date().toISOString(),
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
    useAppStore
      .getState()
      .replaceWizardPlaceholders([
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

  it('unarchiveCosmeticBagItem restores archived=false and keeps timeOfDay as shelf', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().archiveCosmeticBagItem('c1');
    expect(useAppStore.getState().cosmeticBag[0].archived).toBe(true);
    useAppStore.getState().unarchiveCosmeticBagItem('c1');
    expect(useAppStore.getState().cosmeticBag[0].archived).toBe(false);
    // timeOfDay stays "shelf" — the user must explicitly move it back to AM/PM.
    expect(useAppStore.getState().cosmeticBag[0].timeOfDay).toBe('shelf');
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
    expect(useAppStore.getState().activeScenarioId).toBe(useAppStore.getState().scenarios[1].id);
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

  /** Шторка «Куда добавить?» создаёт карточку и тут же пишет в неё средство. */
  it('createScenario returns the id of the card it activated', () => {
    const id = useAppStore.getState().createScenario('Travel');
    expect(useAppStore.getState().activeScenarioId).toBe(id);
    expect(useAppStore.getState().scenarios.at(-1)!.id).toBe(id);
  });

  it('addItemToCard writes into a non-active card and leaves the open one alone', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    const defaultId = useAppStore.getState().scenarios[0].id;
    const travelId = useAppStore.getState().createScenario('Travel');
    useAppStore.getState().switchScenario(defaultId);

    useAppStore.getState().addItemToCard(travelId, makeItem('c2'));

    // Открытая карточка не изменилась, а чужая получила средство.
    expect(useAppStore.getState().cosmeticBag.map((i) => i.id)).toEqual(['c1']);
    useAppStore.getState().switchScenario(travelId);
    expect(useAppStore.getState().cosmeticBag.map((i) => i.id)).toEqual(['c2']);
  });

  it('addItemToCard on the active card appends to the open bag', () => {
    const id = useAppStore.getState().activeScenarioId!;
    useAppStore.getState().addItemToCard(id, makeItem('c9'));
    expect(useAppStore.getState().cosmeticBag.map((i) => i.id)).toEqual(['c9']);
    expect(useAppStore.getState().scenarios[0].items.map((i) => i.id)).toEqual(['c9']);
  });

  it('addItemToCard with an unknown id changes nothing', () => {
    useAppStore.getState().addToCosmeticBag(makeItem('c1'));
    useAppStore.getState().addItemToCard('no-such-card', makeItem('c2'));
    expect(useAppStore.getState().cosmeticBag.map((i) => i.id)).toEqual(['c1']);
  });
});

describe('appStore — subscription', () => {
  it('setSubscriptionTier', () => {
    useAppStore.getState().setSubscriptionTier('premium', '2025-12-31');
    expect(useAppStore.getState().subscriptionTier).toBe('premium');
    expect(useAppStore.getState().subscriptionExpiry).toBe('2025-12-31');
  });

  it('mirrors premium status into account.isPremium so consumers of either source agree', () => {
    useAppStore.getState().setAccount({
      id: 1,
      email: 'test@example.com',
      authProvider: 'email',
      isPremium: false,
      createdAt: '2024-01-01',
    });
    expect(useAppStore.getState().account!.isPremium).toBe(false);

    useAppStore.getState().setSubscriptionTier('premium', '2099-12-31');
    expect(useAppStore.getState().account!.isPremium).toBe(true);

    useAppStore.getState().setSubscriptionTier('free');
    expect(useAppStore.getState().account!.isPremium).toBe(false);
  });

  it('does not crash when account is null (guest user)', () => {
    useAppStore.getState().setAccount(null);
    useAppStore.getState().setSubscriptionTier('premium');
    expect(useAppStore.getState().account).toBeNull();
    expect(useAppStore.getState().subscriptionTier).toBe('premium');
    useAppStore.getState().setSubscriptionTier('free');
  });
});

describe('persist migration v4 → v5 (routine cards)', () => {
  const v4Scenario = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    name: `Card ${id}`,
    items: [
      { id: `i-${id}`, name: `Item ${id}`, addedAt: '2026-01-01T00:00:00.000Z', timeOfDay: 'am' },
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
    ...extra,
  });

  it('enriches every scenario with goals/manualOverrides/autoAssembledAt', () => {
    const v4Payload = {
      scenarios: [v4Scenario('a'), v4Scenario('b')],
      activeScenarioId: 'a',
      cosmeticBag: [],
      profile: { concerns: ['acne', 'dryness'] },
    };
    const migrated = migrateV4ToV5(v4Payload) as any;

    // active (default) card inherits profile.concerns → goals
    expect(migrated.scenarios[0].goals).toEqual(['acne', 'hydration']);
    // non-default card gets empty goals
    expect(migrated.scenarios[1].goals).toEqual([]);
    for (const card of migrated.scenarios) {
      expect(card.manualOverrides).toEqual({});
      expect(card.autoAssembledAt).toBeUndefined();
      expect(card.items).toHaveLength(1); // items stay card-owned
    }
  });

  it('drops unknown concerns and dedupes goals', () => {
    expect(concernsToGoals(['wrinkles_magic', 'acne', 'oiliness'])).toEqual(['acne']);
    expect(concernsToGoals(undefined)).toEqual([]);
    expect(concernsToGoals(['anti_aging', 'aging'])).toEqual(['antiaging']);
  });

  it('uses the first scenario as default when activeScenarioId is missing', () => {
    const migrated = migrateV4ToV5({
      scenarios: [v4Scenario('first'), v4Scenario('second')],
      activeScenarioId: null,
      profile: { concerns: ['barrier'] },
    }) as any;
    expect(migrated.scenarios[0].goals).toEqual(['barrier_repair']);
    expect(migrated.scenarios[1].goals).toEqual([]);
  });

  it('handles empty scenarios payload', () => {
    const migrated = migrateV4ToV5({ scenarios: [], profile: { concerns: ['acne'] } }) as any;
    expect(migrated.scenarios).toEqual([]);
  });

  it('preserves existing goals and manualOverrides', () => {
    const migrated = migrateV4ToV5({
      scenarios: [
        v4Scenario('a', {
          goals: ['firming'],
          manualOverrides: { serum: 'item-x' },
          autoAssembledAt: '2026-05-05T00:00:00.000Z',
        }),
      ],
      activeScenarioId: 'a',
      profile: { concerns: ['acne'] },
    }) as any;
    expect(migrated.scenarios[0].goals).toEqual(['firming']);
    expect(migrated.scenarios[0].manualOverrides).toEqual({ serum: 'item-x' });
    expect(migrated.scenarios[0].autoAssembledAt).toBe('2026-05-05T00:00:00.000Z');
  });
});

describe('appStore — routine card actions', () => {
  beforeEach(() => {
    resetBagAndScenarios();
    useAppStore.getState().ensureDefaultScenario();
  });

  it('createScenario accepts optional goals', () => {
    useAppStore.getState().createScenario('Glow', ['brightening', 'hydration']);
    const created = useAppStore.getState().scenarios.at(-1)!;
    expect(created.goals).toEqual(['brightening', 'hydration']);
    expect(created.manualOverrides).toEqual({});
  });

  it('createScenario defaults goals to []', () => {
    useAppStore.getState().createScenario('Plain');
    expect(useAppStore.getState().scenarios.at(-1)!.goals).toEqual([]);
  });

  it('setCardGoals replaces goals', () => {
    const id = useAppStore.getState().activeScenarioId!;
    useAppStore.getState().setCardGoals(id, ['acne', 'soothing']);
    expect(useAppStore.getState().scenarios[0].goals).toEqual(['acne', 'soothing']);
  });

  it('setCardOverride merges slot → itemId', () => {
    const id = useAppStore.getState().activeScenarioId!;
    useAppStore.getState().setCardOverride(id, 'cleanser', 'item-1');
    useAppStore.getState().setCardOverride(id, 'serum', 'item-2');
    expect(useAppStore.getState().scenarios[0].manualOverrides).toEqual({
      cleanser: 'item-1',
      serum: 'item-2',
    });
  });

  it('clearCardOverrides resets overrides', () => {
    const id = useAppStore.getState().activeScenarioId!;
    useAppStore.getState().setCardOverride(id, 'cleanser', 'item-1');
    useAppStore.getState().clearCardOverrides(id);
    expect(useAppStore.getState().scenarios[0].manualOverrides).toEqual({});
  });

  it('markCardAssembled stamps autoAssembledAt', () => {
    const id = useAppStore.getState().activeScenarioId!;
    expect(useAppStore.getState().scenarios[0].autoAssembledAt).toBeUndefined();
    useAppStore.getState().markCardAssembled(id);
    const stamp = useAppStore.getState().scenarios[0].autoAssembledAt;
    expect(typeof stamp).toBe('string');
    expect(new Date(stamp!).getTime()).not.toBeNaN();
  });

  it('card actions are no-ops for unknown ids', () => {
    const before = useAppStore.getState().scenarios;
    useAppStore.getState().setCardOverride('missing', 'slot', 'item');
    useAppStore.getState().setCardGoals('missing', ['acne']);
    expect(useAppStore.getState().scenarios).toEqual(before);
  });
});

describe('appStore — analysis', () => {
  it('setCurrentAnalysis', () => {
    const analysis = { id: 'x1', overallScore: 9 } as any;
    useAppStore.getState().setCurrentAnalysis(analysis);
    expect(useAppStore.getState().currentAnalysis?.overallScore).toBe(9);
  });
});

describe('appStore — history reliability and owner isolation', () => {
  const meta = (id: string) => ({
    id,
    date: new Date().toISOString(),
    productType: 'serum',
    productTypeRu: 'Сыворотка',
    overallScore: 8,
    algorithmVerdict: '',
    rawComposition: '',
  });

  beforeEach(() => {
    vi.clearAllMocks();
    (idbGetAllMeta as any).mockResolvedValue([]);
    (idbPrune as any).mockResolvedValue([]);
    useAppStore.setState({ historyMeta: [], currentAnalysis: null, toasts: [] });
  });

  it('saveAnalysis reports failure and does not advertise an unsaved record', async () => {
    useAppStore.setState({ historyMeta: [meta('keep')] });
    (idbSave as any).mockRejectedValueOnce(new Error('quota'));
    const ok = await useAppStore.getState().saveAnalysis({ id: 'new' } as any);
    expect(ok).toBe(false);
    expect(useAppStore.getState().historyMeta.map((m) => m.id)).toEqual(['keep']);
    expect(useAppStore.getState().toasts.some((t) => t.type === 'error')).toBe(true);
  });

  it('deleteAnalysis reports failure and keeps the record visible', async () => {
    useAppStore.setState({ historyMeta: [meta('keep')] });
    (idbDelete as any).mockRejectedValueOnce(new Error('quota'));
    const ok = await useAppStore.getState().deleteAnalysis('keep');
    expect(ok).toBe(false);
    expect(useAppStore.getState().historyMeta.map((m) => m.id)).toEqual(['keep']);
  });

  it('clearHistory reports failure and keeps the record visible', async () => {
    useAppStore.setState({ historyMeta: [meta('keep')] });
    (idbDeleteAll as any).mockRejectedValueOnce(new Error('quota'));
    const ok = await useAppStore.getState().clearHistory();
    expect(ok).toBe(false);
    expect(useAppStore.getState().historyMeta.map((m) => m.id)).toEqual(['keep']);
  });

  it('loadAnalysis clears a stale current analysis when the record is missing', async () => {
    useAppStore.setState({ currentAnalysis: { id: 'stale' } as any });
    (idbGet as any).mockResolvedValueOnce(null);
    const result = await useAppStore.getState().loadAnalysis('missing');
    expect(result).toBeNull();
    expect(useAppStore.getState().currentAnalysis).toBeNull();
  });

  it('initHistoryFromDB prunes before reading metadata', async () => {
    const order: string[] = [];
    (idbPrune as any).mockImplementationOnce(async () => {
      order.push('prune');
      return [];
    });
    (idbGetAllMeta as any).mockImplementationOnce(async () => {
      order.push('meta');
      return [];
    });
    await useAppStore.getState().initHistoryFromDB();
    expect(order).toEqual(['prune', 'meta']);
  });

  it('hydration scopes history to the account and adopts legacy unowned records', async () => {
    (supabase.auth.getUser as any).mockResolvedValueOnce({
      data: { user: { id: 'user-1' } },
      error: null,
    });
    (loadProfileFromSupabase as any).mockResolvedValueOnce({ status: 'not-found' });
    (idbGetAllMeta as any).mockResolvedValue([meta('account-record')]);
    await useAppStore.getState().hydrateFromBackend();
    expect(setAnalysisOwner).toHaveBeenCalledWith('user-1');
    expect(adoptUnownedAnalyses).toHaveBeenCalled();
    expect(useAppStore.getState().historyMeta.map((m) => m.id)).toEqual(['account-record']);
  });

  it('logout returns to the guest bucket without erasing device data', async () => {
    (supabase.auth.signOut as any).mockResolvedValueOnce({ error: null });
    (idbGetAllMeta as any).mockResolvedValueOnce([meta('guest-record')]);
    await useAppStore.getState().onLogout();
    expect(setAnalysisOwner).toHaveBeenCalledWith(null);
    expect(idbDeleteAll).not.toHaveBeenCalled();
    expect(useAppStore.getState().historyMeta.map((m) => m.id)).toEqual(['guest-record']);
    expect(useAppStore.getState().currentAnalysis).toBeNull();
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

describe('appStore — persist hydration race (skipHydration)', () => {
  const STORAGE_KEY = 'inci-analyzer-storage';
  const seededItem = {
    id: 'seed-item-1',
    name: 'Seeded Serum',
    productType: 'serum',
    ingredients: [{ name: 'Niacinamide' }],
    rawComposition: 'Aqua, Niacinamide',
    addedAt: '2026-01-01T00:00:00.000Z',
    timeOfDay: 'am',
  };
  const seedPayload = {
    state: {
      onboardingCompleted: true,
      historyMeta: [],
      profile: {
        firstName: 'Seed',
        lastName: 'User',
        skinType: 'oily',
        concerns: ['acne'],
        language: 'ru',
      },
      privacyAccepted: true,
      privacyAcceptedDate: '2026-01-01T00:00:00.000Z',
      privacyVersion: '1.0',
      cosmeticBag: [seededItem],
      scenarios: [
        {
          id: 'seed-scenario',
          name: 'Основная',
          items: [seededItem],
          goals: ['acne'],
          manualOverrides: {},
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      activeScenarioId: 'seed-scenario',
      subscriptionTier: 'free',
      subscriptionExpiry: null,
    },
    version: 5,
  };

  afterEach(() => {
    delete mockLocalStorage[STORAGE_KEY];
  });

  it('does not auto-hydrate on import: seed stays unread until rehydrate()', () => {
    mockLocalStorage[STORAGE_KEY] = JSON.stringify(seedPayload);
    expect(useAppStore.persist.hasHydrated()).toBe(false);
    // The seeded bag item must NOT leak into the in-memory state implicitly.
    expect(useAppStore.getState().cosmeticBag.some((i) => i.id === 'seed-item-1')).toBe(false);
  });

  it('early writes before rehydrate do not clobber the seed; rehydrate restores it', async () => {
    mockLocalStorage[STORAGE_KEY] = JSON.stringify(seedPayload);

    // Simulate the app's early writers firing before hydration completes
    // (initHistoryFromDB / completeOnboarding / ensureDefaultScenario chain).
    useAppStore.getState().updateProfile({ skinType: 'normal', firstName: '' });
    useAppStore.getState().ensureDefaultScenario();

    // The in-memory defaults must NOT reach localStorage...
    expect(JSON.parse(mockLocalStorage[STORAGE_KEY])).toEqual(seedPayload);

    await useAppStore.persist.rehydrate();
    expect(useAppStore.persist.hasHydrated()).toBe(true);

    // ...and after hydration the seeded payload wins over the defaults.
    const s = useAppStore.getState();
    expect(s.onboardingCompleted).toBe(true);
    expect(s.cosmeticBag.map((i) => i.id)).toEqual(['seed-item-1']);
    expect(s.profile.firstName).toBe('Seed');
    expect(s.profile.skinType).toBe('oily');
    expect(s.scenarios.map((sc) => sc.id)).toEqual(['seed-scenario']);
    expect(s.activeScenarioId).toBe('seed-scenario');

    // After hydration, writes are persisted normally again.
    useAppStore.getState().updateProfile({ firstName: 'AfterHydration' });
    const persisted = JSON.parse(mockLocalStorage[STORAGE_KEY]);
    expect(persisted.state.profile.firstName).toBe('AfterHydration');
    // Single-copy persistence: when scenarios exist, items are persisted once
    // inside scenarios[0].items instead of triple-serialized into cosmeticBag / profile.
    expect(persisted.state.scenarios[0].items.map((i: any) => i.id)).toEqual(['seed-item-1']);
    expect(persisted.state.cosmeticBag).toEqual([]);
    expect(persisted.state.profile.cosmeticBag).toBeUndefined();
  });

  it('corrupted payload: rehydrate resolves without throwing', async () => {
    mockLocalStorage[STORAGE_KEY] = '{not-json';
    await expect(Promise.resolve(useAppStore.persist.rehydrate())).resolves.toBeUndefined();
  });

  it('corrupted payload: битый payload удаляется, запись разблокируется (fix rehydrate-gate)', async () => {
    mockLocalStorage[STORAGE_KEY] = '{not-json';
    await useAppStore.persist.rehydrate();

    // Битый payload удалён (clearStorage в onRehydrateStorage при ошибке)
    expect(mockLocalStorage[STORAGE_KEY]).toBeUndefined();

    // Запись больше не заблокирована forever
    useAppStore.getState().updateProfile({ firstName: 'Recovered' });
    expect(mockLocalStorage[STORAGE_KEY]).toBeDefined();
    expect(JSON.parse(mockLocalStorage[STORAGE_KEY]).state.profile.firstName).toBe('Recovered');
  });
});

describe('appStore — hydrateFromBackend merge', () => {
  const cloudItem = {
    id: 'cloud-1',
    name: 'Cloud Cream',
    productType: 'cream' as const,
    ingredients: [],
    addedAt: '2026-01-01T00:00:00.000Z',
    timeOfDay: 'am',
  };
  const localItem = {
    id: 'local-1',
    name: 'Local Serum',
    productType: 'serum' as const,
    ingredients: [],
    addedAt: '2026-01-02T00:00:00.000Z',
    timeOfDay: 'pm' as const,
  };
  const orphanItem = {
    id: 'orphan-1',
    name: 'Guest Mist',
    productType: 'other' as const,
    ingredients: [],
    scenarios: [],
    addedAt: '2026-01-03T00:00:00.000Z',
    timeOfDay: 'am' as const,
  };

  beforeEach(() => {
    (supabase.auth.getUser as any).mockResolvedValueOnce({ data: { user: { id: 'u1' } } });
    // Первый вход гостя: устройство с этим аккаунтом ещё не синхронизировалось.
    useAppStore.setState({ localOwnerId: null, syncedFingerprint: null, syncedRevision: 0 });
  });

  it('merged bag пишется и в cosmeticBag, и в profile.cosmeticBag (иначе re-sync затирает облако)', async () => {
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 1,
      profile: { cosmeticBag: [cloudItem] },
    });
    useAppStore.setState({
      cosmeticBag: [localItem],
      scenarios: [],
      activeScenarioId: null,
    });

    await useAppStore.getState().hydrateFromBackend();

    const s = useAppStore.getState();
    expect(s.cosmeticBag.map((i) => i.name).sort()).toEqual(['Cloud Cream', 'Local Serum']);
    // profile.cosmeticBag обязан совпадать с merged bag
    expect(s.profile.cosmeticBag).toEqual(s.cosmeticBag);
  });

  it('orphan-предметы без карточек прицепляются к активной карточке, а не теряются', async () => {
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 1,
      profile: {
        cosmeticBag: [],
        routineCards: [
          {
            id: 'srv-card',
            name: 'Основная',
            items: [cloudItem],
            goals: ['hydration'],
            manualOverrides: {},
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });
    useAppStore.setState({
      cosmeticBag: [orphanItem],
      scenarios: [],
      activeScenarioId: null,
    });

    await useAppStore.getState().hydrateFromBackend();

    const s = useAppStore.getState();
    expect(s.scenarios).toHaveLength(1);
    expect(s.scenarios[0].items.map((i) => i.name).sort()).toEqual(['Cloud Cream', 'Guest Mist']);
    expect(s.cosmeticBag.map((i) => i.name).sort()).toEqual(['Cloud Cream', 'Guest Mist']);
    expect(s.profile.cosmeticBag).toEqual(s.cosmeticBag);
  });

  it('не мержит и не отправляет локальную копию при ошибке чтения облака', async () => {
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'error',
      error: 'network offline',
    });
    (saveProfileToSupabase as any).mockClear();
    useAppStore.setState({
      cosmeticBag: [localItem],
      scenarios: [],
      activeScenarioId: null,
    });

    await useAppStore.getState().hydrateFromBackend();

    expect(useAppStore.getState().cosmeticBag).toEqual([localItem]);
    expect(saveProfileToSupabase).not.toHaveBeenCalled();
  });

  it('keeps two different bag items that share a display name (stable id merge)', async () => {
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 1,
      profile: { cosmeticBag: [{ ...cloudItem, name: 'SPF 50' }] },
    });
    useAppStore.setState({
      cosmeticBag: [{ ...localItem, name: 'SPF 50' }],
      scenarios: [],
      activeScenarioId: null,
    });
    await useAppStore.getState().hydrateFromBackend();
    expect(
      useAppStore
        .getState()
        .cosmeticBag.map((i) => i.id)
        .sort(),
    ).toEqual(['cloud-1', 'local-1']);
  });
});

describe('appStore — правки без сети и смена аккаунта', () => {
  const item = (id: string) => ({
    id,
    name: id,
    productType: 'cream' as const,
    ingredients: [],
    addedAt: '2026-01-01T00:00:00.000Z',
    timeOfDay: 'am' as const,
  });
  const card = (...ids: string[]) => ({
    id: 'card-1',
    name: 'Основная',
    items: ids.map(item),
    createdAt: '2026-01-01T00:00:00.000Z',
    goals: [],
    manualOverrides: {},
  });
  const serverHas = (revision: number, ...ids: string[]) =>
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision,
      profile: { skinType: 'dry', personalized: true, routineCards: [card(...ids)] },
    });
  const ids = () => useAppStore.getState().cosmeticBag.map((i) => i.id);
  const hydrateAs = async (id: string) => {
    (supabase.auth.getUser as any).mockResolvedValueOnce({ data: { user: { id } } });
    await useAppStore.getState().hydrateFromBackend();
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    // Следующее сохранение управляется в каждом тесте; по умолчанию сеть есть.
    (saveProfileToSupabase as any).mockResolvedValue({ success: true, revision: 6 });
    useAppStore.setState({
      profile: useAppStore.getInitialState().profile,
      isAuthenticated: true,
      cosmeticBag: [],
      scenarios: [],
      activeScenarioId: null,
      localOwnerId: null,
      syncedFingerprint: null,
      syncedRevision: 0,
    });
    serverHas(5, 'a', 'b');
    await hydrateAs('u1');
    expect(ids()).toEqual(['a', 'b']);
    (saveProfileToSupabase as any).mockClear();
  });

  // Правка сохраняется с задержкой в полсекунды: без сброса таймер одного теста
  // срабатывал бы внутри следующего. Потеря сессии его снимает.
  afterEach(() => useAppStore.getState().onSessionLost());

  it('правка, не доехавшая до сервера, переживает повторную гидратацию', async () => {
    useAppStore.getState().addToCosmeticBag(item('offline') as any);
    serverHas(5, 'a', 'b');
    await hydrateAs('u1');
    expect(ids()).toEqual(['a', 'b', 'offline']);
    expect(saveProfileToSupabase).toHaveBeenCalledTimes(1);
  });

  it('удалённое на другом устройстве не воскресает', async () => {
    serverHas(6, 'a');
    await hydrateAs('u1');
    expect(ids()).toEqual(['a']);
    expect(saveProfileToSupabase).not.toHaveBeenCalled();
  });

  it('правки с двух устройств — вопрос человеку, а не тихая потеря', async () => {
    useAppStore.getState().addToCosmeticBag(item('mine') as any);
    serverHas(6, 'a', 'theirs');
    await hydrateAs('u1');
    expect(useAppStore.getState().profileSyncStatus).toBe('conflict');
    expect(ids()).toContain('mine');
  });

  it('косметичка прежнего аккаунта не попадает к новому', async () => {
    useAppStore.getState().addToCosmeticBag(item('secret') as any);
    serverHas(1, 'z');
    await hydrateAs('u2');
    expect(ids()).toEqual(['z']);
    expect(useAppStore.getState().localOwnerId).toBe('u2');
    expect(saveProfileToSupabase).not.toHaveBeenCalled();
  });

  it('истёкшая сессия снимает права, но не стирает данные', async () => {
    useAppStore.setState({ account: { isAdmin: true } as any, subscriptionTier: 'premium' });
    await useAppStore.getState().onSessionLost();
    const s = useAppStore.getState();
    expect([s.isAuthenticated, s.account, s.subscriptionTier]).toEqual([false, null, 'free']);
    expect(ids()).toEqual(['a', 'b']);
  });

  it('выход в соседней вкладке стирает профиль и здесь', async () => {
    mockLocalStorage['inci-signed-out'] = '1';
    await useAppStore.getState().onSessionLost();
    delete mockLocalStorage['inci-signed-out'];
    expect(ids()).toEqual([]);
    expect(useAppStore.getState().localOwnerId).toBeNull();
  });

  it('ответ, устаревший в пути, не откатывает сохранённую правку', async () => {
    useAppStore.getState().addToCosmeticBag(item('new') as any);
    await useAppStore.getState().syncProfileToBackend();
    serverHas(5, 'a', 'b');
    await hydrateAs('u1');
    expect(ids()).toEqual(['a', 'b', 'new']);
    expect(useAppStore.getState().profileSyncRevision).toBe(6);
  });

  it('средство, добавленное во время досчёта составов, не теряется', async () => {
    const raw = { ...item('raw'), ingredients: [], rawComposition: 'Aqua, Glycerin' };
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 6,
      profile: { skinType: 'dry', routineCards: [{ ...card(), items: [raw] }] },
    });
    await hydrateAs('u1');
    useAppStore.getState().addToCosmeticBag(item('added') as any);
    await vi.waitFor(
      () => expect(useAppStore.getState().cosmeticBag[0].ingredients.length).toBe(2),
      { timeout: 15_000 },
    );
    expect(ids()).toEqual(['raw', 'added']);
    expect(useAppStore.getState().scenarios[0].items.map((i) => i.id)).toEqual(['raw', 'added']);
  });

  it('ответы гостя, которых нет на сервере, отправляются при первом входе', async () => {
    useAppStore.setState({ localOwnerId: null, syncedFingerprint: null, syncedRevision: 0 });
    useAppStore.setState((s) => ({ profile: { ...s.profile, hairType: 'dry' as any } }));
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 7,
      profile: { skinType: 'dry', personalized: true, hairType: null, routineCards: [card('a')] },
    });
    useAppStore.setState({ cosmeticBag: [], scenarios: [], activeScenarioId: null });
    await hydrateAs('u1');
    await vi.waitFor(() => expect(saveProfileToSupabase).toHaveBeenCalledTimes(1));
    expect((saveProfileToSupabase as any).mock.calls[0][0].hairType).toBe('dry');
  });

  it('аллергены и проблемы кожи гостя переживают вход и уезжают на сервер', async () => {
    useAppStore.setState((s) => ({
      ...{ cosmeticBag: [], scenarios: [], activeScenarioId: null },
      ...{ localOwnerId: null, syncedFingerprint: null, syncedRevision: 0 },
      profile: { ...s.profile, allergies: ['linalool'], concerns: ['acne'] as any },
    }));
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 7,
      profile: {
        ...{ skinType: 'dry', personalized: true, concerns: [], hairConcerns: [] },
        allergies: ['limonene'],
        routineCards: [card('a')],
      },
    });
    await hydrateAs('u1');
    await vi.waitFor(() => expect(saveProfileToSupabase).toHaveBeenCalledTimes(1));
    const [sent] = (saveProfileToSupabase as any).mock.calls[0];
    expect(sent.allergies).toEqual(['limonene', 'linalool']);
    expect(sent.concerns).toEqual(['acne']);
  });

  it('вход без новых ответов ничего не отправляет: незаполненные поля — не разница', async () => {
    useAppStore.setState({
      ...{ cosmeticBag: [], scenarios: [], activeScenarioId: null },
      ...{ localOwnerId: null, syncedFingerprint: null, syncedRevision: 0 },
    });
    useAppStore.setState((s) => ({
      profile: { ...s.profile, firstName: '', age: undefined, hairType: undefined },
    }));
    const empty = { age: null, hairType: null, hairThickness: null, scalpType: null, gender: null };
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 7,
      profile: { skinType: 'dry', personalized: true, ...empty, routineCards: [card('a')] },
    });
    await hydrateAs('u1');
    await new Promise((done) => setTimeout(done, 700));
    expect(saveProfileToSupabase).not.toHaveBeenCalled();
    expect(useAppStore.getState().syncedFingerprint).not.toBeNull();
  });

  it('два одновременных запроса гидратации идут в сервер один раз', async () => {
    (supabase.auth.getUser as any).mockResolvedValueOnce({ data: { user: { id: 'u1' } } });
    serverHas(5, 'a', 'b');
    (loadProfileFromSupabase as any).mockClear();
    const { hydrateFromBackend } = useAppStore.getState();
    await Promise.all([hydrateFromBackend(), hydrateFromBackend()]);
    expect(loadProfileFromSupabase).toHaveBeenCalledTimes(1);
  });
});

describe('appStore — profile sync contract', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (saveProfileToSupabase as any).mockResolvedValue({ success: true, revision: 2 });
    useAppStore.setState({
      isAuthenticated: true,
      profileSyncStatus: 'idle',
      profileSyncRevision: 1,
      profileSyncError: null,
    });
  });

  it('syncs with the current revision and records success', async () => {
    const result = await useAppStore.getState().syncProfileToBackend();
    expect(saveProfileToSupabase).toHaveBeenCalledWith(expect.any(Object), expect.any(Array), 1);
    expect(result).toEqual({ success: true, revision: 2 });
    expect(useAppStore.getState().profileSyncStatus).toBe('synced');
    expect(useAppStore.getState().profileSyncRevision).toBe(2);
  });

  it('records a conflict and stops auto-sync until resolved', async () => {
    (saveProfileToSupabase as any).mockResolvedValueOnce({
      success: false,
      conflict: true,
      revision: 9,
      error: 'changed elsewhere',
    });
    const result = await useAppStore.getState().syncProfileToBackend();
    expect(result.success).toBe(false);
    expect(useAppStore.getState().profileSyncStatus).toBe('conflict');
    expect(useAppStore.getState().profileSyncRevision).toBe(9);
  });

  it('resolveProfileConflict(server) reloads the cloud profile', async () => {
    (loadProfileFromSupabase as any).mockResolvedValueOnce({
      status: 'success',
      revision: 12,
      profile: { skinType: 'dry', cosmeticBag: [], routineCards: [] },
    });
    useAppStore.setState({ profileSyncStatus: 'conflict' });
    await useAppStore.getState().resolveProfileConflict('server');
    expect(useAppStore.getState().profile.skinType).toBe('dry');
    expect(useAppStore.getState().profileSyncStatus).toBe('synced');
    expect(useAppStore.getState().profileSyncRevision).toBe(12);
  });

  it('scenario creation schedules a profile sync', async () => {
    vi.useFakeTimers();
    useAppStore.setState({ scenarios: [], activeScenarioId: null, cosmeticBag: [] });
    useAppStore.getState().createScenario('Travel');
    expect(saveProfileToSupabase).not.toHaveBeenCalled();
    vi.advanceTimersByTime(600);
    await Promise.resolve();
    expect(saveProfileToSupabase).toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('appStore — SEC-04: тариф не персистится и сбрасывается при logout', () => {
  const STORAGE_KEY = 'inci-analyzer-storage';

  beforeEach(async () => {
    delete mockLocalStorage[STORAGE_KEY];
    useAppStore.getState().setSubscriptionTier('free');
    // Разрешаем persist-запись (гейт rehydrateSettled) детерминированно.
    await useAppStore.persist.rehydrate();
  });

  afterEach(() => {
    delete mockLocalStorage[STORAGE_KEY];
    useAppStore.getState().setSubscriptionTier('free');
  });

  it('partialize не пишет subscriptionTier/subscriptionExpiry в localStorage', () => {
    useAppStore.getState().setSubscriptionTier('premium', '2099-12-31');
    useAppStore.getState().updateProfile({ firstName: 'PersistProbe' });
    const persisted = JSON.parse(mockLocalStorage[STORAGE_KEY]);
    expect(persisted.state.subscriptionTier).toBeUndefined();
    expect(persisted.state.subscriptionExpiry).toBeUndefined();
    expect(persisted.version).toBeGreaterThanOrEqual(8);
  });

  it('onLogout сбрасывает premium до free и очищает expiry', async () => {
    (supabase.auth.signOut as any).mockResolvedValueOnce({ error: null });
    useAppStore.getState().setSubscriptionTier('premium', '2099-12-31');
    await useAppStore.getState().onLogout();
    expect(useAppStore.getState().subscriptionTier).toBe('free');
    expect(useAppStore.getState().subscriptionExpiry).toBeNull();
  });

  it('миграция v7→v8 стирает персистнутый premium (DevTools-подделка)', async () => {
    mockLocalStorage[STORAGE_KEY] = JSON.stringify({
      state: {
        onboardingCompleted: true,
        profile: { language: 'ru' },
        subscriptionTier: 'premium',
        subscriptionExpiry: '2099-12-31',
      },
      version: 7,
    });
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().subscriptionTier).toBe('free');
    expect(useAppStore.getState().subscriptionExpiry).toBeNull();
  });

  it('merge вырезает тариф даже из слотки текущей версии (защита в глубину)', async () => {
    mockLocalStorage[STORAGE_KEY] = JSON.stringify({
      state: {
        onboardingCompleted: true,
        profile: { language: 'ru' },
        subscriptionTier: 'premium',
        subscriptionExpiry: '2099-12-31',
      },
      version: 8,
    });
    await useAppStore.persist.rehydrate();
    expect(useAppStore.getState().subscriptionTier).toBe('free');
    expect(useAppStore.getState().subscriptionExpiry).toBeNull();
  });
});

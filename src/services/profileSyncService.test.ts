/**
 * profileSyncService Tests — routine_cards (Phase 2) + format converters
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const upsertMock = vi.fn().mockResolvedValue({ error: null });
const updateEqMock = vi.fn().mockResolvedValue({ error: null });
const updateMock = vi.fn((payload: any) => ({ eq: updateEqMock }));
const singleMock = vi.fn();

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'u-1' } } }),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({ single: singleMock })),
      })),
      upsert: upsertMock,
      update: updateMock,
    })),
  },
}));

import {
  toSupabaseFormat,
  toSupabasePhase2Format,
  fromSupabaseFormat,
  scenarioToRoutineCard,
  routineCardToScenario,
  saveProfileToSupabase,
  loadProfileFromSupabase,
} from './profileSyncService';
import type { RoutineScenario, UserProfile } from '../types';

const baseProfile: UserProfile = {
  skinType: 'normal',
  sensitivity: 'low',
  concerns: ['acne'],
  pregnancy: false,
  strictMode: false,
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
};

const makeScenario = (overrides: Partial<RoutineScenario> = {}): RoutineScenario => ({
  id: 'card-1',
  name: 'Основная',
  items: [
    {
      id: 'item-1',
      name: 'Serum',
      productType: 'serum',
      ingredients: [],
      addedAt: '2026-01-01T00:00:00.000Z',
      timeOfDay: 'am',
    },
  ],
  createdAt: '2026-01-01T00:00:00.000Z',
  goals: ['hydration'],
  manualOverrides: { cleanser: 'item-1' },
  ...overrides,
});

describe('toSupabaseFormat', () => {
  it('maps profile fields to snake_case', () => {
    const row = toSupabaseFormat(baseProfile);
    expect(row.skin_type).toBe('normal');
    expect(row.concerns).toEqual(['acne']);
    expect(row.show_unknown_ingredients).toBe(true);
  });

  it('never includes phase-2 columns (analysis_focus/routine_cards) even with scenarios', () => {
    const row = toSupabaseFormat(baseProfile, [makeScenario()]);
    expect(row.routine_cards).toBeUndefined();
    expect(row.analysis_focus).toBeUndefined();
    expect(JSON.stringify(row)).not.toContain('routine_cards');
    expect(JSON.stringify(row)).not.toContain('analysis_focus');
  });

  it('leaves routine_cards undefined when no scenarios are passed (column untouched)', () => {
    const row = toSupabaseFormat(baseProfile);
    expect(row.routine_cards).toBeUndefined();
    // undefined keys must not survive JSON serialization
    expect(JSON.stringify(row)).not.toContain('routine_cards');
  });
});

describe('toSupabasePhase2Format', () => {
  it('includes routine_cards and analysis_focus', () => {
    const row = toSupabasePhase2Format({ ...baseProfile, analysisFocus: 'anti-age' }, [makeScenario()]);
    expect(row.analysis_focus).toBe('anti-age');
    expect(row.routine_cards).toHaveLength(1);
    expect(row.routine_cards[0]).toMatchObject({
      id: 'card-1',
      name: 'Основная',
      goals: ['hydration'],
      manualOverrides: { cleanser: 'item-1' },
    });
    expect(row.routine_cards[0].items).toHaveLength(1);
  });

  it('omits keys that are not provided', () => {
    const row = toSupabasePhase2Format(baseProfile);
    expect(row.analysis_focus).toBeUndefined();
    expect(row.routine_cards).toBeUndefined();
    expect(Object.keys(row)).toHaveLength(0);
  });
});

describe('fromSupabaseFormat', () => {
  it('parses routine_cards with defaults for missing fields', () => {
    const profile = fromSupabaseFormat({
      skin_type: 'oily',
      routine_cards: [
        {
          id: 'card-9',
          name: 'Travel',
          createdAt: '2026-02-02T00:00:00.000Z',
          items: [],
        },
      ],
    });
    expect(profile.skinType).toBe('oily');
    expect(profile.routineCards).toHaveLength(1);
    expect(profile.routineCards![0]).toMatchObject({
      id: 'card-9',
      goals: [],
      manualOverrides: {},
      items: [],
    });
  });

  it('returns routineCards undefined when column is missing or empty', () => {
    expect(fromSupabaseFormat({}).routineCards).toBeUndefined();
    expect(fromSupabaseFormat({ routine_cards: [] }).routineCards).toBeUndefined();
  });

  it('skips malformed card entries without id', () => {
    const profile = fromSupabaseFormat({
      routine_cards: [{ name: 'no-id' }, { id: 'ok', name: 'ok' }],
    });
    expect(profile.routineCards!.map((c) => c.id)).toEqual(['ok']);
  });

  it('keeps server nulls as undefined instead of product defaults (merge `?? local` must win)', () => {
    const profile = fromSupabaseFormat({
      skin_type: 'oily',
      app_lock_timeout_minutes: null,
      color_treated: null,
      app_lock_enabled: null,
      haptics: null,
      strict_mode: null,
      language: null,
    });
    expect(profile.skinType).toBe('oily');
    expect(profile.appLockTimeoutMinutes).toBeUndefined();
    expect(profile.colorTreated).toBeUndefined();
    expect(profile.appLockEnabled).toBeUndefined();
    expect(profile.haptics).toBeUndefined();
    expect(profile.strictMode).toBeUndefined();
    expect(profile.language).toBeUndefined();
  });
});

describe('scenario ↔ routine card converters', () => {
  it('round-trips a full card', () => {
    const scenario = makeScenario({ autoAssembledAt: '2026-03-03T00:00:00.000Z' });
    const card = scenarioToRoutineCard(scenario);
    expect(routineCardToScenario(card)).toEqual(scenario);
  });

  it('normalizes a legacy card without goals/overrides', () => {
    const scenario = routineCardToScenario({
      id: 'legacy',
      name: 'Legacy',
      createdAt: '2025-01-01T00:00:00.000Z',
      items: [],
    } as any);
    expect(scenario.goals).toEqual([]);
    expect(scenario.manualOverrides).toEqual({});
    expect(scenario.autoAssembledAt).toBeUndefined();
  });

  it('filters out unknown goals from server JSONB (future/legacy versions)', () => {
    const scenario = routineCardToScenario({
      id: 'future',
      name: 'Future',
      createdAt: '2026-01-01T00:00:00.000Z',
      items: [],
      goals: ['hydration', 'glass_skin_2030', 'acne'],
    } as any);
    expect(scenario.goals).toEqual(['hydration', 'acne']);
  });
});

describe('saveProfileToSupabase', () => {
  beforeEach(() => {
    upsertMock.mockClear();
    updateMock.mockClear();
    updateEqMock.mockClear();
    updateEqMock.mockResolvedValue({ error: null });
  });

  it('upserts the base profile WITHOUT phase-2 columns, then updates them separately', async () => {
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()]);
    expect(result.success).toBe(true);

    // 1) Основной upsert — без analysis_focus/routine_cards
    expect(upsertMock).toHaveBeenCalledTimes(1);
    const [upsertPayload] = upsertMock.mock.calls[0];
    expect(upsertPayload.user_id).toBe('u-1');
    expect(upsertPayload.routine_cards).toBeUndefined();
    expect(upsertPayload.analysis_focus).toBeUndefined();

    // 2) Отдельный update с phase-2 колонками
    expect(updateMock).toHaveBeenCalledTimes(1);
    const [updatePayload] = updateMock.mock.calls[0];
    expect(updatePayload.routine_cards).toHaveLength(1);
    expect(updatePayload.routine_cards[0].goals).toEqual(['hydration']);
    expect(updateEqMock).toHaveBeenCalledWith('user_id', 'u-1');
  });

  it('does not send routine_cards when scenarios are omitted', async () => {
    await saveProfileToSupabase(baseProfile);
    const [payload] = upsertMock.mock.calls[0];
    expect(payload.routine_cards).toBeUndefined();
    // phase-2 данных нет — отдельный update не выполняется
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('still succeeds when the phase-2 update fails with "column does not exist" (PGRST204/42703)', async () => {
    updateEqMock.mockResolvedValueOnce({
      error: { code: 'PGRST204', message: 'column routine_cards does not exist' },
    });
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()]);
    expect(result.success).toBe(true);
  });

  it('still succeeds when the phase-2 update fails with any other error (isolated catch)', async () => {
    updateEqMock.mockResolvedValueOnce({
      error: { code: '42501', message: 'permission denied' },
    });
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()]);
    expect(result.success).toBe(true);
  });

  it('fails when the base upsert fails', async () => {
    upsertMock.mockResolvedValueOnce({ error: { message: 'boom' } });
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()]);
    expect(result.success).toBe(false);
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe('loadProfileFromSupabase', () => {
  it('returns parsed routine cards from the server row', async () => {
    singleMock.mockResolvedValueOnce({
      data: {
        skin_type: 'dry',
        cosmetic_bag: [],
        routine_cards: [scenarioToRoutineCard(makeScenario())],
      },
      error: null,
    });
    const profile = await loadProfileFromSupabase();
    expect(profile?.skinType).toBe('dry');
    expect(profile?.routineCards).toHaveLength(1);
    expect(profile?.routineCards![0].goals).toEqual(['hydration']);
  });

  it('returns null for PGRST116 (no profile row yet)', async () => {
    singleMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'PGRST116', message: 'no rows' },
    });
    const profile = await loadProfileFromSupabase();
    expect(profile).toBeNull();
  });
});

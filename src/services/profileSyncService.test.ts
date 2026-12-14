/**
 * profileSyncService Tests — routine_cards (Phase 2) + format converters
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const upsertMock = vi.fn().mockResolvedValue({ error: null });
const updateEqMock = vi.fn().mockResolvedValue({ error: null });
const updateMock = vi.fn((_payload: any) => ({ eq: updateEqMock }));
const singleMock = vi.fn();
const rpcMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ data: { status: 'success', revision: 1 }, error: null }),
);
const getUserMock = vi.hoisted(() =>
  vi.fn().mockResolvedValue({ data: { user: { id: 'u-1' } }, error: null }),
);

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getUser: getUserMock,
    },
    rpc: rpcMock,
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
  toSyncPayload,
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

  it('never includes phase-2 columns (routine_cards) even with scenarios', () => {
    const row = toSupabaseFormat(baseProfile, [makeScenario()]);
    expect(row.routine_cards).toBeUndefined();
    expect(JSON.stringify(row)).not.toContain('routine_cards');
  });

  it('leaves routine_cards undefined when no scenarios are passed (column untouched)', () => {
    const row = toSupabaseFormat(baseProfile);
    expect(row.routine_cards).toBeUndefined();
    // undefined keys must not survive JSON serialization
    expect(JSON.stringify(row)).not.toContain('routine_cards');
  });
});

describe('toSupabasePhase2Format', () => {
  it('includes routine_cards', () => {
    const row = toSupabasePhase2Format(baseProfile, [makeScenario()]);
    expect(row.routine_cards).toHaveLength(1);
    expect((row.routine_cards as any[])[0]).toMatchObject({
      id: 'card-1',
      name: 'Основная',
      goals: ['hydration'],
      manualOverrides: { cleanser: 'item-1' },
    });
    expect((row.routine_cards as any[])[0].items).toHaveLength(1);
  });

  it('omits keys that are not provided', () => {
    const row = toSupabasePhase2Format(baseProfile);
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
      color_treated: null,
      theme: null,
      strict_mode: null,
      language: null,
    });
    expect(profile.skinType).toBe('oily');
    expect(profile.colorTreated).toBeUndefined();
    expect(profile.theme).toBeUndefined();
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

  it('round-trips Stage 3 card fields (comboId, analyzedAt, dayEdits)', () => {
    const scenario = makeScenario({
      comboId: 'combo-1',
      analyzedAt: '2026-04-04T00:00:00.000Z',
      dayEdits: { 2: { eveningKind: 'rest' } },
    });
    const card = scenarioToRoutineCard(scenario);
    expect(card.comboId).toBe('combo-1');
    expect(card.analyzedAt).toBe('2026-04-04T00:00:00.000Z');
    expect(card.dayEdits).toEqual({ 2: { eveningKind: 'rest' } });
    expect(routineCardToScenario(card)).toEqual(scenario);
  });
});

describe('toSyncPayload', () => {
  it('includes the full profile DTO and routine cards in one payload', () => {
    const payload = toSyncPayload({ ...baseProfile, personalized: true }, [makeScenario()]);
    expect(payload.personalized).toBe(true);
    expect(payload.routine_cards).toHaveLength(1);
    expect(payload.cosmetic_bag).toEqual([]);
  });
});

describe('saveProfileToSupabase', () => {
  beforeEach(() => {
    rpcMock.mockClear();
    rpcMock.mockResolvedValue({ data: { status: 'success', revision: 1 }, error: null });
    upsertMock.mockClear();
    updateMock.mockClear();
  });

  it('sends the FULL DTO in one atomic RPC with the expected revision', async () => {
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()], 7);
    expect(result).toEqual({ success: true, revision: 1 });
    expect(rpcMock).toHaveBeenCalledWith('save_user_profile', {
      p_profile: expect.any(Object),
      p_expected_revision: 7,
    });
    const payload = rpcMock.mock.calls[0][1].p_profile;
    expect(payload.skin_type).toBe('normal');
    expect(payload.routine_cards).toHaveLength(1);
    expect(payload.routine_cards[0].goals).toEqual(['hydration']);
    // No separate non-atomic phase-2 write anymore.
    expect(upsertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('returns a conflict with the server revision/profile instead of overwriting', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        status: 'conflict',
        revision: 9,
        profile: { skin_type: 'dry', revision: 9 },
      },
      error: null,
    });
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()], 3);
    expect(result.success).toBe(false);
    if (result.success) throw new Error('expected conflict');
    expect(result.conflict).toBe(true);
    expect(result.revision).toBe(9);
    expect(result.serverProfile?.skinType).toBe('dry');
  });

  it('fails when the RPC returns an error', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()], 0);
    expect(result).toEqual({ success: false, error: 'boom' });
  });

  it('fails when the RPC throws', async () => {
    rpcMock.mockRejectedValueOnce(new Error('network offline'));
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()], 0);
    expect(result).toEqual({ success: false, error: 'network offline' });
  });

  it('fails instead of reporting a local save when authentication lookup fails', async () => {
    getUserMock.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'auth service unavailable' },
    });
    const result = await saveProfileToSupabase(baseProfile, [makeScenario()], 0);
    expect(result).toEqual({ success: false, error: 'auth service unavailable' });
    expect(rpcMock).not.toHaveBeenCalled();
  });
});

describe('loadProfileFromSupabase', () => {
  it('returns parsed routine cards from the server row', async () => {
    singleMock.mockResolvedValueOnce({
      data: {
        skin_type: 'dry',
        cosmetic_bag: [],
        revision: 4,
        routine_cards: [scenarioToRoutineCard(makeScenario())],
      },
      error: null,
    });
    const result = await loadProfileFromSupabase();
    expect(result.status).toBe('success');
    if (result.status !== 'success') throw new Error('expected a loaded profile');
    expect(result.revision).toBe(4);
    expect(result.profile.skinType).toBe('dry');
    expect(result.profile.routineCards).toHaveLength(1);
    expect(result.profile.routineCards![0].goals).toEqual(['hydration']);
  });

  it('distinguishes a missing profile from a read error', async () => {
    singleMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'PGRST116', message: 'no rows' },
    });
    await expect(loadProfileFromSupabase()).resolves.toEqual({ status: 'not-found' });

    singleMock.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'permission denied' },
    });
    await expect(loadProfileFromSupabase()).resolves.toEqual({
      status: 'error',
      error: 'permission denied',
    });
  });

  it('returns an error instead of not-found when the request rejects', async () => {
    singleMock.mockRejectedValueOnce(new Error('network offline'));
    await expect(loadProfileFromSupabase()).resolves.toEqual({
      status: 'error',
      error: 'network offline',
    });
  });

  it('returns an error instead of unauthenticated when authentication lookup fails', async () => {
    const callsBefore = singleMock.mock.calls.length;
    getUserMock.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'auth service unavailable' },
    });
    await expect(loadProfileFromSupabase()).resolves.toEqual({
      status: 'error',
      error: 'auth service unavailable',
    });
    expect(singleMock).toHaveBeenCalledTimes(callsBefore);
  });
});

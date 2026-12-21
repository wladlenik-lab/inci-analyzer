/**
 * Profile Sync Service — синхронизация профиля пользователя с Supabase
 *
 * Задачи:
 * - Загрузка профиля из Supabase
 * - Сохранение профиля в Supabase
 *
 * Примечание: локальное состояние профиля ведёт Zustand persist
 * (ключ inci-analyzer-storage); дублирующая копия в localStorage
 * ключе inci_analyzer_profile удалена.
 */

import { supabase } from '../lib/supabase';
import type { CosmeticGoal, RoutineScenario, UserProfile } from '../types';
import { ALL_GOALS } from '../data/goalSynergy';
import { slimBagForSync, slimScenariosForSync } from './bagSlimFormat';

export type SupabaseProfile = Partial<UserProfile> & { routineCards?: RoutineScenario[] };

export type ProfileLoadResult =
  | { status: 'success'; profile: SupabaseProfile; revision: number }
  | { status: 'not-found' }
  | { status: 'unauthenticated' }
  | { status: 'error'; error: string };

export type ProfileSaveResult =
  | { success: true; revision: number }
  | {
      success: false;
      error: string;
      conflict?: boolean;
      revision?: number;
      serverProfile?: SupabaseProfile;
    };

const errorMessage = (error: unknown) => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message);
  }
  return String(error);
};

/**
 * Shape of a single entry inside the ``routine_cards`` JSONB column.
 * Cards are synced FULLY (including items) — ``cosmetic_bag`` stays as-is
 * for backward compatibility with the active-bag consumers.
 */
export interface RoutineCardRecord {
  id: string;
  name: string;
  goals: CosmeticGoal[];
  manualOverrides: Record<string, string>;
  autoAssembledAt?: string;
  createdAt: string;
  items: RoutineScenario['items'];
  dismissedSlotKeys?: string[];
  slotEdits?: RoutineScenario['slotEdits'];
  comboId?: string;
  analyzedAt?: string;
  dayEdits?: RoutineScenario['dayEdits'];
}

/** Преобразует карточку (сценарий) в запись для routine_cards JSONB. */
export function scenarioToRoutineCard(scenario: RoutineScenario): RoutineCardRecord {
  return {
    id: scenario.id,
    name: scenario.name,
    goals: scenario.goals ?? [],
    manualOverrides: scenario.manualOverrides ?? {},
    autoAssembledAt: scenario.autoAssembledAt,
    createdAt: scenario.createdAt,
    items: Array.isArray(scenario.items) ? scenario.items : [],
    dismissedSlotKeys: scenario.dismissedSlotKeys,
    slotEdits: scenario.slotEdits,
    comboId: scenario.comboId,
    analyzedAt: scenario.analyzedAt,
    dayEdits: scenario.dayEdits,
  };
}

/** Обратное преобразование записи routine_cards в RoutineScenario. */
export function routineCardToScenario(
  card: Partial<RoutineCardRecord> & { id: string },
): RoutineScenario {
  return {
    id: card.id,
    name: card.name ?? '',
    // Серверный JSONB может содержать неизвестные цели (старые/будущие
    // версии) — фильтруем, чтобы getGoalSlots не падал с TypeError.
    goals: Array.isArray(card.goals)
      ? card.goals.filter((goal): goal is CosmeticGoal => (ALL_GOALS as string[]).includes(goal))
      : [],
    manualOverrides:
      card.manualOverrides && typeof card.manualOverrides === 'object' ? card.manualOverrides : {},
    autoAssembledAt: card.autoAssembledAt,
    createdAt: card.createdAt ?? new Date(0).toISOString(),
    items: Array.isArray(card.items) ? card.items : [],
    dismissedSlotKeys: Array.isArray(card.dismissedSlotKeys) ? card.dismissedSlotKeys : undefined,
    slotEdits: card.slotEdits && typeof card.slotEdits === 'object' ? card.slotEdits : undefined,
    comboId: card.comboId,
    analyzedAt: card.analyzedAt,
    dayEdits: card.dayEdits && typeof card.dayEdits === 'object' ? card.dayEdits : undefined,
  };
}

/** routine_cards сохраняется отдельно от базового профиля. */
export function toSupabaseFormat(
  profile: UserProfile,
  _scenarios?: RoutineScenario[],
): Record<string, unknown> {
  return {
    first_name: profile.firstName,
    last_name: profile.lastName,
    email: profile.email,
    age: profile.age,
    gender: profile.gender,
    skin_type: profile.skinType,
    sensitivity: profile.sensitivity,
    concerns: profile.concerns,
    allergies: profile.allergies,
    pregnancy: profile.pregnancy,
    // Hair profile (Phase 4)
    hair_type: profile.hairType,
    hair_thickness: profile.hairThickness,
    hair_density: profile.hairDensity,
    scalp_type: profile.scalpType,
    // hair_porosity не отправляется: пористость убрана из продукта целиком
    // (колонка в БД остаётся, но ничего не читает и не пишет её).
    curl_type: profile.curlType,
    color_treated: profile.colorTreated,
    hair_concerns: profile.hairConcerns,
    // Settings
    strict_mode: profile.strictMode,
    show_unknown_ingredients: profile.showUnknownIngredients,
    concentration_unit: profile.concentrationUnit,
    show_conflicts: profile.showConflicts,
    language: profile.language,
    theme: profile.theme,
    personalized: profile.personalized ?? false,
    // Slim-формат (миграция ёмкости, H2): в облако уходит сырьё
    // (rawComposition), полный разбор пересчитывается локально.
    cosmetic_bag: slimBagForSync(profile.cosmeticBag ?? []),
  };
}

/** Full atomic sync payload: base profile + routine cards in ONE RPC call. */
export function toSyncPayload(
  profile: UserProfile,
  scenarios?: RoutineScenario[],
): Record<string, unknown> {
  return {
    ...toSupabaseFormat(profile, scenarios),
    routine_cards: slimScenariosForSync(scenarios ?? []).map(scenarioToRoutineCard),
  };
}

/**
 * routine_cards пишется отдельным запросом; undefined-ключи дропаются
 * JSON-сериализацией.
 */
export function toSupabasePhase2Format(
  profile: UserProfile,
  scenarios?: RoutineScenario[],
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (scenarios) {
    payload.routine_cards = slimScenariosForSync(scenarios).map(scenarioToRoutineCard);
  }
  return payload;
}

/**
 * Преобразует данные из Supabase в UserProfile (+ routine cards).
 *
 * Серверный null остаётся undefined (НЕ подставляем продуктовые дефолты):
 * так в merge `supabaseProfile.X ?? localProfile.X` побеждает локальное
 * значение, а не «дефолт из ниоткуда».
 */
export function fromSupabaseFormat(
  rawData: Record<string, unknown>,
): Partial<UserProfile> & { routineCards?: RoutineScenario[] } {
  const data = rawData as {
    first_name?: string;
    last_name?: string;
    email?: string;
    age?: number;
    gender?: UserProfile['gender'];
    skin_type?: UserProfile['skinType'];
    sensitivity?: UserProfile['sensitivity'];
    concerns?: UserProfile['concerns'];
    allergies?: UserProfile['allergies'];
    pregnancy?: UserProfile['pregnancy'];
    hair_type?: UserProfile['hairType'];
    hair_thickness?: UserProfile['hairThickness'];
    hair_density?: UserProfile['hairDensity'];
    scalp_type?: UserProfile['scalpType'];
    curl_type?: UserProfile['curlType'];
    color_treated?: UserProfile['colorTreated'];
    hair_concerns?: UserProfile['hairConcerns'];
    strict_mode?: UserProfile['strictMode'];
    show_unknown_ingredients?: UserProfile['showUnknownIngredients'];
    concentration_unit?: UserProfile['concentrationUnit'];
    show_conflicts?: UserProfile['showConflicts'];
    language?: UserProfile['language'];
    theme?: UserProfile['theme'];
    personalized?: UserProfile['personalized'];
    cosmetic_bag?: UserProfile['cosmeticBag'];
    routine_cards?: (Partial<RoutineCardRecord> & { id: string })[];
  };
  return {
    firstName: data.first_name,
    lastName: data.last_name,
    email: data.email,
    age: data.age,
    gender: data.gender,
    skinType: data.skin_type,
    sensitivity: data.sensitivity,
    concerns: data.concerns ?? undefined,
    allergies: data.allergies ?? undefined,
    pregnancy: data.pregnancy ?? undefined,
    // Hair profile
    hairType: data.hair_type,
    hairThickness: data.hair_thickness,
    hairDensity: data.hair_density,
    scalpType: data.scalp_type,
    // UI-02: легаси-онбординг писал '2A'..'4C' — нормализуем к канону '2a'..'4c'.
    curlType: (data.curl_type?.toLowerCase() as UserProfile['curlType']) ?? undefined,
    colorTreated: data.color_treated ?? undefined,
    hairConcerns: data.hair_concerns ?? undefined,
    // Settings
    strictMode: data.strict_mode ?? undefined,
    showUnknownIngredients: data.show_unknown_ingredients ?? undefined,
    concentrationUnit: data.concentration_unit ?? undefined,
    showConflicts: data.show_conflicts ?? undefined,
    language: data.language ?? undefined,
    theme: data.theme ?? undefined,
    personalized: data.personalized ?? undefined,
    cosmeticBag: data.cosmetic_bag ?? [],
    routineCards:
      Array.isArray(data.routine_cards) && data.routine_cards.length > 0
        ? data.routine_cards
            .filter((card) => card && typeof card.id === 'string')
            .map((card) => routineCardToScenario(card))
        : undefined,
  };
}

/** Загружает профиль, не смешивая отсутствие записи с ошибкой чтения. */
export async function loadProfileFromSupabase(): Promise<ProfileLoadResult> {
  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) return { status: 'error', error: authError.message };

    if (!user) {
      if (import.meta.env.DEV) console.log('No authenticated user, skipping Supabase load');
      return { status: 'unauthenticated' };
    }

    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        if (import.meta.env.DEV)
          console.log('Profile not found in Supabase, will create on first save');
        return { status: 'not-found' };
      }
      throw error;
    }

    return data
      ? {
          status: 'success',
          profile: fromSupabaseFormat(data),
          revision: typeof data.revision === 'number' ? data.revision : 0,
        }
      : { status: 'not-found' };
  } catch (error) {
    if (import.meta.env.DEV) console.error('Error loading profile from Supabase:', error);
    return { status: 'error', error: errorMessage(error) };
  }
}

/**
 * Atomic, revision-checked profile save via the save_user_profile RPC.
 * The whole DTO (profile + routine cards) is written in ONE transaction; a
 * stale expected revision returns a conflict instead of silently overwriting
 * another device's changes.
 */
export async function saveProfileToSupabase(
  profile: UserProfile,
  scenarios?: RoutineScenario[],
  expectedRevision = 0,
): Promise<ProfileSaveResult> {
  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) return { success: false, error: authError.message };

    if (!user) {
      if (import.meta.env.DEV)
        console.log('No authenticated user, profile stays local (Zustand persist)');
      return { success: true, revision: expectedRevision };
    }

    const payload = toSyncPayload(profile, scenarios);
    const { data, error } = await supabase.rpc('save_user_profile', {
      p_profile: payload,
      p_expected_revision: expectedRevision,
    });

    if (error) {
      if (import.meta.env.DEV) console.error('Error saving profile to Supabase:', error);
      return { success: false, error: error.message };
    }

    const result = data as {
      status?: string;
      revision?: number;
      profile?: Record<string, unknown>;
    } | null;

    if (result?.status === 'success' && typeof result.revision === 'number') {
      return { success: true, revision: result.revision };
    }
    if (result?.status === 'conflict') {
      return {
        success: false,
        conflict: true,
        revision: typeof result.revision === 'number' ? result.revision : undefined,
        serverProfile: result.profile ? fromSupabaseFormat(result.profile) : undefined,
        error: 'Profile was changed on another device',
      };
    }
    return { success: false, error: result?.status ?? 'Unexpected profile sync response' };
  } catch (error) {
    if (import.meta.env.DEV) console.error('Error in saveProfileToSupabase:', error);
    return { success: false, error: errorMessage(error) };
  }
}

/**
 * Создаёт пустой профиль в Supabase для нового пользователя
 */
export async function createInitialProfile(userId: string, email: string): Promise<boolean> {
  try {
    const { error } = await supabase.from('user_profiles').insert({
      user_id: userId,
      email: email,
      skin_type: 'normal',
      sensitivity: 'medium',
      concerns: [],
      pregnancy: false,
      strict_mode: false,
      show_unknown_ingredients: true,
      concentration_unit: 'percent',
      show_conflicts: true,
      language: 'ru',
      theme: 'system',
    });

    if (error) {
      if (import.meta.env.DEV) console.error('Error creating initial profile:', error);
      return false;
    }

    if (import.meta.env.DEV) console.log('Initial profile created in Supabase');
    return true;
  } catch (error) {
    if (import.meta.env.DEV) console.error('Error in createInitialProfile:', error);
    return false;
  }
}

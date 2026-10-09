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

/**
 * «column does not exist» на уровне Postgres (42703) или PostgREST-схемы
 * (PGRST204) — колонки из ещё не применённых миграций 002/003.
 */
function isMissingColumnError(error: { code?: string; message?: string }): boolean {
  const code = error.code ?? '';
  return (
    code === 'PGRST204' ||
    code === '42703' ||
    code.startsWith('427') ||
    /column .+ does not exist/i.test(error.message ?? '')
  );
}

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
  };
}

/**
 * Преобразует UserProfile в формат для Supabase.
 *
 * ВАЖНО (деплой-безопасность): базовый upsert НЕ содержит колонку
 * routine_cards (миграция 003 может быть не применена
 * на проде — тогда PostgREST роняет ВЕСЬ upsert). Эта колонка пишется
 * отдельным update-запросом с изолированным catch (см. saveProfileToSupabase).
 */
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
    // Slim-формат (миграция ёмкости, H2): в облако уходит сырьё
    // (rawComposition), полный разбор пересчитывается локально.
    cosmetic_bag: slimBagForSync(profile.cosmeticBag),
  };
}

/**
 * Колонка из миграции 003 (routine_cards) — пишется
 * ОТДЕЛЬНЫМ запросом, чтобы её отсутствие на проде не роняло сохранение
 * профиля. undefined-ключи дропаются JSON-сериализацией.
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
    curlType: data.curl_type,
    colorTreated: data.color_treated ?? undefined,
    hairConcerns: data.hair_concerns ?? undefined,
    // Settings
    strictMode: data.strict_mode ?? undefined,
    showUnknownIngredients: data.show_unknown_ingredients ?? undefined,
    concentrationUnit: data.concentration_unit ?? undefined,
    showConflicts: data.show_conflicts ?? undefined,
    language: data.language ?? undefined,
    theme: data.theme ?? undefined,
    cosmeticBag: data.cosmetic_bag ?? [],
    routineCards:
      Array.isArray(data.routine_cards) && data.routine_cards.length > 0
        ? data.routine_cards
            .filter((card) => card && typeof card.id === 'string')
            .map((card) => routineCardToScenario(card))
        : undefined,
  };
}

/**
 * Загружает профиль из Supabase
 * Возвращает профиль или null, если пользователь не авторизован или профиль не найден
 */
export async function loadProfileFromSupabase(): Promise<
  (Partial<UserProfile> & { routineCards?: RoutineScenario[] }) | null
> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      if (import.meta.env.DEV) console.log('No authenticated user, skipping Supabase load');
      return null;
    }

    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('user_id', user.id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        // Профиль не найден — это нормально для новых пользователей
        if (import.meta.env.DEV)
          console.log('Profile not found in Supabase, will create on first save');
        return null;
      }
      throw error;
    }

    if (data) {
      return fromSupabaseFormat(data);
    }

    return null;
  } catch (error) {
    if (import.meta.env.DEV) console.error('Error loading profile from Supabase:', error);
    return null;
  }
}

/**
 * Сохраняет профиль в Supabase
 * Если пользователь не авторизован — no-op (профиль живёт в Zustand persist)
 */
export async function saveProfileToSupabase(
  profile: UserProfile,
  scenarios?: RoutineScenario[],
): Promise<{ success: boolean; error?: string }> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      if (import.meta.env.DEV)
        console.log('No authenticated user, profile stays local (Zustand persist)');
      return { success: true };
    }

    const supabaseData = toSupabaseFormat(profile, scenarios);

    // Используем upsert для создания или обновления.
    // БЕЗ колонки routine_cards: если миграция 003 не
    // применена на проде, PostgREST уронил бы весь upsert профиля.
    const { error } = await supabase.from('user_profiles').upsert(
      {
        user_id: user.id,
        ...supabaseData,
        updated_at: new Date().toISOString(),
      },
      {
        onConflict: 'user_id',
      },
    );

    if (error) {
      if (import.meta.env.DEV) console.error('Error saving profile to Supabase:', error);
      return { success: false, error: error.message };
    }

    // Phase-2 колонки — отдельным запросом с ИЗОЛИРОВАННЫМ catch: падение
    // карточек/focus не должно ломать сохранение профиля.
    const phase2Data = toSupabasePhase2Format(profile, scenarios);
    if (Object.keys(phase2Data).length > 0) {
      try {
        const { error: phase2Error } = await supabase
          .from('user_profiles')
          .update(phase2Data)
          .eq('user_id', user.id);
        if (phase2Error) {
          if (isMissingColumnError(phase2Error)) {
            // Миграции 002/003 ещё не применены — тихо пропускаем.
            if (import.meta.env.DEV) {
              console.log('Phase-2 profile columns not available yet, skipping:', phase2Error.code);
            }
          } else if (import.meta.env.DEV) {
            console.error('Error saving phase-2 profile columns:', phase2Error);
          }
        }
      } catch (phase2Error) {
        if (import.meta.env.DEV) console.error('Error in phase-2 profile update:', phase2Error);
      }
    }

    if (import.meta.env.DEV) console.log('Profile saved to Supabase successfully');
    return { success: true };
  } catch (error) {
    if (import.meta.env.DEV) console.error('Error in saveProfileToSupabase:', error);
    return { success: false, error: error instanceof Error ? error.message : String(error) };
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

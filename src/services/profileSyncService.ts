/**
 * Profile Sync Service — синхронизация профиля пользователя с Supabase
 * 
 * Задачи:
 * - Загрузка профиля из Supabase
 * - Сохранение профиля в Supabase
 * - Синхронизация с localStorage (offline-first)
 */

import { supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

const LOCAL_STORAGE_KEY = 'inci_analyzer_profile';

/**
 * Преобразует UserProfile в формат для Supabase
 */
function toSupabaseFormat(profile: UserProfile): Record<string, any> {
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
    hair_porosity: profile.hairPorosity,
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
    notifications_enabled: profile.notificationsEnabled,
    haptics: profile.haptics,
    app_lock_enabled: profile.appLockEnabled,
    app_lock_pin_hash: profile.appLockPinHash,
    app_lock_timeout_minutes: profile.appLockTimeoutMinutes,
    cosmetic_bag: profile.cosmeticBag,
  };
}

/**
 * Преобразует данные из Supabase в UserProfile
 */
function fromSupabaseFormat(data: Record<string, any>): Partial<UserProfile> {
  return {
    firstName: data.first_name,
    lastName: data.last_name,
    email: data.email,
    age: data.age,
    gender: data.gender,
    skinType: data.skin_type,
    sensitivity: data.sensitivity,
    concerns: data.concerns || [],
    allergies: data.allergies || [],
    pregnancy: data.pregnancy || false,
    // Hair profile
    hairType: data.hair_type,
    hairThickness: data.hair_thickness,
    hairDensity: data.hair_density,
    scalpType: data.scalp_type,
    hairPorosity: data.hair_porosity,
    curlType: data.curl_type,
    colorTreated: data.color_treated || false,
    hairConcerns: data.hair_concerns || [],
    // Settings
    strictMode: data.strict_mode || false,
    showUnknownIngredients: data.show_unknown_ingredients ?? true,
    concentrationUnit: data.concentration_unit || 'percent',
    showConflicts: data.show_conflicts ?? true,
    language: data.language || 'ru',
    theme: data.theme || 'system',
    notificationsEnabled: data.notifications_enabled ?? true,
    haptics: data.haptics ?? true,
    appLockEnabled: data.app_lock_enabled || false,
    appLockPinHash: data.app_lock_pin_hash,
    appLockTimeoutMinutes: data.app_lock_timeout_minutes ?? 5,
    cosmeticBag: data.cosmetic_bag || [],
  };
}

/**
 * Сохраняет профиль в localStorage (для offline-режима)
 */
export function saveProfileToLocalStorage(profile: UserProfile): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(profile));
  } catch (e) {
    if (import.meta.env.DEV) console.warn('Failed to save profile to localStorage:', e);
  }
}

/**
 * Загружает профиль из localStorage
 */
export function loadProfileFromLocalStorage(): Partial<UserProfile> | null {
  try {
    const stored = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (e) {
    if (import.meta.env.DEV) console.warn('Failed to load profile from localStorage:', e);
  }
  return null;
}

/**
 * Загружает профиль из Supabase
 * Возвращает профиль или null, если пользователь не авторизован или профиль не найден
 */
export async function loadProfileFromSupabase(): Promise<Partial<UserProfile> | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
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
        if (import.meta.env.DEV) console.log('Profile not found in Supabase, will create on first save');
        return null;
      }
      throw error;
    }

    if (data) {
      // Сохраняем в localStorage для offline-режима
      const profile = fromSupabaseFormat(data);
      saveProfileToLocalStorage(profile as UserProfile);
      return profile;
    }

    return null;
  } catch (error) {
    if (import.meta.env.DEV) console.error('Error loading profile from Supabase:', error);
    // В случае ошибки пытаемся загрузить из localStorage
    return loadProfileFromLocalStorage();
  }
}

/**
 * Сохраняет профиль в Supabase
 * Если пользователь не авторизован — сохраняет только в localStorage
 */
export async function saveProfileToSupabase(profile: UserProfile): Promise<{ success: boolean; error?: string }> {
  try {
    // Всегда сохраняем в localStorage (offline-first)
    saveProfileToLocalStorage(profile);

    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      if (import.meta.env.DEV) console.log('No authenticated user, saved only to localStorage');
      return { success: true }; // Успех, т.к. сохранили локально
    }

    const supabaseData = toSupabaseFormat(profile);

    // Используем upsert для создания или обновления
    const { error } = await supabase
      .from('user_profiles')
      .upsert({
        user_id: user.id,
        ...supabaseData,
        updated_at: new Date().toISOString(),
      }, {
        onConflict: 'user_id'
      });

    if (error) {
      if (import.meta.env.DEV) console.error('Error saving profile to Supabase:', error);
      return { success: false, error: error.message };
    }

    if (import.meta.env.DEV) console.log('Profile saved to Supabase successfully');
    return { success: true };
  } catch (error: any) {
    if (import.meta.env.DEV) console.error('Error in saveProfileToSupabase:', error);
    // Даже при ошибке Supabase, профиль сохранён в localStorage
    return { success: true, error: error.message };
  }
}

/**
 * Создаёт пустой профиль в Supabase для нового пользователя
 */
export async function createInitialProfile(userId: string, email: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('user_profiles')
      .insert({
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
        notifications_enabled: true,
        haptics: true,
        app_lock_enabled: false,
        app_lock_timeout_minutes: 5,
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

/**
 * Синхронизирует профиль между localStorage и Supabase
 * Загружает с сервера, если есть авторизация, иначе использует localStorage
 */
export async function syncProfile(): Promise<Partial<UserProfile> | null> {
  // Сначала пробуем загрузить из Supabase
  const supabaseProfile = await loadProfileFromSupabase();
  
  if (supabaseProfile) {
    // Обновляем localStorage актуальными данными
    saveProfileToLocalStorage(supabaseProfile as UserProfile);
    return supabaseProfile;
  }
  
  // Если не удалось из Supabase — берём из localStorage
  return loadProfileFromLocalStorage();
}

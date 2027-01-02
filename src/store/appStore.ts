import type { User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  AccountInfo,
  AppScreen,
  CategoryType,
  UserProfile,
  AnalysisResult,
  Subcategory,
  CosmeticBagItem,
  CosmeticGoal,
  RoutineScenario,
} from '../types';
import { supabase } from '../lib/supabase';
import {
  saveProfileToSupabase,
  loadProfileFromSupabase,
  toSyncPayload,
} from '../services/profileSyncService';
import type { ProfileSaveResult, SupabaseProfile } from '../services/profileSyncService';
import { mergeCosmeticBags, orphanBagItems } from '../services/bagMerge';
import { useWishlistStore } from '../services/match/wishlistStore';
import { useCareLog } from '../services/care/careLog';
import { useInterest } from '../services/interest/interestStore';
import { useArticleShelf } from '../services/articles/articleShelf';
import { useFavoriteActives } from '../services/ingredients/favoriteActives';
import { parseMissingIngredients, withIngredients } from '../services/bagSlimFormat';
import { clearSignOutMarker, isSignedOutByUser, signOutByUser } from '../services/signOut';
import { flushVerificationQueue } from '../services/verificationQueueService';
import { flushProductQueue, clearProductQueue } from '../services/productQueueService';
import { clearSupabaseApiCache } from '../lib/cacheCleanup';
import { CURRENT_PRIVACY_VERSION } from '../constants/legalVersion';
import { getTranslator } from '../i18n';
import {
  type HistoryMeta,
  initAnalysisDB,
  saveAnalysis as idbSave,
  getAnalysis as idbGet,
  getAllMeta as idbGetAllMeta,
  deleteAnalysis as idbDelete,
  deleteAllAnalyses as idbDeleteAll,
  pruneEntries as idbPrune,
  migrateFromLocalStorage as idbMigrate,
  setAnalysisOwner,
  adoptUnownedAnalyses,
} from '../services/analysisDb';

const DEFAULT_SCENARIO_NAME = 'Основная';

// ═══════════════════════════════════════════════════════════════
//  PERSIST WRITE GATE (собственный флаг вместо hasHydrated())
//  zustand 5.0.12 НЕ выставляет hasHydrated() при ошибке rehydrate
//  (битый payload) — запись оставалась бы отключённой навсегда.
//  Собственный флаг выставляется при ОБЕИХ исходах в
//  onRehydrateStorage, а также сразу после применения миграции —
//  чтобы write-back v4→v5 (zustand делает его ДО hasHydrated)
//  не дропался гейтом.
// ═══════════════════════════════════════════════════════════════
let rehydrateSettled = false;

// Trailing debounce for profile → backend sync (updateProfile calls).
const PROFILE_SYNC_DEBOUNCE_MS = 500;
let profileSyncTimer: ReturnType<typeof setTimeout> | null = null;

// Очередь сохранений: два параллельных save с одной ревизией (debounce +
// немедленный sync) гарантированно давали ложный conflict на одном устройстве
// (бета-аудит 11.12.2026). Каждое следующее сохранение ждёт предыдущее.
let profileSyncQueue: Promise<unknown> = Promise.resolve();

function scheduleProfileSync() {
  if (profileSyncTimer) clearTimeout(profileSyncTimer);
  profileSyncTimer = setTimeout(() => {
    profileSyncTimer = null;
    const state = useAppStore.getState();
    if (!state.isAuthenticated) return;
    // A revision conflict must be resolved explicitly; auto-sync would either
    // overwrite the other device or spin on the same stale revision.
    if (state.profileSyncStatus === 'conflict') return;
    state.syncProfileToBackend().catch((err) => {
      if (import.meta.env.DEV) {
        console.error('Auto-sync profile failed', err);
      }
    });
  }, PROFILE_SYNC_DEBOUNCE_MS);
}

/**
 * Отпечаток синхронизируемых данных. По нему видно, есть ли на устройстве
 * правки, которых сервер ещё не получил, — не отмечая это в каждом действии.
 */
export function syncFingerprint(profile: UserProfile, scenarios: RoutineScenario[]): string {
  const text = JSON.stringify(toSyncPayload(profile, scenarios));
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 2654435761);
    b = Math.imul(b ^ ch, 1597334677);
  }
  return `${text.length}:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}

/** Идущая гидратация: старт приложения и событие INITIAL_SESSION просят её разом. */
let hydrateInFlight: Promise<void> | null = null;
/** Выход по кнопке: событие SIGNED_OUT от него — не «сессия истекла». */
let logoutInProgress = false;

// ═══════════════════════════════════════════════════════════════
//  HISTORY RETENTION POLICY
//  Full records in IndexedDB, metadata in Zustand persist.
//  Auto-prune to prevent unbounded growth.
// ═══════════════════════════════════════════════════════════════
const HISTORY_MAX_ENTRIES = 50;
const HISTORY_TTL_DAYS = 30;

// Re-export for consumer screens
export type { HistoryMeta } from '../services/analysisDb';

function syncScenarioItems(
  scenarios: RoutineScenario[],
  activeScenarioId: string | null,
  newBag: CosmeticBagItem[],
): RoutineScenario[] {
  if (!activeScenarioId) return scenarios;
  return scenarios.map((s) => (s.id === activeScenarioId ? { ...s, items: newBag } : s));
}

function withCosmeticBagUpdate(
  state: {
    scenarios: RoutineScenario[];
    activeScenarioId: string | null;
    profile: UserProfile;
  },
  newBag: CosmeticBagItem[],
) {
  // Любая мутация косметички должна доехать до облака (slim-формат):
  // раньше bag-изменения синхронизировались только при логине/updateProfile.
  scheduleProfileSync();
  return {
    cosmeticBag: newBag,
    scenarios: syncScenarioItems(state.scenarios, state.activeScenarioId, newBag),
    profile: { ...state.profile, cosmeticBag: newBag },
  };
}

function saveActiveScenarioBag(
  scenarios: RoutineScenario[],
  activeScenarioId: string | null,
  cosmeticBag: CosmeticBagItem[],
): RoutineScenario[] {
  if (!activeScenarioId) return scenarios;
  return scenarios.map((s) => (s.id === activeScenarioId ? { ...s, items: cosmeticBag } : s));
}

// ═══════════════════════════════════════════════════════════════
//  CONCERN → COSMETIC GOAL MAPPING (persist migration v4→v5)
//  profile.concerns are free-form strings coming from the onboarding
//  goal picker and the "Main Concerns" modal (PROBLEMS_LIST). Unknown
//  values are dropped — goals stay opt-in and lossless.
// ═══════════════════════════════════════════════════════════════
export const CONCERN_TO_GOAL: Record<string, CosmeticGoal> = {
  // onboarding goal picker
  anti_aging: 'antiaging',
  hydration: 'hydration',
  brightening: 'brightening',
  acne: 'acne',
  sensitive: 'soothing',
  barrier: 'barrier_repair',
  // PROBLEMS_LIST (profile concerns modal)
  aging: 'antiaging',
  dryness: 'hydration',
  dullness: 'brightening',
  postacne: 'even_tone',
  pigmentation: 'even_tone',
  pores: 'pore_minimizing',
  blackheads: 'pore_minimizing',
  oiliness: 'acne',
  redness: 'soothing',
  rosacea: 'soothing',
  couperose: 'soothing',
  atopic: 'barrier_repair',
};

/** Map profile concern strings to CosmeticGoal[], dropping unknowns. */
export function concernsToGoals(concerns: string[] | undefined): CosmeticGoal[] {
  const goals = new Set<CosmeticGoal>();
  for (const concern of concerns ?? []) {
    const goal = CONCERN_TO_GOAL[concern];
    if (goal) goals.add(goal);
  }
  return Array.from(goals);
}

const DEFAULT_PROFILE: UserProfile = {
  firstName: '',
  lastName: '',
  age: undefined,
  gender: '',
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: undefined,
  hairThickness: undefined,
  hairDensity: undefined,
  scalpType: undefined,
  curlType: undefined,
  colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  language: 'ru',
  theme: 'system',
};

const ANSWERS = [
  'firstName',
  'lastName',
  'age',
  'gender',
  'skinType',
  'sensitivity',
  'concerns',
  'hairType',
  'hairThickness',
  'hairDensity',
  'scalpType',
  'curlType',
  'colorTreated',
  'hairConcerns',
] as const;

const isBlank = (value: unknown): boolean =>
  value == null || value === '' || (Array.isArray(value) && value.length === 0);

const filledList = <T>(server: T[] | undefined, local: T[] | undefined): T[] =>
  (isBlank(server) ? local : server) ?? [];

/**
 * Есть ли в профиле ответы, которых сервер не знает. Значения по умолчанию — не
 * ответы: лишняя отправка поднимает ревизию, и на другом телефоне появляется
 * ложное «профиль изменён на другом устройстве».
 */
function hasGuestAnswers(profile: UserProfile, server: SupabaseProfile): boolean {
  const knownAllergies = new Set(server.allergies ?? []);
  return (
    (profile.allergies ?? []).some((name) => !knownAllergies.has(name)) ||
    ANSWERS.some(
      (key) =>
        isBlank(server[key]) && !isBlank(profile[key]) && profile[key] !== DEFAULT_PROFILE[key],
    )
  );
}

/** Состояние «как на сервере»: локальные правки отбрасываются целиком. */
function serverProfileState(
  state: AppState,
  server: SupabaseProfile,
  revision: number,
): Partial<AppState> {
  const { routineCards, ...serverProfile } = server;
  const scenarios = routineCards ?? [];
  // Открытую карточку не переключаем, если она есть и на сервере.
  const active = scenarios.find((s) => s.id === state.activeScenarioId) ?? scenarios[0] ?? null;
  const bag = active ? active.items : (server.cosmeticBag ?? []);
  const profile: UserProfile = {
    ...DEFAULT_PROFILE,
    ...state.profile,
    ...serverProfile,
    cosmeticBag: bag,
  };
  return {
    profile,
    profilePersonalized: Boolean(profile.personalized),
    scenarios,
    activeScenarioId: active?.id ?? null,
    cosmeticBag: bag,
    profileSyncStatus: 'synced',
    profileSyncRevision: revision,
    profileSyncError: null,
    syncedFingerprint: syncFingerprint(profile, scenarios),
    syncedRevision: revision,
  };
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface AppState {
  currentScreen: AppScreen;
  onboardingCompleted: boolean;
  /**
   * Заполнен ли профиль осознанно (выбран тип кожи/цели в онбординге или
   * в «Профиле»). Скип онбординга оставляет false — эксперт в этом случае
   * просит заполнить профиль вместо выдачи дефолтной рутины.
   */
  profilePersonalized: boolean;
  selectedCategory: CategoryType | null;
  selectedSubcategory: Subcategory | null;
  historyMeta: HistoryMeta[];
  profile: UserProfile;
  account: AccountInfo | null;
  currentAnalysis: AnalysisResult | null;
  isAuthenticated: boolean;
  /**
   * Попытка восстановить сохранённую сессию завершилась (нашла пользователя или
   * не нашла). До этого момента `isAuthenticated === false` означает ещё не
   * «гость», а «мы ещё не знаем» — и RequireAuth без этого флага вышвыривал
   * админа с /admin на /login при прямом заходе по ссылке или обновлении
   * страницы, хотя сессия в localStorage была целой (e2e путь 7, 15.10.2026).
   */
  authChecked: boolean;
  markAuthChecked: () => void;

  // Cosmetic Bag
  cosmeticBag: CosmeticBagItem[];
  scenarios: RoutineScenario[];
  activeScenarioId: string | null;

  subscriptionTier: import('../types').SubscriptionTier;
  subscriptionExpiry: string | null;
  setSubscriptionTier: (tier: import('../types').SubscriptionTier, expiry?: string | null) => void;

  // Profile sync contract (Stage 5): explicit status + optimistic revision.
  profileSyncStatus: 'idle' | 'syncing' | 'synced' | 'error' | 'conflict';
  profileSyncRevision: number;
  profileSyncError: string | null;
  /** Чей это локальный профиль: id аккаунта или null, если данные гостевые. */
  localOwnerId: string | null;
  /** Отпечаток данных, которые точно совпадают с сервером (см. syncFingerprint). */
  syncedFingerprint: string | null;
  /** Ревизия сервера, к которой относится syncedFingerprint. */
  syncedRevision: number;

  toasts: ToastMessage[];
  addToast: (
    message: string,
    type?: 'info' | 'success' | 'warning' | 'error',
    duration?: number,
    action?: { label: string; onClick: () => void },
  ) => void;
  removeToast: (id: string) => void;

  setScreen: (screen: AppScreen) => void;
  completeOnboarding: () => void;
  selectCategory: (category: CategoryType) => void;
  selectSubcategory: (sub: Subcategory | null) => void;
  setCurrentAnalysis: (analysis: AnalysisResult | null) => void;
  saveAnalysis: (analysis: AnalysisResult) => Promise<boolean>;
  deleteAnalysis: (id: string) => Promise<boolean>;
  clearHistory: () => Promise<boolean>;
  loadAnalysis: (id: string) => Promise<AnalysisResult | null>;
  initHistoryFromDB: () => Promise<void>;
  /**
   * FE-02: сброс персистимого слайса к дефолтам (профиль/косметичка/рутины/
   * онбординг/согласия). История анализов НЕ трогается — meta перечитывается
   * из IndexedDB. Вызывается «Очистить кэш» ПЕРЕД persist.clearStorage(),
   * иначе отложенная запись стора воскресит удалённый ключ.
   */
  resetPersistedSlice: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => void;
  setAccount: (account: AccountInfo | null) => void;

  privacyAccepted: boolean;
  privacyAcceptedDate: string | null;
  privacyVersion: string | null;
  acceptPrivacyPolicy: (version: string) => void;

  // Auth & Sync functions
  onLogin: (accessToken: string, user: Record<string, unknown>) => Promise<void>;
  onLogout: () => Promise<void>;
  /** Сессию закрыл сервер (истекла, отозвана): выходим, не стирая данные. */
  onSessionLost: () => Promise<void>;
  hydrateFromBackend: () => Promise<void>;
  /** Убрать с устройства профиль и косметичку прежнего аккаунта. */
  discardAccountData: () => void;
  /** Перечитать тариф и права, не трогая профиль и косметичку. */
  refreshAccount: (known?: User) => Promise<void>;
  syncProfileToBackend: () => Promise<ProfileSaveResult>;
  resolveProfileConflict: (choice: 'local' | 'server') => Promise<void>;

  // Cosmetic Bag methods (AM/PM routines)
  addToCosmeticBag: (item: CosmeticBagItem) => void;
  /**
   * Положить средство в КОНКРЕТНУЮ карточку, а не молча в активную: перенос
   * из «Мэтча» обязан попадать туда, куда человек указал (фидбек 07.10.2026).
   */
  addItemToCard: (cardId: string, item: CosmeticBagItem) => void;
  replaceWizardPlaceholders: (items: CosmeticBagItem[]) => void;
  removeFromCosmeticBag: (id: string) => void;
  updateCosmeticBag: (id: string, updates: Partial<CosmeticBagItem>) => void;
  moveItemTimeOfDay: (id: string, timeOfDay: 'am' | 'pm' | 'both' | 'shelf') => void;
  clearCosmeticBag: () => void;
  duplicateCosmeticBagItem: (id: string) => void;
  archiveCosmeticBagItem: (id: string) => void;
  unarchiveCosmeticBagItem: (id: string) => void;

  // Scenarios
  ensureDefaultScenario: () => void;
  /** Создаёт карточку, делает её активной и возвращает id — чтобы вызвавший
   *  код мог тут же дописать в неё средства (`addItemToCard`). */
  createScenario: (name: string, goals?: CosmeticGoal[], comboId?: string) => string;
  switchScenario: (id: string) => void;
  deleteScenario: (id: string) => void;
  addScenario: (scenario: RoutineScenario) => void;
  removeScenario: (id: string) => void;
  updateScenario: (id: string, updates: Partial<RoutineScenario>) => void;

  // Routine card actions (Phase 2)
  setCardGoals: (id: string, goals: CosmeticGoal[]) => void;
  setCardOverride: (id: string, slot: string, itemId: string) => void;
  clearCardOverrides: (id: string) => void;
  markCardAssembled: (id: string) => void;
  /** Скрыть рекомендацию-слот в активной карточке (фидбек 11.08.2026). */
  dismissSlot: (slotKey: string) => void;
  /** Кастомизировать слот активной карточки: желаемый тип/активы. */
  editSlot: (slotKey: string, edit: import('../services/routine/types').SlotEdit) => void;
  /** «Проверить косметичку» нажата: с этого момента календарь собирает неделю. */
  markBagAnalyzed: () => void;
  /** Ручная правка вечера дня активной карточки (генератор не затирает). */
  setDayEdit: (
    dayIdx: number,
    edit: {
      eveningKind?: 'retinoid' | 'exfoliant' | 'support' | 'rest' | 'brightening' | 'hydrating';
    },
  ) => void;
}

/**
 * Persist migration v<4 → v4 (legacy): normalizes scenario items, ensures a
 * default scenario, migrates old localStorage history to IndexedDB metadata.
 */
export function migrateLegacyToV4(persistedState: unknown): Partial<AppState> {
  const state = (persistedState as Partial<AppState>) || {};
  let scenarios = (state.scenarios || []).map((scenario) => {
    const items = Array.isArray(scenario.items) ? scenario.items : [];
    const isLegacySubset =
      items.length > 0 &&
      typeof items[0] === 'object' &&
      items[0] !== null &&
      'productId' in items[0];
    return {
      ...scenario,
      items: isLegacySubset ? [] : (items as CosmeticBagItem[]),
    };
  });
  let cosmeticBag = state.cosmeticBag || [];
  let activeScenarioId = state.activeScenarioId ?? null;

  if (scenarios.length === 0) {
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : 'default-scenario';
    scenarios = [
      {
        id,
        name: DEFAULT_SCENARIO_NAME,
        items: cosmeticBag,
        createdAt: new Date().toISOString(),
      },
    ];
    activeScenarioId = id;
  } else if (!activeScenarioId) {
    activeScenarioId = scenarios[0].id;
    cosmeticBag = scenarios[0].items?.length ? scenarios[0].items : cosmeticBag;
  }

  // Migrate old localStorage history → IndexedDB (one-time)
  const rawHistory = (state as { history?: AnalysisResult[] }).history || [];
  if (rawHistory.length > 0) {
    // Fire-and-forget: migrate full records to IDB
    idbMigrate(rawHistory).catch(() => {});
  }
  // Build meta from old history for immediate availability
  const historyMeta = rawHistory
    .map((r) => ({
      id: r.id,
      date: r.date,
      productType: r.productType ?? '',
      productTypeRu: r.productTypeRu ?? '',
      overallScore: r.overallScore ?? 0,
      algorithmVerdict: r.algorithmVerdict ?? '',
      rawComposition: r.rawComposition ?? '',
    }))
    .slice(0, HISTORY_MAX_ENTRIES);

  return {
    ...state,
    historyMeta,
    scenarios,
    activeScenarioId,
    cosmeticBag,
    profile: {
      ...DEFAULT_PROFILE,
      ...(state.profile || {}),
      cosmeticBag,
    },
  };
}

/**
 * Persist migration v4 → v5 (Phase 2 routine cards): every scenario gains
 * `goals`, `manualOverrides`, `autoAssembledAt`. The default card (active,
 * or first when none is active) inherits goals mapped from profile.concerns;
 * unknown concerns are dropped. Items stay owned by the cards (the shared
 * inventory migration happens in the UI phase).
 */
export function migrateV4ToV5(persistedState: unknown): Partial<AppState> {
  const state = (persistedState as Partial<AppState>) || {};
  const scenarios = Array.isArray(state.scenarios) ? state.scenarios : [];
  const defaultGoals = concernsToGoals(state.profile?.concerns);
  const defaultCardId = state.activeScenarioId || scenarios[0]?.id || null;

  return {
    ...state,
    scenarios: scenarios.map((scenario) => ({
      ...scenario,
      goals: Array.isArray(scenario.goals)
        ? scenario.goals
        : scenario.id === defaultCardId
          ? defaultGoals
          : [],
      manualOverrides: scenario.manualOverrides ?? {},
      autoAssembledAt: scenario.autoAssembledAt,
    })),
  };
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentScreen: 'home',
      onboardingCompleted: false,
      profilePersonalized: false,
      selectedCategory: null,
      selectedSubcategory: null,
      historyMeta: [],
      currentAnalysis: null,
      profile: DEFAULT_PROFILE,
      account: null,
      privacyAccepted: false,
      privacyAcceptedDate: null,
      privacyVersion: null,
      isAuthenticated: false,
      authChecked: false,
      cosmeticBag: [],
      scenarios: [],
      activeScenarioId: null,
      subscriptionTier: 'free',
      subscriptionExpiry: null,
      profileSyncStatus: 'idle',
      profileSyncRevision: 0,
      profileSyncError: null,
      localOwnerId: null,
      syncedFingerprint: null,
      syncedRevision: 0,

      toasts: [],
      addToast: (message, type = 'info', duration = 3000, action) =>
        set((state) => ({
          toasts: [
            // Deduplicate identical active toasts so repeated taps never stack
            ...state.toasts.filter((t) => !(t.message === message && t.type === type)),
            {
              id:
                typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                  ? crypto.randomUUID()
                  : Math.random().toString(36).substring(2, 11),
              message,
              type,
              duration,
              action,
            },
          ],
        })),
      removeToast: (id) =>
        set((state) => ({
          toasts: state.toasts.filter((t) => t.id !== id),
        })),

      setScreen: (screen) => set({ currentScreen: screen }),
      completeOnboarding: () =>
        set({
          onboardingCompleted: true,
          privacyAccepted: true,
          privacyVersion: CURRENT_PRIVACY_VERSION,
          privacyAcceptedDate: new Date().toISOString(),
          currentScreen: 'home',
        }),
      selectCategory: (category) =>
        set({ selectedCategory: category, currentScreen: 'subcategory' }),
      selectSubcategory: (sub) =>
        set({
          selectedSubcategory: sub,
          currentScreen: sub ? 'input' : 'home',
        }),
      setCurrentAnalysis: (analysis) => set({ currentAnalysis: analysis }),
      saveAnalysis: async (analysis) => {
        try {
          await idbSave(analysis);
          await idbPrune(HISTORY_MAX_ENTRIES, HISTORY_TTL_DAYS);
          const meta = await idbGetAllMeta();
          set({ historyMeta: meta });
          return true;
        } catch (error) {
          if (import.meta.env.DEV) console.error('Failed to save analysis history:', error);
          const { t } = getTranslator(get().profile.language);
          get().addToast(t('history.saveError'), 'error');
          return false;
        }
      },
      deleteAnalysis: async (id) => {
        try {
          await idbDelete(id);
          set((state) => ({
            historyMeta: state.historyMeta.filter((m) => m.id !== id),
            currentAnalysis: state.currentAnalysis?.id === id ? null : state.currentAnalysis,
          }));
          return true;
        } catch (error) {
          if (import.meta.env.DEV) console.error('Failed to delete analysis history:', error);
          const { t } = getTranslator(get().profile.language);
          get().addToast(t('history.deleteError'), 'error');
          return false;
        }
      },
      clearHistory: async () => {
        try {
          await idbDeleteAll();
          set({ historyMeta: [], currentAnalysis: null });
          return true;
        } catch (error) {
          if (import.meta.env.DEV) console.error('Failed to clear analysis history:', error);
          const { t } = getTranslator(get().profile.language);
          get().addToast(t('history.clearError'), 'error');
          return false;
        }
      },
      loadAnalysis: async (id: string) => {
        const result = await idbGet(id);
        // A missing/pruned/foreign-owner record must not leave a stale analysis
        // on screen under the requested route id.
        set({ currentAnalysis: result });
        return result;
      },
      initHistoryFromDB: async () => {
        await initAnalysisDB();
        // Prune BEFORE reading metadata so the list never advertises records
        // that the retention policy has already removed.
        await idbPrune(HISTORY_MAX_ENTRIES, HISTORY_TTL_DAYS);
        const meta = await idbGetAllMeta();
        set({ historyMeta: meta });
      },
      resetPersistedSlice: async () => {
        // FE-02: «Очистить кэш» обязан реально удалять сохранённые данные.
        // Сбрасываем память ДО persist.clearStorage() — иначе debounce-запись
        // стора через 300 мс воскресит удалённый ключ (старый no-op баг).
        if (profileSyncTimer) {
          clearTimeout(profileSyncTimer);
          profileSyncTimer = null;
        }
        set({
          onboardingCompleted: false,
          profilePersonalized: false,
          profile: DEFAULT_PROFILE,
          cosmeticBag: [],
          scenarios: [],
          activeScenarioId: null,
          privacyAccepted: false,
          privacyAcceptedDate: null,
          privacyVersion: null,
          profileSyncStatus: 'idle',
          profileSyncRevision: 0,
          profileSyncError: null,
          localOwnerId: null,
          syncedFingerprint: null,
          syncedRevision: 0,
        });
        // История анализов обещана модалкой «сохранится» — перечитываем meta.
        await get().initHistoryFromDB();
      },
      updateProfile: (updates) => {
        set((state) => {
          // Осознанное заполнение профиля (тип кожи или цели) включает
          // персонализацию там, где она действительно нужна: «Мэтч», подбор
          // рутины, косметичка, дневные подсказки. Разбор состава этот флаг
          // не читает — он обязан быть одинаковым для профиля с анкетой и без.
          const choseSomething =
            updates.skinType !== undefined || (updates.concerns?.length ?? 0) > 0;
          // updates.personalized позволяет сбросить флаг явно (тесты, очистка
          // профиля); иначе он включается навсегда после первого осознанного
          // выбора типа/целей.
          const personalized =
            updates.personalized ?? (Boolean(state.profile.personalized) || choseSomething);
          // Явная аннотация: без неё литерал сужает personalized до `boolean`,
          // и выведенный тип стора перестаёт совпадать с AppState.
          const nextProfile: UserProfile = { ...state.profile, ...updates, personalized };
          return {
            profile: nextProfile,
            profilePersonalized: personalized,
          };
        });
        // Automatically sync changes to backend (debounced ~500ms trailing)
        if (get().isAuthenticated) {
          scheduleProfileSync();
        }
      },
      setAccount: (account) => set({ account }),
      acceptPrivacyPolicy: (version) =>
        set({
          privacyAccepted: true,
          privacyAcceptedDate: new Date().toISOString(),
          privacyVersion: version,
        }),

      onLogin: async (_accessToken, _user) => {
        // Session managed by Supabase client (persistSession: true)
        clearSignOutMarker();
        // Согласия даны на приветствии, вход состоялся: больше там делать нечего.
        // Здесь, а не на экранах входа: письмо с подтверждением и Telegram
        // приводят сюда мимо них.
        if (get().privacyAccepted && !get().onboardingCompleted) get().completeOnboarding();
        set({ isAuthenticated: true });
        await get().hydrateFromBackend();
        /**
         * Гварды имеют право решать только когда известен и аккаунт: `isAdmin`
         * появляется в самом конце гидратации. Ставить флаг раньше — значит
         * выгнать админа с /admin («аккаунта ещё нет») на главной странице.
         */
        set({ authChecked: true });
      },

      /**
       * Попытка восстановить сессию закончилась — независимо от того, нашла она
       * пользователя или нет. После этого `isAuthenticated === false` честно
       * означает «гость», и RequireAuth имеет право редиректить.
       */
      markAuthChecked: () => set({ authChecked: true }),

      onLogout: async () => {
        if (profileSyncTimer) {
          clearTimeout(profileSyncTimer);
          profileSyncTimer = null;
        }
        logoutInProgress = true;
        try {
          await signOutByUser();
        } finally {
          logoutInProgress = false;
        }
        // SEC-06: сетевой кэш Supabase (PII прошлой сессии) и очередь поиска
        // не должны переживать аккаунт на общем устройстве.
        await clearSupabaseApiCache();
        clearProductQueue();
        // Local history/wishlist are account-scoped. Ordinary logout returns to
        // the guest bucket; it does NOT erase device data (the explicit
        // shared-device wipe does that separately).
        setAnalysisOwner(null);
        useWishlistStore.getState().setOwner(null);
        useCareLog.getState().setOwner(null);
        useInterest.getState().setOwner(null);
        useArticleShelf.getState().setOwner(null);
        useFavoriteActives.getState().setOwner(null);
        let guestMeta: HistoryMeta[] = [];
        try {
          guestMeta = await idbGetAllMeta();
        } catch {
          /* private mode / quota — guest list stays empty */
        }
        set({
          isAuthenticated: false,
          authChecked: true,
          account: null,
          historyMeta: guestMeta,
          currentAnalysis: null,
          profile: DEFAULT_PROFILE,
          cosmeticBag: [],
          scenarios: [],
          activeScenarioId: null,
          // SEC-04 / F-05: тариф живёт только в памяти и приходит из БД при входе —
          // после выхода локальный Premium и флаг персонализации обязаны сброситься.
          subscriptionTier: 'free',
          subscriptionExpiry: null,
          profilePersonalized: false,
          profileSyncStatus: 'idle',
          profileSyncRevision: 0,
          profileSyncError: null,
          localOwnerId: null,
          syncedFingerprint: null,
          syncedRevision: 0,
        });
      },

      onSessionLost: async () => {
        if (logoutInProgress || !get().isAuthenticated) return;
        if (profileSyncTimer) {
          clearTimeout(profileSyncTimer);
          profileSyncTimer = null;
        }
        // Человек сам вышел в соседней вкладке: профиль стираем и здесь, иначе
        // эта вкладка запишет его обратно в общее хранилище.
        const signedOutElsewhere = isSignedOutByUser();
        if (signedOutElsewhere) get().discardAccountData();
        // Сессия истекла сама — профиль и косметичку оставляем: стирать их никто
        // не просил, а localOwnerId не даст им попасть в чужой аккаунт.
        setAnalysisOwner(null);
        useWishlistStore.getState().setOwner(null);
        useCareLog.getState().setOwner(null);
        useInterest.getState().setOwner(null);
        useArticleShelf.getState().setOwner(null);
        useFavoriteActives.getState().setOwner(null);
        const guestMeta = await idbGetAllMeta().catch(() => [] as HistoryMeta[]);
        set({
          isAuthenticated: false,
          authChecked: true,
          account: null,
          subscriptionTier: 'free',
          subscriptionExpiry: null,
          historyMeta: guestMeta,
          currentAnalysis: null,
          profileSyncStatus: 'idle',
          profileSyncError: null,
        });
        if (signedOutElsewhere) return;
        const { t } = getTranslator(get().profile.language);
        get().addToast(t('auth.sessionExpired'), 'warning', 6000);
      },

      discardAccountData: () =>
        set((state) => ({
          profile: {
            ...DEFAULT_PROFILE,
            language: state.profile.language,
            theme: state.profile.theme,
          },
          profilePersonalized: false,
          cosmeticBag: [],
          scenarios: [],
          activeScenarioId: null,
          currentAnalysis: null,
          localOwnerId: null,
          syncedFingerprint: null,
          syncedRevision: 0,
        })),

      refreshAccount: async (known) => {
        const user = known ?? (await supabase.auth.getUser()).data?.user;
        if (!user) return;
        // Account: флаги берём из строки профиля (если есть), email — из auth.
        const { data: profileRow, error } = await supabase
          .from('user_profiles')
          .select(
            'id, is_premium, is_admin, created_at, auth_provider, subscription_tier, subscription_expiry',
          )
          .eq('user_id', user.id)
          .maybeSingle();
        // Сбой сети — не повод отнимать у человека Premium до перезапуска.
        if (error && get().account) return;

        // Premium is authoritative from the DB (granted by the Telegram Stars
        // webhook). An expired subscription_expiry downgrades the local tier
        // so the UI never shows stale Premium.
        const expiryIso: string | null = profileRow?.subscription_expiry ?? null;
        const notExpired = !expiryIso || new Date(expiryIso).getTime() > Date.now();
        const dbPremium = !!profileRow?.is_premium || profileRow?.subscription_tier === 'premium';
        const tier = (
          dbPremium && notExpired ? 'premium' : 'free'
        ) as import('../types').SubscriptionTier;
        // Провайдера знает Auth. В строке профиля у Telegram-аккаунтов бывает
        // 'email' — и при удалении у них спрашивали пароль, которого нет.
        const authProvider = user.app_metadata?.provider || profileRow?.auth_provider || 'email';

        set({
          subscriptionTier: tier,
          subscriptionExpiry: expiryIso,
          account: {
            id: profileRow?.id ?? (user.id as unknown as number),
            email: user.email ?? null,
            authProvider: authProvider as import('../types').AuthProvider,
            isPremium: tier === 'premium',
            isAdmin: !!profileRow?.is_admin,
            createdAt: profileRow?.created_at ?? user.created_at ?? null,
          },
        });
      },

      hydrateFromBackend: () => {
        // Фоновая ре-гидратация slim-формата: облачные предметы приходят
        // «сырьём» (без ingredients) — разбор пересчитывается локально.
        // cosmeticBag держим ссылочно равным items активной карточки.
        // Пока состав считается, человек успевает добавить или убрать средство,
        // поэтому результат вкладываем в ТЕКУЩИЕ списки, а не возвращаем старые.
        const rehydrateBag = async () => {
          const { scenarios, cosmeticBag } = get();
          const parsed = await parseMissingIngredients([
            ...scenarios.flatMap((card) => card.items ?? []),
            ...cosmeticBag,
          ]);
          if (parsed.size === 0) return;
          set((state) => {
            const cards = state.scenarios.map((card) => {
              const items = withIngredients(card.items ?? [], parsed);
              return items === card.items ? card : { ...card, items };
            });
            const active = cards.find((card) => card.id === state.activeScenarioId);
            const bag = active ? active.items : withIngredients(state.cosmeticBag, parsed);
            return {
              scenarios: cards,
              cosmeticBag: bag,
              profile: { ...state.profile, cosmeticBag: bag },
            };
          });
        };

        const finishHydration = async (user: User) => {
          // Шаг 12: гостевой агрегат неизвестных INCI уезжает в очередь
          // верификации после логина (fire-and-forget).
          flushVerificationQueue().catch(() => {});
          // Миграция 013: там же — спрос на СРЕДСТВА, которых нет в каталоге.
          flushProductQueue().catch(() => {});
          await get().refreshAccount(user);
          // History is local-only (IndexedDB), scoped to the current account.
          // Prune stale entries on every hydration BEFORE reading metadata.
          await idbPrune(HISTORY_MAX_ENTRIES, HISTORY_TTL_DAYS);
          set({ historyMeta: await idbGetAllMeta() });
        };

        const hydrate = async () => {
          try {
            const {
              data: { user },
              error: authError,
            } = await supabase.auth.getUser();

            if (authError) {
              if (import.meta.env.DEV) console.error('Auth lookup failed:', authError);
              return;
            }
            if (!user) return;

            // На устройстве остались данные ДРУГОГО аккаунта (сессия истекла,
            // сменили аккаунт Telegram). Слияние ниже рассчитано на гостя и
            // отдало бы чужую косметичку новому человеку.
            const previousOwner = get().localOwnerId;
            if (previousOwner !== null && previousOwner !== user.id) get().discardAccountData();

            // Scope local history to this account BEFORE any read/write. Legacy
            // records without an owner are adopted once; explicit guest records
            // stay in the guest bucket.
            setAnalysisOwner(user.id);
            useWishlistStore.getState().setOwner(user.id);
            useCareLog.getState().setOwner(user.id);
            useInterest.getState().setOwner(user.id);
            useArticleShelf.getState().setOwner(user.id);
            useFavoriteActives.getState().setOwner(user.id);
            await adoptUnownedAnalyses();

            // Email берём из auth до merge: серверная строка может родиться без
            // него (триггер пишет email, но RPC-сейв гостя шёл раньше), и тогда
            // админ-список показывал «—» вместо почты человека.
            if (!get().profile.email && user.email) {
              const authEmail = user.email;
              set((st) => ({ profile: { ...st.profile, email: authEmail } }));
            }

            const profileResult = await loadProfileFromSupabase();
            if (profileResult.status === 'error') {
              console.error('Profile hydration stopped:', profileResult.error);
              // FE-03: аккаунт обязан появиться даже при ошибке загрузки профиля,
              // иначе RequireAuth(adminOnly) вечно крутит спиннер в ожидании
              // account. Без профильной строки админ-права не подтверждены —
              // isAdmin=false честно уводит с /admin, а не держит экран.
              set({
                profileSyncStatus: 'error',
                profileSyncError: profileResult.error,
                account: get().account ?? {
                  id: user.id as unknown as number,
                  email: user.email ?? null,
                  authProvider: (user.app_metadata?.provider ||
                    'email') as import('../types').AuthProvider,
                  isPremium: false,
                  isAdmin: false,
                  createdAt: user.created_at ?? null,
                },
              });
              return;
            }
            if (profileResult.status === 'unauthenticated') return;

            // Это устройство уже синхронизировалось с этим аккаунтом: сливать
            // нечего, нужно лишь понять, чья версия новее.
            const known = get();
            if (
              profileResult.status === 'success' &&
              known.localOwnerId === user.id &&
              known.syncedFingerprint !== null
            ) {
              const { revision } = profileResult;
              const dirty =
                syncFingerprint(known.profile, known.scenarios) !== known.syncedFingerprint;
              const serverMoved = revision !== known.syncedRevision;
              if (revision < known.syncedRevision) {
                // Ответ устарел в пути: пока он шёл, это же устройство сохранило
                // правку. Принять его — значит откатить её.
              } else if (dirty && serverMoved) {
                set({
                  profileSyncRevision: revision,
                  profileSyncStatus: 'conflict',
                  profileSyncError: 'Profile was changed on another device',
                });
              } else if (dirty) {
                set({ profileSyncRevision: revision, profileSyncError: null });
                void get().syncProfileToBackend();
              } else if (serverMoved) {
                set((state) => serverProfileState(state, profileResult.profile, revision));
                void rehydrateBag();
              } else {
                set({
                  profileSyncRevision: revision,
                  profileSyncStatus: 'synced',
                  profileSyncError: null,
                });
              }
              await finishHydration(user);
              return;
            }

            const supabaseProfile =
              profileResult.status === 'success' ? profileResult.profile : null;
            set({
              profileSyncRevision: profileResult.status === 'success' ? profileResult.revision : 0,
              profileSyncStatus: 'synced',
              profileSyncError: null,
            });

            const stateBefore = get();
            const serverRevision = profileResult.status === 'success' ? profileResult.revision : 0;
            let serverWasPristine = false;

            if (supabaseProfile) {
              // Строка, созданная триггером БД при регистрации, содержит дефолты,
              // а не данные человека (revision 0, personalized false). При первом
              // входе такие «данные» не должны затирать ответы онбординга:
              // прежде «backend wins» сбрасывал тип кожи/цели гостя на дефолты
              // (бета-аудит 11.12.2026). Нетронутый сервер считаем пустым.
              const serverIsPristine =
                serverRevision === 0 && supabaseProfile.personalized !== true;
              const server: SupabaseProfile = serverIsPristine ? {} : supabaseProfile;
              // Merge: backend wins, but local fills empty fields (guest → registered migration)
              set((state) => ({
                profile: {
                  ...state.profile,
                  firstName: server.firstName || state.profile.firstName || '',
                  lastName: server.lastName || state.profile.lastName || '',
                  email: server.email || state.profile.email,
                  age: server.age ?? state.profile.age,
                  gender: server.gender || state.profile.gender || '',
                  skinType: server.skinType || state.profile.skinType || 'normal',
                  sensitivity: server.sensitivity || state.profile.sensitivity || 'low',
                  // База отдаёт незаполненный список как [], а не null.
                  concerns: filledList(server.concerns, state.profile.concerns),
                  // Аллергены складываем: потерять названный гостем опаснее, чем
                  // предупредить о лишнем.
                  allergies: [
                    ...new Set([...(server.allergies ?? []), ...(state.profile.allergies ?? [])]),
                  ],
                  pregnancy: server.pregnancy ?? state.profile.pregnancy ?? false,
                  strictMode: server.strictMode ?? state.profile.strictMode ?? false,
                  hairType: server.hairType ?? state.profile.hairType,
                  hairThickness: server.hairThickness ?? state.profile.hairThickness,
                  hairDensity: server.hairDensity ?? state.profile.hairDensity,
                  scalpType: server.scalpType ?? state.profile.scalpType,
                  curlType: server.curlType ?? state.profile.curlType,
                  colorTreated: server.colorTreated ?? state.profile.colorTreated,
                  hairConcerns: filledList(server.hairConcerns, state.profile.hairConcerns),
                  showUnknownIngredients:
                    server.showUnknownIngredients ?? state.profile.showUnknownIngredients ?? true,
                  concentrationUnit:
                    server.concentrationUnit || state.profile.concentrationUnit || 'percent',
                  showConflicts: server.showConflicts ?? state.profile.showConflicts ?? true,
                  language: server.language || state.profile.language || 'ru',
                  theme: server.theme || state.profile.theme || 'system',
                  personalized: server.personalized ?? state.profile.personalized,
                },
              }));
              // Нетронутый сервер обязан получить данные человека сразу, иначе
              // следующий вход снова сравняет их с дефолтами.
              serverWasPristine = serverIsPristine;
            }

            // Merge Cosmetic Bag by stable id (never by display name).
            // Выполняется и когда серверного профиля ещё нет (guest → user).
            const cloudBag: CosmeticBagItem[] = supabaseProfile?.cosmeticBag ?? [];
            const localBag = stateBefore.cosmeticBag || [];
            if (cloudBag.length > 0 || localBag.length > 0) {
              const mergedBag = mergeCosmeticBags(cloudBag, localBag);
              set((state) => ({
                cosmeticBag: mergedBag,
                // profile.cosmeticBag обязан отслеживать тот же merged bag:
                // иначе immediate re-sync (localBag.length > 0) шлёт на сервер
                // локальную копию и затирает облачные-only элементы.
                profile: { ...state.profile, cosmeticBag: mergedBag },
              }));
            }

            // Merge routine cards: server wins по id, локально-новые сохраняются.
            const serverCards = supabaseProfile?.routineCards;
            let hasLocalOnlyCards = false;
            if (serverCards && serverCards.length > 0) {
              set((state) => {
                const byId = new Map<string, RoutineScenario>();
                serverCards.forEach((card) => byId.set(card.id, card));
                const localOnly: RoutineScenario[] = [];
                state.scenarios.forEach((card) => {
                  if (byId.has(card.id)) return;
                  localOnly.push(card);
                });
                hasLocalOnlyCards = localOnly.length > 0;
                let merged = [...serverCards, ...localOnly];
                const activeId =
                  state.activeScenarioId && merged.some((c) => c.id === state.activeScenarioId)
                    ? state.activeScenarioId
                    : (merged[0]?.id ?? null);

                // Orphan-предметы: есть в локальном bag, но отсутствуют во ВСЕХ
                // merged-карточках (например, гостевые средства, добавленные с
                // ResultScreen при scenarios: []). Прицепляем их к активной
                // карточке, иначе безоговорочная замена bag на active.items
                // потеряет их локально и затрёт в облаке при re-sync.
                const orphans = orphanBagItems(localBag, merged);

                let active: RoutineScenario;
                if (activeId) {
                  active = merged.find((c) => c.id === activeId)!;
                  if (orphans.length > 0) {
                    active = { ...active, items: [...active.items, ...orphans] };
                    merged = merged.map((c) => (c.id === active.id ? active : c));
                  }
                } else {
                  // Карточек нет вовсе — заводим дефолтную с orphan-предметами.
                  active = {
                    id:
                      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                        ? crypto.randomUUID()
                        : 'default-scenario',
                    name: DEFAULT_SCENARIO_NAME,
                    items: orphans,
                    createdAt: new Date().toISOString(),
                    goals: [],
                    manualOverrides: {},
                  };
                  merged = [active];
                }

                return {
                  scenarios: merged,
                  activeScenarioId: active.id,
                  cosmeticBag: active.items,
                  profile: { ...state.profile, cosmeticBag: active.items },
                };
              });
            } else {
              hasLocalOnlyCards = stateBefore.scenarios.length > 0;
            }

            const merged = get();
            // Ответы гостя, которых на сервере нет (тип волос, имя), тоже надо
            // отправить: иначе их сотрёт первая же правка с другого устройства.
            const guestFilledGaps =
              supabaseProfile !== null && hasGuestAnswers(merged.profile, supabaseProfile);
            const needsPush =
              localBag.length > 0 || hasLocalOnlyCards || serverWasPristine || guestFilledGaps;
            set({
              localOwnerId: user.id,
              // Пока слитые данные не доехали до сервера, отпечатка нет: следующий
              // вход повторит слияние, а не сочтёт устройство синхронизированным.
              syncedFingerprint:
                needsPush || !supabaseProfile
                  ? null
                  : syncFingerprint(merged.profile, merged.scenarios),
              syncedRevision: serverRevision,
            });
            // Critical: push merged guest data back to backend
            if (needsPush) {
              get()
                .syncProfileToBackend()
                .catch((err) => console.error('Final sync after login failed:', err));
            }

            void rehydrateBag();
            await finishHydration(user);
          } catch (error) {
            if (import.meta.env.DEV) {
              console.error('Failed to hydrate from Supabase:', error);
            }
          }
        };

        hydrateInFlight ??= hydrate().finally(() => {
          hydrateInFlight = null;
        });
        return hydrateInFlight;
      },

      syncProfileToBackend: async () => {
        const state = get();
        if (!state.isAuthenticated) {
          return { success: true, revision: state.profileSyncRevision };
        }
        // Сохранения идут строго по очереди: параллельный save с устаревшей
        // ревизией сервер отвергает как conflict, хотя устройство одно.
        const run = async (): Promise<ProfileSaveResult> => {
          const current = get();
          if (!current.isAuthenticated) {
            return { success: true, revision: current.profileSyncRevision };
          }
          set({ profileSyncStatus: 'syncing', profileSyncError: null });
          const result = await saveProfileToSupabase(
            current.profile,
            current.scenarios,
            current.profileSyncRevision,
          );
          if (result.success) {
            set({
              profileSyncStatus: 'synced',
              profileSyncRevision: result.revision,
              profileSyncError: null,
              // Отпечаток того, что отправили, а не того, что стало: правка,
              // сделанная во время запроса, должна остаться «неотправленной».
              syncedFingerprint: syncFingerprint(current.profile, current.scenarios),
              syncedRevision: result.revision,
            });
            return result;
          }
          if (result.conflict) {
            // Conflict от СЕБЯ (гонка сохранений) содержимое не меняет: сервер
            // прислал ровно тот же профиль, что у нас локально. Показывать
            // «изменено на другом устройстве» при одном устройстве — ложь
            // (бета-аудит 11.12.2026): принимаем ревизию молча.
            const serverProfile = result.serverProfile;
            const latest = get();
            // Оба payload проходят через slim-формат (ingredients stripped),
            // поэтому сравнение не ложно-положительное из-за полноты разборов.
            const sameContent =
              serverProfile !== undefined &&
              JSON.stringify(
                toSyncPayload({ ...latest.profile, ...serverProfile }, serverProfile.routineCards),
              ) === JSON.stringify(toSyncPayload(latest.profile, latest.scenarios));
            if (sameContent) {
              set({
                profileSyncStatus: 'synced',
                profileSyncRevision: result.revision ?? latest.profileSyncRevision,
                profileSyncError: null,
                syncedFingerprint: syncFingerprint(latest.profile, latest.scenarios),
                syncedRevision: result.revision ?? latest.profileSyncRevision,
              });
              return { success: true, revision: result.revision ?? latest.profileSyncRevision };
            }
            set({
              profileSyncStatus: 'conflict',
              profileSyncRevision: result.revision ?? latest.profileSyncRevision,
              profileSyncError: result.error,
            });
            return result;
          }
          set({ profileSyncStatus: 'error', profileSyncError: result.error });
          if (import.meta.env.DEV) {
            console.error('Profile sync to Supabase failed:', result.error);
          }
          return result;
        };
        const queued = profileSyncQueue.then(run, run);
        profileSyncQueue = queued.catch(() => undefined);
        return queued;
      },

      resolveProfileConflict: async (choice) => {
        if (choice === 'local') {
          // Keep this device's edits: retry with the server revision we learned
          // from the conflict. This is an explicit user choice, not a silent win.
          await get().syncProfileToBackend();
          return;
        }
        // Reload from cloud: server wins, local unsynced edits are discarded.
        const result = await loadProfileFromSupabase();
        if (result.status !== 'success') {
          set({
            profileSyncStatus: 'error',
            profileSyncError: result.status === 'error' ? result.error : 'Profile not found',
          });
          return;
        }
        set((state) => serverProfileState(state, result.profile, result.revision));
      },

      // Cosmetic Bag methods (AM/PM routines)
      addToCosmeticBag: (item) =>
        set((state) => {
          const newBag = [...state.cosmeticBag, item];
          return withCosmeticBagUpdate(state, newBag);
        }),

      addItemToCard: (cardId, item) =>
        set((state) => {
          const target = state.scenarios.find((s) => s.id === cardId);
          if (!target) return state;
          if (cardId === state.activeScenarioId) {
            return withCosmeticBagUpdate(state, [...state.cosmeticBag, item]);
          }
          // Чужая карточка: сначала доезжает активный список (его правки не
          // должны потеряться), затем добавление в выбранную папку.
          const saved = saveActiveScenarioBag(
            state.scenarios,
            state.activeScenarioId,
            state.cosmeticBag,
          );
          scheduleProfileSync();
          return {
            scenarios: saved.map((s) =>
              s.id === cardId ? { ...s, items: [...s.items, item] } : s,
            ),
          };
        }),

      replaceWizardPlaceholders: (items) =>
        set((state) => {
          const kept = state.cosmeticBag.filter((i) => !i.isPlaceholder);
          const newBag = [...kept, ...items];
          return withCosmeticBagUpdate(state, newBag);
        }),

      removeFromCosmeticBag: (id) =>
        set((state) => {
          const newBag = state.cosmeticBag.filter((item) => item.id !== id);
          return withCosmeticBagUpdate(state, newBag);
        }),

      updateCosmeticBag: (id, updates) =>
        set((state) => {
          const newBag = state.cosmeticBag.map((item) =>
            item.id === id ? { ...item, ...updates } : item,
          );
          return withCosmeticBagUpdate(state, newBag);
        }),

      moveItemTimeOfDay: (id, timeOfDay) =>
        set((state) => {
          // Перенос между am/pm/both/shelf просто меняет поле timeOfDay
          // у одного элемента — без создания копий.
          const newBag = state.cosmeticBag.map((i) => (i.id === id ? { ...i, timeOfDay } : i));
          return withCosmeticBagUpdate(state, newBag);
        }),

      clearCosmeticBag: () => set((state) => withCosmeticBagUpdate(state, [])),

      duplicateCosmeticBagItem: (id) =>
        set((state) => {
          const item = state.cosmeticBag.find((i) => i.id === id);
          if (!item) return state;
          const duplicate: CosmeticBagItem = {
            ...item,
            id: crypto.randomUUID(),
            name: `${item.name} (копия)`,
            addedAt: new Date().toISOString(),
            timeOfDay: 'shelf',
            position: undefined,
          };
          return withCosmeticBagUpdate(state, [...state.cosmeticBag, duplicate]);
        }),

      archiveCosmeticBagItem: (id) =>
        set((state) => {
          const newBag = state.cosmeticBag.map((item) =>
            item.id === id ? { ...item, archived: true, timeOfDay: 'shelf' as const } : item,
          );
          return withCosmeticBagUpdate(state, newBag);
        }),

      unarchiveCosmeticBagItem: (id) =>
        set((state) => {
          const newBag = state.cosmeticBag.map((item) =>
            item.id === id ? { ...item, archived: false } : item,
          );
          return withCosmeticBagUpdate(state, newBag);
        }),

      ensureDefaultScenario: () => {
        const state = get();
        if (state.scenarios.length > 0) {
          if (!state.activeScenarioId) {
            const first = state.scenarios[0];
            set({
              activeScenarioId: first.id,
              cosmeticBag: first.items,
              profile: { ...state.profile, cosmeticBag: first.items },
            });
          }
          return;
        }
        const id = crypto.randomUUID();
        const scenario: RoutineScenario = {
          id,
          name: DEFAULT_SCENARIO_NAME,
          items: state.cosmeticBag,
          createdAt: new Date().toISOString(),
          goals: [],
          manualOverrides: {},
        };
        set({
          scenarios: [scenario],
          activeScenarioId: id,
        });
        scheduleProfileSync();
      },

      createScenario: (name, goals, comboId) => {
        const id = crypto.randomUUID();
        set((state) => {
          const savedScenarios = saveActiveScenarioBag(
            state.scenarios,
            state.activeScenarioId,
            state.cosmeticBag,
          );
          const scenario: RoutineScenario = {
            id,
            name: name.trim() || DEFAULT_SCENARIO_NAME,
            items: [],
            createdAt: new Date().toISOString(),
            goals: goals ?? [],
            comboId,
            manualOverrides: {},
          };
          return {
            scenarios: [...savedScenarios, scenario],
            activeScenarioId: id,
            cosmeticBag: [],
            profile: { ...state.profile, cosmeticBag: [] },
          };
        });
        scheduleProfileSync();
        return id;
      },

      switchScenario: (id) => {
        set((state) => {
          const target = state.scenarios.find((s) => s.id === id);
          if (!target || state.activeScenarioId === id) return state;
          const savedScenarios = saveActiveScenarioBag(
            state.scenarios,
            state.activeScenarioId,
            state.cosmeticBag,
          );
          const nextBag = target.items;
          return {
            scenarios: savedScenarios,
            activeScenarioId: id,
            cosmeticBag: nextBag,
            profile: { ...state.profile, cosmeticBag: nextBag },
          };
        });
        scheduleProfileSync();
      },

      deleteScenario: (id) => {
        set((state) => {
          const savedScenarios = saveActiveScenarioBag(
            state.scenarios,
            state.activeScenarioId,
            state.cosmeticBag,
          );
          const remaining = savedScenarios.filter((s) => s.id !== id);
          if (remaining.length === 0) {
            const newId = crypto.randomUUID();
            const scenario: RoutineScenario = {
              id: newId,
              name: DEFAULT_SCENARIO_NAME,
              items: [],
              createdAt: new Date().toISOString(),
              goals: [],
              manualOverrides: {},
            };
            return {
              scenarios: [scenario],
              activeScenarioId: newId,
              cosmeticBag: [],
              profile: { ...state.profile, cosmeticBag: [] },
            };
          }
          if (state.activeScenarioId !== id) {
            return { scenarios: remaining };
          }
          const next = remaining[0];
          return {
            scenarios: remaining,
            activeScenarioId: next.id,
            cosmeticBag: next.items,
            profile: { ...state.profile, cosmeticBag: next.items },
          };
        });
        scheduleProfileSync();
      },

      addScenario: (scenario) => {
        set((state) => ({
          scenarios: [...state.scenarios, scenario],
        }));
        scheduleProfileSync();
      },

      removeScenario: (id) => get().deleteScenario(id),

      updateScenario: (id, updates) => {
        set((state) => ({
          scenarios: state.scenarios.map((s) => (s.id === id ? { ...s, ...updates } : s)),
        }));
        scheduleProfileSync();
      },

      // Routine card actions (Phase 2) — updateScenario already schedules profile sync.
      setCardGoals: (id, goals) => {
        get().updateScenario(id, { goals });
      },

      setCardOverride: (id, slot, itemId) => {
        const card = get().scenarios.find((s) => s.id === id);
        if (!card) return;
        get().updateScenario(id, {
          manualOverrides: { ...(card.manualOverrides ?? {}), [slot]: itemId },
        });
      },

      clearCardOverrides: (id) => {
        get().updateScenario(id, { manualOverrides: {} });
      },

      markCardAssembled: (id) => {
        get().updateScenario(id, { autoAssembledAt: new Date().toISOString() });
      },

      dismissSlot: (slotKey) => {
        const id = get().activeScenarioId;
        const card = get().scenarios.find((s) => s.id === id);
        if (!id || !card) return;
        const dismissed = new Set(card.dismissedSlotKeys ?? []);
        dismissed.add(slotKey);
        get().updateScenario(id, { dismissedSlotKeys: [...dismissed] });
      },

      editSlot: (slotKey, edit) => {
        const id = get().activeScenarioId;
        const card = get().scenarios.find((s) => s.id === id);
        if (!id || !card) return;
        get().updateScenario(id, {
          slotEdits: { ...(card.slotEdits ?? {}), [slotKey]: edit },
        });
      },

      markBagAnalyzed: () => {
        const id = get().activeScenarioId;
        if (!id) return;
        get().updateScenario(id, { analyzedAt: new Date().toISOString() });
      },

      setDayEdit: (dayIdx, edit) => {
        const id = get().activeScenarioId;
        const card = get().scenarios.find((s) => s.id === id);
        if (!id || !card) return;
        get().updateScenario(id, {
          dayEdits: { ...(card.dayEdits ?? {}), [dayIdx]: edit },
        });
      },

      setSubscriptionTier: (tier, expiry) => {
        // Шаг 11: единый платный тариф — только premium.
        const isPaid = tier === 'premium';
        const current = get().account;
        set({
          subscriptionTier: tier,
          subscriptionExpiry: expiry || null,
          /* Зеркалим премиум-статус в `account`, чтобы любой компонент,
             читающий `account.isPremium` (например, AccountSection или
             бейдж возле e-mail), видел тот же результат, что и
             `subscriptionTier` — канонический источник локально. */
          account: current ? { ...current, isPremium: isPaid } : current,
        });
      },
    }),
    {
      name: 'inci-analyzer-storage',
      version: 8,
      // Hydration race fix: do NOT auto-rehydrate on store creation. Early
      // writers (initHistoryFromDB, completeOnboarding, ensureDefaultScenario)
      // could otherwise persist in-memory defaults before the async rehydrate
      // finishes, clobbering the user's saved state. Hydration is started
      // explicitly in main.tsx before ReactDOM.createRoot().
      skipHydration: true,
      onRehydrateStorage: () => (_state, error) => {
        if (error) {
          // Never crash the app on a corrupted persisted payload — log in DEV.
          if (import.meta.env.DEV) {
            console.error('[persist] rehydrate failed:', error);
          }
          // Битый payload удаляем, чтобы следующие записи (уже чистого
          // состояния) снова сохранялись вместо вечного молчания гейта.
          useAppStore.persist.clearStorage();
        }
        // Флаг выставляется при ОБЕИХ исходах: после ошибки приложение
        // продолжает работать с дефолтным состоянием и должно его писать.
        rehydrateSettled = true;
      },
      // Write gate for the same race: zustand v5 calls storage.setItem on
      // EVERY set(), so gating partialize alone is not enough. Until
      // rehydrate() finishes the in-memory state is pure defaults — drop
      // those writes entirely instead of persisting an empty/default state
      // over the user's saved data. Используется СОБСТВЕННЫЙ флаг
      // rehydrateSettled: hasHydrated() в zustand 5.0.12 не выставляется
      // при ошибке rehydrate и не успевают до write-back миграции.
      storage: createJSONStorage(() => {
        // Trailing debounce: zustand persist calls setItem on EVERY set(), and
        // the partialized slice (profile + cosmeticBag + historyMeta) is large
        // enough that a synchronous localStorage write per interaction janks
        // mobile. Coalesce bursts into a single write and flush on hide so
        // nothing is lost. getItem prefers the in-flight value so reads that
        // race the debounce still see the freshest state.
        const PERSIST_DEBOUNCE_MS = 300;
        let pendingName: string | null = null;
        let pendingValue: string | null = null;
        let timer: ReturnType<typeof setTimeout> | null = null;
        const flush = () => {
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
          if (pendingName !== null && pendingValue !== null) {
            try {
              localStorage.setItem(pendingName, pendingValue);
            } catch {
              /* quota / private mode — drop the write, keep running */
            }
          }
          pendingName = null;
          pendingValue = null;
        };
        if (typeof window !== 'undefined') {
          window.addEventListener('pagehide', flush);
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') flush();
          });
        }
        return {
          getItem: (name) =>
            name === pendingName && pendingValue !== null
              ? pendingValue
              : localStorage.getItem(name),
          setItem: (name, value) => {
            if (!rehydrateSettled) return;
            // Under Vitest keep writes synchronous so the persistence-gate
            // tests stay deterministic; the debounce is a runtime perf
            // optimization and is not what those tests assert.
            if ((import.meta.env as { VITEST?: boolean }).VITEST) {
              try {
                localStorage.setItem(name, value);
              } catch {
                /* ignore */
              }
              return;
            }
            pendingName = name;
            pendingValue = value;
            if (timer) clearTimeout(timer);
            timer = setTimeout(flush, PERSIST_DEBOUNCE_MS);
          },
          removeItem: (name) => {
            flush();
            localStorage.removeItem(name);
          },
        };
      }),
      migrate: (persistedState: unknown, version: number) => {
        let state: unknown = persistedState;
        if (version < 4) {
          state = migrateLegacyToV4(state);
        }
        if (version < 5) {
          state = migrateV4ToV5(state);
        }
        if (version < 6) {
          // Шаг 11: тариф Pro упразднён — купившие его сохраняют платный
          // статус как premium (иначе существующие пользователи потеряли бы
          // оплаченный доступ после обновления).
          const s = state as { subscriptionTier?: string } | null;
          if (s && s.subscriptionTier === 'pro') {
            s.subscriptionTier = 'premium';
          }
        }
        if (version < 7) {
          // Существующие пользователи уже проходили онбординг до появления
          // флага — считаем их профиль заполненным, чтобы эксперт не просил
          // его заполнить заново.
          const s = state as { profilePersonalized?: boolean } | null;
          if (s) {
            s.profilePersonalized = true;
          }
        }
        if (version < 8) {
          // SEC-04: тариф больше не персистится. Старые записи с локальным
          // 'premium' (в т.ч. включённым через DevTools) стираются — статус
          // придёт из БД при hydrateFromBackend.
          const s = state as { subscriptionTier?: unknown; subscriptionExpiry?: unknown } | null;
          if (s) {
            delete s.subscriptionTier;
            delete s.subscriptionExpiry;
          }
        }
        // Миграция применена: zustand сразу после этого делает write-back
        // мигрированного состояния (ещё ДО hasHydrated) — разрешаем его.
        rehydrateSettled = true;
        return state as Partial<AppState>;
      },
      // Кастомный merge обязателен: по умолчанию zustand мержит поверхностно, и
      // payload, в котором у profile нет массива (гость, либо запись от более
      // раннего билда на ТОЙ ЖЕ версии persist), доезжает до компонента как
      // undefined. Смоук 08.10.2026: вкладка «Профиль» падала целиком на
      // profile.concerns.map, и пользователь видел ErrorBoundary
      // «Что-то пошло не так» вместо профиля.
      // migrate этого не ловит: при совпавшей версии он не вызывается.
      merge: (persistedState: unknown, currentState: AppState): AppState => {
        const p = (persistedState ?? {}) as Partial<AppState>;
        // SEC-04: защита в глубину — даже если в слотке той же версии остался
        // тариф (ручная правка localStorage), он не попадает в стор.
        delete p.subscriptionTier;
        delete p.subscriptionExpiry;
        // Флаг «профиль заполнен осознанно» живёт в profile.personalized — это
        // читают «Мэтч» и подсказки. Старый top-level профильный флаг остаётся
        // только в persist-слотке (миграция v7), поэтому проецируем его сюда.
        const personalized = Boolean(p.profilePersonalized) || Boolean(p.profile?.personalized);
        const mergedProfile = { ...DEFAULT_PROFILE, ...(p.profile ?? {}), personalized };
        // UI-02: легаси-онбординг писал '2A'..'4C' — нормализуем к канону '2a'..'4c'.
        if (typeof mergedProfile.curlType === 'string') {
          mergedProfile.curlType = mergedProfile.curlType.toLowerCase() as UserProfile['curlType'];
        }
        // Single-copy bag rehydration: partialize no longer duplicates the active
        // bag into `profile.cosmeticBag` and top-level `cosmeticBag` when scenarios
        // are present. Derive the mirror cleanly from the active scenario on boot.
        const persistedScenarios = Array.isArray(p.scenarios) ? p.scenarios : [];
        const activeScenario =
          persistedScenarios.find((s) => s.id === p.activeScenarioId) ?? persistedScenarios[0];
        const resolvedBag =
          activeScenario && Array.isArray(activeScenario.items)
            ? activeScenario.items
            : Array.isArray(p.cosmeticBag) && p.cosmeticBag.length > 0
              ? p.cosmeticBag
              : Array.isArray(p.profile?.cosmeticBag)
                ? p.profile.cosmeticBag
                : [];
        mergedProfile.cosmeticBag = resolvedBag;
        const rawSub = p.selectedSubcategory as Partial<Subcategory> | null | undefined;
        const validSubcategory: Subcategory | null =
          rawSub &&
          typeof rawSub === 'object' &&
          typeof rawSub.id === 'string' &&
          rawSub.id.length > 0 &&
          typeof rawSub.title === 'string' &&
          rawSub.title.length > 0
            ? (rawSub as Subcategory)
            : null;
        return {
          ...currentState,
          ...p,
          selectedSubcategory: validSubcategory,
          cosmeticBag: resolvedBag,
          profile: mergedProfile,
        };
      },
      partialize: (state) => {
        // Persist cosmeticBag ONCE (inside scenarios when present, or top-level
        // when no scenarios exist) instead of triple-serializing it in localStorage.
        const profileWithoutBag = { ...state.profile };
        delete profileWithoutBag.cosmeticBag;
        return {
          onboardingCompleted: state.onboardingCompleted,
          profilePersonalized: state.profilePersonalized,
          historyMeta: state.historyMeta,
          profile: profileWithoutBag,
          privacyAccepted: state.privacyAccepted,
          privacyAcceptedDate: state.privacyAcceptedDate,
          privacyVersion: state.privacyVersion,
          cosmeticBag: state.scenarios.length > 0 ? [] : state.cosmeticBag,
          scenarios: state.scenarios,
          activeScenarioId: state.activeScenarioId ?? '',
          // FE-04: выбор категории переживает F5 на /subcategory — раньше стор
          // не персистил его, и экран молча переключался на волосы.
          selectedCategory: state.selectedCategory,
          selectedSubcategory: state.selectedSubcategory,
          localOwnerId: state.localOwnerId,
          syncedFingerprint: state.syncedFingerprint,
          syncedRevision: state.syncedRevision,
          // SEC-04: subscriptionTier/subscriptionExpiry НЕ персистятся —
          // авторитет только в БД (hydrateFromBackend), иначе DevTools включал
          // Premium за 2 секунды, а logout оставлял чужой тариф на устройстве.
        };
      },
    },
  ),
);

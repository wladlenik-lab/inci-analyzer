import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  AccountInfo,
  AppScreen,
  CategoryType,
  UserProfile,
  AnalysisResult,
  Subcategory,
  CosmeticBagItem,
  RoutineScenario,
  CosmeticGoal,
} from "../types";
import { offlineQueue } from "../services/offlineQueue";
import { supabase } from "../lib/supabase";
import { 
  saveProfileToSupabase, 
  loadProfileFromSupabase,
  syncProfile 
} from "../services/profileSyncService";
import { translations } from "../i18n";
import { CURRENT_PRIVACY_VERSION } from "../constants/legal";

const DEFAULT_SCENARIO_NAME = "Основная";

function syncScenarioItems(
  scenarios: RoutineScenario[],
  activeScenarioId: string | null,
  newBag: CosmeticBagItem[],
): RoutineScenario[] {
  if (!activeScenarioId) return scenarios;
  return scenarios.map((s) =>
    s.id === activeScenarioId ? { ...s, items: newBag } : s,
  );
}

function withCosmeticBagUpdate(
  state: {
    scenarios: RoutineScenario[];
    activeScenarioId: string | null;
    profile: UserProfile;
  },
  newBag: CosmeticBagItem[],
) {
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
  return scenarios.map((s) =>
    s.id === activeScenarioId ? { ...s, items: cosmeticBag } : s,
  );
}

const DEFAULT_PROFILE: UserProfile = {
  firstName: "",
  lastName: "",
  age: undefined,
  gender: "",
  skinType: "normal",
  sensitivity: "low",
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  hairType: undefined,
  hairThickness: undefined,
  hairDensity: undefined,
  scalpType: undefined,
  hairPorosity: undefined,
  colorTreated: undefined,
  hairConcerns: [],
  showUnknownIngredients: true,
  concentrationUnit: "percent",
  showConflicts: true,
  language: "ru",
  theme: "system",
  notificationsEnabled: true,
  haptics: true,
  appLockEnabled: false,
  appLockPinHash: "",
  appLockTimeoutMinutes: 0,
};

export interface ToastMessage {
  id: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface AppState {
  currentScreen: AppScreen;
  onboardingCompleted: boolean;
  selectedCategory: CategoryType | null;
  selectedSubcategory: Subcategory | null;
  history: AnalysisResult[];
  profile: UserProfile;
  account: AccountInfo | null;
  currentAnalysis: AnalysisResult | null;
  isAuthenticated: boolean;

  // Cosmetic Bag
  cosmeticBag: CosmeticBagItem[];
  scenarios: RoutineScenario[];
  activeScenarioId: string | null;

  subscriptionTier: import("../types").SubscriptionTier;
  subscriptionExpiry: string | null;
  setSubscriptionTier: (tier: import("../types").SubscriptionTier, expiry?: string | null) => void;

  toasts: ToastMessage[];
  addToast: (
    message: string,
    type?: "info" | "success" | "warning" | "error",
    duration?: number,
    action?: { label: string; onClick: () => void },
  ) => void;
  removeToast: (id: string) => void;

  setScreen: (screen: AppScreen) => void;
  completeOnboarding: () => void;
  selectCategory: (category: CategoryType) => void;
  selectSubcategory: (sub: Subcategory | null) => void;
  setCurrentAnalysis: (analysis: AnalysisResult | null) => void;
  saveAnalysis: (analysis: AnalysisResult) => void;
  deleteAnalysis: (id: string) => void;
  clearHistory: () => void;
  updateProfile: (updates: Partial<UserProfile>) => void;
  setAccount: (account: AccountInfo | null) => void;

  privacyAccepted: boolean;
  privacyAcceptedDate: string | null;
  privacyVersion: string | null;
  acceptPrivacyPolicy: (version: string) => void;

  // Auth & Sync functions
  onLogin: (accessToken: string, user: Record<string, unknown>) => Promise<void>;
  onLogout: () => void;
  hydrateFromBackend: () => Promise<void>;
  syncAnalysisToBackend: (analysis: AnalysisResult) => Promise<void>;
  syncProfileToBackend: () => Promise<void>;

  // Cosmetic Bag methods (AM/PM routines)
  addToCosmeticBag: (item: CosmeticBagItem) => void;
  replaceWizardPlaceholders: (items: CosmeticBagItem[]) => void;
  removeFromCosmeticBag: (id: string) => void;
  updateCosmeticBag: (id: string, updates: Partial<CosmeticBagItem>) => void;
  moveItemTimeOfDay: (id: string, timeOfDay: "am" | "pm" | "both" | "shelf") => void;
  clearCosmeticBag: () => void;
  duplicateCosmeticBagItem: (id: string) => void;
  archiveCosmeticBagItem: (id: string) => void;

  // Scenarios
  ensureDefaultScenario: () => void;
  createScenario: (name: string) => void;
  switchScenario: (id: string) => void;
  deleteScenario: (id: string) => void;
  addScenario: (scenario: RoutineScenario) => void;
  removeScenario: (id: string) => void;
  updateScenario: (id: string, updates: Partial<RoutineScenario>) => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentScreen: "home",
      onboardingCompleted: false,
      selectedCategory: null,
      selectedSubcategory: null,
      history: [],
      currentAnalysis: null,
      profile: DEFAULT_PROFILE,
      account: null,
      privacyAccepted: false,
      privacyAcceptedDate: null,
      privacyVersion: null,
      isAuthenticated: false,
      cosmeticBag: [],
      scenarios: [],
      activeScenarioId: null,
      subscriptionTier: "free",
      subscriptionExpiry: null,

      toasts: [],
      addToast: (message, type = "info", duration = 3000, action) =>
        set((state) => ({
          toasts: [
            ...state.toasts,
            {
              id:
                typeof crypto !== "undefined" &&
                typeof crypto.randomUUID === "function"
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
          currentScreen: "home",
        }),
      selectCategory: (category) =>
        set({ selectedCategory: category, currentScreen: "subcategory" }),
      selectSubcategory: (sub) =>
        set({
          selectedSubcategory: sub,
          currentScreen: sub ? "input" : "home",
        }),
      setCurrentAnalysis: (analysis) => set({ currentAnalysis: analysis }),
      saveAnalysis: (analysis) =>
        set((state) => {
          const exists = state.history.find((a) => a.id === analysis.id);
          if (exists) return state;
          return { history: [analysis, ...state.history] };
        }),
      deleteAnalysis: (id) =>
        set((state) => ({
          history: state.history.filter((a) => a.id !== id),
        })),
      clearHistory: () => set({ history: [] }),
      updateProfile: (updates) => {
        set((state) => ({
          profile: { ...state.profile, ...updates },
        }));
        // Automatically sync changes to backend if authenticated
        const state = get();
        if (state.isAuthenticated) {
          state
            .syncProfileToBackend()
            .catch((err) => {
              if (import.meta.env.DEV) {
                console.error("Auto-sync profile failed", err);
              }
            });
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
        set({ isAuthenticated: true });
        await get().hydrateFromBackend();
      },

      onLogout: async () => {
        await supabase.auth.signOut({ scope: "global" });
        await offlineQueue.clearQueue();
        set({
          isAuthenticated: false,
          account: null,
          history: [],
          profile: DEFAULT_PROFILE,
          cosmeticBag: [],
          scenarios: [],
          activeScenarioId: null,
        });
      },

      hydrateFromBackend: async () => {
        try {
          // Загружаем профиль из Supabase через profileSyncService (с hair-полями)
          const supabaseProfile = await loadProfileFromSupabase();
          
          if (supabaseProfile) {
            // Обновляем профиль в store данными из Supabase
            set((state) => ({
              profile: {
                ...state.profile,
                ...supabaseProfile,
              },
            }));
          }

          // Загружаем историю анализов (используем старую логику)
          const { data: { user } } = await supabase.auth.getUser();
          
          if (!user) {
            console.log('No user authenticated, skipping history sync');
            return;
          }

          const { data: profileData, error: profileError } = await supabase
            .from("user_profiles")
            .select("*")
            .single();
          if (profileError) throw profileError;

          const stateBefore = get();

          if (profileData) {
            set({
              account: {
                id: profileData.id,
                email: profileData.email ?? null,
                authProvider: profileData.auth_provider || "email",
                isPremium: !!profileData.is_premium,
                isAdmin: !!profileData.is_admin,
                createdAt: profileData.created_at ?? null,
              },
            });
            // Merge: backend wins, but local fills empty fields (guest → registered migration)
            set((state) => ({
              profile: {
                ...state.profile,
                firstName: profileData.first_name || state.profile.firstName || "",
                lastName: profileData.last_name || state.profile.lastName || "",
                age: profileData.age ?? state.profile.age,
                gender: profileData.gender || state.profile.gender || "",
                skinType: profileData.skin_type || state.profile.skinType || "normal",
                sensitivity: profileData.sensitivity || state.profile.sensitivity || "low",
                concerns: profileData.concerns ?? state.profile.concerns ?? [],
                allergies: profileData.allergies ?? state.profile.allergies ?? [],
                pregnancy: profileData.pregnancy ?? state.profile.pregnancy ?? false,
                strictMode: profileData.strict_mode ?? state.profile.strictMode ?? false,
                hairType: profileData.hair_type || state.profile.hairType,
                hairThickness: profileData.hair_thickness ?? state.profile.hairThickness,
                hairDensity: profileData.hair_density ?? state.profile.hairDensity,
                scalpType: profileData.scalp_type ?? state.profile.scalpType,
                hairPorosity: profileData.hair_porosity ?? state.profile.hairPorosity,
                curlType: profileData.curl_type ?? state.profile.curlType,
                colorTreated: profileData.color_treated ?? state.profile.colorTreated,
                hairConcerns: profileData.hair_concerns ?? state.profile.hairConcerns ?? [],
                showUnknownIngredients:
                  profileData.show_unknown_ingredients ?? state.profile.showUnknownIngredients ?? true,
                concentrationUnit:
                  profileData.concentration_unit || state.profile.concentrationUnit || "percent",
                showConflicts: profileData.show_conflicts ?? state.profile.showConflicts ?? true,
                language: profileData.language || state.profile.language || "ru",
                theme: profileData.theme || state.profile.theme || "system",
                notificationsEnabled:
                  profileData.notifications_enabled ?? state.profile.notificationsEnabled ?? true,
                appLockTimeoutMinutes:
                  profileData.app_lock_timeout_minutes ?? state.profile.appLockTimeoutMinutes ?? 0,
              },
            }));

            // Merge Cosmetic Bag: local (guest) + cloud, deduplicate by product name
            const cloudBag = profileData.cosmetic_bag || [];
            const localBag = stateBefore.cosmeticBag || [];
            const mergedBagMap = new Map<string, CosmeticBagItem>();
            
            cloudBag.forEach((item: CosmeticBagItem) => mergedBagMap.set(item.name, item));
            localBag.forEach((item: CosmeticBagItem) => mergedBagMap.set(item.name, item));
            
            const mergedBag = Array.from(mergedBagMap.values());
            set({ cosmeticBag: mergedBag });
            
            // Critical: Trigger a sync back to backend if guest data was merged
            if (localBag.length > 0) {
              get().syncProfileToBackend().catch(err => console.error("Final sync after login failed:", err));
            }
          }

          // Merge history: local + backend, deduplicate by id, keep local items if conflict
          let historyQuery = supabase
            .from("analysis_history")
            .select("analysis_data")
            .order("created_at", { ascending: false });
          if (profileData?.id) {
            historyQuery = historyQuery.eq("user_id", profileData.id);
          }
          const { data: historyData, error: historyError } = await historyQuery;
          if (historyError) throw historyError;

          const backendHistory = (historyData || []).map(
            (item: { analysis_data: AnalysisResult }) => item.analysis_data,
          );

          const localHistory = stateBefore.history || [];
          const mergedMap = new Map<string, AnalysisResult>();

          // Local items first (guest data wins if conflict)
          localHistory.forEach((item) => mergedMap.set(item.id, item));
          // Then backend items
          backendHistory.forEach((item) => mergedMap.set(item.id, item));

          const mergedHistory = Array.from(mergedMap.values()).sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
          );

          set({ history: mergedHistory });

          // Push any local-only items to backend (migration from guest to registered)
          const backendIds = new Set(backendHistory.map((h) => h.id));
          const localOnly = localHistory.filter((h) => !backendIds.has(h.id));
          for (const analysis of localOnly) {
            await get().syncAnalysisToBackend(analysis);
          }

          if (localOnly.length > 0) {
            get().addToast(
              `Синхронизировано ${localOnly.length} анализа(ов) из локального хранилища`,
              "success",
            );
          }
        } catch (error) {
          if (import.meta.env.DEV) {
            console.error("Failed to hydrate from Supabase:", error);
          }
        }
      },

      syncAnalysisToBackend: async (analysis) => {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          await offlineQueue.addItem("analysis", analysis);
          return;
        }

        if (!offlineQueue.isOnline()) {
          await offlineQueue.addItem("analysis", analysis);
          const _tr = (translations as any)[get().profile.language] ?? translations.ru;
          get().addToast(_tr.offline.analysisSavedLocally, "info");
          return;
        }

        try {
          const { error } = await supabase.from("analysis_history").insert({
            analysis_data: analysis,
            user_id: user.id,
          });
          if (error) throw new Error(error.message);
        } catch (error) {
          if (import.meta.env.DEV) {
            console.error("Failed to sync analysis to Supabase:", error);
          }
          await offlineQueue.addItem("analysis", analysis);
          const _tr2 = (translations as any)[get().profile.language] ?? translations.ru;
          get().addToast(_tr2.offline.analysisSyncError, "warning");
        }
      },

      syncProfileToBackend: async () => {
        const state = get();
        const result = await saveProfileToSupabase(state.profile);
        if (!result.success && import.meta.env.DEV) {
          console.error("Profile sync to Supabase failed:", result.error);
        }
      },

      // ═══════════════════════════════════════════════════════════════
      //  LEGACY: старый syncProfileToBackend заменён на Supabase
      //  Старый код оставлен для совместимости:
      // ═══════════════════════════════════════════════════════════════
      _legacySyncProfileToBackend: async () => {
        const state = get();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          return;
        }

        const profilePayload = {
          id: user.id,
          first_name: state.profile.firstName,
          last_name: state.profile.lastName,
          age: state.profile.age,
          gender: state.profile.gender,
          skin_type: state.profile.skinType,
          sensitivity: state.profile.sensitivity,
          concerns: state.profile.concerns,
          allergies: state.profile.allergies,
          pregnancy: state.profile.pregnancy,
          strict_mode: state.profile.strictMode,
          hair_type: state.profile.hairType,
          hair_concerns: state.profile.hairConcerns,
          show_unknown_ingredients: state.profile.showUnknownIngredients,
          concentration_unit: state.profile.concentrationUnit,
          show_conflicts: state.profile.showConflicts,
          language: state.profile.language,
          theme: state.profile.theme,
          notifications_enabled: state.profile.notificationsEnabled,
          app_lock_timeout_minutes: state.profile.appLockTimeoutMinutes ?? 0,
        };

        if (!offlineQueue.isOnline()) {
          await offlineQueue.addItem("profile", profilePayload as Record<string, unknown>);
          const _tr3 = (translations as any)[get().profile.language] ?? translations.ru;
          get().addToast(_tr3.offline.profileSavedLocally, "info");
          return;
        }

        try {
          const { error } = await supabase
            .from("profiles")
            .upsert(profilePayload);
          if (error) throw new Error(error.message);
        } catch (error) {
          if (import.meta.env.DEV) {
            console.error("Failed to sync profile to backend:", error);
          }
          // FIX: Reuse profilePayload — no more duplicate field listing
          await offlineQueue.addItem("profile", profilePayload as Record<string, unknown>);
          const _tr4 = (translations as any)[get().profile.language] ?? translations.ru;
          get().addToast(_tr4.offline.profileSyncError, "warning");
        }
      },

      // Cosmetic Bag methods (AM/PM routines)
      addToCosmeticBag: (item) =>
        set((state) => {
          const newBag = [...state.cosmeticBag, item];
          return withCosmeticBagUpdate(state, newBag);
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
          const item = state.cosmeticBag.find((i) => i.id === id);
          if (!item) return state;

          // Moving to "both" from a non-both state: duplicate the other routine
          if (timeOfDay === "both" && item.timeOfDay !== "both") {
            const otherTime: "am" | "pm" | undefined = item.timeOfDay === "am" ? "pm" : item.timeOfDay === "pm" ? "am" : undefined;
            if (otherTime) {
              const duplicate: CosmeticBagItem = {
                ...item,
                id: crypto.randomUUID(),
                timeOfDay: otherTime,
                addedAt: new Date().toISOString(),
                position: undefined,
              };
              const newBag = state.cosmeticBag.map((i) =>
                i.id === id ? { ...i, timeOfDay: "both" as const } : i,
              ).concat(duplicate) as CosmeticBagItem[];
              return withCosmeticBagUpdate(state, newBag);
            }
            // from shelf to both: create am + pm copies, remove original
            const amCopy = {
              ...item,
              id: crypto.randomUUID(),
              timeOfDay: "am" as const,
              addedAt: new Date().toISOString(),
              position: undefined,
            } as CosmeticBagItem;
            const pmCopy = {
              ...item,
              id: crypto.randomUUID(),
              timeOfDay: "pm" as const,
              addedAt: new Date().toISOString(),
              position: undefined,
            } as CosmeticBagItem;
            const newBag = state.cosmeticBag.filter((i) => i.id !== id).concat(amCopy, pmCopy) as CosmeticBagItem[];
            return withCosmeticBagUpdate(state, newBag);
          }

          // Moving from "both" to am/pm: keep the other routine by duplicating
          if (item.timeOfDay === "both" && timeOfDay !== "both") {
            const otherTime: "am" | "pm" | undefined = timeOfDay === "am" ? "pm" : timeOfDay === "pm" ? "am" : undefined;
            if (otherTime) {
              const duplicate: CosmeticBagItem = {
                ...item,
                id: crypto.randomUUID(),
                timeOfDay: otherTime,
                addedAt: new Date().toISOString(),
                position: undefined,
              };
              const newBag = state.cosmeticBag.map((i) =>
                i.id === id ? { ...i, timeOfDay: timeOfDay as "am" | "pm" | "both" | "shelf" } : i,
              ).concat(duplicate) as CosmeticBagItem[];
              return withCosmeticBagUpdate(state, newBag);
            }
          }

          const newBag = state.cosmeticBag.map((i) =>
            i.id === id ? { ...i, timeOfDay } : i,
          );
          return withCosmeticBagUpdate(state, newBag);
        }),

      clearCosmeticBag: () =>
        set((state) => withCosmeticBagUpdate(state, [])),

      duplicateCosmeticBagItem: (id) =>
        set((state) => {
          const item = state.cosmeticBag.find((i) => i.id === id);
          if (!item) return state;
          const duplicate: CosmeticBagItem = {
            ...item,
            id: crypto.randomUUID(),
            name: `${item.name} (копия)`,
            addedAt: new Date().toISOString(),
            timeOfDay: "shelf",
            position: undefined,
          };
          return withCosmeticBagUpdate(state, [...state.cosmeticBag, duplicate]);
        }),

      archiveCosmeticBagItem: (id) =>
        set((state) => {
          const newBag = state.cosmeticBag.map((item) =>
            item.id === id ? { ...item, archived: true, timeOfDay: "shelf" as const } : item,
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
        };
        set({
          scenarios: [scenario],
          activeScenarioId: id,
        });
      },

      createScenario: (name) =>
        set((state) => {
          const savedScenarios = saveActiveScenarioBag(
            state.scenarios,
            state.activeScenarioId,
            state.cosmeticBag,
          );
          const id = crypto.randomUUID();
          const scenario: RoutineScenario = {
            id,
            name: name.trim() || DEFAULT_SCENARIO_NAME,
            items: [],
            createdAt: new Date().toISOString(),
          };
          return {
            scenarios: [...savedScenarios, scenario],
            activeScenarioId: id,
            cosmeticBag: [],
            profile: { ...state.profile, cosmeticBag: [] },
          };
        }),

      switchScenario: (id) =>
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
        }),

      deleteScenario: (id) =>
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
        }),

      addScenario: (scenario) =>
        set((state) => ({
          scenarios: [...state.scenarios, scenario],
        })),

      removeScenario: (id) => get().deleteScenario(id),

      updateScenario: (id, updates) =>
        set((state) => ({
          scenarios: state.scenarios.map((s) =>
            s.id === id ? { ...s, ...updates } : s,
          ),
        })),

      setSubscriptionTier: (tier, expiry) =>
        set({
          subscriptionTier: tier,
          subscriptionExpiry: expiry || null,
        }),
    }),
    {
      name: "inci-analyzer-storage",
      version: 3,
      migrate: (persistedState: unknown) => {
        const state = (persistedState as Partial<AppState>) || {};
        let scenarios = (state.scenarios || []).map((scenario) => {
          const items = Array.isArray(scenario.items) ? scenario.items : [];
          const isLegacySubset =
            items.length > 0 &&
            typeof items[0] === "object" &&
            items[0] !== null &&
            "productId" in items[0];
          return {
            ...scenario,
            items: isLegacySubset ? [] : (items as CosmeticBagItem[]),
          };
        });
        let cosmeticBag = state.cosmeticBag || [];
        let activeScenarioId = state.activeScenarioId ?? null;

        if (scenarios.length === 0) {
          const id =
            typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : "default-scenario";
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

        return {
          ...state,
          scenarios,
          activeScenarioId,
          cosmeticBag,
          profile: {
            ...DEFAULT_PROFILE,
            ...(state.profile || {}),
            cosmeticBag,
          },
        };
      },
      partialize: (state) => ({
        onboardingCompleted: state.onboardingCompleted,
        history: state.history,
        profile: state.profile,
        privacyAccepted: state.privacyAccepted,
        privacyAcceptedDate: state.privacyAcceptedDate,
        privacyVersion: state.privacyVersion,
        cosmeticBag: state.cosmeticBag,
        scenarios: state.scenarios,
        activeScenarioId: state.activeScenarioId,
        subscriptionTier: state.subscriptionTier,
        subscriptionExpiry: state.subscriptionExpiry,
      }),
    },
  ),
);

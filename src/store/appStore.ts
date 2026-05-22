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
  CosmeticBagAnalysis,
  CosmeticGoal,
} from "../types";
import { offlineQueue } from "../services/offlineQueue";
import { supabase } from "../lib/supabase";
import { CURRENT_PRIVACY_VERSION } from "../constants/legal";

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
  cosmeticBagAnalysis: CosmeticBagAnalysis | null;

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
  removeFromCosmeticBag: (id: string) => void;
  updateCosmeticBag: (id: string, updates: Partial<CosmeticBagItem>) => void;
  moveItemTimeOfDay: (id: string, timeOfDay: "am" | "pm" | "both") => void;
  clearCosmeticBag: () => void;
  setCosmeticBagAnalysis: (analysis: CosmeticBagAnalysis | null) => void;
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
      profile: {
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
        hairType: "",
        hairConcerns: [],
        showUnknownIngredients: true,
        concentrationUnit: "percent",
        showConflicts: true,
        language: "ru",
        theme: "system",
        notificationsEnabled: true,
      },
      account: null,
      privacyAccepted: false,
      privacyAcceptedDate: null,
      privacyVersion: null,
      isAuthenticated: false,
      cosmeticBag: [],
      cosmeticBagAnalysis: null,
      subscriptionTier: "free",
      subscriptionExpiry: null,

      toasts: [],
      addToast: (message, type = "info", duration = 3000, action) =>
        set((state) => ({
          toasts: [
            ...state.toasts,
            {
              id: crypto.randomUUID(), // FIX #33: UUID is cryptographically random, unlike Math.random()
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
            .catch((err) => console.error("Auto-sync profile failed", err));
        }
      },
      setAccount: (account) => set({ account }),
      acceptPrivacyPolicy: (version) =>
        set({
          privacyAccepted: true,
          privacyAcceptedDate: new Date().toISOString(),
          privacyVersion: version,
        }),

      onLogin: async (_accessToken, user) => {
        // Token managed by Supabase client; keep user info for UX
        localStorage.setItem("user", JSON.stringify(user));
        set({ isAuthenticated: true });
        await get().hydrateFromBackend();
      },

      onLogout: async () => {
        await supabase.auth.signOut({ scope: "global" });
        localStorage.removeItem("user");
        set({
          isAuthenticated: false,
          account: null,
          history: [],
          cosmeticBag: [],
          cosmeticBagAnalysis: null,
        });
      },

      hydrateFromBackend: async () => {
        try {
          const { data: profileData, error: profileError } = await supabase
            .from("profiles")
            .select("*")
            .single();
          if (profileError) throw profileError;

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
            set((state) => ({
              profile: {
                ...state.profile,
                firstName: profileData.first_name || "",
                lastName: profileData.last_name || "",
                age: profileData.age,
                gender: profileData.gender || "",
                skinType: profileData.skin_type || "normal",
                sensitivity: profileData.sensitivity || "low",
                concerns: profileData.concerns || [],
                allergies: profileData.allergies || [],
                pregnancy: profileData.pregnancy || false,
                strictMode: profileData.strict_mode || false,
                hairType: profileData.hair_type || "",
                hairConcerns: profileData.hair_concerns || [],
                showUnknownIngredients:
                  profileData.show_unknown_ingredients !== false,
                concentrationUnit:
                  profileData.concentration_unit || "percent",
                showConflicts: profileData.show_conflicts !== false,
                language: profileData.language || "ru",
                theme: profileData.theme || "system",
                notificationsEnabled:
                  profileData.notifications_enabled !== false,
              },
            }));
          }

          const { data: historyData, error: historyError } = await supabase
            .from("analysis_history")
            .select("analysis_data")
            .order("created_at", { ascending: false });
          if (historyError) throw historyError;

          set({
            history: (historyData || []).map(
              (item: { analysis_data: AnalysisResult }) => item.analysis_data,
            ),
          });
        } catch (error) {
          console.error("Failed to hydrate from Supabase:", error);
        }
      },

      syncAnalysisToBackend: async (analysis) => {
        if (!offlineQueue.isOnline()) {
          await offlineQueue.addItem("analysis", analysis);
          get().addToast(
            "Анализ сохранен локально (автосинхронизация при подключении)",
            "info",
          );
          return;
        }

        try {
          const { error } = await supabase.from("analysis_history").insert({
            analysis_data: analysis,
          });
          if (error) throw new Error(error.message);
        } catch (error) {
          console.error("Failed to sync analysis to Supabase:", error);
          await offlineQueue.addItem("analysis", analysis);
          get().addToast(
            "Ошибка синхронизации, анализ сохранен локально",
            "warning",
          );
        }
      },

      syncProfileToBackend: async () => {
        const state = get();

        const profilePayload = {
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
        };

        if (!offlineQueue.isOnline()) {
          await offlineQueue.addItem("profile", profilePayload as Record<string, unknown>);
          get().addToast(
            "Профиль сохранен локально (автосинхронизация при подключении)",
            "info",
          );
          return;
        }

        try {
          const { error } = await supabase
            .from("profiles")
            .upsert(profilePayload);
          if (error) throw new Error(error.message);
        } catch (error) {
          console.error("Failed to sync profile to backend:", error);
          // FIX: Reuse profilePayload — no more duplicate field listing
          await offlineQueue.addItem("profile", profilePayload as Record<string, unknown>);
          get().addToast(
            "Ошибка синхронизации, профиль сохранен локально",
            "warning",
          );
        }
      },

      // Cosmetic Bag methods (AM/PM routines)
      addToCosmeticBag: (item) =>
        set((state) => ({
          cosmeticBag: [...state.cosmeticBag, item],
        })),

      removeFromCosmeticBag: (id) =>
        set((state) => ({
          cosmeticBag: state.cosmeticBag.filter((item) => item.id !== id),
        })),

      updateCosmeticBag: (id, updates) =>
        set((state) => ({
          cosmeticBag: state.cosmeticBag.map((item) =>
            item.id === id ? { ...item, ...updates } : item,
          ),
        })),

      moveItemTimeOfDay: (id, timeOfDay) =>
        set((state) => ({
          cosmeticBag: state.cosmeticBag.map((item) =>
            item.id === id ? { ...item, timeOfDay } : item,
          ),
        })),

      clearCosmeticBag: () =>
        set({
          cosmeticBag: [],
          cosmeticBagAnalysis: null,
        }),

      setCosmeticBagAnalysis: (analysis) =>
        set({
          cosmeticBagAnalysis: analysis,
        }),

      setSubscriptionTier: (tier, expiry) =>
        set({
          subscriptionTier: tier,
          subscriptionExpiry: expiry || null,
        }),
    }),
    {
      name: "inci-analyzer-storage",
      partialize: (state) => ({
        onboardingCompleted: state.onboardingCompleted,
        history: state.history,
        profile: state.profile,
        privacyAccepted: state.privacyAccepted,
        privacyAcceptedDate: state.privacyAcceptedDate,
        privacyVersion: state.privacyVersion,
        cosmeticBag: state.cosmeticBag,
        subscriptionTier: state.subscriptionTier,
        subscriptionExpiry: state.subscriptionExpiry,
      }),
    },
  ),
);

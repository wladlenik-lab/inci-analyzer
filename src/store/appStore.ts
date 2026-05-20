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
import { setAccessToken, fetchWithAuth } from "../services";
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

      onLogin: async (accessToken, user) => {
        // FIX: Store access token in memory only (not localStorage — XSS risk)
        if (accessToken) {
          setAccessToken(accessToken);
        }
        // User info is not secret — kept in localStorage for UX persistence
        localStorage.setItem("user", JSON.stringify(user));
        set({ isAuthenticated: true });
        await get().hydrateFromBackend();
      },

      onLogout: () => {
        // FIX: Clear in-memory token (no localStorage to remove)
        setAccessToken(null);
        localStorage.removeItem("user");
        set({
          isAuthenticated: false,
          account: null,
          history: [],
          cosmeticBag: [], // FIX #14
          cosmeticBagAnalysis: null, // FIX #14
        });
      },

      hydrateFromBackend: async () => {
        try {
          // FIX: Use fetchWithAuth (in-memory token) instead of manual localStorage read
          // Fetch profile
          const profileResponse = await fetchWithAuth("/api/v1/users/me");

          if (profileResponse.ok) {
            const profileData = await profileResponse.json();
            // PR-J: top-level identity fields hydrate the account slice
            // (read-only — surfaced in the new Account section).
            set({
              account: {
                id: profileData.id,
                email: profileData.email ?? null,
                authProvider: profileData.auth_provider || "email",
                isPremium: !!profileData.is_premium,
                createdAt: profileData.created_at ?? null,
              },
            });
            if (profileData.profile) {
              set((state) => ({
                profile: {
                  ...state.profile,
                  firstName: profileData.profile.first_name || "",
                  lastName: profileData.profile.last_name || "",
                  age: profileData.profile.age,
                  gender: profileData.profile.gender || "",
                  skinType: profileData.profile.skin_type || "normal",
                  sensitivity: profileData.profile.sensitivity || "low",
                  concerns: profileData.profile.concerns || [],
                  allergies: profileData.profile.allergies || [],
                  pregnancy: profileData.profile.pregnancy || false,
                  strictMode: profileData.profile.strict_mode || false,
                  hairType: profileData.profile.hair_type || "",
                  hairConcerns: profileData.profile.hair_concerns || [],
                  showUnknownIngredients:
                    profileData.profile.show_unknown_ingredients !== false,
                  concentrationUnit:
                    profileData.profile.concentration_unit || "percent",
                  showConflicts: profileData.profile.show_conflicts !== false,
                  language: profileData.profile.language || "ru",
                  theme: profileData.profile.theme || "system",
                  notificationsEnabled:
                    profileData.profile.notifications_enabled !== false,
                },
              }));
            }
          }

          // Fetch history
          const historyResponse = await fetchWithAuth("/api/v1/users/history");

          if (historyResponse.ok) {
            const historyData = await historyResponse.json();
            const analyses = historyData.items || [];
            set({ history: analyses.map((item: { analysis_data: AnalysisResult }) => item.analysis_data) });
          }
        } catch (error) {
          console.error("Failed to hydrate from backend:", error);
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
          // FIX: Use fetchWithAuth instead of manual localStorage token read
          const response = await fetchWithAuth("/api/v1/users/history", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              analysis_id: parseInt(analysis.id, 10) || null,
              analysis_data: analysis,
            }),
          });

          if (!response.ok) {
            throw new Error("Failed to sync analysis");
          }
        } catch (error) {
          console.error("Failed to sync analysis to backend:", error);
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
          // FIX: Use fetchWithAuth + pre-built profilePayload (no localStorage token)
          const response = await fetchWithAuth("/api/v1/users/me", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(profilePayload),
          });

          if (!response.ok) {
            throw new Error("Failed to sync profile");
          }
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

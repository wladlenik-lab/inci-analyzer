import React, { useState, useMemo } from "react";
import { Mail, Lock, ArrowRight, Check, X } from "lucide-react";
import { useAppStore } from "../store/appStore";
import { useTranslation } from "../i18n";
import { useNavigate } from "react-router-dom";

// Password requirements — must match backend validation in auth.py
const PASSWORD_RULES = [
  {
    id: "length",
    label: "Минимум 8 символов",
    test: (p: string) => p.length >= 8,
  },
  {
    id: "upper",
    label: "Заглавная буква (A–Z)",
    test: (p: string) => /[A-Z]/.test(p),
  },
  {
    id: "lower",
    label: "Строчная буква (a–z)",
    test: (p: string) => /[a-z]/.test(p),
  },
  { id: "digit", label: "Цифра (0–9)", test: (p: string) => /\d/.test(p) },
  {
    id: "special",
    label: "Спецсимвол (!@#$%^&*...)",
    test: (p: string) => /[!@#$%^&*(),.?":{}|<>]/.test(p),
  },
];

export function RegistrationScreen() {
  const { profile, addToast, onLogin } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);

  // FIX #30: Real-time password rule validation
  const passwordRules = useMemo(
    () =>
      PASSWORD_RULES.map((rule) => ({ ...rule, passed: rule.test(password) })),
    [password],
  );
  const allRulesPassed = passwordRules.every((r) => r.passed);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password !== confirmPassword) {
      addToast(t("auth.passwordMismatch"), "error");
      return;
    }

    if (!allRulesPassed) {
      addToast("Пароль не соответствует требованиям безопасности", "error");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: email.toLowerCase().trim(), password }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "Registration failed");
      }

      const data = await response.json();
      await onLogin(data.access_token, data.user);

      addToast(t("auth.registerSuccess"), "success");
      navigate("/home");
    } catch (error: any) {
      addToast(error.message || t("auth.registerError"), "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background min-h-0">
      <div className="pt-safe pt-8 px-5">
        <h1 className="font-serif font-bold text-[28px] text-text-primary leading-tight">
          {t("auth.registerTitle")}
        </h1>
        <p className="font-sans text-[15px] text-[#666666] mt-2">
          {t("auth.registerSubtitle")}
        </p>
      </div>

      <form onSubmit={handleRegister} className="mt-8 px-5 space-y-4">
        {/* Email */}
        <div>
          <label className="font-sans text-[13px] text-[#666666] mb-2 block">
            {t("auth.email")}
          </label>
          <div className="relative">
            <Mail
              size={20}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#999999]"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-[56px] bg-surface border border-[#E8E8E4] rounded-2xl pl-12 pr-4 font-sans text-[16px] text-text-primary focus:outline-none focus:border-[#4A90E2]"
              placeholder={t("auth.emailPlaceholder")}
              required
              autoComplete="email"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <label className="font-sans text-[13px] text-[#666666] mb-2 block">
            {t("auth.password")}
          </label>
          <div className="relative">
            <Lock
              size={20}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#999999]"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onFocus={() => setPasswordTouched(true)}
              className="w-full h-[56px] bg-surface border border-[#E8E8E4] rounded-2xl pl-12 pr-4 font-sans text-[16px] text-text-primary focus:outline-none focus:border-[#4A90E2]"
              placeholder={t("auth.passwordPlaceholder")}
              required
              autoComplete="new-password"
            />
          </div>

          {/* FIX #30: Password requirements checklist — visible once user starts typing */}
          {passwordTouched && (
            <ul className="mt-3 space-y-1.5 px-1">
              {passwordRules.map((rule) => (
                <li key={rule.id} className="flex items-center gap-2">
                  {rule.passed ? (
                    <Check size={13} className="text-green-500 shrink-0" />
                  ) : (
                    <X size={13} className="text-[#CCCCCC] shrink-0" />
                  )}
                  <span
                    className={`font-sans text-[12px] ${
                      rule.passed ? "text-green-600" : "text-[#999999]"
                    }`}
                  >
                    {rule.label}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Confirm Password */}
        <div>
          <label className="font-sans text-[13px] text-[#666666] mb-2 block">
            {t("auth.confirmPassword")}
          </label>
          <div className="relative">
            <Lock
              size={20}
              className="absolute left-4 top-1/2 -translate-y-1/2 text-[#999999]"
            />
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={`w-full h-[56px] bg-surface border rounded-2xl pl-12 pr-4 font-sans text-[16px] text-text-primary focus:outline-none ${
                confirmPassword && confirmPassword !== password
                  ? "border-red-400 focus:border-red-400"
                  : "border-[#E8E8E4] focus:border-[#4A90E2]"
              }`}
              placeholder={t("auth.confirmPasswordPlaceholder")}
              required
              autoComplete="new-password"
            />
          </div>
          {/* Mismatch hint */}
          {confirmPassword && confirmPassword !== password && (
            <p className="mt-1.5 font-sans text-[12px] text-red-500 px-1">
              Пароли не совпадают
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={
            isLoading || !allRulesPassed || password !== confirmPassword
          }
          className="w-full h-[56px] bg-[#4A90E2] rounded-2xl flex items-center justify-center shadow-[0_2px_8px_rgba(74,144,226,0.3)] active:scale-95 transition-transform disabled:opacity-50 disabled:active:scale-100"
        >
          <span className="font-sans font-semibold text-[16px] text-white">
            {isLoading ? t("auth.loading") : t("auth.registerButton")}
          </span>
          {!isLoading && <ArrowRight size={20} className="text-white ml-2" />}
        </button>
      </form>

      {/* FIX #13: Google OAuth removed — requires real OAuth client credentials.
          Re-enable when GOOGLE_CLIENT_ID and GOOGLE_REDIRECT_URI are configured. */}

      <div className="mt-8 px-5 text-center">
        <p className="font-sans text-[14px] text-[#666666]">
          {t("auth.hasAccount")}{" "}
          <button
            onClick={() => navigate("/login")}
            className="text-[#4A90E2] font-semibold"
          >
            {t("auth.loginButton")}
          </button>
        </p>
      </div>
    </div>
  );
}

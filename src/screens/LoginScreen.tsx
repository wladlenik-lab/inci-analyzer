import React, { useState } from "react";
import { Mail, Lock, ArrowRight } from "lucide-react";
import { useAppStore } from "../store/appStore";
import { useTranslation } from "../i18n";
import { useNavigate } from "react-router-dom";

export function LoginScreen() {
  const { profile, addToast, onLogin } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      const formData = new FormData();
      formData.append("username", email.toLowerCase().trim());
      formData.append("password", password);

      const response = await fetch("/api/v1/auth/login", {
        method: "POST",
        body: formData,
        credentials: "include",
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "Login failed");
      }

      const data = await response.json();
      await onLogin(data.access_token, data.user);

      addToast(t("auth.loginSuccess"), "success");
      navigate("/home");
    } catch (error: any) {
      addToast(error.message || t("auth.loginError"), "error");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background min-h-0">
      <div className="pt-safe pt-8 px-5">
        <h1 className="font-serif font-bold text-[28px] text-text-primary leading-tight">
          {t("auth.loginTitle")}
        </h1>
        <p className="font-sans text-[15px] text-[#666666] mt-2">
          {t("auth.loginSubtitle")}
        </p>
      </div>

      <form onSubmit={handleLogin} className="mt-8 px-5 space-y-4">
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
              className="w-full h-[56px] bg-surface border border-[#E8E8E4] rounded-2xl pl-12 pr-4 font-sans text-[16px] text-text-primary focus:outline-none focus:border-[#4A90E2]"
              placeholder={t("auth.passwordPlaceholder")}
              required
              autoComplete="current-password"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-[56px] bg-[#4A90E2] rounded-2xl flex items-center justify-center shadow-[0_2px_8px_rgba(74,144,226,0.3)] active:scale-95 transition-transform disabled:opacity-50 disabled:active:scale-100"
        >
          <span className="font-sans font-semibold text-[16px] text-white">
            {isLoading ? t("auth.loading") : t("auth.loginButton")}
          </span>
          {!isLoading && <ArrowRight size={20} className="text-white ml-2" />}
        </button>
      </form>

      {/* FIX #13: Google OAuth removed — requires real OAuth client credentials.
          Re-enable when GOOGLE_CLIENT_ID and GOOGLE_REDIRECT_URI are configured. */}

      <div className="mt-8 px-5 text-center">
        <p className="font-sans text-[14px] text-[#666666]">
          {t("auth.noAccount")}{" "}
          <button
            onClick={() => navigate("/register")}
            className="text-[#4A90E2] font-semibold"
          >
            {t("auth.registerButton")}
          </button>
        </p>
      </div>
    </div>
  );
}

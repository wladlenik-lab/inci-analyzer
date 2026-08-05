import { useMemo } from "react";
import {
  Droplets,
  Shield,
  Leaf,
  Heart,
  Sparkles,
  Layers,
  Sun,
  Zap,
  Target,
  AlertTriangle,
  CheckCircle2,
  Info,
  type LucideIcon,
} from "lucide-react";
import type { ProductProfile, ProductActionAxis } from "../../types";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";
import { getActionDisplayStrength, sortActions } from "../../services/productActions";
import { getProAnalysis } from "../../services/proAnalysisService";

/**
 * Top-of-result-screen card answering the only question a non-expert user
 * has when they open an analysis: "what does this thing actually do for
 * me?". Renders the archetype label + one-liner, a 0..3 strength bar per
 * functional axis, auto-detected feature flags, and quick eligibility
 * lines (best for / avoid if).
 *
 * Designed so the user gets the gist in 2 seconds without scrolling — the
 * detailed numeric scoring stays in its own card below.
 */

const AXIS_ICON: Record<ProductActionAxis, LucideIcon> = {
  hydration: Droplets,
  barrier: Shield,
  antioxidant: Leaf,
  soothing: Heart,
  brightening: Sparkles,
  exfoliation: Layers,
  anti_aging: Zap,
  sebum_control: Target,
  sun_protection: Sun,
  anti_acne: Target,
};

const STRENGTH_DOTS = [
  "○○○",
  "●○○",
  "●●○",
  "●●●",
];

const STRENGTH_LABEL_KEYS = ["cosmeticBag.strengthNone", "cosmeticBag.strengthWeak", "cosmeticBag.strengthModerate", "cosmeticBag.strengthStrong"];

const FLAG_TONE_CLASS: Record<"positive" | "neutral" | "warning", string> = {
  positive: "bg-status-good-light text-status-good border-status-good-border",
  neutral: "bg-surface-secondary text-text-secondary border-border-light",
  warning:
    "bg-status-warning-light text-status-warning border-status-warning-border",
};

interface Props {
  profile: ProductProfile;
}

export function ProductProfileCard({ profile }: Props) {
  if (!profile) return null;

  const { profile: userProfile, currentAnalysis } = useAppStore();
  const { t } = useTranslation(userProfile.language);

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === "string" && result !== key ? result : key;
  };

  const strengthLabel = (strength: number): string => {
    const key = STRENGTH_LABEL_KEYS[strength];
    if (!key) return "";
    const result = t(key);
    return typeof result === "string" && result !== key ? result : ["—", "слабый", "умеренный", "выраженный"][strength] ?? "";
  };

  const resolveOneLiner = (raw: string): string => {
    if (raw.startsWith("cosmeticBag.reportOneLiner:")) {
      const action = raw.slice("cosmeticBag.reportOneLiner:".length);
      return String(t("cosmeticBag.reportOneLiner" as any)).replace("{{action}}", resolveKey(action));
    }
    return resolveKey(raw);
  };

  // Sort actions by weight desc (deterministic) so the dominant axis renders first.
  const visibleActions = useMemo(
    () =>
      sortActions(profile.actions.filter((a) => getActionDisplayStrength(a) > 0)).slice(0, 6),
    [profile.actions],
  );

  const confidencePct = Math.round((profile.concentrationConfidence || 0) * 100);
  const suitability = useMemo(() => {
    if (!currentAnalysis) {
      return { bestFor: profile.bestFor, avoidIf: profile.avoidIf };
    }

    const proAnalysis = getProAnalysis(currentAnalysis);
    return {
      bestFor: proAnalysis.suitability.bestFor.length > 0 ? proAnalysis.suitability.bestFor : profile.bestFor,
      avoidIf: proAnalysis.suitability.avoidIf.length > 0 ? proAnalysis.suitability.avoidIf : profile.avoidIf,
    };
  }, [currentAnalysis, profile.avoidIf, profile.bestFor]);

  return (
    <section
      className="bg-surface border border-border-main rounded-2xl p-4 shadow-sm space-y-4"
      aria-label="Профиль продукта"
    >
      {/* Archetype + one-liner */}
      <header className="space-y-1">
        <div className="text-[11px] uppercase tracking-wide text-text-tertiary font-medium">
          {t("cosmeticBag.productProfileWhat") || "Что это за средство"}
        </div>
        <h2 className="font-serif text-[20px] leading-tight text-text-primary">
          {profile.archetypeLabelRu}
        </h2>
        <p className="text-[14px] leading-snug text-text-secondary">
          {resolveOneLiner(profile.oneLiner)}
        </p>
      </header>

      {/* Action axes — strengths bar */}
      {visibleActions.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-wide text-text-tertiary font-medium mb-2">
            {t("cosmeticBag.productProfileDoes") || "Что делает"}
          </div>
          <ul className="space-y-2">
            {visibleActions.map((action) => {
              const Icon = AXIS_ICON[action.axis] ?? Sparkles;
              const displayStrength = getActionDisplayStrength(action);
              return (
                <li
                  key={action.axis}
                  className="flex items-center gap-3"
                >
                  <Icon size={16} className="text-primary shrink-0" />
                  <span className="text-[14px] text-text-primary flex-1">
                    {action.labelRu}
                  </span>
                  <span
                    aria-label={strengthLabel(displayStrength)}
                    className="font-mono text-[13px] text-primary tracking-tighter"
                  >
                    {STRENGTH_DOTS[displayStrength]}
                  </span>
                  <span className="text-[11px] text-text-tertiary w-[88px] text-right">
                    {strengthLabel(displayStrength)}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Feature flags */}
      {profile.flags.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-wide text-text-tertiary font-medium mb-2">
            Особенности состава
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.flags.map((flag) => (
              <span
                key={flag.code}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] border ${FLAG_TONE_CLASS[flag.tone]}`}
              >
                {flag.tone === "warning" ? (
                  <AlertTriangle size={11} />
                ) : flag.tone === "positive" ? (
                  <CheckCircle2 size={11} />
                ) : (
                  <Info size={11} />
                )}
                {resolveKey(flag.labelRu)}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Eligibility */}
      {(suitability.bestFor.length > 0 || suitability.avoidIf.length > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {suitability.bestFor.length > 0 && (
            <div className="bg-status-good-light border border-status-good-border rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-status-good font-semibold mb-1">
                <CheckCircle2 size={12} /> {t("cosmeticBag.productProfileBestFor") || "Подойдёт"}
              </div>
              <ul className="text-[13px] text-text-primary space-y-0.5">
                {suitability.bestFor.map((b) => (
                  <li key={b}>· {resolveKey(b)}</li>
                ))}
              </ul>
            </div>
          )}
          {suitability.avoidIf.length > 0 && (
            <div className="bg-status-warning-light border border-status-warning-border rounded-lg p-3">
              <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-status-warning font-semibold mb-1">
                <AlertTriangle size={12} /> {t("cosmeticBag.productProfileAvoidIf") || "Осторожно если"}
              </div>
              <ul className="text-[13px] text-text-primary space-y-0.5">
                {suitability.avoidIf.map((a) => (
                  <li key={a}>· {resolveKey(a)}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Confidence indicator */}
      <div className="text-[11px] text-text-tertiary border-t border-border-light pt-2 leading-snug">
        {t("cosmeticBag.productProfileConfidence") || "Точность профиля"}:{" "}
        <span className="text-text-secondary font-medium">{confidencePct}%</span>
      </div>
    </section>
  );
}

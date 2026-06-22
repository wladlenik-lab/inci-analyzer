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
import { sortActions } from "../../services/productActions";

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

const STRENGTH_BARS = [
  <span key="0" className="text-text-tertiary">---</span>,
  <span key="1" className="text-primary">▎<span className="text-text-tertiary">--</span></span>,
  <span key="2" className="text-primary">▌<span className="text-text-tertiary">-</span></span>,
  <span key="3" className="text-primary font-semibold">▊</span>,
];

const FLAG_TONE_CLASS: Record<"positive" | "neutral" | "warning", string> = {
  positive: "bg-emerald-50 text-emerald-700 border-emerald-200",
  neutral: "bg-surface-secondary text-text-secondary border-border-light",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
};

interface Props {
  profile: ProductProfile;
}

export function ProductIdentityCard({ profile }: Props) {
  if (!profile) return null;

  const { profile: userProfile } = useAppStore();
  const { t } = useTranslation(userProfile.language);

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === "string" && result !== key ? result : key;
  };

  // Top 4 action axes by weight
  const visibleActions = useMemo(
    () => sortActions(profile.actions.filter((a) => a.strength > 0)).slice(0, 4),
    [profile.actions],
  );

  return (
    <section className="px-4 pt-4">
      <div className="bg-surface border border-border-main rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50 flex items-center gap-2">
          <Target size={16} className="text-primary" />
          <span className="text-[14px] font-semibold text-text-primary">
            {t("cosmeticBag.productProfileDoes") || "Что делает"}
          </span>
        </div>

        <div className="p-4 space-y-4">
          {/* Action axes — compact strength bars */}
          {visibleActions.length > 0 && (
            <div className="space-y-2.5">
              {visibleActions.map((action) => {
                const Icon = AXIS_ICON[action.axis] ?? Sparkles;
                return (
                  <div key={action.axis} className="flex items-center gap-2.5">
                    <Icon size={15} className="text-primary shrink-0" />
                    <span className="text-[13px] text-text-primary flex-1 min-w-0 truncate">
                      {action.labelRu}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-500"
                          style={{ width: `${(action.strength / 3) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Feature flags as chips */}
          {profile.flags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {profile.flags.slice(0, 6).map((flag) => (
                <span
                  key={flag.code}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border ${FLAG_TONE_CLASS[flag.tone]}`}
                >
                  {flag.tone === "warning" ? (
                    <AlertTriangle size={10} />
                  ) : flag.tone === "positive" ? (
                    <CheckCircle2 size={10} />
                  ) : (
                    <Info size={10} />
                  )}
                  {resolveKey(flag.labelRu)}
                </span>
              ))}
            </div>
          )}

          {/* Best For / Avoid If — compact two-column */}
          {(profile.bestFor.length > 0 || profile.avoidIf.length > 0) && (
            <div className="grid grid-cols-2 gap-2">
              {profile.bestFor.length > 0 && (
                <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-emerald-700 font-semibold mb-1.5">
                    <CheckCircle2 size={11} />
                    {t("cosmeticBag.productProfileBestFor") || "Подойдёт"}
                  </div>
                  <ul className="text-[12px] text-text-primary space-y-0.5">
                    {profile.bestFor.slice(0, 3).map((b) => (
                      <li key={b}>· {resolveKey(b)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {profile.avoidIf.length > 0 && (
                <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-amber-700 font-semibold mb-1.5">
                    <AlertTriangle size={11} />
                    {t("cosmeticBag.productProfileAvoidIf") || "Осторожно"}
                  </div>
                  <ul className="text-[12px] text-text-primary space-y-0.5">
                    {profile.avoidIf.slice(0, 3).map((a) => (
                      <li key={a}>· {resolveKey(a)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

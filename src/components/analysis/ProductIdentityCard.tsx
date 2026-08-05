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
  Award,
  type LucideIcon,
} from "lucide-react";
import type { ProductProfile, ProductActionAxis } from "../../types";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";
import { getActionDisplayStrength, sortActions } from "../../services/productActions";
import { getProAnalysis } from "../../services/proAnalysisService";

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
  const { profile: userProfile, currentAnalysis } = useAppStore();
  const { t } = useTranslation(userProfile.language);

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === "string" && result !== key ? result : key;
  };

  // Top 4 action axes by weight
  // Ф11: хуки вызываются безусловно; early return перенесён ниже всех хуков.
  const visibleActions = useMemo(
    () => sortActions((profile?.actions ?? []).filter((a) => getActionDisplayStrength(a) > 0)).slice(0, 4),
    [profile?.actions],
  );

  const suitability = useMemo(() => {
    if (!currentAnalysis || !profile) {
      return { bestFor: profile?.bestFor ?? [], avoidIf: profile?.avoidIf ?? [] };
    }

    const proAnalysis = getProAnalysis(currentAnalysis);
    return {
      bestFor: proAnalysis.suitability.bestFor.length > 0 ? proAnalysis.suitability.bestFor : profile.bestFor,
      avoidIf: proAnalysis.suitability.avoidIf.length > 0 ? proAnalysis.suitability.avoidIf : profile.avoidIf,
    };
  }, [currentAnalysis, profile?.avoidIf, profile?.bestFor, profile]);

  if (!profile) return null;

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
                const displayStrength = getActionDisplayStrength(action);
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
                          style={{ width: `${(displayStrength / 3) * 100}%` }}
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
          {(suitability.bestFor.length > 0 || suitability.avoidIf.length > 0) && (
            <div className="grid grid-cols-2 gap-2">
              {suitability.bestFor.length > 0 && (
                <div className="bg-emerald-50/70 rounded-xl p-3 border border-emerald-100">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-emerald-700 font-semibold mb-1.5">
                    <CheckCircle2 size={11} />
                    {t("cosmeticBag.productProfileBestFor") || "Подойдёт"}
                  </div>
                  <ul className="text-[12px] text-text-primary space-y-0.5">
                    {suitability.bestFor.slice(0, 3).map((b) => (
                      <li key={b}>· {resolveKey(b)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {suitability.avoidIf.length > 0 && (
                <div className="bg-amber-50/70 rounded-xl p-3 border border-amber-100">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wide text-amber-700 font-semibold mb-1.5">
                    <AlertTriangle size={11} />
                    {t("cosmeticBag.productProfileAvoidIf") || "Осторожно"}
                  </div>
                  <ul className="text-[12px] text-text-primary space-y-0.5">
                    {suitability.avoidIf.slice(0, 3).map((a) => (
                      <li key={a}>· {resolveKey(a)}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Task Effectiveness: "How well it does its job" */}
          {visibleActions.some(a => getActionDisplayStrength(a) >= 2) && (
            <div className="pt-2 border-t border-border-light">
              <div className="flex items-center gap-1.5 mb-3">
                <Award size={13} className="text-primary" />
                <span className="text-[12px] font-bold text-text-primary uppercase tracking-wide">
                  {userProfile.language === 'en' ? 'Task Effectiveness' : 'Эффективность по задачам'}
                </span>
              </div>
              <div className="space-y-3">
                {visibleActions
                  .filter(a => getActionDisplayStrength(a) >= 2)
                  .map((action) => {
                    const Icon = AXIS_ICON[action.axis] ?? Sparkles;
                    const strength = getActionDisplayStrength(action);
                    const pct = Math.round((strength / 3) * 100);
                    // Find concentration info for contributors
                    const concentrationData = currentAnalysis?.concentrationAnalysis?.keyActives ?? [];
                    const contributorConcs = (action.contributors || []).map(name => {
                      const match = concentrationData.find(c => c.name.toLowerCase() === name.toLowerCase());
                      return match ? { name: match.name, conc: match.concentrationLabel } : null;
                    }).filter(Boolean);

                    const lang = userProfile.language === 'en' ? 'en' : 'ru';
                    const strengthText = strength >= 3
                      ? (lang === 'en' ? 'Strong' : 'Сильный')
                      : strength === 2
                        ? (lang === 'en' ? 'Moderate' : 'Умеренный')
                        : (lang === 'en' ? 'Mild' : 'Лёгкий');

                    return (
                      <div key={action.axis} className="space-y-1">
                        <div className="flex items-center gap-2">
                          <Icon size={13} className="text-primary shrink-0" />
                          <span className="text-[12px] font-medium text-text-primary flex-1 truncate">
                            {action.labelRu}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                            strength >= 3
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
                          }`}>
                            {strengthText}
                          </span>
                        </div>
                        {/* Effectiveness bar */}
                        <div className="ml-5">
                          <div className="w-full h-2 bg-gray-100 dark:bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-700 ${
                                strength >= 3 ? 'bg-emerald-500' : 'bg-blue-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {/* Contributors with concentrations */}
                          {contributorConcs.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {contributorConcs.map((c) => (
                                <span key={c!.name} className="text-[10px] text-text-secondary bg-surface-secondary px-1.5 py-0.5 rounded">
                                  {c!.name}{c!.conc ? ` (${c!.conc})` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                          {/* Plain-language verdict */}
                          <p className="text-[10px] text-text-tertiary mt-0.5 leading-snug">
                            {strength >= 3
                              ? (lang === 'en'
                                ? `Well equipped for ${action.labelRu.toLowerCase()} — ${action.contributors?.[0] || 'key actives'} present.`
                                : `Хорошо справляется с задачей «${action.labelRu.toLowerCase()}»${action.contributors?.[0] ? ` — ${action.contributors[0]} в составе` : ''}.`)
                              : (lang === 'en'
                                ? `Moderate ${action.labelRu.toLowerCase()} capability.`
                                : `Умеренная поддержка задачи «${action.labelRu.toLowerCase()}».`)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

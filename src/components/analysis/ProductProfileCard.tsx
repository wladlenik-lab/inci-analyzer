import { useMemo } from 'react';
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
} from 'lucide-react';
import type { ProductProfile, ProductActionAxis } from '../../types';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { getActionDisplayStrength, sortActions } from '../../services/productActions';
import { getProAnalysis } from '../../services/proAnalysisService';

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

const STRENGTH_DOTS = ['○○○', '●○○', '●●○', '●●●'];

const STRENGTH_LABEL_KEYS = [
  'cosmeticBag.strengthNone',
  'cosmeticBag.strengthWeak',
  'cosmeticBag.strengthModerate',
  'cosmeticBag.strengthStrong',
];

const FLAG_TONE_CLASS: Record<'positive' | 'neutral' | 'warning', string> = {
  positive: 'bg-status-good-light text-status-good border-status-good-border',
  neutral: 'bg-surface-secondary text-text-secondary border-border-light',
  warning: 'bg-status-warning-light text-status-warning border-status-warning-border',
};

interface Props {
  profile: ProductProfile;
}

export function ProductProfileCard({ profile }: Props) {
  const { profile: userProfile, currentAnalysis } = useAppStore();
  const { t, tt } = useTranslation(userProfile.language);

  const resolveKey = (key: string): string => {
    if (!key) return key;
    const result = t(key);
    return typeof result === 'string' && result !== key ? result : key;
  };

  const strengthLabel = (strength: number): string => {
    const key = STRENGTH_LABEL_KEYS[strength];
    if (!key) return '';
    const result = t(key);
    return typeof result === 'string' && result !== key
      ? result
      : (['—', 'слабый', 'умеренный', 'выраженный'][strength] ?? '');
  };

  const resolveOneLiner = (raw: string): string => {
    if (raw.startsWith('cosmeticBag.reportOneLiner:')) {
      const action = raw.slice('cosmeticBag.reportOneLiner:'.length);
      return String(t('cosmeticBag.reportOneLiner')).replace('{{action}}', resolveKey(action));
    }
    return resolveKey(raw);
  };

  // Sort actions by weight desc (deterministic) so the dominant axis renders first.
  const visibleActions = useMemo(
    () =>
      profile
        ? sortActions(profile.actions.filter((a) => getActionDisplayStrength(a) > 0)).slice(0, 6)
        : [],
    [profile],
  );

  const suitability = useMemo(() => {
    if (!profile) return { bestFor: [] as string[], avoidIf: [] as string[] };
    if (!currentAnalysis) {
      return { bestFor: profile.bestFor, avoidIf: profile.avoidIf };
    }

    const proAnalysis = getProAnalysis(currentAnalysis);
    return {
      bestFor:
        proAnalysis.suitability.bestFor.length > 0
          ? proAnalysis.suitability.bestFor
          : profile.bestFor,
      avoidIf:
        proAnalysis.suitability.avoidIf.length > 0
          ? proAnalysis.suitability.avoidIf
          : profile.avoidIf,
    };
  }, [currentAnalysis, profile]);

  if (!profile) return null;

  const confidencePct = Math.round((profile.concentrationConfidence || 0) * 100);

  return (
    <section
      className="bg-surface border-border-main space-y-4 rounded-2xl border p-4 shadow-sm"
      aria-label={t('narrative.productProfileAria')}
    >
      {/* Archetype + one-liner */}
      <header className="space-y-1">
        <div className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
          {tt('cosmeticBag.productProfileWhat', 'Что это за средство')}
        </div>
        <h2 className="text-text-primary font-serif text-[20px] leading-tight">
          {profile.archetypeLabelRu}
        </h2>
        <p className="text-text-secondary text-[14px] leading-snug">
          {resolveOneLiner(profile.oneLiner)}
        </p>
      </header>

      {/* Action axes — strengths bar */}
      {visibleActions.length > 0 && (
        <div>
          <div className="text-text-tertiary mb-2 text-[11px] font-medium tracking-wide uppercase">
            {tt('cosmeticBag.productProfileDoes', 'Что делает')}
          </div>
          <ul className="space-y-2">
            {visibleActions.map((action) => {
              const Icon = AXIS_ICON[action.axis] ?? Sparkles;
              const displayStrength = getActionDisplayStrength(action);
              return (
                <li key={action.axis} className="flex items-center gap-3">
                  <Icon size={16} className="text-primary shrink-0" />
                  <span className="text-text-primary flex-1 text-[14px]">{action.labelRu}</span>
                  <span
                    aria-label={strengthLabel(displayStrength)}
                    className="text-primary font-mono text-[13px] tracking-tighter"
                  >
                    {STRENGTH_DOTS[displayStrength]}
                  </span>
                  <span className="text-text-tertiary w-22 text-right text-[11px]">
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
          <div className="text-text-tertiary mb-2 text-[11px] font-medium tracking-wide uppercase">
            Особенности состава
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profile.flags.map((flag) => (
              <span
                key={flag.code}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] ${FLAG_TONE_CLASS[flag.tone]}`}
              >
                {flag.tone === 'warning' ? (
                  <AlertTriangle size={11} />
                ) : flag.tone === 'positive' ? (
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {suitability.bestFor.length > 0 && (
            <div className="bg-status-good-light border-status-good-border rounded-lg border p-3">
              <div className="text-status-good mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
                <CheckCircle2 size={12} /> {tt('cosmeticBag.productProfileBestFor', 'Подойдёт')}
              </div>
              <ul className="text-text-primary space-y-0.5 text-[13px]">
                {suitability.bestFor.map((b) => (
                  <li key={b}>· {resolveKey(b)}</li>
                ))}
              </ul>
            </div>
          )}
          {suitability.avoidIf.length > 0 && (
            <div className="bg-status-warning-light border-status-warning-border rounded-lg border p-3">
              <div className="text-status-warning mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide uppercase">
                <AlertTriangle size={12} />{' '}
                {tt('cosmeticBag.productProfileAvoidIf', 'Осторожно если')}
              </div>
              <ul className="text-text-primary space-y-0.5 text-[13px]">
                {suitability.avoidIf.map((a) => (
                  <li key={a}>· {resolveKey(a)}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Confidence indicator */}
      <div className="text-text-tertiary border-border-light border-t pt-2 text-[11px] leading-snug">
        {tt('cosmeticBag.productProfileConfidence', 'Точность профиля')}:{' '}
        <span className="text-text-secondary font-medium">{confidencePct}%</span>
      </div>
    </section>
  );
}

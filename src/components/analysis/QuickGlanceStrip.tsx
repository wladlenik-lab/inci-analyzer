import { clsx } from 'clsx';
import { Award, Sparkles, Target } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { getDominantAction, sortActions, getActionDisplayStrength } from '../../services/productActions';

function qualityGrade(score: number): { grade: string; color: string; bg: string; border: string } {
  if (score >= 8) return { grade: 'A', color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50 dark:bg-emerald-950/30', border: 'border-emerald-200 dark:border-emerald-800' };
  if (score >= 6) return { grade: 'B', color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50 dark:bg-blue-950/30', border: 'border-blue-200 dark:border-blue-800' };
  if (score >= 4) return { grade: 'C', color: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-800' };
  return { grade: 'D', color: 'text-rose-700 dark:text-rose-300', bg: 'bg-rose-50 dark:bg-rose-950/30', border: 'border-rose-200 dark:border-rose-800' };
}

const gradeLabels: Record<string, { ru: string; en: string }> = {
  A: { ru: 'Отличное качество', en: 'Excellent quality' },
  B: { ru: 'Хорошее качество', en: 'Good quality' },
  C: { ru: 'Среднее качество', en: 'Average quality' },
  D: { ru: 'Слабое качество', en: 'Poor quality' },
};

export function QuickGlanceStrip() {
  const { currentAnalysis, profile: userProfile } = useAppStore();
  const { t } = useTranslation(userProfile.language);
  const lang = userProfile.language === 'en' ? 'en' : 'ru';

  if (!currentAnalysis) return null;

  const profile = currentAnalysis.productProfile;
  const dominant = profile ? getDominantAction(profile.actions) : null;
  const grade = qualityGrade(currentAnalysis.overallScore);
  const gradeText = gradeLabels[grade.grade]?.[lang] || '';

  // Build "Для чего" one-liner from top 3 action axes
  const topActions = profile
    ? sortActions((profile.actions ?? []).filter(a => getActionDisplayStrength(a) > 0)).slice(0, 3)
    : [];

  const forWhat = topActions.length > 0
    ? topActions.map(a => (a.labelRu || a.axis || '').toLowerCase()).join(', ')
    : null;

  // Detect marketing doses
  const marketingCount = (currentAnalysis.ingredients ?? []).filter(i => i.isMarketing).length;
  const hasMarketing = marketingCount > 0;

  // Archetype label
  const archetypeLabel = profile?.archetypeLabelRu || t(`categories.${currentAnalysis.productType}.title`);

  return (
    <div className="mx-4 mt-3">
      <div className="flex items-stretch gap-2">
        {/* Archetype + Goal strip */}
        <div className="flex-1 bg-surface border border-border-main rounded-2xl p-3 flex flex-col justify-center min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            {dominant && (
              <Target size={12} className="text-primary shrink-0" />
            )}
            <span className="text-[11px] font-bold text-primary uppercase tracking-wide truncate">
              {archetypeLabel}
            </span>
          </div>
          {forWhat && (
            <p className="text-[12px] text-text-secondary leading-snug line-clamp-2">
              {lang === 'ru' ? 'Для: ' : 'For: '}{forWhat}
            </p>
          )}
          {hasMarketing && (
            <div className="mt-1.5 flex items-center gap-1">
              <Sparkles size={10} className="text-amber-500" />
              <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                {lang === 'ru'
                  ? `${marketingCount} маркетинг. доза`
                  : `${marketingCount} marketing dose${marketingCount > 1 ? 's' : ''}`}
              </span>
            </div>
          )}
        </div>

        {/* Quality Grade badge */}
        <div className={clsx(
          "flex flex-col items-center justify-center rounded-2xl border px-4 py-3 min-w-[72px]",
          grade.bg, grade.border
        )}>
          <Award size={14} className={clsx("mb-0.5", grade.color)} />
          <span className={clsx("text-[28px] font-serif font-black leading-none", grade.color)}>
            {grade.grade}
          </span>
          <span className={clsx("text-[9px] font-bold mt-0.5 text-center leading-tight", grade.color)}>
            {gradeText}
          </span>
        </div>
      </div>
    </div>
  );
}

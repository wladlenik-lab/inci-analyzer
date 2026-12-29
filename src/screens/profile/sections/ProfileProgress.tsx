import { ArrowRight } from 'lucide-react';
import type { UserProfile } from '../../../types';

type Translator = (key: string, params?: Record<string, unknown>) => string;
type Step = 'skin' | 'goals' | 'hair';

/**
 * Что ещё стоит рассказать о себе и зачем. Показывает один следующий шаг, а
 * когда профиль заполнен, исчезает: постоянная плашка «Зачем заполнять
 * профиль?» висела и у тех, кто давно всё заполнил.
 */
export function ProfileProgress({
  profile,
  onStep,
  t,
}: {
  profile: UserProfile;
  onStep: (step: Step) => void;
  t: Translator;
}) {
  const steps: Array<{ id: Step; done: boolean }> = [
    { id: 'skin', done: Boolean(profile.personalized) },
    { id: 'goals', done: (profile.concerns ?? []).length > 0 },
    { id: 'hair', done: Boolean(profile.hairType) },
  ];
  const next = steps.find((s) => !s.done);
  if (!next) return null;
  const done = steps.filter((s) => s.done).length;

  return (
    <button
      type="button"
      onClick={() => onStep(next.id)}
      data-testid="profile-progress"
      className="bg-primary-light mx-4 mt-3 flex w-[calc(100%-2rem)] items-center gap-3 rounded-2xl p-4 text-left transition-transform active:scale-[0.99]"
    >
      <span className="min-w-0 flex-1">
        <span className="flex gap-1.5" aria-hidden>
          {steps.map((s) => (
            <span
              key={s.id}
              className={`h-1.5 w-8 rounded-full ${s.done ? 'bg-primary' : 'bg-primary/20'}`}
            />
          ))}
        </span>
        <span className="text-text-primary mt-2.5 block text-[15px] font-semibold">
          {t(`profile.step_${next.id}`)}
        </span>
        <span className="text-text-secondary mt-0.5 block text-[13px] leading-snug">
          {t(`profile.step_${next.id}_why`)}
        </span>
        <span className="sr-only">{t('profile.stepsDone', { done, total: steps.length })}</span>
      </span>
      <ArrowRight size={18} className="text-primary shrink-0" />
    </button>
  );
}

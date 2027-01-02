import type { ReactNode } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { Warning } from '../../services/ingredients/ingredientCards';
import type { IngredientCard } from '../../services/ingredients/types';
import { useAppStore } from '../../store';
import { FavoriteActiveButton } from './FavoriteActiveButton';
import { RoleArt } from './RoleArt';

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="text-text-primary font-serif text-[19px] font-bold">{title}</h2>
    <div className="mt-2">{children}</div>
  </section>
);

/**
 * Карточка компонента: что это, как работает, зачем, в какой дозе и какие цели закрывает.
 * Одна на экран компонента и на шторку в разборе, чтобы они не разошлись.
 */
export function IngredientSummary({
  card,
  warnings,
  short = false,
}: {
  card: IngredientCard;
  warnings: Warning[];
  /** Для шторки: без подробных абзацев. */
  short?: boolean;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const important = [
    ...warnings.map((warning) => String(t(`ingredientCard.warning.${warning}`))),
    ...(card.caution ? [card.caution] : []),
  ];
  const text = 'text-text-primary text-[16px] leading-[1.6]';

  return (
    <div className="space-y-6" data-testid="ingredient-card">
      <div className="flex items-center gap-4">
        <RoleArt role={card.role} className="h-22 w-22 rounded-[26px]" />
        <div className="min-w-0 flex-1">
          <span
            data-testid="ingredient-role"
            className="bg-primary-soft text-primary inline-block rounded-full px-3 py-1 text-[13px] font-semibold"
          >
            {t(`ingredientCard.role.${card.role}`)}
          </span>
          <h1 className="text-text-primary mt-1.5 font-serif text-[25px] leading-[1.15] font-bold [overflow-wrap:anywhere]">
            {card.name}
          </h1>
          {card.inci && (
            <p className="text-text-tertiary mt-1 text-[14px] leading-snug [overflow-wrap:anywhere]">
              {card.inci}
            </p>
          )}
        </div>
        {/* На своём экране сердечко стоит в шапке, рядом с «назад». */}
        {short && <FavoriteActiveButton card={card} className="-mr-2 self-start" />}
      </div>

      <p className={text} data-testid="ingredient-what">
        {card.what}
      </p>

      {card.dose && (
        <p
          data-testid="ingredient-dose"
          className="bg-surface border-border-light flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5"
        >
          <span className="text-text-secondary text-[15px]">{t('ingredientCard.dose')}</span>
          <span className="metric-value text-text-primary text-right text-[17px] font-bold">
            {card.dose}
          </span>
        </p>
      )}

      {!short && card.how && (
        <Part title={String(t('ingredientCard.how'))}>
          <p className={text}>{card.how}</p>
        </Part>
      )}
      {!short && card.why && (
        <Part title={String(t('ingredientCard.why'))}>
          <p className={text}>{card.why}</p>
        </Part>
      )}

      {card.goals.length > 0 && (
        <div data-testid="ingredient-goals">
          <p className="text-text-secondary mb-2.5 text-[14px]">{t('ingredientCard.goals')}</p>
          <ul className="flex flex-wrap gap-2">
            {card.goals.map((goal) => (
              <li
                key={goal}
                className="bg-surface border-border-main text-text-primary rounded-full border px-3.5 py-2 text-[14px] font-medium"
              >
                {t(`ingredientCard.goal.${goal}`)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {important.length > 0 && (
        <div
          data-testid="ingredient-important"
          className="bg-status-warning-light border-status-warning-border flex items-start gap-3 rounded-2xl border px-4 py-3.5"
        >
          <TriangleAlert size={19} className="text-status-warning mt-0.5 shrink-0" aria-hidden />
          <div className="text-text-primary space-y-1.5 text-[15px] leading-snug">
            {important.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

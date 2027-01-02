import { clsx } from 'clsx';
import { ArrowRight, Heart } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useTranslation } from '../../i18n';
import { useFavoriteActives } from '../../services/ingredients/favoriteActives';
import { useAppStore } from '../../store';
import { ingredientChipLabel } from '../match/matchSearchHelpers';

/**
 * Раздел «Избранные активы» в шторках фильтров. Пусто — объясняет, откуда они берутся,
 * и ведёт в «Компоненты».
 */
export function FavoriteActivesFilter({
  chosen,
  onChange,
  counts,
}: {
  chosen: readonly string[];
  onChange: (ids: string[]) => void;
  /** Сколько средств останется с каждым активом, если экран это считает. */
  counts?: Readonly<Record<string, number>>;
}) {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const navigate = useNavigate();
  const favorites = useFavoriteActives((s) => s.list);
  const ids = favorites.map(({ id }) => id);
  const all = ids.length > 1 && ids.every((id) => chosen.includes(id));
  const pill = (on: boolean) =>
    clsx(
      'flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-[14px] font-medium',
      on
        ? 'bg-primary border-primary text-text-on-primary'
        : 'bg-surface border-border-main text-text-primary',
    );

  return (
    <section
      role="group"
      aria-label={String(t('favoriteActives.title'))}
      data-testid="favorite-actives-filter"
    >
      <h3 className="text-text-secondary mb-2.5 text-[14px] font-medium">
        {t('favoriteActives.title')}
      </h3>
      {ids.length === 0 ? (
        <button
          type="button"
          data-testid="favorite-actives-start"
          onClick={() => navigate('/search')}
          className="bg-tile-rose flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
        >
          <Heart size={19} className="text-status-danger shrink-0" aria-hidden />
          <span className="text-text-primary min-w-0 flex-1 text-[14px] leading-snug">
            {t('favoriteActives.empty')}
          </span>
          <ArrowRight size={17} className="text-text-secondary shrink-0" aria-hidden />
        </button>
      ) : (
        <div className="flex flex-wrap gap-2">
          {ids.length > 1 && (
            <button
              type="button"
              aria-pressed={all}
              data-testid="favorite-active-any"
              onClick={() =>
                onChange(
                  all
                    ? chosen.filter((id) => !ids.includes(id))
                    : [...new Set([...chosen, ...ids])],
                )
              }
              className={pill(all)}
            >
              <Heart size={15} aria-hidden fill="currentColor" />
              {t('favoriteActives.any')}
            </button>
          )}
          {ids.map((id) => {
            const on = chosen.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                data-testid={`favorite-active-pill-${id}`}
                onClick={() => onChange(on ? chosen.filter((one) => one !== id) : [...chosen, id])}
                className={pill(on)}
              >
                {ingredientChipLabel(language, id)}
                {counts?.[id] !== undefined && (
                  <span className="metric-value text-[13px] font-normal opacity-70">
                    {counts[id]}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

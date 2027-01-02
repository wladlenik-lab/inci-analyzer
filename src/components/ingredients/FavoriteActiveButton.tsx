import { clsx } from 'clsx';
import { Heart } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useFavoriteActives } from '../../services/ingredients/favoriteActives';
import { isKeyActive } from '../../services/ingredients/ingredientCards';
import type { IngredientCard } from '../../services/ingredients/types';
import { useAppStore } from '../../store';

/** Сердечко у актива. У загустителей и консервантов его нет. */
export function FavoriteActiveButton({
  card,
  className,
}: {
  card: IngredientCard;
  className?: string;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const on = useFavoriteActives((s) => s.list.some(({ id }) => id === card.id));
  const toggle = useFavoriteActives((s) => s.toggle);
  if (!isKeyActive(card)) return null;
  const label = `${t(on ? 'favoriteActives.remove' : 'favoriteActives.add')}: ${card.name}`;
  return (
    <button
      type="button"
      data-testid={`favorite-active-${card.id}`}
      aria-pressed={on}
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        toggle(card);
      }}
      className={clsx(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        className,
      )}
    >
      <Heart
        size={21}
        aria-hidden
        className={on ? 'text-status-danger' : 'text-text-tertiary'}
        fill={on ? 'currentColor' : 'none'}
      />
    </button>
  );
}

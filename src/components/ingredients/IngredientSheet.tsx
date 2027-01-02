import { useNavigate } from 'react-router';
import { useIngredientCard } from '../../hooks/useIngredientCard';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { PrimaryButton } from '../ui';
import { BottomSheet } from '../ui/BottomSheet';
import { IngredientSummary } from './IngredientSummary';

/** Компонент из разбора: коротко в шторке, подробно по кнопке. */
export function IngredientSheet({ name, onClose }: { name: string; onClose: () => void }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  const { view, loading } = useIngredientCard(name);
  return (
    <BottomSheet
      title={String(t('articles.kind.ingredient'))}
      testId="ingredient-sheet"
      onClose={onClose}
      footer={
        view?.card.how ? (
          <PrimaryButton
            data-testid="ingredient-more"
            onClick={() => {
              onClose();
              navigate(`/ingredient/${encodeURIComponent(name)}`);
            }}
          >
            {t('ingredientCard.more')}
          </PrimaryButton>
        ) : undefined
      }
    >
      {view ? (
        <IngredientSummary card={view.card} warnings={view.warnings} short />
      ) : loading ? (
        <div className="bg-surface-secondary h-48 animate-pulse rounded-3xl" aria-busy />
      ) : (
        <div>
          <p className="text-text-primary text-[19px] font-bold">{name}</p>
          <p className="text-text-secondary mt-2 text-[15px] leading-snug">
            {t('cosmeticBag.ingredientDetail.notInDb')}
          </p>
        </div>
      )}
    </BottomSheet>
  );
}

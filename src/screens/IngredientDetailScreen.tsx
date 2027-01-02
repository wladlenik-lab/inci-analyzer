import { useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ArticleCard } from '../components/articles/ArticleCard';
import { FavoriteActiveButton } from '../components/ingredients/FavoriteActiveButton';
import { IngredientSummary } from '../components/ingredients/IngredientSummary';
import { PickTile } from '../components/match/ForYou';
import { BackButton, PrimaryButton, SectionTitle } from '../components/ui';
import { useArticles } from '../hooks/useArticles';
import { useGoBack } from '../hooks/useGoBack';
import { useIngredientCard } from '../hooks/useIngredientCard';
import { useProductsWith } from '../hooks/useProductsWith';
import { useTranslation } from '../i18n';
import { isActiveCard } from '../services/ingredients/ingredientCards';
import type { IngredientCard } from '../services/ingredients/types';
import { ingredientTopic, noteTopics } from '../services/interest/topics';
import { useAppStore } from '../store';

/** Где встретить компонент: средства, которые подходят, и статья о нём. */
function Around({ card }: { card: IngredientCard }) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const products = useProductsWith(isActiveCard(card) ? card.names : null);
  const { articles } = useArticles();
  const article = useMemo(
    () =>
      articles?.find(
        ({ kind, tags }) => kind === 'ingredient' && tags[0] && card.names.includes(tags[0]),
      ),
    [articles, card],
  );
  return (
    <>
      {products && products.length > 0 && (
        <section className="mt-8 space-y-3" data-testid="ingredient-products">
          <SectionTitle>{t('ingredientCard.products')}</SectionTitle>
          <div className="no-scrollbar -mx-5 flex items-stretch gap-3 overflow-x-auto px-5 pb-1">
            {products.map((product) => (
              <PickTile key={product.i} product={product} testId="ingredient-product" />
            ))}
          </div>
        </section>
      )}
      {article && (
        <section className="mt-8 space-y-3">
          <SectionTitle>{t('ingredientCard.read')}</SectionTitle>
          <ArticleCard article={article} />
        </section>
      )}
    </>
  );
}

export function IngredientDetailScreen() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const goBack = useGoBack('/search');
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const { view, loading, failed, retry } = useIngredientCard(name ?? null);

  const topic = view?.card.id;
  useEffect(() => {
    if (topic) noteTopics('page', [ingredientTopic(topic)]);
  }, [topic]);

  return (
    <div
      className="bg-background scroll-stable min-h-0 flex-1 overflow-y-auto pb-10"
      data-testid="ingredient-screen"
    >
      <header className="bg-background/95 pt-safe-1 sticky top-0 z-20 flex justify-between px-2 pb-1 backdrop-blur-sm">
        <BackButton onClick={goBack} />
        {view && <FavoriteActiveButton card={view.card} />}
      </header>
      <div className="mx-auto max-w-2xl px-5 pt-1">
        {loading ? (
          <div className="space-y-5" aria-busy>
            <div className="bg-surface-secondary h-22 animate-pulse rounded-3xl" />
            <div className="bg-surface-secondary h-32 animate-pulse rounded-3xl" />
            <div className="bg-surface-secondary h-48 animate-pulse rounded-3xl" />
          </div>
        ) : view ? (
          <>
            <IngredientSummary card={view.card} warnings={view.warnings} />
            <Around key={view.card.id} card={view.card} />
            <p
              data-testid="medical-disclaimer"
              className="text-text-tertiary mt-8 text-[13px] leading-snug"
            >
              {t('legal.inlineDisclaimer')}
            </p>
          </>
        ) : (
          <div className="px-3 pt-16 text-center">
            <h1 className="text-text-primary text-[19px] font-bold">
              {t(failed ? 'match.error' : 'ingredient.notFound')}
            </h1>
            <p className="text-text-secondary mt-2 text-[15px] leading-snug">
              {failed ? null : t('ingredient.notFoundDesc')}
            </p>
            <PrimaryButton
              tone="soft"
              className="mx-auto mt-5 max-w-60"
              onClick={failed ? retry : () => navigate('/search')}
            >
              {t(failed ? 'match.picks.retry' : 'common.search')}
            </PrimaryButton>
          </div>
        )}
      </div>
    </div>
  );
}

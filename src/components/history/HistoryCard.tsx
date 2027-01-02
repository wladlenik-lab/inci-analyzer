import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { MoreHorizontal } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { HistoryMeta } from '../../services/analysisDb';
import { matchShelfForProductType } from '../../services/match/routineBuilder';
import type { MatchProduct } from '../../services/match/types';
import { getScoreStatus, SCORE_STATUS_CLASS } from '../../services/narrative/bands';
import { useAppStore } from '../../store';
import { getProductTypeLabel, normalizeBagProductType } from '../../utils/translationUtils';
import { ToolArt } from '../home/ToolArt';
import { CategoryArt } from '../match/CategoryArt';
import { ProductImage } from '../match/ProductImage';
import { CATEGORY_TILE, TILE } from '../ui/tiles';

/** Картинка записи: фото, если узнали средство в каталоге, иначе рисунок его категории. */
function Picture({ item, product }: { item: HistoryMeta; product: MatchProduct | null }) {
  const shelf = matchShelfForProductType(normalizeBagProductType(item.productType))?.cat;
  return (
    <span
      className={clsx(
        'flex h-21 w-21 shrink-0 items-center justify-center overflow-hidden rounded-2xl',
        product?.img ? 'bg-white' : TILE[shelf ? CATEGORY_TILE[shelf] : 'sky'],
      )}
      aria-hidden
    >
      {product?.img ? (
        <ProductImage src={product.img} alt="" name={product.n} brand={product.b} />
      ) : shelf ? (
        <CategoryArt id={shelf} className="h-16 w-16" />
      ) : (
        <ToolArt id="glossary" className="h-14 w-17" />
      )}
    </span>
  );
}

export function HistoryCard({
  item,
  product,
  selected,
  menuOpen,
  onOpen,
  onMenu,
  children,
}: {
  item: HistoryMeta;
  product: MatchProduct | null;
  selected: boolean;
  menuOpen: boolean;
  onOpen: () => void;
  onMenu: () => void;
  /** Раскрытое меню действий. */
  children?: ReactNode;
}) {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const type = getProductTypeLabel(t, item.productType);
  const title = item.name || String(t(`categories.${item.productType}.title`));
  const day = new Date(item.date).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US', {
    day: 'numeric',
    month: 'short',
  });
  return (
    <li
      className={clsx(
        'bg-surface relative flex items-stretch rounded-3xl border',
        selected ? 'border-primary ring-primary/20 ring-2' : 'border-border-main',
      )}
    >
      <button
        type="button"
        data-no-press
        onClick={onOpen}
        data-testid={`history-open-${item.id}`}
        className="flex min-w-0 flex-1 items-center gap-3.5 p-2.5 text-left"
      >
        <Picture item={item} product={product} />
        <span className="flex min-w-0 flex-1 flex-col items-start">
          <span className="text-text-tertiary block w-full truncate text-[13px]">
            {/* У записи без имени тип и есть заголовок, второй раз он не нужен. */}
            {item.name ? `${type} · ${day}` : day}
          </span>
          <span className="text-text-primary mt-0.5 line-clamp-2 text-[16px] leading-snug font-semibold">
            {title}
          </span>
          <span
            data-testid={`history-score-${item.id}`}
            className={clsx(
              'metric-value mt-1.5 rounded-full px-2.5 py-1 text-[12.5px] leading-none font-semibold',
              item.scoreWithheld
                ? 'bg-surface-secondary text-text-secondary'
                : SCORE_STATUS_CLASS[getScoreStatus(item.overallScore)],
            )}
            aria-label={item.scoreWithheld ? String(t('narrative.verdictWithheld')) : undefined}
          >
            {item.scoreWithheld
              ? `${t('fit.composition')} —`
              : `${t('fit.composition')} ${item.overallScore}/10`}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onMenu}
        aria-label={String(t('history.more'))}
        aria-expanded={menuOpen}
        data-testid={`history-more-${item.id}`}
        className="text-text-tertiary flex h-12 w-11 shrink-0 items-center justify-center rounded-full"
      >
        <MoreHorizontal size={20} aria-hidden />
      </button>
      {children}
    </li>
  );
}

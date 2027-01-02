import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { canonicalBrandOf } from '../../services/match/brandCatalog';
import { suggestCatalogProducts } from '../../services/match/catalogAutocomplete';
import { loadProductDb, type MatchDb } from '../../services/match/productDb';
import { toMatchProfileContext } from '../../services/match/profileContext';
import { relatedProducts } from '../../services/match/query/relatedProducts';
import { productIndex } from '../../services/match/recommend';
import type { MatchProduct } from '../../services/match/types';
import { useWishlistStore } from '../../services/match/wishlistStore';
import { useAppStore } from '../../store';
import { Thumb } from '../ui';
import { BottomSheet } from '../ui/BottomSheet';

const SHOWN = 6;

interface Option {
  id: string;
  title: string;
  note?: string;
  product?: MatchProduct;
}

const ofProduct = (product: MatchProduct): Option => ({
  id: product.i,
  title: product.n,
  note: canonicalBrandOf(product),
  product,
});

/** Выбор средства: сначала своё (полка, «Хочу», разборы) и похожее, по буквам — весь каталог. */
export function ProductPickerSheet({
  title,
  excludeId,
  near,
  onPick,
  onClose,
}: {
  title: string;
  /** Второе средство пары: сравнивать его с самим собой незачем. */
  excludeId?: string;
  /** Второе средство пары из каталога: предлагаем похожие на него. */
  near?: MatchProduct;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const profile = useAppStore((s) => s.profile);
  const bag = useAppStore((s) => s.cosmeticBag);
  const history = useAppStore((s) => s.historyMeta);
  const wishes = useWishlistStore((s) => s.items);
  const { t } = useTranslation(profile.language);
  const [query, setQuery] = useState('');
  const [db, setDb] = useState<MatchDb | null>(null);

  useEffect(() => {
    let alive = true;
    loadProductDb().then(
      (loaded) => alive && setDb(loaded),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);

  const typed = query.trim().toLowerCase();
  const groups = useMemo(() => {
    const fits = ({ id, title: name, note }: Option) =>
      id !== excludeId && (!typed || `${note ?? ''} ${name}`.toLowerCase().includes(typed));
    const index = db && productIndex(db);
    const shelf = bag
      .filter((item) => !item.archived && item.catalogProductId)
      .flatMap((item) => index?.get(item.catalogProductId!) ?? [])
      .map(ofProduct);
    const own = (history ?? []).map((item) => ({
      id: item.id,
      title: item.name || item.productTypeRu,
      note: item.name ? item.productTypeRu : undefined,
    }));
    const all: [string, Option[]][] = typed
      ? [
          [
            'catalog',
            db
              ? suggestCatalogProducts(db.products, query, 12).map((hit) => ofProduct(hit.product))
              : [],
          ],
          ['history', own],
        ]
      : [
          [
            'similar',
            near && db
              ? relatedProducts(db.products, near, toMatchProfileContext(profile), 4).similar.map(
                  (hit) => ofProduct(hit.product),
                )
              : [],
          ],
          ['shelf', shelf],
          ['wishlist', wishes.map(ofProduct)],
          ['history', own],
        ];
    const taken = new Set<string>();
    return all
      .map(([id, options]) => ({
        id,
        options: options
          .filter((option) => (id === 'catalog' ? option.id !== excludeId : fits(option)))
          .filter((option) => !taken.has(option.id) && taken.add(option.id))
          .slice(0, typed ? 12 : SHOWN),
      }))
      .filter(({ options }) => options.length > 0);
  }, [bag, db, excludeId, history, near, profile, query, typed, wishes]);

  const line = (option: Option): ReactNode => (
    <button
      key={option.id}
      type="button"
      data-no-press
      data-testid="compare-option"
      onClick={() => onPick(option.id)}
      className="bg-surface border-border-main flex w-full items-center gap-3 rounded-2xl border p-2 text-left"
    >
      <Thumb
        size="sm"
        src={option.product?.img}
        name={option.title}
        brand={option.product?.b ?? option.title}
        category={option.product?.c[0]}
      />
      <span className="min-w-0 flex-1">
        {option.note && (
          <span className="text-text-tertiary block truncate text-[13px]">{option.note}</span>
        )}
        <span className="text-text-primary line-clamp-2 text-[15px] leading-snug font-semibold">
          {option.title}
        </span>
      </span>
    </button>
  );

  return (
    <BottomSheet title={title} testId="compare-picker" onClose={onClose}>
      <div className="min-h-[56dvh]">
        <label className="bg-surface border-border-main focus-within:border-primary flex h-13 items-center gap-3 rounded-2xl border px-4">
          <Search size={19} className="text-text-tertiary shrink-0" aria-hidden />
          <input
            type="search"
            value={query}
            data-testid="compare-search"
            onChange={(event) => setQuery(event.target.value)}
            placeholder={String(t('comparison.search'))}
            aria-label={String(t('comparison.search'))}
            className="text-text-primary placeholder:text-text-tertiary min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          />
        </label>
        <div className="mt-5 space-y-6">
          {groups.map(({ id, options }) => (
            <section key={id} data-testid={`compare-group-${id}`}>
              <h3 className="text-text-secondary mb-2.5 text-[14px] font-medium">
                {t(`comparison.from.${id}`)}
              </h3>
              <div className="space-y-2">{options.map(line)}</div>
            </section>
          ))}
          {groups.length === 0 && (
            <p className="text-text-secondary px-6 pt-8 text-center text-[15px] leading-relaxed">
              {t(typed.length >= 2 && db ? 'common.nothingFound' : 'comparison.searchHint')}
            </p>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}

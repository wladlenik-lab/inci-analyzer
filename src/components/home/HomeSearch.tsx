import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronRight, FlaskConical, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { loadProductDb, type MatchDb } from '../../services/match/productDb';
import { brandTopic, ingredientTopic, noteTopics } from '../../services/interest/topics';
import { recordEngagement } from '../../services/productEngagementService';
import { countForm } from '../../utils/ruCount';
import { ProductImage } from '../match/ProductImage';
import { brandInitials } from '../match/brandInitials';

const MIN_QUERY = 2;
/** База компонентов тяжёлая: ради двух букв её не поднимаем. */
const MIN_INGREDIENT_QUERY = 3;

/** Компонент из базы: INCI-имя и, если есть, привычное русское. */
interface Component {
  name: string;
  ru: string | null;
}

interface Helpers {
  suggestBrands: typeof import('../../services/match/brandCatalog').suggestBrands;
  canonicalBrandOf: typeof import('../../services/match/brandCatalog').canonicalBrandOf;
  suggestCatalogProducts: typeof import('../../services/match/catalogAutocomplete').suggestCatalogProducts;
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="border-border-light border-b p-2 last:border-b-0">
    <p className="text-text-tertiary px-2.5 pt-1 pb-1.5 text-[12px] font-semibold">{title}</p>
    {children}
  </div>
);

const Hit = ({
  lead,
  title,
  note,
  onClick,
  testId,
}: {
  lead: ReactNode;
  title: string;
  note?: string;
  onClick: () => void;
  testId?: string;
}) => (
  <button
    type="button"
    data-no-press
    data-testid={testId}
    onClick={onClick}
    className="hover:bg-surface-subtle flex min-h-13 w-full items-center gap-3 rounded-2xl px-2.5 py-1.5 text-left"
  >
    <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl">
      {lead}
    </span>
    <span className="min-w-0 flex-1">
      <span className="text-text-primary line-clamp-2 text-[14px] leading-tight font-medium">
        {title}
      </span>
      {note && <span className="text-text-tertiary block truncate text-[12px]">{note}</span>}
    </span>
    <ChevronRight size={16} className="text-text-tertiary shrink-0" aria-hidden />
  </button>
);

/** Одна строка поиска на всё: бренды, средства и компоненты. */
export function HomeSearch() {
  const language = useAppStore((s) => s.profile.language);
  const { t, lang } = useTranslation(language);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [settled, setSettled] = useState('');
  const [open, setOpen] = useState(false);
  const [db, setDb] = useState<MatchDb | null>(null);
  const [helpers, setHelpers] = useState<Helpers | null>(null);
  const [ingredients, setIngredients] = useState<{ query: string; found: Component[] }>({
    query: '',
    found: [],
  });
  const loading = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  const ensureCatalog = () => {
    if (loading.current) return;
    loading.current = true;
    Promise.all([
      loadProductDb(),
      import('../../services/match/brandCatalog'),
      import('../../services/match/catalogAutocomplete'),
    ])
      .then(([loaded, brands, auto]) => {
        setDb(loaded);
        setHelpers({
          suggestBrands: brands.suggestBrands,
          canonicalBrandOf: brands.canonicalBrandOf,
          suggestCatalogProducts: auto.suggestCatalogProducts,
        });
      })
      // Сеть вернулась — следующее касание поля попробует снова.
      .catch(() => {
        loading.current = false;
      });
  };

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSettled(query.trim()), 150);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (settled.length < MIN_INGREDIENT_QUERY) return;
    let alive = true;
    // Словарь имён тяжёлый, поэтому приходит вместе с базой, а не с первым экраном.
    Promise.all([
      import('../../services/ingredientDbService').then((service) =>
        service.searchIngredientFuzzy(settled, 3),
      ),
      import('../../services/ruIngredientNames'),
    ])
      .then(([entries, names]) => {
        if (!alive) return;
        const found = entries.map(({ name }) => ({
          name,
          ru: names.getRuIngredientDisplayName(name) ?? null,
        }));
        setIngredients({ query: settled, found });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [settled]);

  const ready = settled.length >= MIN_QUERY;
  const brands = useMemo(
    () => (ready && db && helpers ? helpers.suggestBrands(db.products, settled, 3) : []),
    [ready, db, helpers, settled],
  );
  const products = useMemo(
    () => (ready && db && helpers ? helpers.suggestCatalogProducts(db.products, settled, 5) : []),
    [ready, db, helpers, settled],
  );
  const components = (ingredients.query === settled ? ingredients.found : []).map(
    ({ name, ru }) => ({ name, ru: lang === 'ru' ? ru : null }),
  );

  const go = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  const showDropdown = open && ready && brands.length + products.length + components.length > 0;

  // Ищут сам компонент («ниацинамид») — он и стоит первым, а не средства с ним.
  const componentFirst = components.some(({ name, ru }) =>
    [name, ru].some((text) => text?.toLowerCase().startsWith(settled.toLowerCase())),
  );
  const componentGroup = components.length > 0 && (
    <Group title={t('home.ingredientsGroup')}>
      {components.map(({ name, ru }) => {
        return (
          <Hit
            key={name}
            testId="home-ingredient-hit"
            lead={
              <span className="bg-tile-sky text-text-primary flex h-full w-full items-center justify-center">
                <FlaskConical size={18} aria-hidden />
              </span>
            }
            title={ru ?? name}
            note={ru ? name : undefined}
            onClick={() => {
              noteTopics('search', [ingredientTopic(name)]);
              go(`/ingredient/${encodeURIComponent(name)}`);
            }}
          />
        );
      })}
    </Group>
  );

  return (
    <div ref={box} className="relative">
      <Search
        size={18}
        className="text-text-tertiary pointer-events-none absolute top-1/2 left-4 -translate-y-1/2"
        aria-hidden
      />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        data-testid="home-universal-search"
        value={query}
        onFocus={() => {
          ensureCatalog();
          setOpen(true);
        }}
        onChange={(e) => {
          setQuery(e.target.value);
          ensureCatalog();
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        placeholder={String(t('home.searchPlaceholder'))}
        aria-label={String(t('home.searchPlaceholder'))}
        className="bg-surface-subtle border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary focus:bg-surface h-12 w-full rounded-2xl border pr-11 pl-11 text-[16px] transition-colors outline-none placeholder:text-[14px]"
      />
      {query && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            setOpen(false);
          }}
          aria-label={String(t('home.searchClear'))}
          className="text-text-tertiary absolute top-1/2 right-0.5 flex h-11 w-11 -translate-y-1/2 items-center justify-center"
        >
          <X size={17} aria-hidden />
        </button>
      )}

      {showDropdown && (
        <div
          data-testid="home-search-dropdown"
          className="bg-surface border-border-main absolute right-0 left-0 z-40 mt-2 max-h-96 overflow-y-auto rounded-3xl border shadow-xl"
        >
          {componentFirst && componentGroup}
          {brands.length > 0 && (
            <Group title={t('home.brandsGroup')}>
              {brands.map(({ brand }) => (
                <Hit
                  key={brand.slug}
                  testId={`home-brand-hit-${brand.slug}`}
                  lead={
                    <span className="bg-primary-soft text-primary flex h-full w-full items-center justify-center text-[12px] font-bold">
                      {brandInitials(brand.name)}
                    </span>
                  }
                  title={brand.name}
                  note={String(
                    t('brand.productsCount', {
                      count: brand.productCount,
                      unit: countForm(
                        brand.productCount,
                        t('brand.productsCountForms') as unknown as [string, string, string],
                        lang,
                      ),
                    }),
                  )}
                  onClick={() => {
                    noteTopics('search', [brandTopic(brand.name)]);
                    go(`/brand/${brand.slug}`);
                  }}
                />
              ))}
            </Group>
          )}
          {products.length > 0 && (
            <Group title={t('home.productsGroup')}>
              {products.map(({ product }) => (
                <Hit
                  key={product.i}
                  testId="home-product-hit"
                  lead={
                    <ProductImage
                      src={product.img ?? ''}
                      alt={product.n}
                      brand={product.b}
                      category={product.c[0]}
                    />
                  }
                  title={product.n}
                  note={helpers?.canonicalBrandOf(product) ?? product.b}
                  onClick={() => {
                    recordEngagement(product.i, 'card_view', product.b);
                    go(`/product/${encodeURIComponent(product.i)}`);
                  }}
                />
              ))}
            </Group>
          )}
          {!componentFirst && componentGroup}
        </div>
      )}
    </div>
  );
}

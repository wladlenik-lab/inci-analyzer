import { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useNavigate } from 'react-router';
import { clsx } from 'clsx';
import { Thumb } from '../../components/ui';
import {
  fetchOverrides,
  rememberOverrides,
  saveOverride,
  type CatalogOverride,
} from '../../services/match/catalogOverrides';
import { loadProductDb, resetProductDb } from '../../services/match/productDb';
import type { BudgetTier } from '../../services/match/productsCompile';
import type { MatchProduct } from '../../services/match/types';
import { FilterChips, SearchField } from './AdminSharedUi';
import type { AdminTranslate } from './adminTypes';

const SHOWN = 40;
const TIERS: readonly BudgetTier[] = [0, 1, 2, 3];
const TIER_KEYS = ['budget', 'mid', 'premium', 'luxury'] as const;
type Filter = 'all' | 'changed' | 'nophoto';

/** Каталог глазами редактора: найти средство, скрыть его или поправить класс цены. */
export function AdminCatalog({
  t,
  addToast,
}: {
  t: AdminTranslate;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const navigate = useNavigate();
  const [products, setProducts] = useState<MatchProduct[] | null>(null);
  const [overrides, setOverrides] = useState<Map<string, CatalogOverride>>(new Map());
  const [remote, setRemote] = useState(true);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [saving, setSaving] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [db, fresh] = await Promise.all([loadProductDb().catch(() => null), fetchOverrides()]);
      if (!alive) return;
      setProducts(db?.products ?? []);
      setRemote(fresh !== null);
      setOverrides(new Map((fresh ?? []).map((override) => [override.id, override])));
    })();
    return () => {
      alive = false;
    };
  }, []);

  const rows = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const known = new Set(products?.map((product) => product.i));
    // Скрытых в собранном каталоге уже нет, но вернуть их надо уметь отсюда.
    const lost = [...overrides.values()].filter(({ id, hidden }) => hidden && !known.has(id));
    const list = [
      ...lost.map(({ id }) => ({ id, product: null as MatchProduct | null })),
      ...(products ?? []).map((product) => ({ id: product.i, product })),
    ];
    return list.filter(({ id, product }) => {
      if (filter === 'changed' && !overrides.has(id)) return false;
      if (filter === 'nophoto' && (!product || product.img)) return false;
      const text = `${product?.b ?? ''} ${product?.n ?? ''} ${id}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [products, overrides, query, filter]);

  const change = async (id: string, patch: Partial<CatalogOverride>) => {
    const next: CatalogOverride = {
      ...(overrides.get(id) ?? { id, hidden: false, tier: null }),
      ...patch,
    };
    setSaving(id);
    const ok = await saveOverride(next).catch(() => false);
    setSaving(null);
    if (!ok) return addToast(t('admin.saveFailed'), 'error');
    const all = new Map(overrides);
    if (next.hidden || next.tier !== null) all.set(id, next);
    else all.delete(id);
    setOverrides(all);
    rememberOverrides([...all.values()]);
    resetProductDb();
    addToast(t('admin.catalogSaved'), 'success');
  };

  return (
    <div className="space-y-3" data-testid="admin-catalog">
      {!remote && (
        <p
          role="alert"
          className="border-status-warning-border bg-status-warning-light text-status-warning rounded-2xl border p-4 text-[13px] leading-relaxed"
        >
          {t('admin.sourceMissing')}{' '}
          {t('admin.sourceMigration', { migration: '20270102100000_admin_control.sql' })}
        </p>
      )}
      <p className="text-text-secondary text-[14px] leading-relaxed">{t('admin.catalogHint')}</p>
      <SearchField
        value={query}
        onChange={setQuery}
        label={t('admin.catalogSearch')}
        testId="admin-catalog-search"
      />
      <FilterChips
        options={(['all', 'changed', 'nophoto'] as const).map((id) => ({
          id,
          label: t(`admin.catalogFilter.${id}`),
        }))}
        value={filter}
        onChange={setFilter}
      />
      <p className="text-text-tertiary px-1 text-[12px]" aria-live="polite">
        {products
          ? t('admin.shownOf', { shown: Math.min(SHOWN, rows.length), total: rows.length })
          : t('admin.loadingList')}
      </p>
      <ul className="bg-surface border-border-light divide-border-light divide-y overflow-hidden rounded-2xl border">
        {rows.slice(0, SHOWN).map(({ id, product }) => {
          const override = overrides.get(id);
          const hidden = override?.hidden === true;
          const tier = override?.tier ?? product?.t ?? null;
          return (
            <li key={id} data-testid="admin-catalog-row" className="space-y-2.5 px-3 py-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={!product}
                  onClick={() => navigate(`/product/${encodeURIComponent(id)}`)}
                  className={clsx(
                    'flex min-w-0 flex-1 items-center gap-3 text-left',
                    hidden && 'opacity-50',
                  )}
                >
                  <Thumb
                    src={product?.img}
                    name={product?.n ?? id}
                    brand={product?.b}
                    category={product?.c[0]}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="text-text-tertiary block truncate text-[12px]">
                      {product?.b ?? t('admin.catalogHiddenRow')}
                    </span>
                    <span className="text-text-primary line-clamp-2 text-[14px] leading-snug font-semibold">
                      {product?.n ?? id}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={saving === id || !remote}
                  aria-pressed={hidden}
                  aria-label={t(hidden ? 'admin.catalogShow' : 'admin.catalogHide')}
                  title={t(hidden ? 'admin.catalogShow' : 'admin.catalogHide')}
                  onClick={() => void change(id, { hidden: !hidden })}
                  className={clsx(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-full border disabled:opacity-40',
                    hidden
                      ? 'bg-surface-secondary border-border-main text-text-secondary'
                      : 'border-border-light text-text-primary',
                  )}
                >
                  {hidden ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </div>
              {product && (
                <div
                  role="group"
                  aria-label={t('admin.catalogTier')}
                  className="grid grid-cols-4 gap-1.5"
                >
                  {TIERS.map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={tier === value}
                      disabled={saving === id || !remote}
                      // Повторное нажатие на свою правку возвращает класс из каталога.
                      onClick={() =>
                        override?.tier === value
                          ? void change(id, { tier: null })
                          : tier !== value && void change(id, { tier: value })
                      }
                      className={clsx(
                        'min-h-9 truncate rounded-full border px-1 text-[12px] font-semibold disabled:opacity-60',
                        tier === value
                          ? 'bg-primary-soft border-primary text-primary'
                          : 'border-border-light text-text-secondary',
                      )}
                    >
                      {t(`match.picker.tiers.${TIER_KEYS[value]}`)}
                    </button>
                  ))}
                </div>
              )}
            </li>
          );
        })}
        {products && rows.length === 0 && (
          <li className="text-text-tertiary px-4 py-10 text-center text-[13px]">
            {t('admin.queueNoMatches')}
          </li>
        )}
      </ul>
    </div>
  );
}

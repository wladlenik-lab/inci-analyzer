import { useState } from 'react';
import { ArrowRight, Trash2 } from 'lucide-react';
import { Segmented } from '../../components/ui';
import { openLink } from '../../services/telegram';
import { AdminCatalog } from './AdminCatalog';
import type { AdminTranslate, ProductQueueItem, Sources } from './adminTypes';
import { SearchField, SourceBanner } from './AdminSharedUi';

interface AdminProductsTabProps {
  sources: Sources;
  productSearch: string;
  onProductSearchChange: (val: string) => void;
  productQueue: ProductQueueItem[];
  visibleProductQueue: ProductQueueItem[];
  onRemoveProductEntry: (query: string) => void;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  t: AdminTranslate;
}

/** Две стороны каталога: чего в нём нет и что в нём поправить. */
export function AdminProductsTab(props: AdminProductsTabProps) {
  const { t, addToast, productQueue } = props;
  const [view, setView] = useState<'missing' | 'catalog'>('missing');
  return (
    <div className="space-y-4">
      <Segmented
        label={t('admin.tabProducts')}
        value={view}
        onChange={setView}
        options={[
          {
            id: 'missing',
            label: t('admin.productsMissing'),
            count: productQueue.length,
            testId: 'admin-products-missing',
          },
          { id: 'catalog', label: t('admin.productsCatalog'), testId: 'admin-products-catalog' },
        ]}
      />
      {view === 'catalog' ? (
        <AdminCatalog t={t} addToast={addToast} />
      ) : (
        <MissingProducts {...props} />
      )}
    </div>
  );
}

function MissingProducts({
  sources,
  productSearch,
  onProductSearchChange,
  productQueue,
  visibleProductQueue,
  onRemoveProductEntry,
  t,
}: AdminProductsTabProps) {
  return (
    <div className="space-y-3">
      <SourceBanner source="products" rpc="admin_list_product_queue" sources={sources} t={t} />
      <p className="text-text-secondary text-[14px] leading-relaxed">
        {t('admin.productQueueNote')}
      </p>
      <SearchField
        value={productSearch}
        onChange={onProductSearchChange}
        label={t('admin.productQueueSearch')}
      />
      <p className="text-text-tertiary px-1 text-[12px]" aria-live="polite">
        {t('admin.shownOf', { shown: visibleProductQueue.length, total: productQueue.length })}
      </p>
      <div className="bg-surface border-border-light overflow-hidden rounded-2xl border">
        <div className="divide-border-light divide-y">
          {visibleProductQueue.length === 0 ? (
            <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
              {sources.products && sources.products !== 'ok'
                ? t('admin.productQueueUnavailable')
                : productSearch.trim()
                  ? t('admin.queueNoMatches')
                  : t('admin.productQueueEmpty')}
            </div>
          ) : (
            visibleProductQueue.map((item) => (
              <div
                key={item.query}
                data-testid={`admin-product-entry-${item.query}`}
                className="hover:bg-surface-secondary/30 flex items-start justify-between p-4 transition-colors"
              >
                <div className="min-w-0 flex-1 pr-2">
                  <span className="text-text-primary truncate text-[14px] font-medium">
                    {item.query}
                  </span>
                  <div className="text-text-tertiary mt-0.5 text-[11px]">
                    {t('admin.productQueueSeen', { count: item.count })}
                    {item.brand ? ` · ${t('admin.productQueueBrand', { brand: item.brand })}` : ''}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      openLink(
                        `https://www.google.com/search?q=${encodeURIComponent(item.query + ' косметика')}`,
                      )
                    }
                    aria-label={t('admin.searchWeb')}
                    title={t('admin.searchWeb')}
                    className="text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                  >
                    <ArrowRight size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveProductEntry(item.query)}
                    aria-label={t('admin.productQueueRemove')}
                    title={t('admin.productQueueRemove')}
                    className="text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 rounded-lg p-2 transition-colors"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

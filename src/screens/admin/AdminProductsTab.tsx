import React from 'react';
import { ArrowRight, Database, Search, Trash2 } from 'lucide-react';
import { openLink } from '../../services/telegram';
import type { AdminTranslate, ProductQueueItem, Sources } from './adminTypes';
import { SourceBanner } from './AdminSharedUi';

interface AdminProductsTabProps {
  sources: Sources;
  productSearch: string;
  onProductSearchChange: (val: string) => void;
  productQueue: ProductQueueItem[];
  visibleProductQueue: ProductQueueItem[];
  onRemoveProductEntry: (query: string) => void;
  t: AdminTranslate;
}

export function AdminProductsTab({
  sources,
  productSearch,
  onProductSearchChange,
  productQueue,
  visibleProductQueue,
  onRemoveProductEntry,
  t,
}: AdminProductsTabProps) {
  return (
    <div className="space-y-4">
      <SourceBanner source="products" rpc="admin_list_product_queue" sources={sources} t={t} />
      <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
        <Search size={20} className="text-primary shrink-0" />
        <p className="text-text-secondary text-[13px] leading-relaxed">
          {t('admin.productQueueNote')}
        </p>
      </div>

      <div className="relative">
        <Search size={16} className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2" />
        <input
          type="text"
          value={productSearch}
          onChange={(e) => onProductSearchChange(e.target.value)}
          placeholder={t('admin.productQueueSearch')}
          aria-label={t('admin.productQueueSearch')}
          className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 w-full rounded-xl border py-2.5 pr-4 pl-9 text-[13px] focus:outline-none"
        />
      </div>

      <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
        <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
          <Database size={16} className="text-primary" />
          <span className="text-text-primary text-[13px] font-bold">
            {t('admin.productQueueTitle')}
          </span>
          <span className="text-text-tertiary text-[11px]">
            ({visibleProductQueue.length}
            {productSearch.trim() && productQueue.length !== visibleProductQueue.length
              ? ` / ${productQueue.length}`
              : ''}
            )
          </span>
        </div>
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

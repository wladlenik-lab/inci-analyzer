import React from 'react';
import { BookPlus, Database, Search, TrendingUp } from 'lucide-react';
import type { AdminTranslate, UnknownIngredient } from './adminTypes';

export interface CurationPriorityItem {
  name: string;
  count: number;
  categories?: string[];
  weightedPop: number;
  evidenceTier: string;
}

interface AdminCurationTabProps {
  coveragePercent: number;
  curationSearch: string;
  onCurationSearchChange: (val: string) => void;
  curationItems: CurationPriorityItem[];
  onPublish: (list: UnknownIngredient[]) => void;
  t: AdminTranslate;
}

export function AdminCurationTab({
  coveragePercent,
  curationSearch,
  onCurationSearchChange,
  curationItems,
  onPublish,
  t,
}: AdminCurationTabProps) {
  return (
    <div className="space-y-4">
      <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
        <TrendingUp size={20} className="text-primary shrink-0" />
        <p className="text-text-secondary text-[13px] leading-relaxed">{t('admin.curationHint')}</p>
      </div>

      <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
        <div className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
          {t('admin.curationCoverage')}
        </div>
        <div className="text-text-primary text-[24px] font-bold">{coveragePercent}%</div>
        <p className="text-text-tertiary mt-1 font-sans text-[10px] leading-relaxed">
          {t('admin.curationSnapshot')}
        </p>
      </div>

      <div className="relative">
        <Search size={16} className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2" />
        <input
          type="text"
          value={curationSearch}
          onChange={(e) => onCurationSearchChange(e.target.value)}
          placeholder={t('admin.curationSearch')}
          className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 w-full rounded-xl border py-2.5 pr-4 pl-9 text-[13px] focus:outline-none"
        />
      </div>

      <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
        <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
          <Database size={16} className="text-primary" />
          <span className="text-text-primary text-[13px] font-bold">
            {t('admin.curationTitle')}
          </span>
          <span className="text-text-tertiary text-[11px]">({curationItems.length})</span>
        </div>
        <div className="divide-border-light divide-y">
          {curationItems.map((item) => (
            <div
              key={item.name}
              className="hover:bg-surface-secondary/30 flex items-start justify-between gap-2 p-4 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <span className="text-text-primary block truncate text-[14px] font-medium">
                  {item.name}
                </span>
                <div className="text-text-tertiary mt-0.5 truncate text-[11px]">
                  {t('admin.occurrences')}:{' '}
                  <span className="text-primary font-bold">{item.count}</span>
                  {item.categories?.length ? ` · ${item.categories.join(', ')}` : ''}
                  {` · ${t('admin.weightedPop')}: ${item.weightedPop}`}
                </div>
                <div className="text-text-tertiary text-[10px]">
                  {t('admin.evidenceTier')}: {item.evidenceTier}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPublish([{ name: item.name, count: item.count }])}
                aria-label={t('admin.publishToBase')}
                title={t('admin.publishToBase')}
                className="text-text-tertiary hover:text-primary hover:bg-primary/10 shrink-0 rounded-lg p-2 transition-colors"
              >
                <BookPlus size={16} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

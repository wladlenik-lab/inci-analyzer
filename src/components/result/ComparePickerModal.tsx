import React, { useEffect, useMemo, useState } from 'react';
import { Loader2, Search, X } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { loadProductDb, type MatchDb } from '../../services/match/productDb';
import { suggestCatalogProducts } from '../../services/match/catalogAutocomplete';
import { canonicalBrandOf } from '../../services/match/brandCatalog';
import { matchProductType } from '../../services/match/routineBuilder';
import { analyzeProductLocally } from '../../services/localAnalysisService';
import { getAnalysis } from '../../services/analysisDb';
import { getCategoryTypeLabel } from '../../utils/translationUtils';
import type { AnalysisResult } from '../../types';
import type { MatchProduct } from '../../services/match/types';
import { MetricPill } from '../common';

interface ComparePickerModalProps {
  isOpen: boolean;
  /** С чем сравниваем. Задан — выбранное сразу открывает сравнение. */
  currentAnalysis?: AnalysisResult;
  /** Вместо перехода отдать выбранное средство наружу. */
  onPick?: (analysis: AnalysisResult) => void;
  /** Уже выбранный разбор: сравнивать его с самим собой незачем. */
  excludeId?: string;
  title?: string;
  onClose: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

/**
 * Stage D5 (4.2): Quick "Compare with…" modal launched directly from ResultScreen.
 * Lets the user pick a second formula from their history OR live catalog search
 * and jumps straight into `/compare` with both analyses ready.
 */
export function ComparePickerModal({
  isOpen,
  currentAnalysis,
  onPick,
  excludeId = currentAnalysis?.id,
  title,
  onClose,
  t,
}: ComparePickerModalProps) {
  const navigate = useNavigate();
  const dialogRef = useDialogA11y<HTMLDivElement>(isOpen, onClose);
  const { historyMeta, profile, addToast } = useAppStore(
    useShallow((s) => ({
      historyMeta: s.historyMeta ?? [],
      profile: s.profile,
      addToast: s.addToast,
    })),
  );

  const [query, setQuery] = useState('');
  const [db, setDb] = useState<MatchDb | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || db) return;
    let active = true;
    loadProductDb()
      .then((loaded) => {
        if (active) setDb(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, db]);

  const recentMatches = useMemo(() => {
    const list = Array.isArray(historyMeta) ? historyMeta : [];
    const q = query.trim().toLowerCase();
    return list
      .filter((h) => h.id !== excludeId)
      .filter(
        (h) =>
          !q ||
          (h.name ?? '').toLowerCase().includes(q) ||
          (h.productTypeRu ?? '').toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [historyMeta, excludeId, query]);

  const catalogMatches = useMemo(() => {
    if (!db || query.trim().length < 2) return [];
    return suggestCatalogProducts(db.products, query, 6);
  }, [db, query]);

  if (!isOpen) return null;

  const finish = (other: AnalysisResult) => {
    onClose();
    if (onPick) onPick(other);
    else navigate('/compare', { state: { analysisA: currentAnalysis, analysisB: other } });
  };

  const pickHistory = async (id: string) => {
    setBusyId(id);
    try {
      const other = await getAnalysis(id);
      if (!other) {
        addToast(String(t('common.error')), 'error');
        return;
      }
      finish(other);
    } finally {
      setBusyId(null);
    }
  };

  const pickCatalog = async (product: MatchProduct) => {
    const rawInci = (product.face?.rawInci?.length ? product.face.rawInci : product.ci).join(', ');
    if (!rawInci) return;
    setBusyId(product.i);
    try {
      const type = matchProductType(product);
      const brandName = canonicalBrandOf(product);
      const displayName = product.n.toLowerCase().includes(brandName.toLowerCase())
        ? product.n
        : `${brandName} — ${product.n}`;
      const other = await analyzeProductLocally(
        rawInci,
        type,
        getCategoryTypeLabel(t, type),
        profile,
        displayName,
      );
      finish(other);
    } catch {
      addToast(String(t('common.error')), 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[140] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      data-testid="compare-picker-backdrop"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="compare-picker-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        data-testid="compare-picker-modal"
        className="bg-surface border-border-light flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border shadow-2xl outline-none sm:rounded-3xl"
      >
        <div className="border-border-light flex shrink-0 items-center justify-between gap-2 border-b px-5 py-4">
          <h2 id="compare-picker-title" className="heading-ui text-text-primary text-[17px]">
            {title ?? t('resultV2.comparePickTitle')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={String(t('common.close'))}
            className="text-text-tertiary hover:text-text-primary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
          >
            <X size={18} />
          </button>
        </div>

        <div className="border-border-light border-b px-5 py-3">
          <div className="relative">
            <Search
              size={15}
              className="text-text-tertiary pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
            />
            <input
              type="text"
              data-testid="compare-picker-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={String(t('resultV2.comparePickPlaceholder'))}
              className="bg-surface-subtle border-border-light text-text-primary placeholder:text-text-tertiary focus:border-primary w-full rounded-xl border py-2.5 pr-3 pl-9 font-sans text-[13px] outline-none"
            />
          </div>
        </div>

        <div className="scroll-stable pb-safe-4 flex-1 space-y-4 overflow-x-hidden overflow-y-auto px-5 pt-4">
          {recentMatches.length > 0 && (
            <div>
              <p className="text-text-tertiary mb-2 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                {t('resultV2.compareRecentLabel')}
              </p>
              <div className="divide-border-light border-border-light divide-y overflow-hidden rounded-xl border">
                {recentMatches.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void pickHistory(item.id)}
                    className="hover:bg-surface-subtle flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-text-primary truncate font-sans text-[13px] font-semibold">
                        {item.name || item.productTypeRu}
                      </div>
                      <div className="text-text-tertiary truncate font-sans text-[11px]">
                        {item.productTypeRu}
                      </div>
                    </div>
                    {busyId === item.id ? (
                      <Loader2 size={14} className="text-primary animate-spin" />
                    ) : (
                      <MetricPill value={`${Number(item.overallScore ?? 0).toFixed(1)}/10`} />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {catalogMatches.length > 0 && (
            <div>
              <p className="text-text-tertiary mb-2 font-sans text-[11px] font-semibold tracking-[0.06em] uppercase">
                {t('resultV2.compareCatalogLabel')}
              </p>
              <div className="divide-border-light border-border-light divide-y overflow-hidden rounded-xl border">
                {catalogMatches.map(({ product }) => (
                  <button
                    key={product.i}
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => void pickCatalog(product)}
                    className="hover:bg-surface-subtle flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-text-tertiary truncate font-sans text-[10px] font-semibold uppercase">
                        {canonicalBrandOf(product)}
                      </div>
                      <div className="text-text-primary truncate font-sans text-[13px] font-semibold">
                        {product.n}
                      </div>
                    </div>
                    {busyId === product.i ? (
                      <Loader2 size={14} className="text-primary animate-spin" />
                    ) : typeof product.q === 'number' && product.q > 0 ? (
                      <MetricPill label="INCI" value={product.q} />
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          )}

          {recentMatches.length === 0 && catalogMatches.length === 0 && (
            <p className="text-text-secondary py-6 text-center font-sans text-[13px]">
              {t('resultV2.comparePickPlaceholder')}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

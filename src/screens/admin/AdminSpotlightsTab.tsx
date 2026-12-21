import React, { useEffect, useState } from 'react';
import { Flame, Plus, Trash2 } from 'lucide-react';
import {
  adminDeleteSpotlight,
  adminListSpotlights,
  adminUpsertSpotlight,
} from '../../services/editorialSpotlightService';
import {
  SEED_EDITORIAL_SPOTLIGHTS,
  type EditorialSpotlight,
  type SpotlightTrendTag,
} from '../../data/editorialSpotlights';
import { ALL_PRODUCT_TYPES } from '../../constants/categories';
import type { ProductType } from '../../types';

interface AdminSpotlightsTabProps {
  t: (key: string, params?: Record<string, unknown>) => string;
  addToast: (msg: string, type?: 'success' | 'error' | 'warning' | 'info') => void;
}

export function AdminSpotlightsTab({ t, addToast }: AdminSpotlightsTabProps) {
  const [items, setItems] = useState<EditorialSpotlight[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [slug, setSlug] = useState('');
  const [brand, setBrand] = useState('');
  const [productName, setProductName] = useState('');
  const [productType, setProductType] = useState<ProductType>('serum');
  const [trendTag, setTrendTag] = useState<SpotlightTrendTag>('oliveyoung');
  const [rawInci, setRawInci] = useState('');
  const [hypeContextRu, setHypeContextRu] = useState('');
  const [hypeContextEn, setHypeContextEn] = useState('');
  const [editorNoteRu, setEditorNoteRu] = useState('');
  const [editorNoteEn, setEditorNoteEn] = useState('');

  const reload = async () => {
    setLoading(true);
    const res = await adminListSpotlights();
    setDbError(res.error);
    setItems(res.items);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slug.trim() || !brand.trim() || !productName.trim() || !rawInci.trim()) return;
    setSaving(true);
    const res = await adminUpsertSpotlight({
      slug,
      brand,
      productName,
      productType,
      rawInci,
      trendTag,
      hypeContextRu: hypeContextRu || hypeContextEn || 'Трендовая новинка',
      hypeContextEn: hypeContextEn || hypeContextRu || 'Trending launch',
      editorNoteRu: editorNoteRu || editorNoteEn || 'Оценка рассчитывается по INCI.',
      editorNoteEn: editorNoteEn || editorNoteRu || 'Score computed live from INCI.',
      published: true,
    });
    setSaving(false);
    if (res.ok) {
      addToast(t('admin.spotlightsSaved'), 'success');
      setSlug('');
      setBrand('');
      setProductName('');
      setRawInci('');
      setHypeContextRu('');
      setHypeContextEn('');
      setEditorNoteRu('');
      setEditorNoteEn('');
      void reload();
    } else {
      addToast(res.error ?? t('common.error'), 'error');
    }
  };

  const handleDelete = async (id: string) => {
    const res = await adminDeleteSpotlight(id);
    if (res.ok) {
      addToast(t('admin.spotlightsDeleted'), 'info');
      void reload();
    } else {
      addToast(res.error ?? t('common.error'), 'error');
    }
  };

  return (
    <div className="space-y-5" data-testid="admin-spotlights-tab">
      <div className="bg-surface border-border-light rounded-2xl border p-4">
        <h2 className="text-text-primary flex items-center gap-2 font-serif text-[17px] font-bold">
          <Flame size={17} className="text-primary" />
          {t('admin.spotlightsTitle')}
        </h2>
        <p className="text-text-secondary mt-1 text-[12px] leading-snug">
          {t('admin.spotlightsDesc')}
        </p>

        {dbError && (
          <p className="border-status-warning-border bg-status-warning-light text-status-warning mt-3 rounded-xl border p-2.5 text-[12px]">
            {dbError}
          </p>
        )}

        <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 gap-2.5 lg:grid-cols-2">
          <input
            type="text"
            required
            placeholder="slug (e.g. celimax-pads-2026)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            required
            placeholder="Brand"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            required
            placeholder="Product name"
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <div className="flex gap-2">
            <select
              value={productType}
              onChange={(e) => setProductType(e.target.value as ProductType)}
              className="border-border-main bg-background text-text-primary flex-1 rounded-xl border px-3 py-2 text-[13px]"
            >
              {ALL_PRODUCT_TYPES.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.title}
                </option>
              ))}
            </select>
            <select
              value={trendTag}
              onChange={(e) => setTrendTag(e.target.value as SpotlightTrendTag)}
              className="border-border-main bg-background text-text-primary flex-1 rounded-xl border px-3 py-2 text-[13px]"
            >
              <option value="oliveyoung">OliveYoung</option>
              <option value="viral">Viral</option>
              <option value="new_launch">New launch</option>
              <option value="cult_classic">Cult classic</option>
            </select>
          </div>
          <textarea
            required
            rows={3}
            placeholder="Full INCI list (comma-separated)"
            value={rawInci}
            onChange={(e) => setRawInci(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px] lg:col-span-2"
          />
          <input
            type="text"
            placeholder="Контекст хайпа (RU)"
            value={hypeContextRu}
            onChange={(e) => setHypeContextRu(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            placeholder="Hype context (EN)"
            value={hypeContextEn}
            onChange={(e) => setHypeContextEn(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            placeholder="Комментарий редакции по составу (RU)"
            value={editorNoteRu}
            onChange={(e) => setEditorNoteRu(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <input
            type="text"
            placeholder="Editorial chemistry note (EN)"
            value={editorNoteEn}
            onChange={(e) => setEditorNoteEn(e.target.value)}
            className="border-border-main bg-background text-text-primary rounded-xl border px-3 py-2 text-[13px]"
          />
          <button
            type="submit"
            disabled={saving}
            className="bg-primary text-text-on-primary flex h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold disabled:opacity-50 lg:col-span-2"
          >
            <Plus size={15} />
            {t('admin.spotlightsAdd')}
          </button>
        </form>
      </div>

      <div className="bg-surface border-border-light overflow-hidden rounded-2xl border">
        <div className="border-border-light bg-surface-secondary/50 border-b px-4 py-3 text-[13px] font-semibold">
          {loading
            ? t('common.loading')
            : items.length > 0
              ? `${t('admin.spotlightsDbCount', { count: items.length })}`
              : `${t('admin.spotlightsSeedFallback', { count: SEED_EDITORIAL_SPOTLIGHTS.length })}`}
        </div>
        <div className="divide-border-light divide-y">
          {(items.length > 0 ? items : SEED_EDITORIAL_SPOTLIGHTS).map((item) => (
            <div key={item.id} className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-text-tertiary text-[10px] font-semibold uppercase">
                  {item.brand} · {item.trendTag} · {item.productType}
                </p>
                <p className="text-text-primary text-[13px] font-semibold">{item.productName}</p>
                <p className="text-text-secondary mt-0.5 text-[11px]">{item.hypeContextRu}</p>
              </div>
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleDelete(item.id)}
                  aria-label={t('common.delete')}
                  className="text-status-danger hover:bg-status-danger-light flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

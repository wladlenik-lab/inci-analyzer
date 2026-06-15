import React, { useState, useRef } from 'react';
import { useAppStore } from '../../store';
import { CosmeticBagItem, ProductType, RoutineType } from '../../types';
import { useTranslation } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';
import {
  Plus, Clock, ChevronRight, Edit, Trash2, GripVertical,
  MoreVertical, Copy, AlertCircle, Sun, Moon, Package, SunMoon, Archive
} from 'lucide-react';
import { EditProductModal } from './EditProductModal';


const PRODUCT_TYPE_META: Record<ProductType, { bg: string; text: string; border: string; dot: string }> = {
  cleanser:  { bg: 'bg-cyan-50',  text: 'text-cyan-700',  border: 'border-cyan-200',  dot: 'bg-cyan-400' },
  toner:     { bg: 'bg-sky-50',   text: 'text-sky-700',   border: 'border-sky-200',   dot: 'bg-sky-400' },
  serum:     { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-400' },
  essence:   { bg: 'bg-violet-50',text: 'text-violet-700',border: 'border-violet-200',dot: 'bg-violet-400' },
  ampoule:   { bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200', dot: 'bg-amber-400' },
  cream:     { bg: 'bg-rose-50', text: 'text-rose-700',  border: 'border-rose-200',  dot: 'bg-rose-400' },
  eye_cream: { bg: 'bg-rose-50', text: 'text-rose-700',  border: 'border-rose-200',  dot: 'bg-rose-400' },
  mask:      { bg: 'bg-emerald-50',text:'text-emerald-700',border:'border-emerald-200',dot: 'bg-emerald-400' },
  spf:       { bg: 'bg-orange-50',text:'text-orange-700',border:'border-orange-200', dot: 'bg-orange-400' },
  other:     { bg: 'bg-gray-50',  text: 'text-gray-700',  border: 'border-gray-200',  dot: 'bg-gray-400' },
  shampoo:     { bg: 'bg-teal-50', text: 'text-teal-700', border: 'border-teal-200', dot: 'bg-teal-400' },
  conditioner: { bg: 'bg-lime-50', text: 'text-lime-700', border: 'border-lime-200', dot: 'bg-lime-400' },
  hair_mask:   { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', dot: 'bg-emerald-400' },
  hair_oil:    { bg: 'bg-yellow-50', text: 'text-yellow-700', border: 'border-yellow-200', dot: 'bg-yellow-400' },
  hair_serum:  { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', dot: 'bg-indigo-400' },
  leave_in:    { bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200', dot: 'bg-purple-400' },
  scalp_care:  { bg: 'bg-pink-50', text: 'text-pink-700', border: 'border-pink-200', dot: 'bg-pink-400' },
  hair_spf:    { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', dot: 'bg-red-400' },
  styling:     { bg: 'bg-stone-50', text: 'text-stone-700', border: 'border-stone-200', dot: 'bg-stone-400' },
  scalp_scrub: { bg: 'bg-zinc-50', text: 'text-zinc-700', border: 'border-zinc-200', dot: 'bg-zinc-400' },
};

const ROUTINE_ORDER: Record<ProductType, number> = {
  cleanser: 1, toner: 2, essence: 3, ampoule: 4, serum: 5,
  eye_cream: 6, mask: 7, cream: 8, spf: 9, other: 10,
  shampoo: 1, conditioner: 2, hair_mask: 3, hair_oil: 4, hair_serum: 5,
  leave_in: 6, scalp_care: 7, hair_spf: 8, styling: 9, scalp_scrub: 0,
};

interface Props { routineType: RoutineType; onAddProduct: () => void; lang: string; }

function ContextMenu({ item, onClose, onEdit, onDup, onArchive, onMove, t }: {
  item: CosmeticBagItem; onClose: () => void; onEdit: () => void;
  onDup: () => void; onArchive: () => void; onMove: (to: "am" | "pm" | "both" | "shelf") => void;
  t: (key: any) => any;
}) {
  const ref = useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h);
  }, [onClose]);
  return (
    <div ref={ref} className="absolute right-0 top-8 bg-surface rounded-xl border border-border-main shadow-xl z-30 py-1 w-44">
      {item.timeOfDay !== 'am' && item.timeOfDay !== 'both' && (
        <button onClick={() => { onMove('am'); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Sun size={14} /> {t('cosmeticBag.boardMoveAm')}</button>
      )}
      {item.timeOfDay !== 'pm' && item.timeOfDay !== 'both' && (
        <button onClick={() => { onMove('pm'); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Moon size={14} /> {t('cosmeticBag.boardMovePm')}</button>
      )}
      {item.timeOfDay !== 'both' && (
        <button onClick={() => { onMove('both'); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><SunMoon size={14} /> {t('cosmeticBag.boardMoveBoth')}</button>
      )}
      {item.timeOfDay !== 'shelf' && (
        <button onClick={() => { onMove('shelf'); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Package size={14} /> {t('cosmeticBag.boardMoveShelf')}</button>
      )}
      <div className="border-t border-border-light my-1" />
      <button onClick={() => { onEdit(); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Edit size={14} /> {t('cosmeticBag.boardEdit')}</button>
      <button onClick={() => { onDup(); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-secondary hover:bg-surface-secondary flex items-center gap-2"><Copy size={14} /> {t('cosmeticBag.boardDuplicate')}</button>
      <div className="border-t border-border-light my-1" />
      <button onClick={() => { onArchive(); onClose(); }} className="w-full text-left px-4 py-2 text-[13px] text-text-tertiary hover:bg-surface-secondary flex items-center gap-2"><Archive size={14} /> {t('cosmeticBag.boardArchive')}</button>
    </div>
  );
}

export function RoutineBoard({ routineType, onAddProduct, lang }: Props) {
  const { cosmeticBag, archiveCosmeticBagItem, updateCosmeticBag, moveItemTimeOfDay, duplicateCosmeticBagItem } = useAppStore();
  const { t } = useTranslation(lang as any);

  const productTypeLabel = (type: ProductType): string => getProductTypeLabel(t, type);
  const [draggedItem, setDraggedItem] = useState<CosmeticBagItem | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [editingItem, setEditingItem] = useState<CosmeticBagItem | null>(null);
  const [menuItem, setMenuItem] = useState<string | null>(null);
  const dragCounter = useRef(0);

  const items = cosmeticBag
    .filter(i => routineType === 'shelf' ? i.timeOfDay === 'shelf' : (i.timeOfDay === routineType || i.timeOfDay === 'both'))
    .sort((a, b) => (a.position || ROUTINE_ORDER[a.productType]) - (b.position || ROUTINE_ORDER[b.productType]));

  const isShelf = routineType === 'shelf';

  const onDragStart = (e: React.DragEvent, item: CosmeticBagItem) => { setDraggedItem(item); e.dataTransfer.effectAllowed = 'move'; };
  const onDragEnd = () => { setDraggedItem(null); setDragOverIndex(null); dragCounter.current = 0; };
  const onDragOver = (e: React.DragEvent, i: number) => { e.preventDefault(); if (draggedItem) setDragOverIndex(i); };
  const onDragEnter = () => { dragCounter.current++; };
  const onDragLeave = () => { dragCounter.current--; if (dragCounter.current === 0) setDragOverIndex(null); };
  const onDrop = (e: React.DragEvent, dropIdx: number) => {
    e.preventDefault(); dragCounter.current = 0; setDragOverIndex(null);
    if (!draggedItem) return;
    const dragIdx = items.findIndex(i => i.id === draggedItem.id);
    if (dragIdx === dropIdx) return;
    const next = [...items]; next.splice(dragIdx, 1); next.splice(dropIdx, 0, draggedItem);
    next.forEach((it, idx) => updateCosmeticBag(it.id, { position: idx }));
  };

  const waitTime = (idx: number): string => {
    if (idx === 0) return String(t('cosmeticBag.boardWaitZero'));
    const mins: Record<ProductType, number> = { cleanser:0, toner:1, essence:2, ampoule:2, serum:3, eye_cream:2, mask:5, cream:2, spf:5, other:2, shampoo:0, conditioner:1, hair_mask:3, hair_oil:0, hair_serum:0, leave_in:0, scalp_care:0, hair_spf:0, styling:0, scalp_scrub:0 };
    const m = mins[items[idx]?.productType] ?? 2;
    if (m === 0) return String(t('cosmeticBag.boardWaitZero'));
    return String(t('cosmeticBag.boardWaitTime')).replace('{{min}}', String(m));
  };

  if (isShelf) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto p-4 grid grid-cols-2 gap-3 pb-24">
        {items.map(item => {
          const m = PRODUCT_TYPE_META[item.productType];
          return (
            <div key={item.id} className={`relative bg-surface rounded-2xl p-4 border ${m.border} shadow-sm hover:shadow-md transition-all ${item.isPlaceholder ? 'opacity-60 border-dashed' : ''}`}>
              <div className="flex items-start justify-between mb-3">
                <div className={`w-9 h-9 rounded-xl ${m.bg} flex items-center justify-center`}>
                  <div className={`w-3 h-3 rounded-full ${m.dot}`} />
                </div>
                <div className="relative">
                  <button onClick={() => setMenuItem(menuItem === item.id ? null : item.id)} className="p-1.5 text-text-tertiary hover:text-text-secondary rounded-lg hover:bg-surface-secondary"><MoreVertical size={16} /></button>
                  {menuItem === item.id && (
                    <ContextMenu item={item} onClose={() => setMenuItem(null)} onEdit={() => setEditingItem(item)} onDup={() => duplicateCosmeticBagItem(item.id)} onArchive={() => archiveCosmeticBagItem(item.id)} onMove={(to) => moveItemTimeOfDay(item.id, to)} t={t} />
                  )}
                </div>
              </div>
              <h3 className="font-sans font-bold text-[14px] text-text-primary leading-tight">{item.name}</h3>
              <span className={`text-[11px] font-medium ${m.text} mt-1.5 inline-block`}>{productTypeLabel(item.productType)}</span>
              {item.isPlaceholder && (
                <div className="mt-2 text-[12px] text-status-warning flex items-center gap-1"><AlertCircle size={12} /><span>{t('cosmeticBag.boardFillComposition')}</span></div>
              )}
            </div>
          );
        })}
        <button onClick={onAddProduct} className="rounded-2xl border-2 border-dashed border-border-light p-4 flex flex-col items-center justify-center text-text-tertiary hover:border-primary hover:text-primary transition-colors min-h-[130px]">
          <Plus size={28} className="mb-1" />
          <span className="text-[13px] font-medium">{t('cosmeticBag.boardAddProduct')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 pb-24">
      {items.map((item, index) => {
        const m = PRODUCT_TYPE_META[item.productType];
        const isLast = index === items.length - 1;
        return (
          <div key={item.id} className="relative">
            {index < items.length - 1 && <div className="absolute left-[22px] top-10 bottom-[-12px] w-[2px] bg-border-light rounded-full" />}
            <div
              draggable onDragStart={e => onDragStart(e, item)} onDragEnd={onDragEnd}
              onDragOver={e => onDragOver(e, index)} onDragEnter={onDragEnter} onDragLeave={onDragLeave}
              onDrop={e => onDrop(e, index)}
              className={`relative bg-surface rounded-2xl p-4 border shadow-sm hover:shadow-md transition-all duration-200 cursor-move ${dragOverIndex === index ? 'ring-2 ring-primary/30' : ''} ${draggedItem?.id === item.id ? 'opacity-40' : ''} ${item.isPlaceholder ? 'border-dashed border-amber-300' : 'border-border-main'}`}
            >
              <div className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary/50 hover:text-primary transition-colors"><GripVertical size={16} /></div>
              <div className="flex items-center pl-5">
                <div className={`w-9 h-9 rounded-full ${m.bg} ${m.text} flex items-center justify-center font-bold text-[13px] mr-3 shrink-0 ${item.isPlaceholder ? 'opacity-50' : ''}`}>
                  {index + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${m.bg} ${m.text}`}>
                      {productTypeLabel(item.productType)}
                    </span>
                    {item.timeOfDay === 'both' && (
                      <span className="text-[11px] text-text-tertiary bg-surface-secondary px-2 py-0.5 rounded-md">
                        {String(t('cosmeticBag.boardAlsoBoth')).replace('{{other}}', String(t(routineType === 'am' ? 'cosmeticBag.boardAlsoEvening' : 'cosmeticBag.boardAlsoMorning')))}
                      </span>
                    )}
                  </div>
                  <h3 className={`font-sans font-bold text-[15px] ${item.isPlaceholder ? 'text-amber-600' : 'text-text-primary'}`}>
                    {item.name}{item.isPlaceholder && <span className="font-normal text-text-tertiary ml-1">{t('cosmeticBag.boardPlaceholderLabel')}</span>}
                  </h3>
                  {!isLast && (
                    <div className="flex items-center mt-1.5 text-[12px] text-text-tertiary">
                      <Clock size={12} className="mr-1" />
                      <span>{waitTime(index)}</span>
                    </div>
                  )}
                </div>
                <div className="relative ml-2">
                  <button onClick={() => setMenuItem(menuItem === item.id ? null : item.id)} className="p-2 text-text-tertiary hover:text-text-secondary hover:bg-surface-secondary rounded-xl transition-all"><MoreVertical size={18} /></button>
                  {menuItem === item.id && (
                    <ContextMenu item={item} onClose={() => setMenuItem(null)} onEdit={() => setEditingItem(item)} onDup={() => duplicateCosmeticBagItem(item.id)} onArchive={() => archiveCosmeticBagItem(item.id)} onMove={(to) => moveItemTimeOfDay(item.id, to)} t={t} />
                  )}
                </div>
              </div>
            </div>
            {!isLast && (
              <div className="flex items-center justify-center mt-1 mb-1">
                <ChevronRight size={14} className="text-border-light" />
                <span className="text-[11px] text-text-tertiary ml-1">{waitTime(index)}</span>
              </div>
            )}
          </div>
        );
      })}
      {editingItem && <EditProductModal product={editingItem} onClose={() => setEditingItem(null)} />}
    </div>
  );
}

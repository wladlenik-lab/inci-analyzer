import React, { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Clock,
  Edit3,
  Moon,
  MoreHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import type { CosmeticBagItem } from '../../types';
import { useTranslation, type Language } from '../../i18n';
import { getProductTypeLabel } from '../../utils/translationUtils';

export interface ProductRowProps {
  item: CosmeticBagItem;
  onEdit: (i: CosmeticBagItem) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onMove: (id: string, to: 'am' | 'pm' | 'both') => void;
  onDelete: (id: string) => void;
  lang: Language;
}

/** Single product row for CosmeticBagScreen ("All products" / "Today" list). */
export function ProductRow({
  item,
  onEdit,
  onArchive,
  onUnarchive,
  onMove,
  onDelete,
  lang,
}: ProductRowProps) {
  const { t } = useTranslation(lang);
  const locale = lang === 'en' ? 'en-GB' : 'ru-RU';
  const [menuOpen, setMenuOpen] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);

  const toggleMenu = () => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = rowRef.current?.getBoundingClientRect();
    const MENU_HEIGHT = 260;
    const BOTTOM_CHROME = 90;
    if (rect) {
      const openUp = rect.bottom + MENU_HEIGHT > window.innerHeight - BOTTOM_CHROME;
      setMenuPos({
        top: openUp
          ? Math.max(8, rect.top - MENU_HEIGHT - 4)
          : Math.min(window.innerHeight - MENU_HEIGHT - 8, rect.bottom + 4),
        right: Math.max(8, window.innerWidth - rect.right),
      });
    } else {
      setMenuPos(null);
    }
    setMenuOpen(true);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menuOpen]);

  const badge = {
    am: {
      label: t('cosmeticBag.badgeAm'),
      cls: 'bg-status-warning-light text-status-warning',
    },
    pm: {
      label: t('cosmeticBag.badgePm'),
      cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    },
    both: {
      label: t('cosmeticBag.badgeBoth'),
      cls: 'bg-status-good-light text-status-good',
    },
    shelf: {
      label: t('cosmeticBag.badgeShelf'),
      cls: 'bg-surface-secondary text-text-secondary',
    },
  }[item.timeOfDay];

  const dotColor =
    item.timeOfDay === 'am'
      ? 'bg-amber-400'
      : item.timeOfDay === 'pm'
        ? 'bg-indigo-400'
        : item.timeOfDay === 'both'
          ? 'bg-green-400'
          : 'bg-gray-300';

  const expiryDateFormatted = item.expiryDate
    ? new Date(item.expiryDate).toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: '2-digit',
      })
    : '';
  const expiryText = expiryDateFormatted
    ? String(t('cosmeticBag.expiryDate')).replace('{{date}}', expiryDateFormatted)
    : '';
  const isExpired = item.expiryDate ? new Date(item.expiryDate) < new Date() : false;

  return (
    <div className="relative" data-testid="item-row" ref={rowRef}>
      <div
        className={`bg-surface hover:border-primary/40 flex items-center gap-3 rounded-xl border p-3 transition-colors ${item.archived ? 'border-border-light opacity-60' : 'border-border-main'}`}
      >
        <div className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
        <div className="min-w-0 flex-1">
          <p className="text-text-primary truncate text-[14px] font-medium">{item.name}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="text-text-tertiary text-[11px]">
              {getProductTypeLabel(t, item.productType)}
            </span>
            <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium ${badge.cls}`}>
              {badge.label}
            </span>
            {item.isPlaceholder && (
              <span className="text-text-tertiary text-[11px] italic">
                {t('cosmeticBag.badgePlaceholder')}
              </span>
            )}
            {item.archived && (
              <span className="bg-surface-secondary text-text-secondary rounded-full px-1.5 py-0.5 text-[11px] font-medium">
                {t('cosmeticBag.badgeArchive')}
              </span>
            )}
            {isExpired && (
              <span className="text-status-danger bg-status-danger-light rounded-full px-1.5 py-0.5 text-[11px] font-medium">
                {t('cosmeticBag.badgeExpired')}
              </span>
            )}
          </div>
          {expiryText && (
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`text-[10px] ${isExpired ? 'text-status-danger' : 'text-text-tertiary'}`}
              >
                {expiryText}
              </span>
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={toggleMenu}
            aria-label={String(t('cosmeticBag.menuAria'))}
            aria-expanded={menuOpen}
            className="text-text-tertiary hover:text-text-secondary hover:bg-surface-secondary rounded-full p-2"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </div>
      {menuOpen && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setMenuOpen(false)} />
          <div
            className="bg-surface border-border-main fixed z-50 w-48 rounded-xl border py-1 shadow-xl"
            style={menuPos ? { top: menuPos.top, right: menuPos.right } : undefined}
          >
            <button
              type="button"
              onClick={() => {
                onEdit(item);
                setMenuOpen(false);
              }}
              className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
            >
              <Edit3 size={14} /> {t('cosmeticBag.menuEdit')}
            </button>
            <div className="px-3 py-1">
              <p className="text-text-tertiary text-[11px] tracking-wide uppercase">
                {t('cosmeticBag.menuMoveTo')}
              </p>
            </div>
            {item.timeOfDay !== 'am' && (
              <button
                type="button"
                onClick={() => {
                  onMove(item.id, 'am');
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2 text-left text-[14px]"
              >
                <Sun size={14} /> {t('cosmeticBag.menuMoveAm')}
              </button>
            )}
            {item.timeOfDay !== 'pm' && (
              <button
                type="button"
                onClick={() => {
                  onMove(item.id, 'pm');
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2 text-left text-[14px]"
              >
                <Moon size={14} /> {t('cosmeticBag.menuMovePm')}
              </button>
            )}
            {item.timeOfDay !== 'both' && (
              <button
                type="button"
                onClick={() => {
                  onMove(item.id, 'both');
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2 text-left text-[14px]"
              >
                <Clock size={14} /> {t('cosmeticBag.menuMoveBoth')}
              </button>
            )}
            <div className="border-border-light my-1 border-t" />
            {item.archived ? (
              <button
                type="button"
                onClick={() => {
                  onUnarchive(item.id);
                  setMenuOpen(false);
                }}
                className="text-text-secondary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
              >
                <ArchiveRestore size={14} /> {t('cosmeticBag.menuUnarchive')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onArchive(item.id);
                  setMenuOpen(false);
                }}
                className="text-text-tertiary hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
              >
                <Archive size={14} /> {t('cosmeticBag.menuArchive')}
              </button>
            )}
            <div className="border-border-light my-1 border-t" />
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(item.id);
              }}
              className="text-status-danger hover:bg-surface-secondary flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px]"
            >
              <Trash2 size={14} /> {t('cosmeticBag.menuDelete')}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

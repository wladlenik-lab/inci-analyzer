import { useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import { favoritesIn, useFavoriteActives } from '../../services/ingredients/favoriteActives';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { CosmeticBagItem } from '../../types';
import { compareByLadder, isHairType, isOccasionalType } from '../../data/goalSynergy';
import { ProductRow } from '../routine';
import { PrimaryButton } from '../ui';
import { CareArt } from './CareArt';

type Filter = 'all' | 'face' | 'hair' | 'actives' | 'archive';

const byOrder = (a: CosmeticBagItem, b: CosmeticBagItem) =>
  compareByLadder(a.productType, b.productType);

/** Всё, чем человек пользуется, и то, что закончилось. */
export function CareShelf({
  items,
  onAdd,
  onClear,
  ...rowActions
}: {
  items: CosmeticBagItem[];
  onAdd: () => void;
  onClear: () => void;
  onOpen: (item: CosmeticBagItem) => void;
  onEdit: (item: CosmeticBagItem) => void;
  onArchive: (id: string) => void;
  onUnarchive: (id: string) => void;
  onMove: (id: string, to: 'am' | 'pm' | 'both') => void;
  onDelete: (id: string) => void;
}) {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const favorites = useFavoriteActives((s) => s.list);
  const [filter, setFilter] = useState<Filter>('all');

  const lists = useMemo(() => {
    const active = items.filter((item) => !item.archived).sort(byOrder);
    return {
      all: active,
      face: active.filter((item) => !isHairType(item.productType)),
      hair: active.filter((item) => isHairType(item.productType)),
      actives: active.filter(
        ({ ingredients }) =>
          favoritesIn({ ci: ingredients.map(({ name }) => name.toLowerCase()) }, favorites).length >
          0,
      ),
      archive: items.filter((item) => item.archived).sort(byOrder),
    };
  }, [items, favorites]);

  const shown = lists[filter];
  const daily = shown.filter((i) => !isOccasionalType(i.productType) && !isHairType(i.productType));
  const groups: Array<[string | null, CosmeticBagItem[]]> =
    filter === 'archive'
      ? [[null, shown]]
      : [
          [null, daily],
          ['cosmeticBag.sectionOccasional', shown.filter((i) => isOccasionalType(i.productType))],
          ['cosmeticBag.sectionHair', shown.filter((i) => isHairType(i.productType))],
        ];

  const filters: Array<[Filter, string, string]> = [
    ['all', 'care.shelfAll', 'bag-seg-active'],
    ['face', 'care.shelfFace', 'care-shelf-face'],
    ['hair', 'care.shelfHair', 'care-shelf-hair'],
    ...(favorites.length > 0
      ? ([['actives', 'favoriteActives.filter', 'care-shelf-actives']] as Array<
          [Filter, string, string]
        >)
      : []),
    ['archive', 'care.shelfArchive', 'bag-tab-archive'],
  ];

  return (
    <div
      className="space-y-4"
      data-testid={filter === 'archive' ? 'bag-archive-tab' : 'bag-products-tab'}
    >
      <div className="chip-scroll" role="group" data-testid="bag-products-seg">
        {filters.map(([id, label, testId]) => (
          <button
            key={id}
            type="button"
            data-testid={testId}
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={clsx(
              'min-h-10 shrink-0 rounded-full border px-4 text-[14px] font-medium',
              filter === id
                ? 'bg-primary border-primary text-text-on-primary'
                : 'bg-surface border-border-main text-text-primary',
            )}
          >
            {t(label)}
            <span className="metric-value opacity-70"> {lists[id].length}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="flex flex-col items-center px-4 py-8 text-center">
          <CareArt className="w-52" />
          <h2 className="text-text-primary mt-4 font-serif text-[22px] font-bold">
            {t('care.shelfEmpty')}
          </h2>
          <p className="text-text-secondary mt-1.5 max-w-72 text-[15px] leading-snug">
            {t(filter === 'archive' ? 'care.archiveEmptyHint' : 'care.shelfEmptyHint')}
          </p>
          {filter !== 'archive' && (
            <PrimaryButton data-testid="bag-add-inline" onClick={onAdd} className="mt-5 max-w-72">
              <Plus size={18} aria-hidden /> {t('care.add')}
            </PrimaryButton>
          )}
        </div>
      ) : (
        <>
          {groups.map(([title, list]) =>
            list.length === 0 ? null : (
              <section key={title ?? 'daily'} className="space-y-3">
                {title && (
                  <h2 className="text-text-primary pt-2 font-serif text-[20px] font-bold">
                    {t(title)}
                  </h2>
                )}
                <div className="grid gap-3 lg:grid-cols-2">
                  {list.map((item) => (
                    <ProductRow key={item.id} item={item} lang={language} {...rowActions} />
                  ))}
                </div>
              </section>
            ),
          )}
          {filter !== 'archive' && (
            <div className="space-y-2 pt-1">
              <PrimaryButton tone="soft" data-testid="bag-add-inline" onClick={onAdd}>
                <Plus size={18} aria-hidden /> {t('care.add')}
              </PrimaryButton>
              <button
                type="button"
                data-testid="cosmetic-bag-clear"
                onClick={onClear}
                className="text-text-tertiary mx-auto flex min-h-11 items-center gap-1.5 px-3 text-[14px]"
              >
                <Trash2 size={15} aria-hidden /> {t('cosmeticBag.clearBag')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { useState } from 'react';
import { clsx } from 'clsx';
import { LayoutGrid, SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import {
  NO_CHOICE,
  TOP_ACTIVES,
  TOP_CATEGORIES,
  TOP_PROPERTIES,
  type TopsChoice,
} from '../../services/match/formulaTops';
import { useAppStore } from '../../store';
import { FavoriteActivesFilter } from '../ingredients/FavoriteActivesFilter';
import { CategoryArt } from '../match/CategoryArt';
import { ingredientChipLabel } from '../match/matchSearchHelpers';
import { PrimaryButton } from '../ui';
import { BottomSheet } from '../ui/BottomSheet';
import { CATEGORY_TILE, TILE } from '../ui/tiles';

/** «Без отдушек» в середине перечня — со строчной, SPF и COSRX — как есть. */
const midSentence = (label: string): string =>
  /^\p{Lu}\p{Ll}/u.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;

/** Одна строка вместо двух рядов кнопок: что сейчас в рейтинге, и шторка с выбором. */
export function TopsFilter({
  value,
  onChange,
}: {
  value: TopsChoice;
  onChange: (choice: TopsChoice) => void;
}) {
  const language = useAppStore((s) => s.profile.language);
  const { t } = useTranslation(language);
  const [open, setOpen] = useState(false);
  const { category, properties, active, mine } = value;

  const picked = [
    ...(category === 'all' ? [] : [t(`match.tops.categories.${category}`)]),
    ...properties.map((id) => t(`match.tops.properties.${id}`)),
    ...(active === 'any' ? [] : [t(`match.tops.actives.${active}`)]),
    ...mine.map((id) => ingredientChipLabel(language, id)),
  ].map((label, index) => (index === 0 ? String(label) : midSentence(String(label))));

  const chip = (on: boolean) =>
    clsx(
      'min-h-11 rounded-full border px-4 text-[14px] font-medium',
      on
        ? 'bg-primary border-primary text-text-on-primary'
        : 'bg-surface border-border-main text-text-primary',
    );

  return (
    <>
      <div
        className={clsx(
          'flex h-13 items-center rounded-2xl border',
          picked.length > 0 ? 'bg-primary-soft border-primary' : 'bg-surface border-border-main',
        )}
      >
        <button
          type="button"
          data-testid="tops-filter"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
          className="flex h-full min-w-0 flex-1 items-center gap-3 px-4 text-left"
        >
          <SlidersHorizontal size={18} className="text-primary shrink-0" aria-hidden />
          <span className="text-text-primary min-w-0 flex-1 truncate text-[15px] font-medium">
            {picked.length > 0 ? picked.join(', ') : t('match.tops.filterAll')}
          </span>
        </button>
        {picked.length > 0 && (
          <button
            type="button"
            data-testid="tops-filter-clear"
            aria-label={String(t('match.tops.filterReset'))}
            onClick={() => onChange(NO_CHOICE)}
            className="text-primary flex h-12 w-12 shrink-0 items-center justify-center"
          >
            <X size={18} aria-hidden />
          </button>
        )}
      </div>

      {open && (
        <BottomSheet
          title={String(t('match.tops.filterTitle'))}
          testId="tops-filter-sheet"
          onClose={() => setOpen(false)}
          footer={
            <>
              {picked.length > 0 && (
                <PrimaryButton tone="soft" onClick={() => onChange(NO_CHOICE)}>
                  {t('match.tops.filterReset')}
                </PrimaryButton>
              )}
              <PrimaryButton data-testid="tops-filter-done" onClick={() => setOpen(false)}>
                {t('match.tops.filterDone')}
              </PrimaryButton>
            </>
          }
        >
          <div className="space-y-6">
            <section role="group" aria-label={String(t('match.tops.categoryLabel'))}>
              <h3 className="text-text-secondary mb-2.5 text-[14px] font-medium">
                {t('match.tops.categoryLabel')}
              </h3>
              <div className="grid grid-cols-4 gap-2">
                {TOP_CATEGORIES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={category === id}
                    data-testid={`match-tops-cat-${id}`}
                    onClick={() => onChange({ ...value, category: id })}
                    className={clsx(
                      'flex flex-col items-center gap-1 rounded-2xl border-2 px-1 pt-2 pb-2.5',
                      id === 'all' ? 'bg-surface' : TILE[CATEGORY_TILE[id]],
                      category === id ? 'border-primary' : 'border-transparent',
                    )}
                  >
                    {id === 'all' ? (
                      <LayoutGrid size={26} className="text-primary my-2.5" aria-hidden />
                    ) : (
                      <CategoryArt id={id} className="h-11.5 w-11.5" />
                    )}
                    <span className="text-text-primary text-center text-[12px] leading-tight font-medium">
                      {t(`match.tops.categories.${id}`)}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            <section role="group" aria-label={String(t('match.tops.filtersLabel'))}>
              <h3 className="text-text-secondary mb-2.5 text-[14px] font-medium">
                {t('match.tops.filtersLabel')}
              </h3>
              <div className="flex flex-wrap gap-2">
                {TOP_PROPERTIES.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={properties.includes(id)}
                    data-testid={`match-tops-prop-${id}`}
                    onClick={() =>
                      onChange({
                        ...value,
                        properties: properties.includes(id)
                          ? properties.filter((item) => item !== id)
                          : [...properties, id],
                      })
                    }
                    className={chip(properties.includes(id))}
                  >
                    {t(`match.tops.properties.${id}`)}
                  </button>
                ))}
              </div>
            </section>

            <FavoriteActivesFilter
              chosen={mine}
              onChange={(ids) => onChange({ ...value, mine: ids })}
            />

            <section role="group" aria-label={String(t('match.tops.activeLabel'))}>
              <h3 className="text-text-secondary mb-2.5 text-[14px] font-medium">
                {t('match.tops.activeLabel')}
              </h3>
              <div className="flex flex-wrap gap-2">
                {/* Актив один: второй раз по нему — снять. */}
                {TOP_ACTIVES.filter((id) => id !== 'any').map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active === id}
                    data-testid={`match-tops-active-${id}`}
                    onClick={() => onChange({ ...value, active: active === id ? 'any' : id })}
                    className={chip(active === id)}
                  >
                    {t(`match.tops.actives.${id}`)}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </BottomSheet>
      )}
    </>
  );
}

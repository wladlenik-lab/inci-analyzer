import React from 'react';
import { Sun } from 'lucide-react';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import type { UVFilterAnalysis, UVFilterInfo } from '../../types';

/**
 * Секция «Защита от солнца» — чем именно формула защищает.
 *
 * Почему секция вернулась: `analysis.uvProtection` считается и лежит в каждом
 * разборе (ProductAnalyzerRouter, localAnalysisService), но карточка, которая
 * её показывала, была удалена «за отсутствием потребителей». В итоге
 * солнцезащитное средство выглядело как обычный увлажняющий крем: фильтры в
 * списке есть, а пользователю про них не сказано ничего.
 *
 * Чего здесь сознательно нет: числа SPF. Защита — это результат теста готовой
 * продукции, а не суммы ингредиентов; об этом говорит `uv.caveat`.
 */
function FilterRow({ filter }: { filter: UVFilterInfo }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const chips: { key: string; label: string }[] = [];
  chips.push({
    key: 'covers',
    label:
      filter.uvb && filter.uva
        ? t('uv.covers.both')
        : filter.uvb
          ? t('uv.covers.uvb')
          : t('uv.covers.uva'),
  });
  chips.push({ key: 'type', label: t(`uv.type.${filter.type}`) });
  chips.push({ key: 'gen', label: t(`uv.generation.${filter.generation}`) });
  chips.push({ key: 'photo', label: t(filter.stable ? 'uv.photostable' : 'uv.unstable') });
  if (!filter.reefSafe) chips.push({ key: 'reef', label: t('uv.reefUnsafe') });
  if (filter.endocrineRisk) chips.push({ key: 'endo', label: t('uv.endocrineFlag') });

  return (
    <div className="border-border-main/40 py-3" data-testid={`uv-filter-${filter.name}`}>
      <p className="text-text-primary text-[13px] font-bold">{filter.name}</p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {chips.map((chip) => (
          <span
            key={chip.key}
            className={
              chip.key === 'reef' || chip.key === 'endo'
                ? 'bg-status-warning-light text-status-warning rounded-full px-2 py-0.5 text-[10px] font-semibold'
                : 'bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 text-[10px] font-semibold'
            }
          >
            {chip.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function UVProtectionSection({ uv }: { uv: UVFilterAnalysis }) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  if (!uv.hasUVFilters || uv.filters.length === 0) return null;

  return (
    <div
      className="bg-surface border-border-main mx-4 mt-4 rounded-3xl border p-5 shadow-sm"
      data-testid="narrative-uv"
    >
      <div className="flex items-center gap-2">
        <Sun size={16} className="text-primary" />
        <h3 className="text-text-primary font-serif text-[17px] font-bold">{t('uv.title')}</h3>
      </div>
      <p className="text-text-secondary mt-1 text-[12px] leading-snug">{t('uv.lead')}</p>

      <p
        className="bg-primary-soft text-primary mt-3 rounded-xl px-3 py-2 text-[12px] font-semibold"
        data-testid="uv-summary"
      >
        {t('uv.summary', {
          count: uv.filters.length,
          coverage: t(`uv.coverage.${uv.coverage}`),
          stability: t(`uv.stability.${uv.stability}`),
        })}
      </p>

      <div className="border-border-main/40 mt-1 divide-y">
        {uv.filters.map((filter) => (
          <FilterRow key={filter.name} filter={filter} />
        ))}
      </div>

      {uv.badFilters.length > 0 && (
        <p className="text-status-warning mt-2 text-[11px] leading-snug">
          {t('uv.badFiltersNote', { names: uv.badFilters.join(', ') })}
        </p>
      )}

      <p className="text-text-tertiary mt-3 text-[11px] leading-relaxed">{t('uv.caveat')}</p>
    </div>
  );
}

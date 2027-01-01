import React from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../../i18n';
import { ReadingDensityContext, useDensityState } from './readingDensityState';

/**
 * Плотность чтения. Один переключатель сбоку сворачивает ВСЕ длинные тексты
 * экрана, а не по одному тапу на каждый абзац.
 *
 * Провайдер сам рисует кнопку и сам решает, показывать ли её: она появляется,
 * только когда на экране есть что сворачивать (счётчик зарегистрированных
 * блоков). Висящий на пустом экране «свернуть тексты» — это ещё один элемент,
 * который человек должен расшифровать.
 *
 * Состояние и хуки живут в readingDensityState.ts: смешивать компонент и
 * не-компонентные экспорты в одном файле нельзя — ломается fast-refresh.
 */
export function ReadingDensityProvider({ children }: { children: React.ReactNode }) {
  const { api, collapsible } = useDensityState();

  return (
    <ReadingDensityContext.Provider value={api}>
      {children}
      {collapsible > 0 && (
        <SideCollapseToggle compact={api.compact} onToggle={() => api.setCompact(!api.compact)} />
      )}
    </ReadingDensityContext.Provider>
  );
}

/**
 * Кнопка живёт в правом нижнем углу экрана: до неё тянется большой палец,
 * она не пересекается с карточками по центру экрана (390×844) и лежит на z-30,
 * строго ниже оверлея CompareTray (z-[130]) и модалок.
 */
function SideCollapseToggle({ compact, onToggle }: { compact: boolean; onToggle: () => void }) {
  const { profile } = useAppStore(useShallow((s) => ({ profile: s.profile })));
  const { t } = useTranslation(profile.language);
  return (
    <button
      type="button"
      onClick={onToggle}
      data-testid="reading-collapse"
      aria-pressed={compact}
      title={t(compact ? 'reading.expand' : 'reading.collapse')}
      className="bg-surface border-border-main text-text-secondary shadow-float fixed right-3 bottom-[calc(var(--tabbar-h)+12px)] z-30 flex min-h-11 items-center gap-1.5 rounded-full border px-3 py-2 active:scale-95 lg:right-5 lg:bottom-5"
    >
      {compact ? <Maximize2 size={14} /> : <Minimize2 size={14} />}
      <span className="font-sans text-[10px] font-semibold">{t('reading.short')}</span>
    </button>
  );
}

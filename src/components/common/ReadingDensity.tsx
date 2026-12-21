import React from 'react';
import { ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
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
 * Кнопка живёт на правом краю по вертикали экрана: до неё тянется большой
 * палец, и она не пересекается с нижними табами и с шторкой карточки.
 *
 * Позиционируется absolute внутри оболочки приложения: fixed уводил кнопку
 * в чёрное поле справа от мобильной колонки на десктопе (бета-аудит 11.12.2026).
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
      className="bg-surface border-border-main text-text-secondary shadow-float absolute top-1/2 right-0 z-40 flex min-h-11 -translate-y-1/2 items-center gap-1.5 rounded-l-full border border-r-0 px-2.5 py-2 active:scale-95 lg:top-auto lg:right-5 lg:bottom-5 lg:translate-y-0 lg:rounded-full lg:border-r lg:px-3"
    >
      {compact ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}
      <span className="font-sans text-[10px] font-semibold">{t('reading.short')}</span>
    </button>
  );
}

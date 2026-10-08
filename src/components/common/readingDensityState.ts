import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

/**
 * Состояние плотности чтения — без JSX.
 *
 * Отдельным файлом из-за правила react-refresh: компонент-провайдер и хуки в
 * одном модуле ломают быструю перезагрузку в dev (в (а) я уже разделила так
 * подписи токенов, здесь повторяла собственную ошибку).
 */
export interface DensityApi {
  compact: boolean;
  setCompact: (v: boolean) => void;
  /** Блок сообщает о себе; возвращает отписку. */
  register: () => () => void;
}

export const ReadingDensityContext = createContext<DensityApi | null>(null);

/** Состояние плотности для блока; null — если провайдера нет (тогда не сворачиваем). */
export function useReadingDensity(): DensityApi | null {
  return useContext(ReadingDensityContext);
}

/**
 * Сообщает провайдеру о сворачиваемом блоке, чтобы он знал, показывать ли
 * боковую кнопку. `enabled` — false для текста, который сворачивать нечего:
 * кнопка «свернуть тексты» на экране, где всё и так короткое, была бы обещанием
 * без содержимого.
 */
export function useRegisterCollapsible(enabled = true): void {
  const api = useReadingDensity();
  // Зависимость ровно от `register`, а не от всего api: api меняется при каждом
  // переключении плотности, и на нём эффект отписывался/подписывался бы при
  // каждом тапе, дёргая счётчик блоков.
  const register = api?.register;
  useEffect(() => (enabled && register ? register() : undefined), [enabled, register]);
}

/** Провайдер: состояние + счётчик зарегистрированных блоков. */
export function useDensityState() {
  const [compact, setCompact] = useState(false);
  const [collapsible, setCollapsible] = useState(0);

  const register = useCallback(() => {
    setCollapsible((n) => n + 1);
    return () => setCollapsible((n) => Math.max(0, n - 1));
  }, []);

  const api = useMemo<DensityApi>(() => ({ compact, setCompact, register }), [compact, register]);
  return { api, collapsible };
}

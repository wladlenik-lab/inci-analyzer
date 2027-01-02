import { useEffect, useRef } from 'react';

const EVENT = 'tab-reselect';

/** Нажали на вкладку, которая и так открыта. */
export function announceTabReselect(path: string): void {
  window.dispatchEvent(new CustomEvent(EVENT, { detail: path }));
}

/**
 * Повторное нажатие на вкладку возвращает раздел в начало: закрывает открытую
 * карточку, выходит из выдачи. Адрес при этом не меняется, поэтому роутер
 * такого нажатия не замечает.
 */
export function useTabReselect(path: string, onReselect: () => void): void {
  const handler = useRef(onReselect);
  handler.current = onReselect;
  useEffect(() => {
    const listen = (event: Event) => {
      if ((event as CustomEvent<string>).detail === path) handler.current();
    };
    window.addEventListener(EVENT, listen);
    return () => window.removeEventListener(EVENT, listen);
  }, [path]);
}

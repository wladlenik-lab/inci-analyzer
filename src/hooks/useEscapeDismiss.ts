import { useEffect } from 'react';

/**
 * Escape закрывает модальную поверхность.
 *
 * Это не косметика доступности, а последствие реального прогона 14.10.2026:
 * шторка средства наброшена на выдачу и держит клики на себе, а выхода у неё
 * было два — кнопка в углу и тап по подложке. С клавиатуры поверхность была
 * ловушкой: Escape не происходил ничего, и человек оставался внутри шторки,
 * хотя списком за неё уже воспользоваться не мог.
 *
 * Хук вешает слушатель только на активную поверхность, иначе открытая шторка
 * фильтров перехватывала бы Escape у мастера карточки (и наоборот): правило
 * простое — Escape закрывает ровно то, что открыто.
 */
export function useEscapeDismiss(active: boolean, onDismiss: () => void): void {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onDismiss]);
}

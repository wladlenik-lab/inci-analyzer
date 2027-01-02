import { useEffect, useRef } from 'react';
import { pushBackHandler } from '../services/backStack';

/** Пока `active`, системная «назад» вызывает `onBack`, а не уводит из раздела. */
export function useBackHandler(active: boolean, onBack: () => void): void {
  const handler = useRef(onBack);
  handler.current = onBack;
  useEffect(() => (active ? pushBackHandler(handler) : undefined), [active]);
}

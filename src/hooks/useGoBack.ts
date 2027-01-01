import { useCallback } from 'react';
import { useNavigate } from 'react-router';

/** Есть ли куда возвращаться внутри приложения: react-router ведёт счёт сам. */
function hasInnerHistory(): boolean {
  const index = (window.history.state as { idx?: number } | null)?.idx;
  return typeof index === 'number' && index > 0;
}

/**
 * «Назад», которое всегда куда-то ведёт.
 *
 * `window.history.length` считает и чужие страницы вкладки, а по прямой ссылке
 * истории нет вовсе: кнопка либо выбрасывала из приложения, либо молчала.
 * Если внутри приложения возвращаться некуда, открываем родительский раздел.
 */
export function useGoBack(fallback = '/'): () => void {
  const navigate = useNavigate();
  return useCallback(() => {
    if (hasInnerHistory()) navigate(-1);
    else navigate(fallback, { replace: true });
  }, [navigate, fallback]);
}

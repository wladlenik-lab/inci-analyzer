/**
 * Что сейчас закрывает «назад»: экран, открытая карточка или окно поверх неё.
 *
 * Системная кнопка Telegram (и жест «назад» на Android) знала только про адрес
 * страницы. Открытое окно адрес не меняет, поэтому «назад» либо не показывалась,
 * либо уводила из раздела целиком вместо того, чтобы закрыть верхнее.
 */
type BackHandler = () => void;

const stack: { current: BackHandler }[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Добавляет обработчик наверх стопки; возвращённая функция убирает его. */
export function pushBackHandler(handler: { current: BackHandler }): () => void {
  stack.push(handler);
  notify();
  return () => {
    const index = stack.lastIndexOf(handler);
    if (index >= 0) stack.splice(index, 1);
    notify();
  };
}

/** Выполняет верхний обработчик. false — закрывать нечего. */
export function runBackHandler(): boolean {
  const top = stack.at(-1);
  if (!top) return false;
  top.current();
  return true;
}

export const hasBackHandler = (): boolean => stack.length > 0;

export function subscribeBackStack(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

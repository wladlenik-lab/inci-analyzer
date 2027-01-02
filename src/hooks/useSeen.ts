import { useEffect, useRef } from 'react';

/** Мельком пролетевшее при прокрутке показом не считаем. */
const LOOKED_MS = 800;

/** Вызывает `onSeen` один раз, когда карточка постояла на экране. */
export function useSeen<T extends Element>(id: string, onSeen: (id: string) => void) {
  const ref = useRef<T | null>(null);
  const handler = useRef(onSeen);
  handler.current = onSeen;
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === 'undefined') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (!entry.isIntersecting) return;
        timer = setTimeout(() => {
          observer.disconnect();
          handler.current(id);
        }, LOOKED_MS);
      },
      { threshold: 0.6 },
    );
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [id]);
  return ref;
}

import { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../store';
import {
  glanceProfileKey,
  peekGlance,
  requestGlance,
  subjectKey,
  type GlanceSubject,
  type ProductGlance,
} from '../services/productGlance';

/**
 * Балл и «Подходит мне?» для строки списка. Считает, когда строка подошла к экрану:
 * повесьте `ref` на неё саму. `undefined` — ещё считаем, `null` — считать нечего.
 */
export function useProductGlance<T extends HTMLElement>(subject: GlanceSubject | null) {
  const profile = useAppStore((s) => s.profile);
  const ref = useRef<T>(null);
  const [glance, setGlance] = useState<ProductGlance | null | undefined>(() =>
    subject ? peekGlance(subject, profile) : null,
  );
  const profileKey = glanceProfileKey(profile);
  const key = subject && subjectKey(subject);

  useEffect(() => {
    if (!subject) return setGlance(null);
    const ready = peekGlance(subject, profile);
    if (ready !== undefined) return setGlance(ready);
    setGlance(undefined);
    let alive = true;
    const ask = () =>
      requestGlance(subject, profile, () => alive).then((answer) => {
        if (alive) setGlance(answer ?? null);
      });
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      void ask();
      return () => {
        alive = false;
      };
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        watcher.disconnect();
        void ask();
      },
      { rootMargin: '200px' },
    );
    watcher.observe(node);
    return () => {
      alive = false;
      watcher.disconnect();
    };
  }, [key, profileKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ref, glance };
}

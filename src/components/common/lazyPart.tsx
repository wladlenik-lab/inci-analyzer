import { useEffect, useState, type ComponentType } from 'react';

/**
 * Часть экрана, которая догружается отдельно. В отличие от `React.lazy`, её сбой
 * не роняет экран целиком: без сети на её месте остаётся заготовка, а когда связь
 * вернётся, часть загрузится сама.
 */
export function lazyPart<P extends object>(
  load: () => Promise<ComponentType<P>>,
  placeholderClass: string,
): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  return function LazyPart(props: P) {
    const [Part, setPart] = useState<ComponentType<P> | null>(() => ready);
    useEffect(() => {
      if (ready) return;
      let alive = true;
      const attempt = () =>
        void load().then(
          (loaded) => {
            ready = loaded;
            if (alive) setPart(() => loaded);
          },
          () => {},
        );
      attempt();
      window.addEventListener('online', attempt);
      return () => {
        alive = false;
        window.removeEventListener('online', attempt);
      };
    }, []);
    return Part ? (
      <Part {...props} />
    ) : (
      <div className={`bg-surface-secondary animate-pulse ${placeholderClass}`} aria-hidden />
    );
  };
}

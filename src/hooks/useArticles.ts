import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { orderFeed } from '../services/articles/articleFeed';
import { loadArticles } from '../services/articles/articleLibrary';
import { useArticleShelf } from '../services/articles/articleShelf';
import type { ArticleKind, ArticleMeta } from '../services/articles/types';
import { useInterest } from '../services/interest/interestStore';
import { topicSignals } from '../services/interest/topics';
import { useAppStore } from '../store';

export type FeedFilter = ArticleKind | 'all' | 'saved';

/** Список статей: общий для ленты и экрана статьи. */
export function useArticles() {
  const [articles, setArticles] = useState<ArticleMeta[] | null>(null);
  const [failed, setFailed] = useState(false);
  const alive = useRef(true);
  const load = useCallback(() => {
    setFailed(false);
    const show = (list: ArticleMeta[]) => {
      if (alive.current) setArticles(list);
    };
    // Правки сервера могли прийти раньше, чем отрисовался встроенный список.
    let updated = false;
    loadArticles((fresh) => {
      updated = true;
      // Ещё не листали — новые статьи сразу занимают своё место в ленте.
      if (session.scroll === 0) session.orders = {};
      show(fresh);
    }).then(
      (list) => void (updated || show(list)),
      () => alive.current && setFailed(true),
    );
  }, []);
  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, [load]);
  return { articles, failed, reload: load };
}

/** Прочитал статью и вернулся — лента та же. Через полчаса собираем новую. */
const KEEP_MS = 30 * 60_000;
interface Session {
  seed: string;
  at: number;
  orders: Partial<Record<FeedFilter, string[]>>;
  /** Сколько карточек раскрыто и куда прокручено — по каждой вкладке. */
  shown: Partial<Record<FeedFilter, number>>;
  scroll: number;
}
const startSession = (): Session => ({
  seed: String(Date.now()),
  at: Date.now(),
  orders: {},
  shown: {},
  scroll: 0,
});
let session = startSession();

export const articleSession = {
  get scroll() {
    return session.scroll;
  },
  set scroll(top: number) {
    session.scroll = top;
  },
  reset(): void {
    session = startSession();
  },
};

const PAGE = 12;

export function useArticleFeed(filter: FeedFilter) {
  const { articles, failed, reload } = useArticles();
  const concerns = useAppStore((s) => s.profile.concerns);
  const traces = useInterest((s) => s.articles);
  const saved = useArticleShelf((s) => s.saved);
  const [round, setRound] = useState(0);
  const snapshot = useRef(traces);

  const order = useMemo(() => {
    if (!articles) return null;
    if (Date.now() - session.at > KEEP_MS) articleSession.reset();
    const known = session.orders[filter];
    if (known && filter !== 'saved') return known;
    snapshot.current = useInterest.getState().articles;
    const pool =
      filter === 'all' ? articles : articles.filter((article) => article.kind === filter);
    const ids = orderFeed({
      articles: pool,
      traces: snapshot.current,
      // Чтение лента учитывает сама, отсюда берём поиски и страницы компонентов.
      signals: topicSignals(useInterest.getState().topics).filter(
        ({ source }) => source !== 'article',
      ),
      profile: { concerns: concerns ?? [] },
      seed: session.seed,
      now: Math.floor(Date.now() / 1000),
    }).map(({ id }) => id);
    session.orders[filter] = ids;
    return ids;
  }, [articles, filter, concerns, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => {
    if (!articles || !order) return null;
    const byId = new Map(articles.map((article) => [article.id, article]));
    if (filter === 'saved')
      return Object.keys(saved)
        .sort((a, b) => saved[b] - saved[a])
        .flatMap((id) => byId.get(id) ?? []);
    return order.flatMap((id) => (traces[id]?.hidden ? [] : (byId.get(id) ?? [])));
  }, [articles, order, filter, saved, traces]);

  const [shown, setShown] = useState(session.shown[filter] ?? PAGE);
  useEffect(() => setShown(session.shown[filter] ?? PAGE), [filter, round]);
  const more = useCallback(
    () =>
      setShown((count) => {
        session.shown[filter] = count + PAGE;
        return count + PAGE;
      }),
    [filter],
  );

  const refresh = useCallback(() => {
    articleSession.reset();
    setRound((n) => n + 1);
  }, []);

  const unread = useMemo(
    () => articles?.filter((article) => !traces[article.id]?.opened).length ?? 0,
    [articles, traces],
  );

  return {
    list,
    page: list?.slice(0, shown) ?? null,
    hasMore: (list?.length ?? 0) > shown,
    more,
    failed,
    reload,
    refresh,
    unread,
    total: articles?.length ?? 0,
    savedCount: Object.keys(saved).length,
  };
}

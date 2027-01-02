/**
 * Порядок ленты. Сначала то, чего человек не видел, и ближе к его интересам.
 * Пролистанное мимо возвращается через пару дней: могло просто не зацепить.
 * Прочитанное уходит в конец и ждёт, пока не кончится новое.
 */
import type { UserProfile } from '../../types';
import type { Trace, Traces } from '../interest/interestStore';
import { affinity, chance, learn, traceSignals, type Signal } from '../interest/taste';
import type { ArticleMeta } from './types';

const DAY = 86_400;
/** Дочитал до этой доли — прочитано, заглянул меньше чем на треть — не зацепило. */
export const READ_PART = 0.7;
export const GLANCED_PART = 0.35;
/** Меньше — открыли и сразу ушли: дочитывать нечего. */
const STARTED_PART = 0.15;

export const isRead = (trace: Trace | undefined): boolean => (trace?.read ?? 0) >= READ_PART;

/** О чём статья: те же признаки, что у средств, поэтому чтение учит и подбор. */
export const articleTopics = (article: Pick<ArticleMeta, 'tags' | 'brand'>): string[] => [
  ...article.tags.map((tag) => `a:${tag}`),
  ...(article.brand ? [`b:${article.brand.toLowerCase()}`] : []),
];

export const articleFeatures = (article: ArticleMeta): string[] => [
  `k:${article.kind}`,
  `v:${article.cover}`,
  ...articleTopics(article),
];

/** Сколько ждать, прежде чем показать снова, и насколько охотно. */
function novelty(trace: Trace | undefined, now: number): number {
  if (!trace) return 1;
  const days = (now - Math.max(trace.at, trace.shownAt ?? 0)) / DAY;
  // Возвращение плавное: к концу срока статья почти как новая.
  const back = (wait: number, ceiling: number) => ceiling * Math.min(1, Math.max(0, days) / wait);
  if (isRead(trace)) return back(90, 0.35) - 0.6;
  if (trace.opened > 0) return (trace.read ?? 0) < GLANCED_PART ? back(4, 0.8) : back(1, 0.95); // недочитал — напомним
  return back(Math.min(8, 1 + trace.shown), 0.9);
}

/** Цель из анкеты → о чём показать первым: компоненты (a) и обложки разделов (v). */
export const CONCERN_FEATURES: Record<string, string[]> = {
  acne: ['a:salicylic acid', 'a:azelaic acid', 'a:benzoyl peroxide', 'a:niacinamide'],
  postacne: ['a:azelaic acid', 'a:niacinamide', 'a:tranexamic acid', 'a:ascorbic acid'],
  pigmentation: ['a:tranexamic acid', 'a:ascorbic acid', 'a:alpha-arbutin', 'v:spf', 'v:sun'],
  pores: ['a:salicylic acid', 'a:niacinamide', 'a:kaolin', 'a:retinol'],
  blackheads: ['a:salicylic acid', 'a:retinol', 'v:cleanser'],
  oiliness: ['a:niacinamide', 'a:zinc pca', 'a:kaolin', 'a:silica'],
  dryness: ['a:ceramide np', 'a:glycerin', 'a:urea', 'a:squalane', 'a:sodium hyaluronate'],
  aging: ['a:retinol', 'a:retinal', 'a:ascorbic acid', 'a:adenosine', 'v:sun'],
  dullness: ['a:ascorbic acid', 'a:lactic acid', 'a:glycolic acid', 'a:niacinamide'],
  redness: ['a:centella asiatica extract', 'a:panthenol', 'a:azelaic acid', 'a:allantoin'],
  rosacea: ['a:azelaic acid', 'a:panthenol', 'a:zinc oxide', 'a:ectoin'],
  couperose: ['a:azelaic acid', 'a:panthenol', 'a:centella asiatica extract'],
  atopic: ['a:ceramide np', 'a:petrolatum', 'a:urea', 'a:beta-glucan'],
  perioral: ['a:azelaic acid', 'a:panthenol', 'a:allantoin'],
  dark_circles: ['a:caffeine', 'a:niacinamide', 'a:retinol'],
  puffiness: ['a:caffeine', 'v:mirror'],
  hair_loss: ['v:hair', 'a:minoxidil', 'a:caffeine'],
  dandruff: ['v:hair', 'a:ketoconazole', 'a:piroctone olamine'],
  oily_hair: ['v:hair', 'a:salicylic acid'],
  dry_hair: ['v:hair', 'a:hydrolyzed keratin', 'a:amodimethicone'],
  split_ends: ['v:hair', 'a:hydrolyzed keratin', 'a:amodimethicone'],
  seborrheic: ['v:hair', 'a:ketoconazole', 'a:zinc pca'],
};

/** Начали и не дочитали на этой неделе: предлагаем закончить. */
export function unfinishedArticle(
  articles: readonly ArticleMeta[],
  traces: Traces,
  now: number,
): ArticleMeta | undefined {
  const byId = new Map(articles.map((article) => [article.id, article]));
  return Object.entries(traces)
    .filter(
      ([, trace]) =>
        !trace.hidden &&
        !isRead(trace) &&
        (trace.read ?? 0) >= STARTED_PART &&
        now - trace.at < 7 * DAY,
    )
    .sort(([, a], [, b]) => b.at - a.at)
    .flatMap(([id]) => byId.get(id) ?? [])[0];
}

/** Анкета — самая слабая подсказка: что человек читает на деле, важнее. */
function profileTaste(profile: Pick<UserProfile, 'concerns'>): Map<string, number> {
  return new Map(
    profile.concerns.flatMap((concern) =>
      (CONCERN_FEATURES[concern] ?? []).map((feature) => [feature, 0.4] as const),
    ),
  );
}

export interface FeedInput {
  articles: readonly ArticleMeta[];
  traces: Traces;
  /** Что ищут и разбирают вне ленты. */
  signals?: readonly Signal[];
  profile: Pick<UserProfile, 'concerns'>;
  /** Один заход — один порядок: лента не перестраивается под пальцем. */
  seed: string;
  now: number;
}

/** Соседние карточки должны отличаться: иначе «газета» превращается в каталог марки. */
const WINDOW = 5;
const similarity = (a: ArticleMeta, b: ArticleMeta): number =>
  (a.brand && a.brand === b.brand ? 0.35 : 0) +
  (a.kind === b.kind ? 0.06 : 0) +
  (a.cover === b.cover ? 0.08 : 0) +
  (a.tags[0] && a.tags[0] === b.tags[0] ? 0.15 : 0);

export function orderFeed({
  articles,
  traces,
  signals = [],
  profile,
  seed,
  now,
}: FeedInput): ArticleMeta[] {
  const byId = new Map(articles.map((article) => [article.id, article]));
  const learned = learn(
    [
      ...traceSignals(traces, (id) => {
        const article = byId.get(id);
        return article && articleFeatures(article);
      }),
      ...signals,
    ],
    now,
  ).taste;
  const taste = new Map([...profileTaste(profile), ...learned]);

  const pool = articles
    .filter((article) => !traces[article.id]?.hidden)
    .map((article) => ({
      article,
      score:
        0.45 * novelty(traces[article.id], now) +
        0.3 * affinity(articleFeatures(article), taste) +
        0.25 * chance(seed, article.id),
    }))
    .sort((a, b) => b.score - a.score || a.article.id.localeCompare(b.article.id));

  // Жадно, но только среди ближайших кандидатов: полный перебор тысячи ни к чему.
  const ordered: ArticleMeta[] = [];
  while (pool.length > 0) {
    const recent = ordered.slice(-WINDOW);
    let best = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < Math.min(24, pool.length); i++) {
      // Чем ближе похожая карточка, тем заметнее повтор.
      const penalty = recent.reduce(
        (sum, near, at) => sum + (similarity(pool[i].article, near) * (at + 1)) / recent.length,
        0,
      );
      const score = pool[i].score - penalty;
      if (score > bestScore) [best, bestScore] = [i, score];
    }
    ordered.push(pool.splice(best, 1)[0].article);
  }
  return ordered;
}

/** «Читать дальше»: близкое по теме, но не о том же самом и ещё не прочитанное. */
export function relatedArticles(
  article: ArticleMeta,
  all: readonly ArticleMeta[],
  traces: Traces,
  limit = 3,
): ArticleMeta[] {
  const mine = new Set(article.tags);
  return all
    .filter((other) => other.id !== article.id && !traces[other.id]?.hidden)
    .map((other) => ({
      other,
      score:
        other.tags.filter((tag) => mine.has(tag)).length +
        (other.brand && other.brand === article.brand ? 0.8 : 0) +
        (other.cover === article.cover ? 0.5 : 0) +
        (other.kind !== article.kind ? 0.4 : 0) -
        (isRead(traces[other.id]) ? 3 : 0) +
        chance(article.id, other.id) * 0.5,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ other }) => other);
}

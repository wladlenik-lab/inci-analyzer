/**
 * Что человек ищет, о чём читает и что разбирает. Средства сюда не попадают: о них
 * помнит `products`. Здесь компоненты (a:), марки (b:) и категории (c:).
 */
import type { HistoryMeta } from '../analysisDb';
import type { MatchQueryFacets } from '../match/query/parseMatchQuery';
import { useInterest, type Traces } from './interestStore';
import type { Signal, Source } from './taste';

type TopicSource = Extract<Source, 'search' | 'page' | 'article'>;

/** Поиск — прямая просьба, страница компонента — любопытство, статью читают и от скуки. */
const WEIGHT: Record<TopicSource, number> = { search: 2.4, page: 1.5, article: 1 };
const ANALYSIS_WEIGHT = 1.2;
/** Десятый поиск того же слова нового не говорит. */
const COUNTED = 4;

export function noteTopics(source: TopicSource, features: readonly string[]): void {
  const { note } = useInterest.getState();
  for (const feature of new Set(features)) note('topics', `${source}|${feature}`, 'opened');
}

export const ingredientTopic = (inci: string): string => `a:${inci.trim().toLowerCase()}`;
export const brandTopic = (brand: string): string => `b:${brand.trim().toLowerCase()}`;

/** О чём просили словами: «сыворотка COSRX с пантенолом». */
export const queryTopics = ({
  brand,
  ingredients,
  category,
}: Pick<MatchQueryFacets, 'brand' | 'ingredients' | 'category'>): string[] => [
  ...(brand ? [brandTopic(brand)] : []),
  ...ingredients.map(ingredientTopic),
  ...(category ? [`c:${category}`] : []),
];

export const topicSignals = (topics: Traces): Signal[] =>
  Object.entries(topics).flatMap(([key, trace]) => {
    const split = key.indexOf('|');
    const source = key.slice(0, split) as TopicSource;
    if (!(source in WEIGHT)) return [];
    return {
      features: [key.slice(split + 1)],
      weight: WEIGHT[source] * Math.min(COUNTED, trace.opened),
      at: trace.at,
      source,
    };
  });

/** Составы, которые человек разбирал: какие активы в них повторяются. */
export const analysisSignals = (
  history: readonly Pick<HistoryMeta, 'rawComposition' | 'productType' | 'date'>[],
  isActive: (inci: string) => boolean,
  categoryOf: (productType: string) => string | undefined,
): Signal[] =>
  history.map(({ rawComposition, productType, date }) => {
    const category = categoryOf(productType);
    return {
      features: [
        ...(rawComposition ?? '')
          .toLowerCase()
          .split(/[,;\n]/)
          .map((name) => name.trim().replace(/\.$/, ''))
          .filter(isActive)
          .map((name) => `a:${name}`),
        ...(category ? [`c:${category}`] : []),
      ],
      weight: ANALYSIS_WEIGHT,
      at: Math.floor(new Date(date).getTime() / 1000) || 0,
      source: 'analysis' as const,
    };
  });

/**
 * Поиск по статьям на устройстве. Ищем по заголовку, вступлению, средству, марке и
 * компонентам (по-русски и как на этикетке). Слово сверяем по началу: «кислоты»
 * находят «кислоту», «пантенолом» — «пантенол».
 */
import { latinToCyrillic } from '../match/query/transliterate';
import { getRuIngredientDisplayName } from '../ruIngredientNames';
import type { ArticleMeta } from './types';

/** Одно и то же разными словами. Записаны началами слов, с пробелом — слово целиком. */
const SAME: string[][] = [
  ['spf', 'спф', 'санскрин', 'солнц', 'загар'],
  ['акне', 'прыщ', 'высыпан', 'угр'],
  ['волос', 'шампун', 'кондиционер'],
  ['беременн', 'гв '],
  ['умыв', 'очищен', 'пенк', 'умывал'],
  ['морщин', 'старен', 'возраст'],
  ['пигмент', 'пятн', 'постакне'],
];

/** Есть почти в каждой статье и ничего не уточняют. */
const FILLER = new Set(
  'с со и в во на о об от для про не ли по к у из за или как что это чем без при the a for with'.split(
    ' ',
  ),
);

const normalize = (text: string): string =>
  text
    .toLowerCase()
    .replaceAll('ё', 'е')
    // «Витамин С» русской буквой и латинской — одно и то же.
    .replace(/(витамин\S*) [сc](?=\s|$|[.,:;!?)])/g, 'витаминc');

const words = (text: string): string[] => normalize(text).match(/[\p{L}\p{N}]+/gu) ?? [];

const begins = (word: string, start: string): boolean => `${word} `.startsWith(start);

/** Без окончания: чем длиннее слово, тем больше можно отрезать. */
const stem = (word: string): string => {
  if (!/[а-я]/.test(word) || word.length < 4) return word;
  return word.slice(0, word.length > 6 ? -2 : -1).replace(/[аеиоуыэюяйь]+$/, '');
};

const FIELDS = { title: 6, name: 5, tags: 4, lead: 2 } as const;
type Entry = { article: ArticleMeta; words: [string, number][] };

const entries = new WeakMap<readonly ArticleMeta[], Entry[]>();

function indexOf(articles: readonly ArticleMeta[]): Entry[] {
  const known = entries.get(articles);
  if (known) return known;
  const built = articles.map((article) => {
    const brand = article.brand ?? '';
    const weighed = (text: string, weight: number) =>
      words(text).map((word): [string, number] => [word, weight]);
    return {
      article,
      words: [
        ...weighed(article.title, FIELDS.title),
        ...weighed(`${brand} ${latinToCyrillic(brand)} ${article.name ?? ''}`, FIELDS.name),
        ...article.tags.flatMap((tag) =>
          weighed(`${tag} ${getRuIngredientDisplayName(tag) ?? ''}`, FIELDS.tags),
        ),
        ...weighed(article.lead, FIELDS.lead),
      ],
    };
  });
  entries.set(articles, built);
  return built;
}

export function searchArticles(articles: readonly ArticleMeta[], query: string): ArticleMeta[] {
  const asked = words(query);
  const telling = asked.filter((word) => !FILLER.has(word));
  const terms = (telling.length > 0 ? telling : asked).map((word) => {
    const same = SAME.find((group) => group.some((start) => begins(word, start)));
    return same ?? [stem(word)];
  });
  if (terms.length === 0) return [];

  const scored = indexOf(articles).map((entry) => {
    const values = terms.map((starts) =>
      entry.words.reduce(
        (best, [word, weight]) =>
          weight > best && starts.some((start) => begins(word, start)) ? weight : best,
        0,
      ),
    );
    return {
      article: entry.article,
      score: values.reduce((sum, value) => sum + value, 0),
      whole: values.every((value) => value > 0),
    };
  });
  // Сначала статьи, где нашлось всё. Нет таких — хотя бы часть запроса.
  const whole = scored.filter((item) => item.whole);
  return (whole.length > 0 ? whole : scored.filter(({ score }) => score > 0))
    .sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title, 'ru'))
    .map(({ article }) => article);
}

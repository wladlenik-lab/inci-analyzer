/**
 * shareLink.ts — ссылка, которая воспроизводит ответ поиска «Мэтча».
 *
 * Состояние уже живёт в URL (queryCodec), поэтому «поделиться» — это не новый
 * стейт-менеджмент, а одна строка сборки. Отдельный модуль нужен, чтобы
 * инвариант «ссылка → тот же экран» был где проверить тестом, а не на глаз.
 *
 * Никаких личных данных в ссылке нет: только то, что человек набрал сам и какие
 * пилюли нажал. Профиль (аллергии, беременность, тип кожи) в URL не попадает —
 * он применяется на устройстве, и без него ссылка осмысленна.
 */
import { encodeSearchState } from './queryCodec';
import type { SearchSortMode } from './refineQuery';
import type { MatchQueryFacets } from './parseMatchQuery';

/** Запасной путь, если текущий неизвестен (SSR-подобные вызовы, тесты без окна). */
const DEFAULT_PATH = '/match';

export function matchSharePath(
  facets: MatchQueryFacets,
  sort: SearchSortMode,
  path: string = DEFAULT_PATH,
): string {
  const params = new URLSearchParams(encodeSearchState(facets, sort));
  const query = params.toString();
  const base = path.split('?')[0] || DEFAULT_PATH;
  return query ? `${base}?${query}` : base;
}

/**
 * Абсолютная ссылка для шаринга. Берём текущий путь, но гарантируем, что он
 * указывает на экран «Мэтча»: страница могла быть открыта и по '/' (redirect,
 * префикс деплоя), а ссылка без «/match» открыла бы просто главную.
 */
export function matchShareUrl(facets: MatchQueryFacets, sort: SearchSortMode): string {
  const loc = typeof window !== 'undefined' ? window.location : undefined;
  if (!loc) return matchSharePath(facets, sort);
  const here = loc.pathname ?? '';
  const path = here.endsWith(DEFAULT_PATH) ? here : `${here.replace(/\/+$/, '')}${DEFAULT_PATH}`;
  return `${loc.origin}${matchSharePath(facets, sort, `${path}${loc.search}`)}`;
}

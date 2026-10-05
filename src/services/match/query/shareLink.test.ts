/**
 * shareLink.test.ts — обещание кнопки «скопировать ссылку».
 *
 * Тост говорит «по ней откроется этот же ответ». Значит ссылка обязана
 * декодироваться ровно в то же состояние, включая нажатые (explicit) фильтры и
 * режим сортировки, а не только в исходную строку.
 */
import { describe, expect, it } from 'vitest';
import { matchSharePath, matchShareUrl } from './shareLink';
import { decodeSearchState } from './queryCodec';
import { parseMatchQuery } from './parseMatchQuery';
import type { MatchProduct } from '../types';

const products: MatchProduct[] = [
  {
    i: 'obf:1',
    b: 'La Roche-Posay',
    n: 'Micellar Water',
    c: ['cleanser'],
    ci: ['aqua', 'glycerin'],
    tr: ['no-fragrance'],
    t: 1,
    img: '',
    q: 80,
    src: 'obf',
  },
];

const resolve = (compact: string) =>
  compact === 'laroche posay' || compact === 'larocheposay' ? 'La Roche-Posay' : undefined;

const paramsOf = (href: string) => new URLSearchParams(href.split('?')[1] ?? '');

describe('matchSharePath', () => {
  it('reproduces the whole screen state, not just the sentence', () => {
    const parsed = parseMatchQuery('французская мицеллярная вода без отдушки', products);
    const withTap = { ...parsed, goals: ['marks' as const], explicit: ['goals' as const] };
    const href = matchSharePath(withTap, 'popularity');
    const back = decodeSearchState(paramsOf(href), resolve)!;
    expect(back.serialized).toBe(true);
    expect(back.sort).toBe('popularity');
    expect(back.facets.raw).toBe(withTap.raw);
    expect(back.facets.category).toBe(withTap.category);
    expect(back.facets.origin).toBe(withTap.origin);
    expect(back.facets.traits).toEqual(withTap.traits);
    expect(back.facets.makeupRemover).toBe(withTap.makeupRemover);
    expect(back.facets.goals).toEqual(['marks']);
    expect(back.facets.explicit).toEqual(['goals']);
  });

  it('keeps a removed filter removed through copy-paste', () => {
    const withOrigin = parseMatchQuery('корейская умывалка', products);
    const stripped = { ...withOrigin, origin: undefined };
    const back = decodeSearchState(paramsOf(matchSharePath(stripped, 'relevance')), resolve)!;
    expect(back.facets.origin).toBeUndefined();
    expect(back.facets.category).toBe('cleanser');
  });

  it('uses the current path so a deep link stays a deep link', () => {
    const href = matchSharePath(parseMatchQuery('умывалка', products), 'relevance', '/match');
    expect(href.startsWith('/match?')).toBe(true);
    expect(matchShareUrl(parseMatchQuery('умывалка', products), 'quality')).toMatch(
      /^https?:\/\/.+\/match\?/,
    );
  });
});

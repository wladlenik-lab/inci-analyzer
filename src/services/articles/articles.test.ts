import { beforeEach, describe, expect, it } from 'vitest';
import type { Trace, Traces } from '../interest/interestStore';
import { PROBLEMS_LIST } from '../../screens/profile/data';
import {
  CONCERN_FEATURES,
  articleFeatures,
  isRead,
  orderFeed,
  relatedArticles,
  unfinishedArticle,
} from './articleFeed';
import { searchArticles } from './articleSearch';
import { useArticleShelf } from './articleShelf';
import { parseArticles } from './articleSource';
import { findClaims } from './claims';
import type { ArticleMeta } from './types';

const DAY = 86_400;
const NOW = 1_800_000_000;
const article = (i: number, patch: Partial<ArticleMeta> = {}): ArticleMeta => ({
  id: `story:${i}`,
  kind: 'story',
  title: `t${i}`,
  lead: '',
  cover: 'leaf',
  tags: [],
  min: 1,
  ...patch,
});
const trace = (patch: Partial<Trace>): Trace => ({
  shown: 1,
  opened: 0,
  liked: 0,
  at: NOW - 60,
  shownAt: NOW - 60,
  ...patch,
});
const feed = (articles: ArticleMeta[], traces: Traces = {}, seed = 's', concerns: string[] = []) =>
  orderFeed({ articles, traces, profile: { concerns }, seed, now: NOW }).map(({ id }) => id);

describe('порядок ленты', () => {
  const many = Array.from({ length: 60 }, (_, i) => article(i));

  it('все статьи на месте, заход держит порядок, новый заход меняет', () => {
    const first = feed(many);
    expect(new Set(first).size).toBe(60);
    expect(feed(many)).toEqual(first);
    expect(feed(many, {}, 'другой')).not.toEqual(first);
  });

  it('новое впереди, пролистанное за ним, прочитанное в конце', () => {
    const traces: Traces = {
      'story:0': trace({ opened: 1, read: 1 }),
      'story:1': trace({}),
      'story:2': trace({ opened: 1, read: 0.1 }),
    };
    const order = feed(many, traces);
    expect(order.at(-1)).toBe('story:0');
    for (const id of ['story:1', 'story:2']) expect(order.indexOf(id)).toBeGreaterThan(45);
  });

  it('через несколько дней пролистанное возвращается, прочитанное ещё ждёт', () => {
    const old = { at: NOW - 9 * DAY, shownAt: NOW - 9 * DAY };
    const traces: Traces = Object.fromEntries(
      many.map(({ id }, i) => [
        id,
        i < 30 ? trace({ ...old }) : trace({ ...old, opened: 1, read: 1 }),
      ]),
    );
    const top = feed(many, traces).slice(0, 30);
    expect(top.every((id) => !isRead(traces[id]))).toBe(true);
  });

  it('то, что читают, подтягивает похожее', () => {
    const mixed = Array.from({ length: 80 }, (_, i) =>
      article(i, { tags: [i % 2 ? 'retinol' : 'kaolin'], cover: i % 2 ? 'moon' : 'grain' }),
    );
    const traces: Traces = Object.fromEntries(
      [1, 3, 5, 7].map((i) => [`story:${i}`, trace({ opened: 2, read: 1, liked: 1 })]),
    );
    const share = (ids: string[]) =>
      ids.slice(0, 20).filter((id) => Number(id.split(':')[1]) % 2 === 1).length;
    expect(share(feed(mixed, traces))).toBeGreaterThan(share(feed(mixed)));
  });

  it('соседние статьи не об одной марке, скрытое не показывается', () => {
    const brands = many.map((item, i) => ({ ...item, brand: `b${i % 8}` }));
    const order = feed(brands, { 'story:5': trace({ hidden: true }) });
    expect(order).not.toContain('story:5');
    const brandOf = new Map(brands.map((item) => [item.id, item.brand]));
    const repeats = order
      .slice(0, 30)
      .filter((id, i) => i > 0 && brandOf.get(id) === brandOf.get(order[i - 1]));
    expect(repeats).toHaveLength(0);
  });

  it('«Читать дальше» предлагает близкое и непрочитанное', () => {
    const [main, close, read, far] = [
      article(1, { tags: ['retinol'] }),
      article(2, { tags: ['retinol'], kind: 'myth' }),
      article(3, { tags: ['retinol'] }),
      article(4, { cover: 'sea' }),
    ];
    const next = relatedArticles(main, [main, close, read, far], {
      'story:3': trace({ opened: 1, read: 1 }),
    });
    expect(next[0].id).toBe('story:2');
    expect(next.map(({ id }) => id)).not.toContain('story:1');
  });
});

describe('исходники статей', () => {
  it('разбирает заголовок, теги, вступление и абзацы', () => {
    const [draft] = parseArticles(
      '=== myth:toothpaste cleanser\nтеги: menthol\n# Зубная паста\nВступление.\n\nРаз,\nдва.\n\nТри.\n',
      'x.md',
    );
    expect(draft).toMatchObject({
      kind: 'myth',
      key: 'toothpaste',
      cover: 'cleanser',
      tags: ['menthol'],
      title: 'Зубная паста',
      lead: 'Вступление.',
      body: ['Раз, два.', 'Три.'],
    });
  });

  it('ловит компонент, которого нет в составе, и понимает отрицание', () => {
    const ci = new Set(['aqua', 'glycerin', 'sodium hyaluronate']);
    expect(findClaims('Глицерин и гиалуроновая кислота.', ci)).toEqual([]);
    expect(findClaims('Пантенол успокаивает.', ci).map(({ word }) => word)).toEqual(['Пантенол']);
    expect(findClaims('Здесь нет ретинола. Крем без отдушки.', ci)).toEqual([]);
    expect(findClaims('Мягче, чем ~ретинол.', ci)).toEqual([]);
  });
});

describe('поиск по статьям', () => {
  const list = [
    article(1, { title: 'Кислоты зимой', tags: ['glycolic acid'] }),
    article(2, { title: 'Чем занят пантенол', tags: ['panthenol'] }),
    article(3, { title: 'Тонер на каждый день', brand: 'COSRX', name: 'AHA/BHA Toner' }),
    article(4, { title: 'Крем и солнце', lead: 'Сколько SPF хватит на лицо' }),
    article(5, { title: 'Что делает витамин C' }),
    article(6, { title: 'Пять мифов о прыщах', tags: ['salicylic acid'] }),
    article(7, { title: 'Уход при беременности' }),
  ];
  const find = (query: string) => searchArticles(list, query).map(({ id }) => id.slice(6));

  it.each([
    ['кислота', '1'],
    ['с пантенолом', '2'],
    ['cosrx', '3'],
    ['косркс', '3'],
    ['санскрин', '4'],
    ['витамин с', '5'],
    ['акне', '6'],
    ['гв', '7'],
  ])('«%s» находит нужное первым', (query, id) => {
    expect(find(query)[0]).toBe(id);
  });

  it('пустой запрос и незнакомое слово ничего не находят', () => {
    expect(find('  ')).toEqual([]);
    expect(find('экскаватор')).toEqual([]);
    expect(find('гвоздика')).toEqual([]);
  });
});

describe('недочитанное', () => {
  it('последнее начатое, но не прочитанное и не случайно открытое', () => {
    const list = [1, 2, 3, 4].map((i) => article(i));
    const traces: Traces = {
      'story:1': trace({ opened: 1, read: 0.4, at: NOW - 100 }),
      'story:2': trace({ opened: 1, read: 0.9, at: NOW - 10 }),
      'story:3': trace({ opened: 1, read: 0.06, at: NOW - 5 }),
      'story:4': trace({ opened: 1, read: 0.5, at: NOW - 9 * DAY }),
    };
    expect(unfinishedArticle(list, traces, NOW)?.id).toBe('story:1');
    expect(unfinishedArticle(list, {}, NOW)).toBeUndefined();
  });
});

describe('сохранённое', () => {
  beforeEach(() => useArticleShelf.getState().clear());

  it('закладки прежней версии остаются, заметки при ней уходят', async () => {
    localStorage.setItem(
      'inci-articles-v1',
      JSON.stringify({
        version: 1,
        state: {
          owner: 'u1',
          saved: { a: 5 },
          notes: { a: 'осенью' },
          byOwner: { u1: { saved: { a: 5 }, notes: { a: 'осенью' } } },
        },
      }),
    );
    await useArticleShelf.persist.rehydrate();
    expect(useArticleShelf.getState()).toMatchObject({
      saved: { a: 5 },
      byOwner: { u1: { saved: { a: 5 } } },
    });
    useArticleShelf.getState().toggle('b');
    expect(localStorage.getItem('inci-articles-v1')).not.toContain('осенью');
  });

  it('у каждого аккаунта свои закладки', () => {
    const { setOwner, toggle } = useArticleShelf.getState();
    setOwner('u1');
    expect(toggle('a')).toBe(true);
    setOwner(null);
    expect(useArticleShelf.getState().saved).toEqual({});
    setOwner('u1');
    expect(useArticleShelf.getState().saved).toHaveProperty('a');
  });
});

describe('подсказки из анкеты', () => {
  it('у каждой цели профиля они есть, и такие статьи существуют', async () => {
    const index = (await import('../../data/articles/index.json')).default as ArticleMeta[];
    const known = new Set(index.flatMap(articleFeatures));
    for (const { id } of PROBLEMS_LIST) {
      const features = CONCERN_FEATURES[id] ?? [];
      expect(features.length, id).toBeGreaterThan(1);
      for (const feature of features) expect(known, `${id}: ${feature}`).toContain(feature);
    }
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { useInterest, type Trace } from './interestStore';
import { affinity, chance, freshness, learnTaste, pickVaried } from './taste';

const DAY = 86_400;
const trace = (patch: Partial<Trace>): Trace => ({
  shown: 0,
  opened: 0,
  liked: 0,
  at: 0,
  ...patch,
});

describe('вкус и свежесть', () => {
  it('открытое учит любить признак, скрытое — избегать, время стирает', () => {
    const features = (id: string) => (id === 'gone' ? undefined : [`f:${id}`, 'f:all']);
    const taste = learnTaste(
      {
        good: trace({ opened: 2, liked: 1 }),
        bad: trace({ hidden: true }),
        gone: trace({ liked: 3 }),
      },
      features,
      0,
    );
    expect(taste.get('f:good')).toBeGreaterThan(0.5);
    expect(taste.get('f:bad')).toBeLessThan(-0.5);
    const later = learnTaste({ good: trace({ opened: 2, liked: 1 }) }, features, 90 * DAY);
    expect(later.get('f:good')!).toBeLessThan(taste.get('f:good')! / 3);
    expect(affinity(['f:unknown'], taste)).toBe(0);
  });

  it('показанное отдыхает и со временем возвращается', () => {
    const shown = trace({ shown: 2, shownAt: 0 });
    expect(freshness(undefined, 0)).toBe(1);
    expect(freshness(shown, 0)).toBeLessThan(0.2);
    expect(freshness(shown, 20 * DAY)).toBeGreaterThan(0.9);
  });

  it('случайность повторяема и равномерна', () => {
    expect(chance('a', 'x')).toBe(chance('a', 'x'));
    const values = Array.from({ length: 2000 }, (_, i) => chance('seed', `id:${i}`));
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean).toBeGreaterThan(0.45);
    expect(mean).toBeLessThan(0.55);
  });

  it('разнообразие: потолок на группу, но список не короче, чем можно', () => {
    const items = ['a1', 'a2', 'a3', 'b1'];
    const group = (item: string) => [item[0]];
    expect(pickVaried(items, 3, group, [1])).toEqual(['a1', 'b1', 'a2']);
  });
});

describe('память интересов', () => {
  beforeEach(() => useInterest.getState().clear());

  it('у каждого аккаунта своя, гостю чужая не видна', () => {
    const { note, setOwner } = useInterest.getState();
    setOwner('u1');
    note('products', 'p', 'opened');
    setOwner(null);
    expect(useInterest.getState().products).toEqual({});
    setOwner('u1');
    expect(useInterest.getState().products.p.opened).toBe(1);
  });

  it('«вернуть» отменяет «не показывать», лайк тоже', () => {
    const { note } = useInterest.getState();
    note('products', 'p', 'hidden');
    expect(useInterest.getState().products.p.hidden).toBe(true);
    note('products', 'p', 'back');
    expect(useInterest.getState().products.p.hidden).toBeUndefined();
  });

  it('прочитанная доля не уменьшается', () => {
    const { noteRead } = useInterest.getState();
    noteRead('a', 0.8);
    noteRead('a', 0.2);
    expect(useInterest.getState().articles.a.read).toBe(0.8);
  });
});

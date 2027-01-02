import { describe, expect, it } from 'vitest';
import { keepFilled } from './keepFilled';

const id = (item: string) => item;

describe('keepFilled', () => {
  it('скрытое заменяется на месте, соседи стоят, отмена возвращает прежнее', () => {
    const given = new Map<string, string>();
    const gone = new Set<string>();
    const show = () =>
      keepFilled(['a', 'b', 'c'], ['x', 'y'], id, (item) => gone.has(item), given).join('');
    expect(show()).toBe('abc');
    gone.add('c');
    expect(show()).toBe('abx');
    gone.add('a');
    expect(show()).toBe('ybx');
    gone.delete('c');
    expect(show()).toBe('ybc');
  });

  it('заменили и замену, запас кончился: ряд короче, но без повторов', () => {
    const given = new Map<string, string>();
    const gone = new Set(['a', 'x']);
    expect(keepFilled(['a', 'b'], ['x', 'y'], id, (item) => gone.has(item), given)).toEqual([
      'y',
      'b',
    ]);
    gone.add('y');
    expect(keepFilled(['a', 'b'], ['x', 'y'], id, (item) => gone.has(item), given)).toEqual(['b']);
  });
});

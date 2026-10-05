import { describe, it, expect } from 'vitest';
import { ruCountForm } from './ruCount';

const STEP = ['шаг', 'шага', 'шагов'] as const;

describe('ruCountForm', () => {
  it('1 → именительный единственного', () => {
    expect(ruCountForm(1, STEP)).toBe('шаг');
    expect(ruCountForm(21, STEP)).toBe('шаг');
    expect(ruCountForm(131, STEP)).toBe('шаг');
  });
  it('2–4 → родительный единственного', () => {
    expect(ruCountForm(2, STEP)).toBe('шага');
    expect(ruCountForm(4, STEP)).toBe('шага');
    expect(ruCountForm(22, STEP)).toBe('шага');
  });
  it('0 и 5–9 → родительный множественного', () => {
    expect(ruCountForm(0, STEP)).toBe('шагов');
    expect(ruCountForm(5, STEP)).toBe('шагов');
    expect(ruCountForm(9, STEP)).toBe('шагов');
    expect(ruCountForm(25, STEP)).toBe('шагов');
  });
  it('11–14 всегда родительный множественного', () => {
    for (const n of [11, 12, 13, 14, 111, 114]) expect(ruCountForm(n, STEP)).toBe('шагов');
  });
  it('английский массив форм работает без специального случая', () => {
    const EN = ['step', 'steps', 'steps'] as const;
    expect(ruCountForm(1, EN)).toBe('step');
    expect(ruCountForm(2, EN)).toBe('steps');
    expect(ruCountForm(0, EN)).toBe('steps');
  });
});

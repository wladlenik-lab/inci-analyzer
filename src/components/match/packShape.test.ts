import { describe, expect, it } from 'vitest';
import { PACK_COLORS, packColors, packShape } from './packShape';

describe('форма упаковки', () => {
  it('слово в названии важнее полки', () => {
    expect(packShape('Sun Stick SPF 50', 'spf')).toBe('stick');
    expect(packShape('Солнцезащитный спрей', 'spf')).toBe('spray');
    expect(packShape('Hydrating Body Mist', 'toner')).toBe('spray');
    expect(packShape('Savon surgras', 'cleanser')).toBe('bar');
    expect(packShape('Hyaluronic Sheet Mask', 'mask')).toBe('pouch');
    expect(packShape('Crème mains', 'cream')).toBe('tube');
  });

  it('иначе решает категория', () => {
    expect(packShape('Advanced Snail 92', 'cream')).toBe('jar');
    expect(packShape('Vitamin C 23', 'serum')).toBe('dropper');
    expect(packShape('Repair & Care', 'hair')).toBe('bottle');
    expect(packShape('Неизвестное', undefined)).toBe('bottle');
  });

  it('шампунь-гель остаётся бутылкой', () => {
    expect(packShape('2in1 gel shampoo', 'hair')).toBe('bottle');
  });

  it('цвет держится за марку и не зависит от регистра', () => {
    expect(packColors('Round Lab')).toBe(packColors('round lab '));
    expect(PACK_COLORS).toContain(packColors(''));
  });
});

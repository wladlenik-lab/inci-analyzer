import { describe, expect, it } from 'vitest';
import type { CosmeticBagItem, ProductType } from '../../types';
import { adviseBag } from './bagAudit';

const item = (
  id: string,
  productType: ProductType,
  names: string[],
  timeOfDay: CosmeticBagItem['timeOfDay'] = 'pm',
  more: Partial<CosmeticBagItem> = {},
): CosmeticBagItem => ({
  id,
  name: id,
  productType,
  ingredients: names.map((name, position) => ({
    name,
    russianName: name,
    rating: 'good',
    functions: [],
    concentration: '',
    isMarketing: false,
    position,
  })),
  rawComposition: names.join(', '),
  addedAt: '2027-01-01',
  timeOfDay,
  ...more,
});

const calm = { pregnancy: false, sensitivity: 'low' } as const;
const wash = (time: CosmeticBagItem['timeOfDay'] = 'both') =>
  item('гель', 'cleanser', ['Aqua', 'Coco-Glucoside'], time);
const spf = item('санскрин', 'spf', ['Aqua', 'Zinc Oxide'], 'am');
const cream = item('крем', 'cream', ['Aqua', 'Glycerin'], 'both');
const retinol = item('ретинол', 'serum', ['Aqua', 'Retinol']);
const acid = item('кислота', 'exfoliant', ['Aqua', 'Glycolic Acid']);

const kinds = (...args: Parameters<typeof adviseBag>) => adviseBag(...args).map(({ kind }) => kind);

describe('советы по своей полке', () => {
  it('ровный уход советов не требует', () => {
    expect(adviseBag([wash(), cream, spf], calm)).toEqual([]);
    expect(adviseBag([], calm)).toEqual([]);
  });

  it('утро без SPF: важно, и ведёт сразу в подбор', () => {
    expect(adviseBag([wash(), cream], calm)).toMatchObject([
      { kind: 'spf', urgent: true, phase: 'am', action: { kind: 'find', type: 'spf' } },
    ]);
  });

  it('одно средство без умывания замечанием не считается, два уже да', () => {
    expect(kinds([{ ...cream, timeOfDay: 'pm' }], calm)).toEqual([]);
    expect(kinds([{ ...cream, timeOfDay: 'pm' }, retinol], calm)).toEqual(['cleanser']);
  });

  it('ретинол и кислота вечером: уступает кислота', () => {
    const [advice] = adviseBag([wash('pm'), retinol, acid], calm);
    expect(advice).toMatchObject({
      kind: 'retinoidAcid',
      urgent: true,
      action: { kind: 'shelf', item: { id: 'кислота' } },
    });
    expect(advice.items.map(({ id }) => id)).toEqual(['ретинол', 'кислота']);
  });

  it('утром уступает ретинол: утро не его время', () => {
    const morning = [wash(), spf, retinol, acid].map((one) =>
      one === retinol || one === acid ? { ...one, timeOfDay: 'am' as const } : one,
    );
    expect(adviseBag(morning, calm)[0].action).toMatchObject({
      kind: 'move',
      to: 'pm',
      item: { id: 'ретинол' },
    });
  });

  it('цель выбрана: план сам разводит их по вечерам, совет не нужен', () => {
    expect(kinds([wash('pm'), retinol, acid], calm, true)).toEqual([]);
  });

  it('пара, которая стоит и утром, и вечером, даёт один совет', () => {
    const both = [retinol, acid].map((one) => ({ ...one, timeOfDay: 'both' as const }));
    const found = kinds([wash(), spf, ...both], calm);
    expect(found.filter((kind) => kind === 'retinoidAcid')).toHaveLength(1);
  });

  it('перекись переезжает на утро', () => {
    const peroxide = item('перекись', 'serum', ['Aqua', 'Benzoyl Peroxide']);
    expect(adviseBag([wash('pm'), peroxide, retinol], calm)[0]).toMatchObject({
      kind: 'peroxideRetinoid',
      action: { kind: 'move', to: 'am', item: { id: 'перекись' } },
    });
  });

  it('повтор кислот замечаем, повтор ниацинамида нет, кислота в умывалке не в счёт', () => {
    const second = { ...acid, id: 'вторая' };
    expect(kinds([wash('pm'), acid, second], calm)).toEqual(['twoAcids']);
    const mild = item('ниацинамид', 'serum', ['Aqua', 'Niacinamide']);
    expect(kinds([wash('pm'), mild, { ...mild, id: 'ещё один' }], calm)).toEqual([]);
    const acidWash = item('гель с BHA', 'cleanser', ['Aqua', 'Salicylic Acid']);
    expect(kinds([acidWash, acid], calm)).toEqual([]);
  });

  it('при беременности ретиноид важнее остального, салициловая идёт следом', () => {
    const bha = item('bha', 'exfoliant', ['Aqua', 'Salicylic Acid']);
    const found = adviseBag([wash('pm'), retinol, bha], { ...calm, pregnancy: true });
    expect(found[0].kind).toBe('pregnancyRetinoid');
    expect(found.map(({ kind }) => kind)).toContain('pregnancyBha');
  });

  it('просроченное предлагает убрать, отложенное и архив не трогает', () => {
    const old = { ...cream, timeOfDay: 'pm' as const, expiryDate: '2026-12-01' };
    const now = new Date('2027-01-02');
    expect(adviseBag([old], calm, false, now)).toMatchObject([
      { kind: 'expired', action: { kind: 'archive' } },
    ]);
    expect(adviseBag([{ ...old, archived: true }], calm, false, now)).toEqual([]);
  });
});

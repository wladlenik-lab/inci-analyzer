import { afterEach, describe, expect, it } from 'vitest';
import type { CosmeticBagItem, CosmeticGoal, ProductType } from '../../types';
import { buildRoutinePlan, PREGNANCY_UNSAFE_TAGS } from '../routine';
import {
  careDay,
  careGaps,
  dateKey,
  heldBack,
  heldIds,
  otherNotes,
  uvLevel,
  weekDates,
  weekIndex,
} from './careDay';
import { loadCosingData } from '../cosingLoader';
import { labelChecks, useCareLog, withCheckedLabels } from './careLog';

const item = (
  id: string,
  productType: ProductType,
  names: string[],
  extra: Partial<CosmeticBagItem> = {},
): CosmeticBagItem => ({
  id,
  name: id,
  productType,
  ingredients: names.map((name) => ({ name })) as CosmeticBagItem['ingredients'],
  addedAt: '2026-12-01T00:00:00.000Z',
  timeOfDay: 'both',
  ...extra,
});

const cleanser = item('гель', 'cleanser', ['Aqua', 'Coco-Glucoside']);
const cream = item('крем', 'cream', ['Aqua', 'Glycerin', 'Ceramide NP']);
const spf = item('спф', 'spf', ['Aqua', 'Zinc Oxide'], { timeOfDay: 'am' });
const shampoo = item('шампунь', 'shampoo', ['Aqua', 'Sodium Laureth Sulfate'], { timeOfDay: 'pm' });

const planFor = (
  bag: CosmeticBagItem[],
  goals: CosmeticGoal[],
  allergies: string[] = [],
  pregnancy = false,
) =>
  buildRoutinePlan({
    goals,
    bag,
    profile: { pregnancy, sensitivity: 'low', skinType: 'normal', allergies },
    uv: null,
  });

const names = (list: CosmeticBagItem[]) => list.map(({ id }) => id);

describe('день ухода', () => {
  it('ставит свои средства по порядку, волосы после лица', () => {
    const items = [shampoo, spf, cream, cleanser];
    const plan = planFor(items, ['hydration']);
    const day = (phase: 'am' | 'pm') =>
      names(careDay({ plan, items, goals: ['hydration'], dayIdx: 2, phase, held: [] }).steps);
    expect(day('am')).toEqual(['гель', 'крем', 'спф']);
    expect(day('pm')).toEqual(['гель', 'крем', 'шампунь']);
  });

  it('тонер идёт до крема, а стоящий крем не просят докупить', () => {
    const pads = item('пэды', 'toner', ['Aqua', 'Glycolic Acid'], { timeOfDay: 'pm' });
    const active = item('крем с ниацинамидом', 'cream', ['Aqua', 'Niacinamide', 'Glycerin']);
    const items = [active, pads, cleanser];
    const plan = planFor(items, ['hydration']);
    for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
      const types = careDay({
        plan,
        items,
        goals: ['hydration'],
        dayIdx,
        phase: 'pm',
        held: [],
      }).steps.map(({ productType }) => productType);
      if (types.includes('toner'))
        expect(types.indexOf('toner')).toBeLessThan(types.indexOf('cream'));
    }
    const gaps = careGaps(plan, 'pm', []);
    expect(
      gaps.filter((s) => s.missingSlot!.type === 'cream' && !s.missingSlot!.wantedActives.length),
    ).toEqual([]);
  });

  it('вечер назван по тому, что в нём стоит', () => {
    const retinol = item('ретинол', 'serum', ['Aqua', 'Retinol'], { timeOfDay: 'am' });
    const kinds = (bag: CosmeticBagItem[], goals: CosmeticGoal[]) =>
      planFor(bag, goals).weekly.map(({ eveningKind }) => eveningKind);
    expect(kinds([cleanser, cream, retinol], ['hydration'])).not.toContain('retinoid');
    expect(kinds([cleanser, cream, { ...retinol, timeOfDay: 'pm' }], ['antiaging'])).toContain(
      'retinoid',
    );
  });

  it('без цели показывает то, что человек сам назначил', () => {
    const items = [cream, cleanser, spf];
    const { steps, extra } = careDay({
      plan: planFor(items, []),
      items,
      goals: [],
      dayIdx: 0,
      phase: 'am',
      held: [],
    });
    expect(names(steps)).toEqual(['гель', 'крем', 'спф']);
    expect(extra).toEqual([]);
  });

  it('ни одно назначенное средство не пропадает молча', () => {
    const items = [cleanser, cream, spf, item('патчи', 'eye_cream', ['Aqua', 'Caffeine'])];
    const goals: CosmeticGoal[] = ['hydration'];
    const plan = planFor(items, goals);
    const held = heldBack(plan, items);
    for (const phase of ['am', 'pm'] as const) {
      const seen = new Set(held.map(({ item: { id } }) => id));
      for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
        const { steps, extra } = careDay({ plan, items, goals, dayIdx, phase, held });
        for (const { id } of [...steps, ...extra]) seen.add(id);
      }
      const assigned = items.filter((i) => i.timeOfDay === phase || i.timeOfDay === 'both');
      expect(assigned.filter(({ id }) => !seen.has(id))).toEqual([]);
    }
  });

  it('аллергик видит причину, а не совет купить то же самое', () => {
    const partial = { ...cleanser, compositionComplete: false };
    const scented = item('с отдушкой', 'cream', ['Aqua', 'Parfum']);
    const items = [partial, scented];
    const plan = planFor(items, ['hydration'], ['Отдушка']);
    const held = heldBack(plan, items);
    expect(held.map(({ item: { id }, why }) => [id, why])).toEqual([
      ['с отдушкой', 'allergen'],
      ['гель', 'label'],
    ]);
    const gaps = careGaps(plan, 'am', held).map((slot) => slot.missingSlot?.type);
    expect(gaps).not.toContain('cleanser');
    // Крем с аллергеном не спасёт: другой действительно нужен.
    expect(gaps).toContain('cream');
    expect(otherNotes(plan).some(({ key }) => /Excluded$/.test(key))).toBe(false);
  });
});

describe('опасное не становится шагом', () => {
  const shown = (
    bag: CosmeticBagItem[],
    goals: CosmeticGoal[],
    allergies: string[],
    pregnancy: boolean,
  ) => {
    const plan = planFor(bag, goals, allergies, pregnancy);
    const held = heldBack(plan, bag);
    const seen = new Set<string>();
    for (const phase of ['am', 'pm'] as const)
      for (let dayIdx = 0; dayIdx < 7; dayIdx++) {
        const day = careDay({ plan, items: bag, goals, dayIdx, phase, held });
        for (const { id } of [...day.steps, ...day.occasional, ...day.extra]) seen.add(id);
      }
    return { seen: [...seen], held: held.map(({ item: { id }, why }) => `${id}:${why}`).sort() };
  };

  it.each([[[]], [['hydration']]] as CosmeticGoal[][][])(
    'волосы проверяются так же: цель %s',
    (goals) => {
      const bag = [
        item('шампунь с отдушкой', 'shampoo', ['Aqua', 'Parfum']),
        item('сыворотка для кожи головы', 'scalp_care', ['Aqua', 'Retinol']),
        item('кондиционер', 'conditioner', ['Aqua', 'Cetearyl Alcohol']),
      ];
      expect(shown(bag, goals, ['Отдушка'], true)).toEqual({
        seen: ['кондиционер'],
        held: ['сыворотка для кожи головы:pregnancy', 'шампунь с отдушкой:allergen'],
      });
    },
  );

  it('два средства с одним названием не путаются', () => {
    const same = (id: string, names: string[]) => ({ ...item(id, 'cream', names), name: 'Крем' });
    const bag = [
      same('чистый', ['Aqua', 'Glycerin']),
      same('с отдушкой', ['Aqua', 'Parfum']),
      same('тоже с отдушкой', ['Aqua', 'Parfum']),
    ];
    expect(shown(bag, [], ['Отдушка'], false)).toEqual({
      seen: ['чистый'],
      held: ['с отдушкой:allergen', 'тоже с отдушкой:allergen'],
    });
  });

  it('вне плана всё, что карточка не советует беременным, а не только ретиноиды', async () => {
    await loadCosingData();
    const names = ['Aqua', 'Glycerin', 'Butylphenyl Methylpropional', 'Diazolidinyl Urea'];
    const bag = [
      item('крем', 'cream', names),
      item('гель', 'cleanser', names),
      // Неполный состав, но опасное уже видно: сверка этикетки его не снимает.
      item('сыворотка', 'serum', names, { compositionComplete: false }),
      item('хороший крем', 'cream', ['Aqua', 'Glycerin']),
    ];
    const checked = withCheckedLabels(
      bag,
      { сыворотка: labelChecks([], true) },
      labelChecks([], true),
    );
    for (const goals of [[], ['hydration']] as CosmeticGoal[][])
      expect(shown(checked, goals, [], true)).toEqual({
        seen: ['хороший крем'],
        held: ['гель:pregnancy', 'крем:pregnancy', 'сыворотка:pregnancy'],
      });
    expect(shown(bag.slice(0, 2), [], [], false).held).toEqual([]);
    const [{ params }] = planFor([bag[0]], [], [], true).warnings;
    expect(params!.actives).toMatch(/Butylphenyl Methylpropional, Diazolidinyl Urea/i);
    expect([...heldIds(planFor([{ ...bag[0], timeOfDay: 'shelf' }], [], [], true))]).toEqual([
      'крем',
    ]);
  });

  it('не советует докупить то, что человеку нельзя', () => {
    const asked = (goals: CosmeticGoal[], allergies: string[], pregnancy: boolean) => {
      const plan = planFor([], goals, allergies, pregnancy);
      return (['am', 'pm'] as const)
        .flatMap((phase) => careGaps(plan, phase, []))
        .flatMap(({ missingSlot }) => missingSlot!.wantedActives);
    };
    const goals: CosmeticGoal[] = ['antiaging', 'firming', 'acne', 'pore_minimizing'];
    expect(goals.flatMap((goal) => asked([goal], [], false))).toEqual(
      expect.arrayContaining(['retinoid', 'bha']),
    );
    for (const goal of goals)
      for (const tag of PREGNANCY_UNSAFE_TAGS) expect(asked([goal], [], true)).not.toContain(tag);
    expect(asked(['brightening'], [], false)).toContain('niacinamide');
    expect(asked(['brightening'], ['ниацинамид', 'витамин с'], false)).not.toContain('niacinamide');
    expect(asked(['brightening'], ['ниацинамид', 'витамин с'], false)).not.toContain('vitamin_c');
    // Базовые шаги остаются: крем и умывание нужны и беременной.
    const types = careGaps(planFor([], ['antiaging'], [], true), 'pm', []).map(
      ({ missingSlot }) => missingSlot!.type,
    );
    expect(types).toEqual(expect.arrayContaining(['cleanser', 'cream']));
    expect(types).not.toContain('serum');
    // Утреннее умывание от акне просило только салициловую кислоту: само умывание остаётся.
    const morning = careGaps(planFor([], ['acne'], [], true), 'am', []);
    expect(morning.find(({ missingSlot }) => missingSlot!.type === 'cleanser')).toBeTruthy();
  });

  it('обычная сыворотка на месте ретинола не получает его расписания', () => {
    const own = item('сыворотка', 'serum', ['Aqua', 'Sodium Hyaluronate'], { timeOfDay: 'pm' });
    const plan = planFor([own], ['antiaging'], [], true);
    const slot = plan.pm.find((entry) => entry.item?.id === own.id)!;
    expect(slot).toBeTruthy();
    expect(slot.reasons.filter(({ key }) => key.endsWith('reasonFrequency'))).toEqual([]);
  });

  it('ретинол в названии и неполный состав при беременности', () => {
    const partial = { compositionComplete: false };
    const bag = [
      item('The Retinol 0.3 Cream', 'cream', ['Aqua', 'Glycerin'], partial),
      item('сыворотка', 'serum', ['Aqua', 'Glycerin'], partial),
      item('гель', 'cleanser', ['Aqua', 'Coco-Glucoside'], partial),
      item('крем с бакучиолом Retinol Alternative', 'cream', ['Aqua', 'Bakuchiol']),
    ];
    const { seen, held } = shown(bag, [], [], true);
    expect(held).toEqual(['The Retinol 0.3 Cream:pregnancy', 'сыворотка:label']);
    expect(seen).toEqual(['гель', 'крем с бакучиолом Retinol Alternative']);
    const checked = withCheckedLabels(
      bag,
      { сыворотка: labelChecks([], true) },
      labelChecks([], true),
    );
    expect(shown(checked, [], [], true).held).toEqual(['The Retinol 0.3 Cream:pregnancy']);
    // Проверяли только аллергию: про ретиноиды этикетку ещё не смотрели.
    const early = withCheckedLabels(
      bag,
      { сыворотка: labelChecks([], false) },
      labelChecks([], true),
    );
    expect(shown(early, [], [], true).held).toContain('сыворотка:label');
  });

  it.each([[[]], [['hydration']]] as CosmeticGoal[][][])(
    'маска видна, но не каждый день: цель %s',
    (goals) => {
      const bag = [cleanser, cream, item('маска', 'mask', ['Aqua', 'Kaolin'], { timeOfDay: 'pm' })];
      const plan = planFor(bag, goals);
      const day = careDay({ plan, items: bag, goals, dayIdx: 1, phase: 'pm', held: [] });
      expect(names(day.occasional)).toEqual(['маска']);
      expect(names(day.steps)).not.toContain('маска');
    },
  );
});

describe('сверенная этикетка', () => {
  afterEach(() => useCareLog.getState().clear());

  it('действует только для тех аллергий, с которыми сверяли', () => {
    const partial = { ...cleanser, compositionComplete: false };
    useCareLog.getState().confirmLabel('гель', ['Отдушка']);
    const { checkedLabels } = useCareLog.getState();
    const complete = (allergies: string[]) =>
      withCheckedLabels([partial], checkedLabels, allergies)[0].compositionComplete;
    expect(complete(['Отдушка'])).toBe(true);
    expect(complete(['Отдушка', 'Ланолин'])).toBe(false);
  });

  it('не прячет аллерген, который в составе виден', () => {
    const scented = item('крем', 'cream', ['Aqua', 'Parfum'], { compositionComplete: false });
    useCareLog.getState().confirmLabel('крем', ['Отдушка']);
    const items = withCheckedLabels([scented], useCareLog.getState().checkedLabels, ['Отдушка']);
    expect(heldBack(planFor(items, ['hydration'], ['Отдушка']), items)[0]?.why).toBe('allergen');
  });

  it('у каждого аккаунта свой журнал', () => {
    const { toggleStep, setOwner } = useCareLog.getState();
    toggleStep('2026-12-30', 'am', 'гель');
    setOwner('другой');
    expect(useCareLog.getState().days).toEqual({});
    toggleStep('2026-12-30', 'pm', 'крем');
    setOwner(null);
    expect(useCareLog.getState().days).toEqual({ '2026-12-30': { am: ['гель'] } });
    setOwner('другой');
    expect(useCareLog.getState().days).toEqual({ '2026-12-30': { pm: ['крем'] } });
    setOwner(null);
  });

  it('отметка ставится и снимается', () => {
    const { toggleStep } = useCareLog.getState();
    toggleStep('2026-12-30', 'am', 'гель');
    expect(useCareLog.getState().days['2026-12-30'].am).toEqual(['гель']);
    toggleStep('2026-12-30', 'am', 'гель');
    expect(useCareLog.getState().days['2026-12-30'].am).toEqual([]);
  });
});

describe('календарь и солнце', () => {
  it('неделя начинается с понедельника и считается по местному времени', () => {
    const wednesday = new Date(2026, 11, 30, 0, 30);
    expect(weekIndex(wednesday)).toBe(2);
    expect(weekDates(wednesday).map(dateKey)).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
    expect(weekIndex(new Date(2027, 0, 3))).toBe(6);
  });

  it('ступени УФ-индекса', () => {
    expect([0, 2.4, 3, 5.4, 6, 8, 11].map(uvLevel)).toEqual([
      'low',
      'low',
      'moderate',
      'moderate',
      'high',
      'veryHigh',
      'extreme',
    ]);
  });
});

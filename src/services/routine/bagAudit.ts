/**
 * Советы по своей полке: что с чем не ставить рядом и чего не хватает. Каждый совет — это
 * одно-два средства, пара слов и одно действие. Повтор ниацинамида или гиалуронки проблемой
 * не считаем: мешает коже только повтор кислот и ретиноидов.
 */
import type { CosmeticBagItem, ProductType } from '../../types';
import { isOccasionalType } from '../../data/goalSynergy';
import { classifyItem } from './ingredientTags';
import type { ActiveTag, MentorProfile } from './types';

export type AdviceKind =
  | 'spf'
  | 'cleanser'
  | 'retinoidAcid'
  | 'maskRetinoid'
  | 'peroxideRetinoid'
  | 'copperVitaminC'
  | 'vitaminCAcid'
  | 'twoAcids'
  | 'twoRetinoids'
  | 'expired'
  | 'pregnancyRetinoid'
  | 'pregnancyBha';

export type AdviceAction =
  | { kind: 'move'; item: CosmeticBagItem; to: 'am' | 'pm' }
  | { kind: 'shelf'; item: CosmeticBagItem }
  | { kind: 'archive'; item: CosmeticBagItem }
  | { kind: 'find'; type: ProductType };

export interface Advice {
  id: string;
  kind: AdviceKind;
  /** Важное стоит первым. */
  urgent: boolean;
  /** Средства, о которых речь: одно, два или ни одного. */
  items: CosmeticBagItem[];
  phase?: 'am' | 'pm';
  action: AdviceAction;
}

const ACIDS: readonly ActiveTag[] = ['aha', 'bha', 'enzyme'];

export function adviseBag(
  bag: readonly CosmeticBagItem[],
  profile: Pick<MentorProfile, 'pregnancy' | 'sensitivity'>,
  /** Цель выбрана: план сам разводит ретинол и кислоты по вечерам недели. */
  planned = false,
  now = new Date(),
): Advice[] {
  const active = bag.filter((item) => !item.archived && !item.isPlaceholder);
  const tags = new Map(active.map((item) => [item.id, classifyItem(item)]));
  const has = (item: CosmeticBagItem, ...wanted: ActiveTag[]) =>
    wanted.some((tag) => tags.get(item.id)!.includes(tag));
  const out: Advice[] = [];
  const add = (advice: Omit<Advice, 'id'>) => {
    const id = [advice.kind, ...advice.items.map((item) => item.id)].join(':');
    // Оба средства стоят и утром, и вечером — это один совет, а не два.
    if (!out.some((one) => one.id === id)) out.push({ ...advice, id });
  };
  /** Переносим только то, что стоит в одной половине дня; иначе откладываем на полку. */
  const part = (item: CosmeticBagItem, to: 'am' | 'pm'): AdviceAction =>
    item.timeOfDay === to || item.timeOfDay === 'both'
      ? { kind: 'shelf', item }
      : { kind: 'move', item, to };

  for (const item of active) {
    if (item.expiryDate && new Date(item.expiryDate) < now)
      add({ kind: 'expired', urgent: true, items: [item], action: { kind: 'archive', item } });
    if (!profile.pregnancy) continue;
    if (has(item, 'retinoid'))
      add({
        kind: 'pregnancyRetinoid',
        urgent: true,
        items: [item],
        action: { kind: 'shelf', item },
      });
    else if (has(item, 'bha'))
      add({ kind: 'pregnancyBha', urgent: false, items: [item], action: { kind: 'shelf', item } });
  }

  for (const phase of ['am', 'pm'] as const) {
    const items = active.filter((item) => item.timeOfDay === phase || item.timeOfDay === 'both');
    const retinoids = items.filter((item) => has(item, 'retinoid'));
    const acids = items.filter((item) => has(item, ...ACIDS) && !has(item, 'retinoid'));
    const peroxide = items.find((item) => has(item, 'benzoyl_peroxide'));
    const copper = items.find((item) => has(item, 'copper'));
    const vitaminC = items.find((item) => has(item, 'vitamin_c') && !has(item, 'copper'));
    const [retinoid] = retinoids;
    const [acid] = acids;

    if (retinoid && acid && !(planned && phase === 'pm')) {
      const mask = isOccasionalType(acid.productType);
      add({
        kind: mask ? 'maskRetinoid' : 'retinoidAcid',
        urgent: true,
        items: [retinoid, acid],
        phase,
        // Ретинол утром не ставят никогда, поэтому уступает кислота.
        action: phase === 'am' ? part(retinoid, 'pm') : { kind: 'shelf', item: acid },
      });
    }
    if (retinoid && peroxide)
      add({
        kind: 'peroxideRetinoid',
        urgent: true,
        items: [peroxide, retinoid],
        phase,
        action: phase === 'pm' ? part(peroxide, 'am') : part(retinoid, 'pm'),
      });
    if (copper && vitaminC)
      add({
        kind: 'copperVitaminC',
        urgent: false,
        items: [vitaminC, copper],
        phase,
        action: phase === 'pm' ? part(vitaminC, 'am') : part(copper, 'pm'),
      });
    if (profile.sensitivity === 'high' && vitaminC && acid && vitaminC.id !== acid.id)
      add({
        kind: 'vitaminCAcid',
        urgent: false,
        items: [vitaminC, acid],
        phase,
        action: { kind: 'shelf', item: acid },
      });
    if (retinoids.length > 1)
      add({
        kind: 'twoRetinoids',
        urgent: false,
        items: retinoids.slice(0, 2),
        phase,
        action: { kind: 'shelf', item: retinoids[1] },
      });
    // Кислота в умывалке смывается: повтором считаем только то, что остаётся на коже.
    const leftOn = acids.filter((item) => item.productType !== 'cleanser');
    if (leftOn.length > 1)
      add({
        kind: 'twoAcids',
        urgent: false,
        items: leftOn.slice(0, 2),
        phase,
        action: { kind: 'shelf', item: leftOn[1] },
      });

    if (
      phase === 'am' &&
      items.length > 0 &&
      !items.some(({ productType }) => productType === 'spf')
    )
      add({ kind: 'spf', urgent: true, items: [], phase, action: { kind: 'find', type: 'spf' } });
    if (items.length > 1 && !items.some(({ productType }) => productType === 'cleanser'))
      add({
        kind: 'cleanser',
        urgent: false,
        items: [],
        phase,
        action: { kind: 'find', type: 'cleanser' },
      });
  }
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent));
}

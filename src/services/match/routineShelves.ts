/**
 * «Уход целиком»: на каждый шаг — лента средств, из которой человек выбирает сам.
 *
 * Утро и вечер не повторяют друг друга. Очищение, тонер и крем, нужные дважды в день,
 * выбираются один раз и отмечены «утром и вечером», а вечеру достаётся своё: смыть SPF,
 * вечерняя сыворотка, маска. Шаг выпадает из повторов, только если вечером нужен другой
 * актив: витамин C утром и ретинол вечером — две разные сыворотки.
 *
 * Средства каждый раз новые (вкус, свежесть, случай — как в «Для вас»), одно средство не
 * встаёт на два шага, а то, что уже лежит в уходе, не предлагается.
 */
import { getGoalSlots, isHairType, ladderRank, type GoalSlot } from '../../data/goalSynergy';
import type { ActiveRequirementMode, CosmeticGoal, ProductType, UserProfile } from '../../types';
import { affinity, chance, freshness, type Signal } from '../interest/taste';
import type { Traces } from '../interest/interestStore';
import { activeStringsToTags } from '../routine/ingredientTags';
import { tagForActiveName, unwantedTags } from '../routine/scheduleEngine';
import type { ActiveTag } from '../routine/types';
import { isGoodPick } from './fitFirst';
import type { MatchDb } from './productDb';
import { toMatchProfileContext } from './profileContext';
import { brandOf, learnProducts, productFeatures, productIndex } from './recommend';
import { rankForStep, type RoutinePickOptions } from './routineBuilder';
import type { MatchProduct } from './types';

export type ShelfPhase = 'am' | 'pm' | 'weekly';

export interface ShelfSpec {
  id: string;
  phase: ShelfPhase;
  type: ProductType;
  /** Когда наносят: базовое средство — и утром, и вечером. */
  phases: ('am' | 'pm')[];
  actives: string[];
  activeMode: ActiveRequirementMode;
  /** Первый шаг вечера: масло, бальзам или мицеллярная вода. */
  remover?: boolean;
}

/** Строка плана: своя лента или напоминание «то же, что утром». */
export type PlanRow = { kind: 'shelf'; spec: ShelfSpec } | { kind: 'same'; spec: ShelfSpec };

export const SHELF_SIZE = 12;
/** Запас под дизлайки. */
const SPARE = 6;
/** Меньше — добираем средствами без нужного актива. */
const ENOUGH = 6;
/** Сколько лучших по поиску берём за раз и сколько раз идём глубже, если не набралось. */
const DEPTH = 90;
const ROUNDS = 3;

const REMOVER =
  /cleansing (oil|balm|butter|milk|water)|oil cleans|cleansing sherbet|micell|make[- ]?up remov|гидрофильн|мицелл|снятия макияжа/i;
const NOT_REMOVER = /wipe|towelette|салфет|oil[- ]?free/i;
const isRemover = ({ n }: MatchProduct): boolean => REMOVER.test(n) && !NOT_REMOVER.test(n);

/** Эссенция и ампула лежат на полке сывороток, узнать их можно только по имени. */
const NAMED: Partial<Record<ProductType, RegExp>> = {
  essence: /essence|эссенц/i,
  ampoule: /ampoule|ампул/i,
};

/** Полка каталога шире шага: рядом с кремами для лица лежат кремы для рук и шеи. */
const WRONG_NAME: Partial<Record<ProductType, RegExp>> = {
  cleanser: /wipe|towelette|салфет/i,
  toner: /serum|ampoule|сыворот|ампул/i,
  serum: /toner|tonic|\bpads?\b|mask|lash|wimpern|augen|brow|тонер|тоник|пэды|маска|ресниц|бров/i,
  ampoule: /toner|tonic|\bpads?\b|mask|тонер|тоник|пэды|маска/i,
  essence: /\bpads?\b|mask|пэды|маска/i,
  cream:
    /\b(eye|neck|hand|foot|body|lip)s?\b|augen|hände|fuß|körper|для (рук|ног|тела|шеи|губ)|вокруг глаз/i,
  mask: /\b(hand|foot|lip|hair)s?\b|для (рук|ног|волос|губ)/i,
};

/** Какие шаги нужны под цели. Запретное для человека не просим. */
export function planRoutine(
  goals: CosmeticGoal[],
  profile: Pick<UserProfile, 'pregnancy' | 'allergies'>,
): Record<ShelfPhase, PlanRow[]> {
  const unwanted = unwantedTags(Boolean(profile.pregnancy), profile.allergies);
  const allowed = (active: string) => {
    const tag = tagForActiveName(active);
    return !tag || !unwanted.has(tag);
  };
  const { required, optional } = getGoalSlots(goals);
  const slots = [...required, ...optional]
    .filter(({ productType }) => !isHairType(productType))
    .map((slot) => ({ ...slot, actives: slot.actives.filter(allowed) }))
    .sort((a, b) => ladderRank(a.productType) - ladderRank(b.productType));

  const spec = (slot: GoalSlot): ShelfSpec => ({
    id: `${slot.timeOfDay}:${slot.productType}`,
    phase: slot.timeOfDay,
    type: slot.productType,
    phases: [slot.timeOfDay],
    actives: slot.actives,
    activeMode: slot.activeMode,
  });
  const morning = new Map(
    slots
      .filter(({ timeOfDay }) => timeOfDay === 'am')
      .map((slot) => [slot.productType, spec(slot)]),
  );

  const evening = slots
    .filter(({ timeOfDay }) => timeOfDay === 'pm')
    .map((slot): PlanRow => {
      const same = morning.get(slot.productType);
      if (!same || slot.actives.some((active) => !same.actives.includes(active)))
        return { kind: 'shelf', spec: spec(slot) };
      same.phases = ['am', 'pm'];
      return { kind: 'same', spec: same };
    });

  return {
    am: [...morning.values()].map((value) => ({ kind: 'shelf', spec: value })),
    pm: [
      {
        kind: 'shelf',
        spec: {
          id: 'pm:remover',
          phase: 'pm',
          type: 'cleanser',
          phases: ['pm'],
          actives: [],
          activeMode: 'anyOf',
          remover: true,
        },
      },
      ...evening,
    ],
    weekly: [
      {
        kind: 'shelf',
        spec: {
          id: 'weekly:mask',
          phase: 'weekly',
          type: 'mask',
          phases: ['pm'],
          actives: [],
          activeMode: 'anyOf',
        },
      },
    ],
  };
}

/** Активы шага без повторов: «retinol» и «tretinoin» для человека одно и то же. */
export const shelfActiveTags = ({ actives }: ShelfSpec): ActiveTag[] => [
  ...new Set(activeStringsToTags(actives)),
];

export interface ShelfContext {
  db: MatchDb;
  goals: CosmeticGoal[];
  profile: UserProfile;
  traces: Traces;
  signals: readonly Signal[];
  seed: string;
  now: Date;
  /** Уже в уходе, на других шагах или в прошлой подборке этого шага. */
  exclude: ReadonlySet<string>;
  options?: RoutinePickOptions;
}

export interface ShelfPicks {
  slots: MatchProduct[];
  spare: MatchProduct[];
  /** С нужным активом подошло мало (`few`) или ничего (`none`): дальше просто хорошие. */
  exact: 'all' | 'few' | 'none';
}

export async function fillShelf(spec: ShelfSpec, context: ShelfContext): Promise<ShelfPicks> {
  const { db, goals, profile, traces, signals, seed, now, exclude, options = {} } = context;
  const seconds = Math.floor(now.getTime() / 1000);
  const { taste } = learnProducts(productIndex(db), traces, signals, seconds);
  const named = NAMED[spec.type];
  const wrong = WRONG_NAME[spec.type];

  const poolFor = (actives: string[], anyName = false): MatchProduct[] => {
    const ranked = rankForStep(
      db,
      spec.type,
      actives,
      toMatchProfileContext(profile),
      options,
      goals,
      spec.activeMode,
    ).filter(
      (product) =>
        !exclude.has(product.i) &&
        !traces[product.i]?.hidden &&
        !wrong?.test(product.n) &&
        (spec.type !== 'cleanser' || isRemover(product) === Boolean(spec.remover)),
    );
    return named && !anyName ? ranked.filter(({ n }) => named.test(n)) : ranked;
  };

  /** Порядок внутри одного захода: качество, вкус, новизна и немного случая. */
  const shuffled = (pool: MatchProduct[]): MatchProduct[] =>
    pool
      .map((product, index) => ({
        product,
        score:
          0.34 * (1 - index / DEPTH) +
          0.24 * affinity(productFeatures(product), taste) +
          0.34 * freshness(traces[product.i], seconds) +
          0.34 * chance(seed, product.i) +
          (product.img ? 0.16 : 0),
      }))
      .sort((a, b) => b.score - a.score || a.product.i.localeCompare(b.product.i))
      .map(({ product }) => product);

  const wanted = SHELF_SIZE + SPARE;
  const collect = async (pool: MatchProduct[], need: number): Promise<MatchProduct[]> => {
    const good: MatchProduct[] = [];
    let checked = 0;
    for (let from = 0; from < Math.min(pool.length, DEPTH * ROUNDS); from += DEPTH) {
      for (const product of shuffled(pool.slice(from, from + DEPTH))) {
        if (good.length >= need) return good;
        // Подходит редкое средство: ради запаса не держим телефон занятым.
        if (good.length >= SHELF_SIZE && checked > good.length * 3) return good;
        const sameBrand = good.filter((item) => brandOf(item) === brandOf(product)).length;
        if (sameBrand >= 2) continue;
        checked++;
        if (await isGoodPick(product, profile)) good.push(product);
      }
      // Полной ленты хватает: ради запаса в глубину каталога не идём.
      if (good.length >= SHELF_SIZE) break;
    }
    return good;
  };

  const exact = await collect(poolFor(spec.actives), wanted);
  const short = exact.length < ENOUGH && (spec.actives.length > 0 || Boolean(named));
  const more = short
    ? await collect(
        poolFor([], true).filter((product) => !exact.includes(product)),
        wanted - exact.length,
      )
    : [];
  const picks = [...exact, ...more];
  return {
    slots: picks.slice(0, SHELF_SIZE),
    spare: picks.slice(SHELF_SIZE),
    exact: !short || spec.actives.length === 0 ? 'all' : exact.length > 0 ? 'few' : 'none',
  };
}

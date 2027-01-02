/**
 * Карточка компонента для экрана, разбора и раздела «Компоненты». О тех, кого мы описали,
 * берём написанный текст; об остальных говорим коротко по назначению.
 */
import type { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { fetchIngredientCards } from '../cosingDataFetch';
import { getCustomKnowledgeCache } from '../customKnowledgeCache';
import { resolvePregnancyUiState } from '../pregnancySafety';
import { getRuIngredientDisplayName } from '../ruIngredientNames';
import { resolveSafetyTier } from '../safetyTier';
import { plainRole } from './plainRole';
import type { CardsFile, CareGoal, IngredientCard, Role } from './types';

export type CardLang = 'ru' | 'en';

const clean = (name: string): string =>
  name.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\*+$/, '');

const titleCase = (name: string): string =>
  name.length > 3 && name === name.toUpperCase()
    ? name.toLowerCase().replace(/(^|[\s/(-])\p{L}/gu, (part) => part.toUpperCase())
    : name.charAt(0).toUpperCase() + name.slice(1);

/** Ключ карточки по любому написанию; «Panthenol (Vitamin B5)» — тоже пантенол. */
function keyOf(file: CardsFile, names: readonly string[]): string | undefined {
  for (const name of names) {
    const full = clean(name);
    for (const key of [full, full.replace(/\s*\([^)]*\)/g, '').trim()]) {
      if (key in file.cards) return key;
      if (key in file.same) return file.same[key];
    }
  }
  return undefined;
}

const spellings = new WeakMap<CardsFile, Map<string, string[]>>();
function namesOf(file: CardsFile, key: string): string[] {
  let all = spellings.get(file);
  if (!all) {
    all = new Map();
    for (const [name, card] of Object.entries(file.same))
      all.set(card, [...(all.get(card) ?? []), name]);
    spellings.set(file, all);
  }
  return [key, ...(all.get(key) ?? [])];
}

function toCard(file: CardsFile, key: string, lang: CardLang, asked?: string): IngredientCard {
  const source = file.cards[key];
  const ru = lang === 'ru';
  const name = ru ? source.n : (source.en ?? titleCase(key));
  const label = titleCase(asked ?? key);
  return {
    id: key,
    name,
    inci: clean(label) === clean(name) ? null : label,
    role: source.r,
    goals: source.g ?? [],
    dose: source.d && (ru ? source.d : source.d.replace(',', '.').replace('до ', 'up to ')),
    what: ru ? source.w : source.e,
    how: ru ? source.h : undefined,
    why: ru ? source.u : undefined,
    caution: ru ? source.x : undefined,
    names: namesOf(file, key),
    written: true,
  };
}

export type Warning = 'pregnancyUnsafe' | 'pregnancyCaution' | 'banned' | 'restricted' | 'allergen';

/** О чём обязаны сказать: по реестру ЕС и правилам беременности, а не по тексту карточки. */
export function warningsFor(name: string, entry: IngredientDBEntry | null): Warning[] {
  const pregnancy = resolvePregnancyUiState(name, entry);
  const safety = entry ? resolveSafetyTier(entry) : 'unknown';
  return [
    ...(entry?.prohibitedFlag ? (['banned'] as const) : []),
    ...(!entry?.prohibitedFlag && safety === 'danger' ? (['restricted'] as const) : []),
    ...(pregnancy === 'unsafe' ? (['pregnancyUnsafe'] as const) : []),
    ...(pregnancy === 'caution' ? (['pregnancyCaution'] as const) : []),
    ...(entry?.allergenFlag ? (['allergen'] as const) : []),
  ];
}

/** Тексты, которые админ может заменить из приложения. */
type EditedText = Partial<
  Record<'descriptionRu' | 'descriptionEn' | 'mechanismRu' | 'mechanismEn', string>
>;

/** `plain` — короткая справка по назначению (из словаря интерфейса). */
export async function getIngredientCard(
  name: string,
  entry: IngredientDBEntry | null,
  lang: CardLang,
  plain: (role: Role) => string,
): Promise<IngredientCard> {
  const [file, custom] = await Promise.all([
    fetchIngredientCards(),
    getCustomKnowledgeCache().catch(() => null),
  ]);
  const names = [name, ...(entry ? [entry.name, ...entry.aliases] : [])];
  const key = keyOf(file, names);
  const role = plainRole(entry?.name ?? name, entry);
  const card: IngredientCard = key
    ? toCard(file, key, lang, name)
    : {
        id: clean(name),
        name: (lang === 'ru' && getRuIngredientDisplayName(clean(name))) || titleCase(name),
        inci: lang === 'ru' && getRuIngredientDisplayName(clean(name)) ? titleCase(name) : null,
        role,
        goals: [],
        what: plain(role),
        names: [clean(name)],
        written: false,
      };
  // Правка из админки важнее встроенного текста.
  const edited = (custom?.get(clean(name)) ?? (key ? custom?.get(key) : undefined)) as
    | EditedText
    | undefined;
  const what = lang === 'ru' ? edited?.descriptionRu : edited?.descriptionEn;
  const how = lang === 'ru' ? edited?.mechanismRu : edited?.mechanismEn;
  return {
    ...card,
    ...(what ? { what, written: true } : {}),
    ...(how ? { how } : {}),
  };
}

/** Всё, о чём написано: для раздела «Компоненты». */
export async function listIngredientCards(lang: CardLang): Promise<IngredientCard[]> {
  const file = await fetchIngredientCards();
  return Object.keys(file.cards)
    .map((key) => toCard(file, key, lang))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

const plainText = (text: string): string => text.toLowerCase().replaceAll('ё', 'е');

/** Говорят одним словом, а на этикетке другое. «BHA» в составе — вовсе стабилизатор масел. */
const SPOKEN: Record<string, string> = {
  bha: 'salicylic acid',
  вна: 'salicylic acid',
  aha: 'glycolic acid',
  pha: 'gluconolactone',
  'витамин с': 'ascorbic acid',
  'витамин c': 'ascorbic acid',
  'витамин е': 'tocopherol',
  'витамин e': 'tocopherol',
  'витамин а': 'retinol',
  'витамин a': 'retinol',
  'витамин b3': 'niacinamide',
  'витамин в3': 'niacinamide',
  'витамин b5': 'panthenol',
  'витамин в5': 'panthenol',
  гиалуронка: 'sodium hyaluronate',
  мицеллярка: 'polysorbate 20',
};

/** Поиск по карточкам: начало имени важнее середины, окончание слова не мешает. */
export function findCards(cards: readonly IngredientCard[], query: string): IngredientCard[] {
  const typed = plainText(query.trim());
  const asked = SPOKEN[typed] ?? typed;
  if (asked.length < 2) return [];
  const stem = /[а-я]$/.test(asked) && asked.length > 5 ? asked.slice(0, -2) : asked;
  return cards
    .flatMap((card) => {
      const places = [plainText(card.name), ...card.names].map((name) => {
        if (name.startsWith(stem)) return 0;
        return name.split(/[\s-]/).some((word) => word.startsWith(stem)) ? 1 : 9;
      });
      const place = Math.min(...places);
      return place < 9 ? [{ card, place }] : [];
    })
    .sort((a, b) => a.place - b.place || a.card.name.length - b.card.name.length)
    .map(({ card }) => card);
}

/** Описанные подробно: о них интересно читать, в отличие от загустителей. */
export const isActiveCard = (card: IngredientCard): boolean => card.goals.length > 0;

/** Описаны подробно, но выбирать средство ради них незачем: основа и технические вещества. */
const BACKGROUND = new Set([
  'propanediol',
  'petrolatum',
  'mannitol',
  'sodium lactate',
  'hydroxyacetophenone',
  'polysilicone-15',
  'nicotinyl alcohol',
  'dihydroxyacetone',
  'thioglycolic acid',
  'pumice',
]);

/** Настоящий актив: его сравнивают, проверяют на пару и добавляют в избранное. */
export const isKeyActive = (card: IngredientCard): boolean =>
  isActiveCard(card) && !BACKGROUND.has(card.id);

/** Роли раздела «Компоненты» в порядке показа. */
export const ACTIVE_ROLES: readonly Role[] = [
  'vitamin',
  'acid',
  'active',
  'peptide',
  'humectant',
  'lipid',
  'antioxidant',
  'extract',
  'oil',
  'ferment',
  'protein',
  'uv',
  'sorbent',
];

/** Цели из анкеты → цели карточек. */
export const CONCERN_GOALS: Record<string, CareGoal[]> = {
  acne: ['acne', 'sebum'],
  postacne: ['pigment', 'acne'],
  pigmentation: ['pigment'],
  pores: ['pores', 'sebum'],
  blackheads: ['pores'],
  oiliness: ['sebum'],
  dryness: ['hydration', 'barrier'],
  aging: ['wrinkles', 'firmness'],
  dullness: ['glow'],
  redness: ['redness', 'soothing'],
  rosacea: ['redness', 'soothing'],
  couperose: ['redness'],
  atopic: ['barrier', 'soothing'],
  perioral: ['soothing'],
  dark_circles: ['eyes'],
  puffiness: ['eyes'],
  hair_loss: ['growth'],
  dandruff: ['scalp'],
  oily_hair: ['scalp'],
  dry_hair: ['hair'],
  split_ends: ['hair'],
  seborrheic: ['scalp'],
};

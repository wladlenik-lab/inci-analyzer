/**
 * planUtils — локализация сообщений движка «Косметичка-наставник».
 *
 * Движок отдаёт i18n-ключи + сырые параметры (id целей, теги активов,
 * productType). Здесь параметры превращаются в человекочитаемые
 * локализованные строки ПЕРЕД интерполяцией — поэтому весь вывод
 * остаётся чисто i18n-ключами без захардкоженных текстов.
 */

import type { CosmeticGoal, ProductType } from '../../types';
import type { ActiveTag, PlanMessage, SlotReason } from '../../services/routine';
import { getProductTypeLabel } from '../../utils/translationUtils';

export type TranslateFn = (key: string, params?: Record<string, unknown>) => unknown;

/** Goal id → существующий i18n-ключ cosmeticBag.goal*. */
export const GOAL_LABEL_KEYS: Record<CosmeticGoal, string> = {
  antiaging: 'cosmeticBag.goalAntiaging',
  hydration: 'cosmeticBag.goalHydration',
  acne: 'cosmeticBag.goalAcne',
  brightening: 'cosmeticBag.goalBrightening',
  pore_minimizing: 'cosmeticBag.goalPoreMinimizing',
  barrier_repair: 'cosmeticBag.goalBarrierRepair',
  even_tone: 'cosmeticBag.goalEvenTone',
  soothing: 'cosmeticBag.goalSoothing',
  firming: 'cosmeticBag.goalFirming',
};

export function getGoalLabelKey(goal: string): string | null {
  return GOAL_LABEL_KEYS[goal as CosmeticGoal] ?? null;
}

export function translateGoal(t: TranslateFn, goal: string): string {
  const key = getGoalLabelKey(goal);
  if (!key) return goal;
  const res = t(key);
  return typeof res === 'string' ? res : goal;
}

/** Тег актива → cosmeticBag.mentor.actives.<tag>. */
export function translateActiveTag(t: TranslateFn, tag: string): string {
  const key = `cosmeticBag.mentor.actives.${tag}`;
  const res = t(key);
  return typeof res === 'string' && res !== key ? res : tag;
}

function translateCommaList(raw: string, map: (part: string) => string): string {
  return raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map(map)
    .join(', ');
}

/**
 * Локализация параметров движка:
 * - goals   → лейблы целей;
 * - actives → лейблы тегов активов;
 * - active  → один тег актива;
 * - type    → лейбл типа продукта.
 */
export function localizePlanParams(
  t: TranslateFn,
  params?: Record<string, string | number>,
): Record<string, string | number> | undefined {
  if (!params) return undefined;
  const out: Record<string, string | number> = { ...params };

  if (typeof out.goals === 'string' && out.goals.trim() !== '') {
    out.goals = translateCommaList(out.goals, (g) => translateGoal(t, g));
  }
  if (typeof out.actives === 'string' && out.actives.trim() !== '') {
    out.actives = translateCommaList(out.actives, (tag) => translateActiveTag(t, tag));
  }
  if (typeof out.active === 'string' && out.active.trim() !== '') {
    out.active = translateActiveTag(t, out.active);
  }
  if (typeof out.type === 'string' && out.type.trim() !== '') {
    out.type = getProductTypeLabel(t as (key: string) => unknown, out.type as ProductType);
  }
  // «раз/раза/раз» (EN time/times) по числу — русский склоняется, английский нет.
  if (typeof out.timesPerWeek === 'number') {
    const n = out.timesPerWeek;
    const m10 = n % 10;
    const m100 = n % 100;
    const cat =
      m10 === 1 && m100 !== 11
        ? 'one'
        : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)
          ? 'few'
          : 'many';
    const w = t(`cosmeticBag.mentor.timesWord.${cat}`);
    if (typeof w === 'string' && !w.includes('.')) out.timesWord = w;
  }

  return out;
}

/** Развернуть PlanMessage/SlotReason в готовую строку. */
export function resolvePlanText(
  t: TranslateFn,
  message: Pick<PlanMessage | SlotReason, 'key' | 'params'>,
): string {
  const params = localizePlanParams(t, message.params);
  const res = t(message.key, params);
  return typeof res === 'string' ? res : message.key;
}

/**
 * Имя карточки для показа. Дефолтное «Основная» и суффикс копии захардкожены в
 * сторе по-русски (они едут в персист и в облако), поэтому переводятся здесь, в
 * слое рендера. Один помощник на переключатель карточек и на шторку «Куда
 * добавить», иначе два отдельных резолвера разошлись бы по одному ключу.
 */
export function resolveCardDisplayName(t: TranslateFn, name: string): string {
  const COPY_SUFFIX_RU = '(копия)';
  if (name === 'Основная') return String(t('cosmeticBag.defaultCardName'));
  if (name.endsWith(` ${COPY_SUFFIX_RU}`)) {
    const base = name.slice(0, -(COPY_SUFFIX_RU.length + 1));
    return `${resolveCardDisplayName(t, base)} ${t('cosmeticBag.copySuffix')}`;
  }
  return name;
}

/** Как активы названы в готовых текстах схем, с любыми окончаниями. */
const ACTIVE_WORDS: Partial<Record<ActiveTag, RegExp>> = {
  retinoid: /ретин|адапален|retin|adapalene/i,
  bha: /салицил|\bBHA\b|salicyl/i,
  vitamin_c: /витамин\S*\s*[CС]|аскорбин|vitamin c|ascorb/i,
  niacinamide: /ниацинамид|niacinamide/i,
  azelaic: /азелаин|azelaic/i,
  centella: /центелл|мадекассосид|centella|madecassoside/i,
  peptide: /пептид|peptide/i,
  ceramide: /церамид|ceramide/i,
  hyaluronic: /гиалурон|hyaluron/i,
  panthenol: /пантенол|panthenol/i,
  arbutin: /арбутин|arbutin/i,
  tranexamic: /транексам|tranexam/i,
  zinc: /цинк|zinc/i,
  cholesterol: /холестерин|cholesterol/i,
};

/** Называет ли текст хотя бы один из этих активов. */
export const namesAnyActive = (text: string, tags: ReadonlySet<ActiveTag>): boolean =>
  [...tags].some((tag) => ACTIVE_WORDS[tag]?.test(text));

/**
 * Подписи для токенов, которыми Match объясняет карточку («Активы под цель»,
 * «Под ваши задачи»).
 *
 * Зачем отдельный резолвер: в `matchedConcerns`/`matched` лежит смесь словарей —
 * цели (`lines`), трейты каталога (`no-fragrance`), дескрипторы соответствия
 * (`dark spots`, `damaged barrier`) и ключи проблем из онбординга. Компоненты
 * рендерили их как есть, и в русский интерфейс протекал внутренний id:
 * «Активы под цель: no-fragrance», «Под ваши задачи: lines».
 *
 * Правило: показываем только то, что умеем назвать по-человечески. Токен без
 * подписи отбрасывается — сырой id хуже пустой строки, а строка целиком
 * скрывается, если назвать нечего.
 */
import { concernLabelStrict, type Lang } from '../../services/ingredientLabels';
import { goalLabelKey } from '../../services/match/query/refineQuery';

type Translator = (key: string, params?: Record<string, unknown>) => string;

/**
 * Словари i18n в порядке убывания специфики. Цель разбирает `goalLabelKey`:
 * лицевые живут в `match.quick.goals.*`, волосные — в `match.goals.<id>.title`.
 */
const KEY_BASES = ['match.traits', 'problems', 'concernLabels'] as const;

/** Подпись одного токена или null, если её нет ни в одном словаре. */
export function matchTokenLabel(t: Translator, lang: Lang, id: string): string | null {
  if (!id) return null;
  for (const key of [goalLabelKey(id), ...KEY_BASES.map((base) => `${base}.${id}`)]) {
    const value = t(key);
    // t() возвращает сам ключ при промахе — это и есть признак «нет перевода».
    if (value && value !== key) return value;
  }
  return concernLabelStrict(lang, id);
}

/**
 * Подписи списка токенов: без повторов, без токенов без подписи, не больше
 * `limit` штук (столько же показывали и раньше — строка однострочная).
 */
export function matchTokenLabels(
  t: Translator,
  lang: Lang,
  ids: readonly string[],
  limit = 3,
): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const label = matchTokenLabel(t, lang, id);
    if (label && !out.includes(label)) out.push(label);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Подпись токена из `matched` («Активы под цель»). Там лежат три разных
 * словаря: канонические INCI-имена, трейты каталога и шаг ухода за волосами в
 * виде `hc:hair_mask`.
 *
 * Шаг возвращает null намеренно: карточка и так рисует его отдельным чипом
 * («Шампунь»), а в строке про активы он звучал как «Активы под цель: Шампунь» —
 * это не актив, а дубль. Если кроме шага совпадений нет, строка скрывается и
 * вместо неё показываются чипы hero-активов.
 */
export function matchedTokenLabel(
  t: Translator,
  lang: Lang,
  token: string,
  displayInci: (inci: string) => string,
): string | null {
  if (!token) return null;
  if (token.startsWith('hc:')) return null;
  return matchTokenLabel(t, lang, token) ?? displayInci(token);
}

/** То же для списка: без повторов и не больше `limit` подписей. */
export function matchedTokenLabels(
  t: Translator,
  lang: Lang,
  tokens: readonly string[],
  displayInci: (inci: string) => string,
  limit = 3,
): string[] {
  const out: string[] = [];
  for (const token of tokens) {
    const label = matchedTokenLabel(t, lang, token, displayInci);
    if (label && !out.includes(label)) out.push(label);
    if (out.length >= limit) break;
  }
  return out;
}

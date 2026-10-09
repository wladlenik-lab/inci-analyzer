/**
 * reasonLabels — почему это средство попало в «Также вам может подойти».
 *
 * Отдельным файлом, а не экспортом из компонента: mixed exports ломают
 * fast-refresh в dev (на это и указывает правило react-refresh).
 *
 * `matched` у «похожих» — смесь словарей: классы активов («bha») и обычные
 * INCI-имена («niacinamide»). Первые берутся из того же резолвера, что и строки
 * в «Мэтче» (иначе один маркер на двух экранах получил бы два имени); вторые
 * называются тем же кураторским словарём, что и список состава
 * (getRuIngredientDisplayName: «niacinamide» → «Ниацинамид»), а если слова в
 * словаре нет — латиницей в верхнем регистре. Классы («bha», «retinoid»)
 * словарь возвращает как null, так что перевести не то он не может.
 * Маркер, который не назван ни так, ни так, отбрасывается: сырой внутренний id
 * в подборке хуже пустой строки.
 */
import { matchTokenLabel } from '../match/matchTokenLabel';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import type { MatchProduct } from '../../services/match/types';

/** Подпись `t()` — та же локальная форма, что в `matchTokenLabel` и секциях профиля. */
type Translator = (key: string, params?: Record<string, unknown>) => string;

export function reasonLabels(
  t: Translator,
  lang: 'ru' | 'en',
  product: MatchProduct,
  markers: readonly string[],
  limit = 2,
): string[] {
  const inci = new Set(product.ci);
  const out: string[] = [];
  for (const marker of markers) {
    const named = matchTokenLabel(t, lang, marker);
    const known = inci.has(marker) && /^[\da-z ,/.'-]+$/i.test(marker);
    const asIngredient = known
      ? (lang === 'ru' && getRuIngredientDisplayName(marker)) || marker.toUpperCase()
      : null;
    const label = named ?? asIngredient;
    if (label && !out.includes(label)) out.push(label);
    if (out.length >= limit) break;
  }
  return out;
}

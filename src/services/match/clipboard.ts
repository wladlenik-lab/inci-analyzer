import type { MatchProduct } from './types';
import { copyToClipboard } from '../telegram/miniApp';

/**
 * clipboard.ts — «скопировать название средства» вместо ссылок на покупку.
 *
 * Почему это главное действие карточки: гиперссылку на магазин мы имели у 14
 * карточек из 1427, а цену наблюдали в тот же день, когда собирали кураст.
 * Показывать их выборочно — значит врать про остальные карточки (фидбек
 * 13.10.2026: «цены совершенно не соответствуют действительности, а ссылок нет
 * почти нигде»). Решение «либо на все, либо нигде» — нигде, а человеку даётся
 * ровная строка «бренд + название + объём», по которой средство находится на
 * любой полке за два тапа.
 */

/** Строка для поиска: «COSRX The Retinol 0.1 Cream 50 мл». */
export function productSearchTitle(p: MatchProduct, language: 'ru' | 'en'): string {
  const base = `${p.b ?? ''} ${p.n ?? ''}`.replace(/\s+/g, ' ').trim();
  const pack = (p.face?.offers ?? []).find((o) => o.package?.quantity > 0)?.package;
  if (!pack) return base;
  const unit = language === 'ru' ? (pack.unit === 'ml' ? 'мл' : 'г') : pack.unit;
  return `${base} ${pack.quantity} ${unit}`;
}

/**
 * Копирование с фолбэком на выделение: в WebView без Clipboard API отказ должен
 * быть виден человеку, а не проглщен тостом «скопировано».
 */
export async function copyProductTitle(
  p: MatchProduct,
  language: 'ru' | 'en',
): Promise<{ ok: boolean; text: string }> {
  const text = productSearchTitle(p, language);
  const ok = await copyToClipboard(text);
  return { ok, text };
}

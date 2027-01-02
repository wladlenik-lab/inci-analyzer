/**
 * Похож ли скопированный текст на состав средства.
 *
 * Кнопка «Вставить» сразу запускает разбор, поэтому промах дорог: человек
 * увидел бы «анализ» переписки или адреса. Требуем список и хотя бы два слова,
 * которые в составах встречаются постоянно.
 */
const TYPICAL =
  /\b(?:aqua|water|glycerin|glycol|sodium|potassium|extract|oil|oxide|acid|alcohol|parfum|fragrance|dimethicone|cetyl|cetearyl|stearate|tocopher\w*|panthenol|niacinamide|phenoxyethanol|carbomer|xanthan|gum|butter|citrate|hyaluron\w*|ceramide|betaine|glucoside|sulfate|allantoin|silica|sorbate|benzoate)\b|вода|глицерин|экстракт|масло|кислот|пантенол|ниацинамид|гиалурон|диметикон|отдушк|парфюм/gi;

const MIN_PARTS = 3;
const MIN_TYPICAL = 2;
const MAX_LENGTH = 20_000;

export function looksLikeComposition(text: string): boolean {
  if (text.length > MAX_LENGTH) return false;
  const parts = text
    .split(/[,;•·\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 1);
  if (parts.length < MIN_PARTS) return false;
  // В обычном предложении между запятыми стоят целые фразы, в составе — названия.
  const short = parts.filter((part) => part.length <= 70 && part.split(/\s+/).length <= 6).length;
  return short / parts.length >= 0.7 && (text.match(TYPICAL)?.length ?? 0) >= MIN_TYPICAL;
}

/** Текст из буфера обмена или null, если браузер его не отдал. */
export async function readClipboard(): Promise<string | null> {
  try {
    if (typeof navigator.clipboard?.readText !== 'function') return null;
    return (await navigator.clipboard.readText()).trim();
  } catch {
    return null;
  }
}

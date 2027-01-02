/**
 * Что прочиталось в поле состава ещё до разбора: сколько имён известны и какие,
 * похоже, набраны с опечаткой. Исправление предлагаем, но сами не подставляем.
 */
import { normalizeIngredientName } from '../data/ingestRegistry';
import { splitInci, stripInciHeader } from '../utils/inciParser';
import { resolveIngredients, suggestIngredient } from './cosingResolver';

export interface UnreadName {
  /** Как набрано: по этой строке имя ищется в тексте. */
  raw: string;
  fix?: string;
}

export interface LabelReading {
  total: number;
  unread: UnreadName[];
}

const asOnLabel = (name: string): string =>
  name.toLowerCase().replace(/(^|[\s/(-])\p{L}/gu, (start) => start.toUpperCase());

/** Справочник должен быть загружен (loadCosingData). */
export function readLabel(text: string): LabelReading {
  const names = splitInci(stripInciHeader(text))
    .map((raw) => ({ raw, name: normalizeIngredientName(raw) }))
    .filter(({ name }) => name.length > 2);
  const unread = names
    .filter(({ name }) => resolveIngredients([name]).size === 0)
    .map(({ raw, name }) => {
      const [first, second] = suggestIngredient(name, 2);
      // Две одинаково близкие догадки: какая верна, решает человек, а не мы.
      const sure = first && first.distance !== second?.distance;
      return { raw, ...(sure && { fix: asOnLabel(first.entry.name) }) };
    });
  return { total: names.length, unread };
}

export const applyFix = (text: string, { raw, fix }: UnreadName): string =>
  fix ? text.replace(raw, fix) : text;

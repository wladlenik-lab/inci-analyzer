/**
 * Разметка карточек компонентов в `data/ingredients/*.md`:
 *
 *   === niacinamide                     — INCI-имя
 *   также: nicotinamide, vitamin b3     — другие написания и близкие формы
 *   роль: vitamin
 *   цели: sebum, pores, pigment
 *   доза: 2-5 %
 *   важно: …                            — если есть о чём предупредить
 *   en: Vitamin B3 | Calms oil, …       — имя и короткий текст по-английски
 *   # Ниацинамид
 *   Что это.
 *
 *   Как работает.
 *
 *   Зачем в уходе.
 *
 * У основы (эмоленты, консерванты и прочее) абзац один.
 */
import { CARE_GOALS, ROLES, type CardSource, type CareGoal, type Role } from './types';

export interface CardDraft {
  key: string;
  same: string[];
  card: CardSource;
  where: string;
}

/** По запятой с пробелом: в «1,2-hexanediol» запятая — часть имени. */
const list = (text: string | undefined): string[] =>
  (text ?? '')
    .split(/,\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

export function parseCards(text: string, file: string): CardDraft[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/^=== /m)
    .slice(1)
    .map((block) => {
      const [header, ...rest] = block.split('\n');
      const key = header.trim().toLowerCase();
      const where = `${file}: ${key}`;
      const fields: Record<string, string> = {};
      while (rest.length > 0 && !rest[0].startsWith('# ')) {
        const line = rest.shift()!;
        const colon = line.indexOf(':');
        if (!line.trim()) continue;
        if (colon < 0) throw new Error(`${where}: непонятная строка «${line}»`);
        fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
      }
      const title = rest.shift();
      if (!title) throw new Error(`${where}: нет имени`);
      const [what = '', how, why, ...extra] = rest
        .join('\n')
        .split(/\n\s*\n/)
        .map((part) => part.trim().replace(/\s*\n\s*/g, ' '))
        .filter(Boolean);
      if (extra.length > 0) throw new Error(`${where}: лишние абзацы`);

      const role = fields['роль'] as Role;
      if (!ROLES.includes(role)) throw new Error(`${where}: нет роли «${role}»`);
      const goals = list(fields['цели']) as CareGoal[];
      for (const goal of goals)
        if (!CARE_GOALS.includes(goal)) throw new Error(`${where}: нет цели «${goal}»`);
      const english = fields.en ?? '';
      const bar = english.indexOf('|');
      return {
        key,
        where,
        same: list(fields['также']).map((name) => name.toLowerCase()),
        card: {
          n: title.slice(2).trim(),
          r: role,
          ...(goals.length > 0 ? { g: goals } : {}),
          ...(fields['доза'] ? { d: fields['доза'] } : {}),
          w: what,
          ...(how ? { h: how } : {}),
          ...(why ? { u: why } : {}),
          ...(fields['важно'] ? { x: fields['важно'] } : {}),
          ...(bar > 0 ? { en: english.slice(0, bar).trim() } : {}),
          e: english.slice(bar + 1).trim(),
        },
      };
    });
}

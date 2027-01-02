import ALIASES from '../../data/product-aliases.json';

const aliases = ALIASES as Record<string, string>;

/** Склеенные дубли: код убранной карточки ведёт на оставленную, ссылки и «Хочу» живы. */
export const currentId = (id: string): string => aliases[id] ?? id;

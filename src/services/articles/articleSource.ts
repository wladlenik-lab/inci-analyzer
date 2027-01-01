/**
 * Вся разметка статей в `data/articles/*.md`. Формат нарочно простой, чтобы текст
 * писался и правился как текст:
 *
 *   === product:<id средства>            — о средстве
 *   === ingredient:<ключ> <обложка>      — о компоненте
 *   === myth:<ключ> <обложка>            — так же howto: и story:
 *   теги: niacinamide, ceramide np       — по желанию
 *   # Заголовок
 *   Вступление одной строкой.
 *
 *   Абзацы через пустую строку.
 */
import { ARTICLE_KINDS, type ArticleKind } from './types';

export interface ArticleDraft {
  kind: ArticleKind;
  key: string;
  cover?: string;
  tags: string[];
  title: string;
  lead: string;
  body: string[];
  /** Для сообщений об ошибке. */
  where: string;
}

const isKind = (value: string): value is ArticleKind =>
  (ARTICLE_KINDS as readonly string[]).includes(value);

export function parseArticles(text: string, file: string): ArticleDraft[] {
  const drafts: ArticleDraft[] = [];
  const blocks = text.replace(/\r\n/g, '\n').split(/^=== /m).slice(1);
  for (const block of blocks) {
    const [header, ...rest] = block.split('\n');
    const [address, cover] = header.trim().split(/\s+/);
    const colon = address.indexOf(':');
    const kind = address.slice(0, colon);
    const key = address.slice(colon + 1);
    const where = `${file}: ${address}`;
    if (!isKind(kind) || !key) throw new Error(`${where}: непонятный заголовок`);
    const tagLine = rest[0]?.startsWith('теги:') ? rest.shift() : undefined;
    const paragraphs = rest
      .join('\n')
      .split(/\n\s*\n/)
      .map((part) => part.trim())
      .filter(Boolean);
    const [titleLine = '', ...leadLines] = (paragraphs.shift() ?? '').split('\n');
    if (!titleLine.startsWith('# ')) throw new Error(`${where}: нет заголовка`);
    drafts.push({
      kind,
      key,
      cover,
      tags: (tagLine ?? '')
        .replace('теги:', '')
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
      title: titleLine.slice(2).trim(),
      lead: leadLines.join(' ').trim(),
      body: paragraphs.map((part) => part.replace(/\s*\n\s*/g, ' ')),
      where,
    });
  }
  return drafts;
}

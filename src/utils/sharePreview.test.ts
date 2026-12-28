import { describe, expect, it } from 'vitest';
import { decodeSharePreview, encodeSharePreview, type SharePreview } from './sharePreview';

const preview = (patch: Partial<SharePreview> = {}): SharePreview => ({
  id: 'abc',
  title: 'Сыворотка',
  score: 8,
  withheld: false,
  date: '2026-12-28',
  ...patch,
});
const open = (query: string) => decodeSharePreview(new URLSearchParams(query).get('p'));
/** Так ссылки собирались раньше: они уже разосланы и обязаны открываться. */
const legacy = (value: unknown) =>
  `?p=${btoa(unescape(encodeURIComponent(JSON.stringify(value))))}`;

describe('карточка разбора в ссылке', () => {
  it('любой заголовок и балл доезжают без искажений', () => {
    for (const title of ['Сыворотка', 'Крем для лица', 'Солнцезащитное средство', 'Шампунь 2в1 ✨'])
      for (let score = 0; score <= 10; score++) {
        const sent = preview({ title, score, id: `id-${score}` });
        expect(open(`?p=${encodeSharePreview(sent)}`)).toEqual(sent);
        expect(open(legacy(sent))).toEqual(sent);
      }
  });

  it('скрытый балл остаётся скрытым, даже если его вписали в ссылку', () => {
    expect(open(legacy(preview({ score: 9, withheld: true })))?.score).toBeNull();
  });

  it.each([
    ['объект вместо заголовка', { ...preview(), title: { a: 1 } }],
    ['без заголовка', { score: 5 }],
  ])('мусор в ссылке не роняет страницу: %s', (_name, value) => {
    expect(open(legacy(value))).toBeNull();
  });

  it('балл вне шкалы не показывается, испорченная ссылка даёт null', () => {
    expect(open(legacy({ ...preview(), score: 99 }))?.score).toBeNull();
    expect(open('?p=%%%')).toBeNull();
    expect(open('')).toBeNull();
  });
});

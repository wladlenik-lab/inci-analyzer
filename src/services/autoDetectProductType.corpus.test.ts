/**
 * Корпусный тест автоопределения формы: 78 реальных средств из
 * `data/products-seed.json` с человеческой разметкой категории.
 *
 * Зачем он существует: до 07.10.2026 детектор решал ФОРМУ по наличию активов
 * (список «сыворотка» весил 2, список «крем» — 1) и угадывал тип в 35% случаев,
 * называя сывороткой 19 чужих средств — включая все четыре крема и оба шампуня.
 * Каждый последующий рефактор скоринга теперь обязан держать планку, а не
 * «вроде работает».
 */
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import type { ProductType } from '../types';
import { autoDetectProductType } from './autoDetectProductType';
import { QA_MATRIX } from '../data/qaBrandMatrix';

interface SeedProduct {
  id: string;
  brand: string;
  name: string;
  categories: string[];
  inci: string[];
}

const seed = JSON.parse(readFileSync('data/products-seed.json', 'utf8')) as {
  products: SeedProduct[];
};

const HAIR_TYPES: ProductType[] = [
  'shampoo',
  'conditioner',
  'hair_mask',
  'hair_oil',
  'hair_serum',
  'leave_in',
  'scalp_care',
  'scalp_scrub',
  'hair_spf',
];

/**
 * Что мы засчитываем как верный ответ. Разрешены только пары, которые
 * различимы по этикетке рынка, а не «любой тип рядом»: тонер/эссенция и
 * сыворотка/ампула/эссенция — один и тот же оставляющий уход, разные только
 * по маркетингу; а вот крем вместо тоника — уже ошибка формы.
 */
const ACCEPTS: Record<string, ProductType[]> = {
  toner: ['toner', 'essence', 'ampoule'],
  serum: ['serum', 'essence', 'ampoule'],
  cream: ['cream'],
  'face cream': ['cream', 'eye_cream'],
  spf: ['spf'],
  cleanser: ['cleanser'],
  mask: ['mask'],
  pads: ['pads'],
  hair: HAIR_TYPES,
};

const declared = seed.products.map((p) => p.categories[0]);
const unmapped = [...new Set(declared.filter((c) => !ACCEPTS[c]))];

function verdict(p: SeedProduct): { got: ProductType; ok: boolean } {
  const got = autoDetectProductType(p.inci.join(', '), `${p.brand} ${p.name}`);
  return { got, ok: (ACCEPTS[p.categories[0]] ?? []).includes(got) };
}

describe('autoDetectProductType — матрица 93 реальных средств', () => {
  it('не предлагает уверенно чужой тип: только свой или честный other', () => {
    const wrong: string[] = [];
    for (const product of QA_MATRIX) {
      const got = autoDetectProductType(product.inci, `${product.brand} ${product.name}`);
      if (got !== product.categoryId && got !== 'other') {
        wrong.push(`${product.id}: ${product.categoryId} → ${got}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe('autoDetectProductType — корпус из 78 курированных средств', () => {
  it('разметка корпуса целиком покрыта словарём засчёта', () => {
    // Без этого тест молча игнорировал бы новые категории средств.
    expect(unmapped).toEqual([]);
  });

  it('угадывает форму как минимум в 60% корпуса', () => {
    const results = seed.products.map(verdict);
    const hit = results.filter((r) => r.ok).length;
    const rate = Math.round((hit / seed.products.length) * 100);
    const byType = new Map<string, string[]>();
    for (const p of seed.products) {
      const r = verdict(p);
      if (r.ok) continue;
      const key = `${p.categories[0]} → ${r.got}`;
      byType.set(key, [...(byType.get(key) ?? []), `${p.brand} ${p.name}`]);
    }
    // Числа видны в выводе: регрессия формы должна быть заметна глазами, а не
    // только красным assert'ом через полгода.
    console.info(
      `точность ${hit}/${seed.products.length} = ${rate}%\n` +
        [...byType.entries()]
          .sort((a, b) => b[1].length - a[1].length)
          .map(([k, v]) => `  ${k} (${v.length}): ${v.join(' | ')}`)
          .join('\n'),
    );
    expect(rate).toBeGreaterThanOrEqual(60);
  });

  it('«вечная сыворотка» не возвращается: не больше 4 ложных serum', () => {
    // Исторический отказ: 19 из 51 ошибок приходились на serum. Цифра 4 —
    // потолок по остаточной неоднозначности (листовые маски без слова «mask»
    // в названии различить по этикетке нельзя), а не разрешение ошибаться.
    const wrongSerum = seed.products
      .map((p) => ({ p, r: verdict(p).got }))
      .filter(({ p, r }) => r === 'serum' && !ACCEPTS[p.categories[0]].includes('serum'));
    const names = wrongSerum.map(({ p }) => `${p.categories[0]}: ${p.name}`);
    expect(names.length, `ложные сыворотки: ${names.join(', ')}`).toBeLessThanOrEqual(4);
  });

  it('кремы остаются кремами, очищение — очищением, пэды — пэдами', () => {
    // Категории, где форма называется этикеткой прямо и промах = баг детектора.
    for (const cat of ['cream', 'face cream', 'cleanser', 'spf', 'pads', 'hair']) {
      const pool = seed.products.filter((p) => p.categories[0] === cat);
      const missed = pool.filter((p) => !verdict(p).ok).map((p) => `${p.brand} ${p.name}`);
      expect(missed, `категория «${cat}»`).toEqual([]);
    }
  });
});

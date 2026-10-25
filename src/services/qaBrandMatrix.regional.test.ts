import { readFileSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import { buildProfileAnalysisContext } from './profileContextAnalysis';
import { sortActions } from './productActions';
import { autoDetectProductType } from './autoDetectProductType';
import { ALL_PRODUCT_TYPES } from '../constants/categories';
import type { UserProfile } from '../types';

/**
 * Региональный инвариант (P2 кампании «90 средств»).
 *
 * Одно и то же средство продаётся в трёх регионах, и этикетка печатается на трёх
 * независимых доменах: сайт бренда, база вроде INCIDecoder, локальный ритейлер.
 * Если публикации согласованы (реестр `qa/corpus/regional.json` собран гейтом
 * containment ≥0.90 / overlap ≥0.70 из qa-second-source.ts), разбор обязан выдать
 * одинаковый тип, одинаковые топ-оси и одинаковый балл. Расхождение означает одно
 * из двух: либо движок чувствителен к порядку/хвосту списка, либо публикация
 * на самом деле другая. И то, и другое — дефект, который надо видеть текстом
 * расхождения, а не молчаливым «почти совпало».
 *
 * Тест не подгоняется под результат: если инвариант падает, он падает красным с
 * диффом токенов, и правится в слое-источнике (как D-15…D-29), а не ожиданием.
 */

const profile = {
  skinType: 'combination',
  sensitivity: 'medium',
  pregnancy: false,
  strictMode: false,
  concerns: [],
  allergies: [],
  hairConcerns: [],
  language: 'ru',
  showUnknownIngredients: true,
  concentrationUnit: 'percent',
  showConflicts: true,
  theme: 'system',
} as unknown as UserProfile;

interface Region {
  host: string;
  url: string;
  kind: string;
  inci: string;
}

interface RegionalRecord {
  id: string;
  brand: string;
  name: string;
  categoryId: string;
  regions: Region[];
}

function loadRecords(): RegionalRecord[] {
  const file = path.resolve('qa/corpus/regional.json');
  try {
    const json = JSON.parse(readFileSync(file, 'utf8')) as { records?: RegionalRecord[] };
    return json.records ?? [];
  } catch {
    return [];
  }
}

const records = loadRecords();
const byId = new Map(ALL_PRODUCT_TYPES.map((type) => [type.id, type]));

async function run(record: RegionalRecord, region: Region) {
  const sub = byId.get(record.categoryId);
  expect(sub, `${record.id}: неизвестный тип ${record.categoryId}`).toBeDefined();
  return analyzeProductWithRouter({
    rawComposition: region.inci,
    productType: sub!,
    profile,
    profileContext: buildProfileAnalysisContext(profile),
    productName: record.name,
  });
}

function topAxes(result: Awaited<ReturnType<typeof run>>): string[] {
  return sortActions(result.productProfile?.actions ?? [])
    .slice(0, 5)
    .map((action) => action.axis as string);
}

function diffTokens(left: string, right: string): string {
  const a = left.split(',').map((token) => token.trim());
  const b = right.split(',').map((token) => token.trim());
  const only = (x: string[], y: string[]) => x.filter((token) => !y.includes(token));
  return `только в первом: ${only(a, b).join(' | ') || '—'}; только во втором: ${only(b, a).join(' | ') || '—'}`;
}

describe('Региональные публикации одного средства дают одинаковый разбор', () => {
  it('реестр существует и содержит ≥2 записи', () => {
    // Если реестра нет — тест не «зелёный по умолчанию», а честно сообщает,
    // что инвариант нечем проверить.
    expect(
      records.length,
      'qa/corpus/regional.json пуст: собери его через npx tsx scripts/qa-regional-probe.ts',
    ).toBeGreaterThan(1);
  });

  for (const record of records) {
    it(`${record.id}: ${record.regions.map((region) => region.host).join(' / ')}`, async () => {
      const runs = await Promise.all(record.regions.map((region) => run(record, region)));

      const [first, ...rest] = runs;
      for (const [index, other] of rest.entries()) {
        const region = record.regions[index + 1]!;
        expect(other.productType, `${record.id}: ${region.host} вернул другой тип`).toBe(
          first.productType,
        );
        expect(topAxes(other), `${record.id}: ${region.host} — другие топ-оси`).toEqual(
          topAxes(first),
        );
        expect(
          other.overallScore,
          `${record.id}: ${region.host} — балл ${other.overallScore} против ${first.overallScore} (${diffTokens(
            record.regions[0]!.inci,
            region.inci,
          )})`,
        ).toBe(first.overallScore);
      }

      // Автоопределение типа тоже обязано быть устойчивым к региональной записи:
      // баннер на вводе обещает пользователю один и тот же тип.
      const detected = record.regions.map((region) =>
        autoDetectProductType(region.inci, `${record.brand} ${record.name}`),
      );
      expect(
        new Set(detected).size,
        `${record.id}: автоопреждение разошлось: ${detected.join(' / ')}`,
      ).toBe(1);
    }, 120_000);
  }
});

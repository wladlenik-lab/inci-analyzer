/**
 * Согласованность манифеста скоринга с тем, что анализаторы реально отдают.
 *
 * Манифест — это контракт: по нему читают «какие измерения формируют оценку».
 * Аудит на реальных средствах показал три класса расхождений, из-за которых
 * полоски в UI переставали объяснять итог:
 *   • измерение даёт часть балла, а строки шкалы нет (dht у hair_serum — 18 %,
 *     activeGentleness+hydration у eye_cream — 35 %, siliconeBalance у
 *     conditioner — 15 %, uvAntioxidant у hair_oil — 10 %);
 *   • список dimensions устарел относительно анализаторов (hair_mask и
 *     scalp_scrub отдают по 4 и 5 шкал, а манифест знал про 3 и 4);
 *   • имена измерений в манифестве и scale.id разошлись (`protein` показывают
 *     как `hair_strength`, `scarPrevention` — как `pih_prevention`).
 * Тест проверяет контракт живым прогоном анализаторов, а не совпадением
 * манифеста с самим собой (как делал calibration.test.ts).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { ANALYZER_SCORING_MANIFEST, scaleIdsFor } from './analyzerManifest';
import { QA_PRODUCTS } from '../../data/qaProducts';
import { loadCosingData } from '../cosingLoader';
import type { Subcategory, UserProfile } from '../../types';

const profile = {
  skinType: 'combination',
  concerns: [],
  pregnancy: false,
  sensitivity: 'medium',
  language: 'ru',
  hairType: 'wavy',
  hairPorosity: 'medium',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: false,
  hairConcerns: [],
  allergies: [],
} as unknown as UserProfile;

interface Run {
  analyzerId: string;
  inci: string;
  ids: string[];
  weights: (number | undefined)[];
}

// Все доступные реальные средства типа: расхождение может проявиться только на
// одном средстве (условные строки шкал).
const productsByType = new Map<string, string[]>();
for (const p of QA_PRODUCTS) {
  const list = productsByType.get(p.typeId) ?? [];
  list.push(p.inci);
  productsByType.set(p.typeId, list);
}

const runs: Run[] = [];
/** analyzerId → id шкал, найденные хотя бы на одном средстве. */
const observedIds = new Map<string, Set<string>>();

const subFor = (analyzerId: string, family: string): Subcategory => ({
  id: analyzerId,
  title: analyzerId,
  description: '',
  icon: 'x',
  type: family === 'hair' ? 'hair' : 'face',
});

beforeAll(async () => {
  await loadCosingData();
  for (const entry of ANALYZER_SCORING_MANIFEST.filter((e) => e.family !== 'legacy')) {
    for (const inci of productsByType.get(entry.analyzerId) ?? []) {
      const r = await analyzeProductWithRouter({
        rawComposition: inci,
        productType: subFor(entry.analyzerId, entry.family),
        profile,
      });
      const scales = (r.scales ?? []).filter((s) => s.id !== 'overall');
      runs.push({
        analyzerId: entry.analyzerId,
        inci,
        ids: scales.map((s) => s.id),
        weights: scales.map((s) => s.weight),
      });
      const seen = observedIds.get(entry.analyzerId) ?? new Set<string>();
      for (const id of scales.map((s) => s.id)) seen.add(id);
      observedIds.set(entry.analyzerId, seen);
    }
  }
}, 240_000);

const setDiff = (a: string[], b: string[]) =>
  [...new Set(a)].filter((x) => !new Set(b).has(x)).sort();

describe('манифест скоринга ↔ фактические измерения', () => {
  it('каждый тип проверен хотя бы на одном реальном средстве', () => {
    // Санити: тест не должен «пройти» на пустом наборе.
    expect(new Set(runs.map((r) => r.analyzerId)).size).toBeGreaterThanOrEqual(21);
  });

  it('список dimensions точно совпадает с показанными шкалами', () => {
    const byId = new Map(ANALYZER_SCORING_MANIFEST.map((e) => [e.analyzerId, e]));
    const drift: string[] = [];
    for (const run of runs) {
      const entry = byId.get(run.analyzerId)!;
      const notDeclared = setDiff(run.ids, entry.dimensions);
      const notShown = setDiff(entry.dimensions, run.ids);
      if (notDeclared.length || notShown.length) {
        drift.push(
          `${run.analyzerId} [${run.inci.slice(0, 28)}…]: не в манифесте=[${notDeclared.join(',')}], не показано=[${notShown.join(',')}]`,
        );
      }
    }
    expect(drift).toEqual([]);
  });

  it('каждое измерение с весом имеет видимую шкалу', () => {
    const invisible: string[] = [];
    for (const entry of ANALYZER_SCORING_MANIFEST.filter((e) => e.family !== 'legacy')) {
      const shown = observedIds.get(entry.analyzerId);
      if (!shown) continue;
      const keys = [...new Set(entry.modes.flatMap((m) => Object.keys(m.weights)))].filter((k) =>
        entry.modes.some((m) => (m.weights[k] ?? 0) > 0),
      );
      for (const key of keys) {
        for (const scaleId of scaleIdsFor(entry, key)) {
          if (!shown.has(scaleId)) invisible.push(`${entry.analyzerId}: ${key} → ${scaleId}`);
        }
      }
      // Манифест не должен ссылаться на шкалу, которой нет в самом списке.
      for (const key of keys) {
        for (const scaleId of scaleIdsFor(entry, key)) {
          if (!entry.dimensions.includes(scaleId))
            invisible.push(`${entry.analyzerId}: scaleIds.${key} → ${scaleId} вне dimensions`);
        }
      }
    }
    expect(invisible).toEqual([]);
  });

  /**
   * Если анализатор проставил шкалам веса — они обязаны быть у всех шкал и в
   * сумме давать единицу. Иначе часть базового балла не видна ни в одной
   * полоске (так было у hair_serum с DHT: 18 % Treatment-режима не имели
   * строки на экране).
   */
  it('сумма весов показанных шкал равна 1 (невидимых слагаемых нет)', () => {
    const broken: string[] = [];
    for (const run of runs) {
      const withWeight = run.weights.filter((w): w is number => typeof w === 'number');
      if (withWeight.length === 0) continue;
      if (withWeight.length < run.ids.length) {
        broken.push(
          `${run.analyzerId}: вес есть только у ${withWeight.length} шкал из ${run.ids.length}`,
        );
        continue;
      }
      const sum = withWeight.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 1) > 0.05)
        broken.push(`${run.analyzerId}: сумма весов показанных шкал = ${sum.toFixed(2)}`);
    }
    expect(broken).toEqual([]);
  });
});

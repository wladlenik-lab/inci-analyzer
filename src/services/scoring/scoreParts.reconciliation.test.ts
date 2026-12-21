/**
 * Разбор балла на РЕАЛЬНЫХ средствах: строки «Как сложился балл» обязаны
 * складываться в тот числовой итог, который видит пользователь.
 *
 * Проверяется вся QA-выборка (лицо + волосы), потому что цепочка длинная:
 * универсальный скорер → его потолки → wash-off по типу → safetyCap анализатора
 * → калибровка по доказательности → округление в 10-балльную
 * шкалу. Потеря любого шага даёт ровно тот рассинхрон, который аудит нашёл в
 * 19 из 64 прогонов. Профиль (беременность/аллергии) в цепочке не участвует:
 * он добавляет предупреждения, но не слагаемые балла.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { analyzeProductWithRouter } from '../ProductAnalyzerRouter';
import { analyzeProductLocally } from '../localAnalysisService';
import { QA_PRODUCTS } from '../../data/qaProducts';
import { loadCosingData } from '../cosingLoader';
import type { AnalysisResult, Subcategory, UserProfile } from '../../types';

const profile = {
  skinType: 'combination',
  concerns: [],
  pregnancy: false,
  sensitivity: 'medium',
  language: 'ru',
  hairType: 'wavy',
  curlType: '2b',
  scalpType: 'normal',
  hairThickness: 'medium',
  colorTreated: false,
  hairConcerns: [],
  allergies: [],
} as unknown as UserProfile;

const results: Array<{ type: string; name: string; r: AnalysisResult }> = [];

beforeAll(async () => {
  await loadCosingData();
  for (const p of QA_PRODUCTS) {
    const productType: Subcategory = {
      id: p.typeId,
      title: p.name,
      description: '',
      icon: 'x',
      type: [
        'shampoo',
        'conditioner',
        'hair_mask',
        'hair_oil',
        'hair_serum',
        'leave_in',
        'scalp_care',
        'hair_spf',
        'styling',
        'scalp_scrub',
      ].includes(p.typeId)
        ? 'hair'
        : 'face',
    };
    const r = await analyzeProductWithRouter({
      rawComposition: p.inci,
      productType,
      profile,
    });
    results.push({ type: p.typeId, name: `${p.brand} ${p.name}`, r });
  }
}, 300_000);

const sumPoints = (r: AnalysisResult) =>
  Math.round((r.scoreParts ?? []).reduce((a, p) => a + p.points, 0) * 10) / 10;

describe('разбор балла на реальных составах', () => {
  it('проверены и специализированные типы, и legacy-фолбэк', () => {
    expect(results.length).toBeGreaterThanOrEqual(50);
    expect(results.filter(({ r }) => r.scoreParts?.length).length).toBeGreaterThan(40);
  });

  it('строки разбора складываются ровно в показанный балл', () => {
    const broken = results
      .filter(({ r }) => r.scoreParts && r.scoreParts.length > 0)
      .filter(({ r }) => sumPoints(r) !== r.overallScore)
      .map(
        ({ name, r }) =>
          `${name}: Σ=${sumPoints(r)} показанный=${r.overallScore} строки=[${(r.scoreParts ?? [])
            .map((p) => `${p.id}:${p.points}`)
            .join(', ')}]`,
      );
    expect(broken).toEqual([]);
  });

  it('нигде не осталось неучтённого шага расчёта', () => {
    const leaked = results
      .filter(({ r }) => (r.scoreParts ?? []).some((p) => p.id === 'unaccounted'))
      .map(
        ({ name, r }) =>
          `${name}: ${(r.scoreParts ?? []).find((p) => p.id === 'unaccounted')?.points}`,
      );
    expect(leaked).toEqual([]);
  });

  it('у каждого специализированного типа есть базовая строка', () => {
    const missing = results
      .filter(({ r }) => r.scoreParts && r.scoreParts.length > 0)
      .filter(({ r }) => !r.scoreParts?.some((p) => p.id === 'base'))
      .map(({ name }) => name);
    expect(missing).toEqual([]);
  });

  it('ENG-10: blanket wash-off скидка удалена — строки washOff больше нет', () => {
    // Мягкость моющей системы уже учитывается в universalScore; отдельный
    // множитель ×0.82 наказывал очищение как класс (детская умывалка ниже
    // силиконового праймера) и удалён.
    for (const type of ['shampoo', 'conditioner', 'hair_mask', 'cleanser']) {
      const sample = results.find(({ r, type: t }) => t === type && r.scoreParts?.length);
      expect(
        sample?.r.scoreParts?.some((p) => p.id === 'washOff'),
        `${type} всё ещё содержит строку washOff`,
      ).toBe(false);
    }
  });

  /**
   * Оффлайн-ветка (ручной ввод без профильного контекста, карточка каталога,
   * ComparisonScreen) считается другим сервисом и с другим набором шагов —
   * разбор обязан сходиться и там.
   */
  it('локальная (offline/каталожная) ветка тоже раскладывается в свой итог', async () => {
    const broken: string[] = [];
    for (const p of QA_PRODUCTS.slice(0, 15)) {
      const r = await analyzeProductLocally(p.inci, p.typeId, `${p.brand} ${p.name}`, profile);
      const parts = r.scoreParts ?? [];
      const sum = Math.round(parts.reduce((a, x) => a + x.points, 0) * 10) / 10;
      if (parts.length === 0) broken.push(`${p.name}: нет разбора`);
      else if (sum !== r.overallScore)
        broken.push(
          `${p.name}: Σ=${sum} итог=${r.overallScore} [${parts.map((x) => `${x.id}:${x.points}`).join(', ')}]`,
        );
      else if (parts.some((x) => x.id === 'unaccounted')) broken.push(`${p.name}: неучтённый шаг`);
    }
    expect(broken).toEqual([]);
  });
});

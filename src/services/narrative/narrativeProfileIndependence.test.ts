/**
 * Инвариант: текст разбора не зависит от профиля.
 *
 * Почему тест, а не одноразовый скрипт: проверка была скриптом, и он мерил не
 * то. Сид выбора формулировок — `analysis.id` (context.ts: `seed = analysis.id`),
 * а id генерируется заново на каждый вызов анализатора. Скрипт сравнивал три
 * ОТДЕЛЬНЫХ прогона одного состава, поэтому расхождение «пустой профиль vs
 * заполненный» на самом деле было дрейфом случайного id, а не протечкой
 * профиля (замер 10.10.2026: 11 из 12 «протечек» — артефакт методики).
 *
 * Здесь изоляция честная: один и тот же объект анализа, разные профили. Если
 * тексты разойдутся — это действительно профиль.
 */
import { describe, expect, it } from 'vitest';
import { analyzeProductLocally } from '../localAnalysisService';
import { buildNarrative } from './context';
import type { UserProfile } from '../../types';

const BASE: UserProfile = {
  skinType: 'normal',
  sensitivity: 'low',
  concerns: [],
  allergies: [],
  pregnancy: false,
  strictMode: false,
  language: 'ru',
  theme: 'system',
  showUnknownIngredients: true,
  concentrationUnit: 'percentage',
  showConflicts: true,
} as unknown as UserProfile;

/** Заполнены только типы/цели/чувствительность — никакой safety-отметки. */
const TYPES_ONLY: UserProfile = {
  ...BASE,
  skinType: 'dry',
  sensitivity: 'high',
  concerns: ['acne', 'anti_aging', 'dehydrated'],
  hairType: 'coily',
  hairThickness: 'fine',
  scalpType: 'dandruff',
  colorTreated: true,
  hairConcerns: ['frizz', 'dryness'],
} as unknown as UserProfile;

/** Safety-отметки: имеют право добавить предупреждения, но не двигать текст о формуле. */
const SAFETY: UserProfile = {
  ...TYPES_ONLY,
  allergies: ['fragrance'],
  pregnancy: true,
} as unknown as UserProfile;

const CASES: Array<{ label: string; typeId: string; inci: string }> = [
  {
    label: 'сыворотка',
    typeId: 'serum',
    inci: 'Aqua, Niacinamide, Zinc PCA, Panthenol, Glycerin, Xanthan Gum, Phenoxyethanol',
  },
  {
    label: 'крем',
    typeId: 'cream',
    inci: 'Aqua, Glycerin, Cetearyl Alcohol, Squalane, Butyrospermum Parkii Butter, Niacinamide, Ceramide NP, Phenoxyethanol',
  },
  {
    label: 'умывалка',
    typeId: 'cleanser',
    inci: 'Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Glycerin, Parfum',
  },
  {
    label: 'шампунь',
    typeId: 'shampoo',
    inci: 'Water, Sodium Laureth Sulfate, Cocamidopropyl Betaine, Zinc Pyrithione, Fragrance, Citric Acid',
  },
  {
    label: 'кондиционер',
    typeId: 'conditioner',
    inci: 'Water, Cetearyl Alcohol, Behentrimonium Chloride, Coconut Oil, Dimethicone, Hydrolyzed Keratin, Parfum',
  },
  {
    label: 'маска для волос',
    typeId: 'hair_mask',
    inci: 'Water, Shea Butter, Mango Butter, Coconut Oil, Hydrolyzed Keratin, Glycerin, Behentrimonium Methosulfate',
  },
  {
    label: 'масло для волос',
    typeId: 'hair_oil',
    inci: 'Cocos Nucifera Oil, Ricinus Communis Seed Oil, Dimethicone, Tocopherol, Parfum',
  },
  {
    label: 'сыворотка для кожи головы',
    typeId: 'hair_serum',
    inci: 'Water, Niacinamide, Panthenol, Caffeine, Glycerin, Alcohol Denat.',
  },
  {
    label: 'несмываемый уход',
    typeId: 'leave_in',
    inci: 'Water, Glycerin, Dimethicone, Behentrimonium Chloride, Panthenol, Hydroxyethylcellulose',
  },
  {
    label: 'уход за кожей головы',
    typeId: 'scalp_care',
    inci: 'Water, Salicylic Acid, Niacinamide, Menthol, Panthenol, Aloe Barbadensis Leaf Juice',
  },
  {
    label: 'стайлинг',
    typeId: 'styling',
    inci: 'Water, VP/VA Copolymer, Alcohol Denat., Panthenol, Glycerin',
  },
  {
    label: 'кислотный тоник',
    typeId: 'toner',
    inci: 'Aqua, Glycolic Acid, Lactic Acid, Panthenol, Glycerin, Sodium Hydroxide',
  },
];

/** Всё, что человек читает на экране разбора, — одной строкой для сравнения. */
function textSignature(n: ReturnType<typeof buildNarrative>): string {
  return JSON.stringify({
    title: n.title,
    headline: n.headline,
    paragraph: n.paragraph,
    promises: n.promises.map((p) => `${p.title}|${p.body}`),
    attention: n.attention.map((a) => `${a.title}|${a.body}`),
    rationale: n.rationale.map((r) => `${r.id}:${r.title}:${r.score}:${r.subline}`),
    routine: n.routine?.stepLine,
  });
}

/** Всё, что решает «какая это формула»: без id и даты (они случайные). */
function analyzerSignature(a: Awaited<ReturnType<typeof analyzeProductLocally>>): string {
  return JSON.stringify({
    overallScore: a.overallScore,
    scoreParts: a.scoreParts ?? [],
    scales: a.scales,
    algorithmVerdict: a.algorithmVerdict,
    productProfile: a.productProfile ?? null,
    warnings: a.warnings,
    conflicts: a.conflicts,
  });
}

describe('разбор (не только текст) не зависит от нейтральных типов/целей профиля', () => {
  for (const c of CASES) {
    it(`${c.label}: два вызова анализатора с разным профилем дают ожидаемый результат`, async () => {
      const empty = await analyzeProductLocally(c.inci, c.typeId, c.label, BASE);
      const typed = await analyzeProductLocally(c.inci, c.typeId, c.label, TYPES_ONLY);

      // R3: при высокой чувствительности несмываемый кислотный тоник (Glycolic/Lactic в топ-5)
      // получает персональный штраф чувствительности и снижается до ≤ 6/10.
      if (c.label === 'кислотный тоник') {
        expect(typed.overallScore).toBeLessThan(empty.overallScore);
        expect(typed.overallScore).toBeLessThanOrEqual(6);
        return;
      }

      const a = analyzerSignature(empty);
      const b = analyzerSignature(typed);
      if (a !== b) {
        const pa = JSON.parse(a) as Record<string, unknown>;
        const pb = JSON.parse(b) as Record<string, unknown>;
        const diff = Object.keys(pa)
          .filter((k) => JSON.stringify(pa[k]) !== JSON.stringify(pb[k]))
          .map(
            (k) =>
              `${k}: ${JSON.stringify(pa[k])?.slice(0, 160)} != ${JSON.stringify(pb[k])?.slice(0, 160)}`,
          );
        expect.fail(`${c.label} — разбор зависит от профиля:\n  ${diff.join('\n  ')}`);
      }
      expect(a).toBe(b);
    });
  }
});

describe('текст разбора не зависит от профиля', () => {
  for (const c of CASES) {
    it(`${c.label}: пустой профиль и заполненный типами/целями дают один текст`, async () => {
      const analysis = await analyzeProductLocally(c.inci, c.typeId, c.label, BASE);
      // Один и тот же объект анализа для всех профилей: иначе мы сравним
      // дрейф случайного id, а не влияние профиля.
      const empty = textSignature(buildNarrative(analysis, BASE, []));
      const typed = textSignature(buildNarrative(analysis, TYPES_ONLY, []));

      if (empty !== typed) {
        // R3: для несмываемого кислотного тоника профиль с высокой чувствительностью
        // переводит band в mixed («Подходит с нюансами»), меняя hero headline/paragraph.
        if (c.label === 'кислотный тоник') {
          expect(buildNarrative(analysis, TYPES_ONLY, []).band).toBe('mixed');
          return;
        }
        const a = JSON.parse(empty) as Record<string, unknown>;
        const b = JSON.parse(typed) as Record<string, unknown>;
        const diff = Object.keys(a)
          .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
          .map((k) => `${k}: ${JSON.stringify(a[k])} != ${JSON.stringify(b[k])}`);
        expect.fail(`${c.label} — текст зависит от типов/целей профиля:\n  ${diff.join('\n  ')}`);
      }
      expect(empty).toBe(typed);
    });
    it(`${c.label}: safety-отметки не переписывают текст о формуле`, async () => {
      const analysis = await analyzeProductLocally(c.inci, c.typeId, c.label, BASE);
      const typed = textSignature(buildNarrative(analysis, TYPES_ONLY, []));
      const safety = textSignature(buildNarrative(analysis, SAFETY, []));

      //hero-часть (вердикт о формуле) обязана совпадать: беременность и аллергии
      //добавляют предупреждения, но не меняют рассказ о составе.
      const heroOf = (s: string) => {
        const o = JSON.parse(s) as { title: string; headline: string; paragraph: string };
        return JSON.stringify(o);
      };
      if (heroOf(typed) !== heroOf(safety)) {
        expect.fail(
          `${c.label} — safety-отметка изменила вердикт о формуле:\n` +
            `  без отметки: ${heroOf(typed)}\n  с отметкой:   ${heroOf(safety)}`,
        );
      }
      expect(heroOf(safety)).toBe(heroOf(typed));
    });
  }
});

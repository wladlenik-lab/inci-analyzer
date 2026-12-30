/**
 * relatedProducts.ts — «что ещё посмотреть» к найденному средству.
 *
 * Две разные вещи, которые пользователь просит одним словом «похожее»:
 *  • similar — АНАЛОГИ: тот же шаг ухода и похожая задача, но другой бренд/цена.
 *    Именно их удобно сравнивать кнопкой «сравнить» рядом с найденным.
 *  • pairs — В ПАРУ: следующий шаг рутины (после умывалки — тоник/сыворотка,
 *    после сыворотки — крем) и, отдельно, SPF к кислотам и ретиноидам — это не
 *    «апселл», а гигиена: ретиноиды и AHA/BHA без SPF — ровно та же причина,
 *    по которой о них говорит наставник в Косметичке.
 *
 * Теги активов берём из той же классификации, что и движок рутины
 * (classifyInciList), поэтому поиск и наставник не могут разойтись во мнениях.
 */
import type { GoalResult } from '../goalEngine';
import type { MatchProduct, MatchProfileContext } from '../types';
import type { HairSubCategory, MatchCategoryId } from '../productsCompile';
import { classifyInciList } from '../../routine/ingredientTags';
import { matchProductType } from '../routineBuilder';
import { byScore, demandOf, recommendable, toGoalResult, type Scored } from './searchProducts';
import { compactOf } from './parseMatchQuery';

/** Полный путь ключа в translations: `t()` не додумывает префикс, и сокращённый
 *  ключ вылезает в UI как есть (от этого сторожит тест в i18n-key-coverage). */
export type PairReasonKey = 'match.search.pair.nextStep' | 'match.search.pair.protect';

export interface PairSuggestion {
  reasonKey: PairReasonKey;
  result: GoalResult;
}

export interface RelatedOutcome {
  similar: GoalResult[];
  pairs: PairSuggestion[];
}

/** Лицевые шаги: что логично идёт дальше. */
const NEXT_FACE_STEPS: Partial<Record<MatchCategoryId, MatchCategoryId[]>> = {
  cleanser: ['toner', 'serum', 'cream'],
  exfoliant: ['toner', 'serum', 'cream', 'spf'],
  toner: ['serum', 'cream'],
  serum: ['cream', 'spf'],
  cream: ['spf'],
  mask: ['cream'],
  pads: ['serum', 'cream'],
  spf: ['cleanser'],
};

/** Волосы: следующий шаг внутри своего подтипа. */
const NEXT_HAIR_STEPS: Partial<Record<HairSubCategory, HairSubCategory[]>> = {
  shampoo: ['conditioner', 'hair_mask'],
  conditioner: ['leave_in', 'hair_oil'],
  hair_mask: ['conditioner'],
  hair_oil: ['shampoo'],
  hair_serum: ['conditioner'],
  leave_in: ['shampoo'],
  scalp: ['shampoo', 'conditioner'],
  styling: ['shampoo'],
};

/** Активы, после которых SPF обязателен, а не «желательно». */
const SUN_REQUIRED = ['retinoid', 'aha', 'bha', 'vitamin_c'] as const;

const priceOf = (p: MatchProduct): number | undefined => {
  const prices = (p.face?.offers ?? [])
    .map((o) => o.price?.value)
    .filter((v): v is number => typeof v === 'number' && v > 0);
  return prices.length ? Math.min(...prices) : undefined;
};

const shared = (a: Set<string>, b: Set<string>): string[] => [...a].filter((t) => b.has(t));

/**
 * Аналоги: та же роль/шаг, другой бренд, сопоставимая цена; скоринг по общим
 * активам и по общим «для чего» (cf), чтобы «аналог» не оказывался случайным
 * товаром с той же полки.
 */
function similarScore(
  anchor: MatchProduct,
  p: MatchProduct,
  anchorActives: Set<string>,
  pActives: Set<string>,
): number {
  const categoryOverlap = p.c.filter((c) => anchor.c.includes(c)).length;
  if (categoryOverlap === 0) return 0;
  let score = 18 * categoryOverlap;
  if (anchor.face && p.face && p.face.role === anchor.face.role) score += 12;
  if (anchor.hc && p.hc === anchor.hc) score += 10;
  score += 7 * Math.min(3, shared(anchorActives, pActives).length);
  if (anchor.cf?.length && p.cf?.length) {
    score += 4 * Math.min(3, anchor.cf.filter((t) => p.cf!.includes(t)).length);
  }
  score += compactOf(p.b) !== compactOf(anchor.b) ? 10 : -4;
  const [pa, pp] = [priceOf(anchor), priceOf(p)];
  if (pa && pp) {
    const ratio = pp / pa;
    if (ratio > 3 || ratio < 0.33) score -= 14;
  } else if (Math.abs(p.t - anchor.t) > 1) {
    score -= 8;
  }
  return score + (p.q ?? 60) / 30 + (p.pop ?? 0) / 60;
}

interface PairWish {
  cat?: MatchCategoryId;
  hair?: HairSubCategory;
  reasonKey: PairReasonKey;
}

function wantedPairs(anchor: MatchProduct, actives: Set<string>): PairWish[] {
  const out: PairWish[] = [];
  if (anchor.c.includes('hair')) {
    for (const hair of NEXT_HAIR_STEPS[anchor.hc ?? 'shampoo'] ?? []) {
      out.push({ hair, reasonKey: 'match.search.pair.nextStep' });
    }
    return out;
  }
  for (const cat of NEXT_FACE_STEPS[anchor.c[0]] ?? []) {
    // SPF при кислотах/ретиноидах — не «следующий шаг», а защита (см. ниже).
    // Без этого отдельная причина никогда не доживает до своего слота:
    // тот же самый крем закрывается более ранним пожеланием, и ровно для
    // кислотного средства человек видит мягкое «обычно берут вместе» там,
    // где мы обязаны сказать «без этого нельзя».
    if (cat === 'spf' && SUN_REQUIRED.some((t) => actives.has(t)) && !anchor.c.includes('spf')) {
      continue;
    }
    out.push({ cat, reasonKey: 'match.search.pair.nextStep' });
  }
  if (SUN_REQUIRED.some((t) => actives.has(t)) && !anchor.c.includes('spf')) {
    out.push({ cat: 'spf', reasonKey: 'match.search.pair.protect' });
  }
  return out;
}

function fitsWish(p: MatchProduct, want: PairWish): boolean {
  if (want.hair) return p.c.includes('hair') && p.hc === want.hair;
  return !p.c.includes('hair') && p.c.includes(want.cat as MatchCategoryId);
}

export function relatedProducts(
  products: MatchProduct[],
  anchor: MatchProduct,
  profile: MatchProfileContext,
  limit = 3,
): RelatedOutcome {
  const { eligible } = recommendable(products, profile);
  const anchorActives = new Set(classifyInciList(anchor.ci, anchor.n, matchProductType(anchor)));
  // Классификатор гоняет по INCI регулярками — кэшируем результат на один вызов.
  const cache = new Map<string, Set<string>>();
  const activesOf = (p: MatchProduct): Set<string> => {
    const hit = cache.get(p.i);
    if (hit) return hit;
    const next = new Set(classifyInciList(p.ci, p.n, matchProductType(p)));
    cache.set(p.i, next);
    return next;
  };

  // Дешёвый отбор по категории и пересечению INCI: полный скоринг регулярками
  // делаем максимум для 40 карточек, а не для всего каталога.
  const anchorCi = new Set(anchor.ci);
  const pool = eligible
    .filter((p) => p.i !== anchor.i && p.c.some((c) => anchor.c.includes(c)))
    .map((p) => ({ p, overlap: p.ci.filter((n) => anchorCi.has(n)).length }))
    .sort((a, b) => b.overlap - a.overlap || (b.p.q ?? 0) - (a.p.q ?? 0))
    .slice(0, 40);

  const of = (p: MatchProduct, score: number): Scored => ({
    product: p,
    score,
    // У «похожих» нет запроса, против которого надо мерить соответствие: весь
    // скор здесь — это похожесть на якорь (в неё уже входят качество и
    // востребованность), а bonus считаем той же формулой, что в searchProducts,
    // чтобы процент совпадения в «Сравнить» совпадал с карточкой.
    relevance: score,
    bonus: (p.q ?? 60) / 25 + demandOf(p) / 60 + (p.face ? 6 : 0),
    matched: shared(anchorActives, activesOf(p)),
    matchedConcerns: (anchor.cf ?? []).filter((t) => p.cf?.includes(t)),
    matchedTraits: [],
    originVerified: true,
    signals: 1,
    hits: 1,
  });

  const similar = pool
    .map(({ p }) => of(p, similarScore(anchor, p, anchorActives, activesOf(p))))
    .filter((s) => s.score > 20)
    .sort(byScore);

  const seen = new Set<string>([anchor.i, ...similar.map((s) => s.product.i)]);
  const pairs: PairSuggestion[] = [];
  for (const want of wantedPairs(anchor, anchorActives)) {
    const best = eligible
      .filter((p) => !seen.has(p.i) && fitsWish(p, want))
      .map((p) =>
        of(
          p,
          (p.q ?? 60) / 20 +
            (p.pop ?? 0) / 40 +
            (p.face ? 4 : 0) +
            2 * shared(anchorActives, activesOf(p)).length,
        ),
      )
      .sort(byScore)[0];
    if (!best) continue;
    seen.add(best.product.i);
    pairs.push({ reasonKey: want.reasonKey, result: toGoalResult(best) });
  }

  return {
    // Второй параметр — goals, а не index: передавать функцию напрямую в map
    // значит скормить ей индекс массива как «запрошенную цель».
    similar: similar.slice(0, limit).map((x) => toGoalResult(x)),
    pairs,
  };
}

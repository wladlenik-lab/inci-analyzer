import { allergyExcludes, type GoalResult } from './goalEngine';
import type { MatchProduct, MatchProfileContext } from './types';
import {
  DEFAULT_FACE_INTENT,
  type FaceIntent,
  type FaceRole,
  type RetailOffer,
  type FaceGoal,
} from './faceTypes';
import { fresh } from './curatedCatalog';
import { RU_TO_EN_INGREDIENT } from '../ruIngredientNames';

export const FACE_WEIGHTS = {
  fit: 45,
  tolerance: 20,
  value: 15,
  popularity: 15,
  retailer: 5,
} as const;
const ROLES: Record<FaceGoal, FaceRole> = {
  basic: 'moisturizer',
  dryness: 'moisturizer',
  // Жирный блеск закрывает дневной уход, а не «лечение»: матирующий крем —
  // это всё ещё moisturizer, а не кислотный treatment (иначе шаг требовал бы
  // кератолитиков там, где человек просил «не жирниться»).
  shine: 'moisturizer',
  breakouts: 'treatment',
  blackheads: 'treatment',
  redness: 'moisturizer',
  marks: 'treatment',
  lines: 'treatment',
  sun: 'sunscreen',
};
export type FaceExclusion = 'coverage' | 'safety' | 'budget' | 'retailer' | 'offers';
export interface FaceRanking {
  eligible: GoalResult[];
  supporting: GoalResult[];
  checkOffers: GoalResult[];
  excluded: Record<FaceExclusion, number>;
}

export function pricePer100(o: RetailOffer): number | undefined {
  return o.price && o.package.quantity > 0 ? (o.price.value * 100) / o.package.quantity : undefined;
}

/** Confidence-adjusted customer satisfaction, never a claim about clinical outcomes. */
export function popularityPoints(offer: RetailOffer, now: number, prior = 4): number {
  let points = 0;
  const observed = offer.rating;
  if (observed && fresh(observed.source, 90, now)) {
    const { value, scale, count, scope } = observed.value;
    if (scale > 0 && count > 0) {
      const n = Math.min(count, 5000);
      const adjusted = (((n * value) / scale) * 5 + 50 * prior) / (n + 50);
      // Pooled reviews remain customer-experience evidence, at half strength.
      // They must never masquerade as reviews of this exact reformulation.
      const scopeWeight = scope === 'variant' ? 1 : 0.5;
      points +=
        ((10 * Math.max(0, (adjusted - 3) / 2) * Math.log1p(n)) / Math.log1p(5000)) * scopeWeight;
    }
  }
  if (offer.bestseller && fresh(offer.bestseller.source, 90, now)) points += 5;
  return Math.min(15, points);
}

function retailerPrior(
  products: MatchProduct[],
  offer: RetailOffer,
  role: FaceRole,
  now: number,
): number {
  const ratings = products
    .filter((p) => p.face?.role === role)
    .flatMap((p) => p.face?.offers ?? [])
    .filter((o) => o.retailer === offer.retailer && o.rating && fresh(o.rating.source, 90, now))
    .map((o) => (o.rating!.value.value / o.rating!.value.scale) * 5);
  return ratings.length >= 5 ? ratings.reduce((a, b) => a + b, 0) / ratings.length : 4;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-zа-яё0-9]/gi, '');
/**
 * Аллергия профиля — жёсткое исключение. Русское написание переводится в INCI
 * ('отдушка'→parfum), а нераспознанная кириллическая аллергия НЕ считается
 * безопасной: лучше не показать товар, чем показать то, на что у пользователя
 * реакция. Используется и в quick-подборе, и в поиске по строке запроса.
 */
export function allergyBlocked(product: MatchProduct, allergies: string[] = []): boolean {
  if (allergyExcludes(product, allergies)) return true;
  const names = [...product.ci, ...(product.face?.rawInci ?? [])].map(norm);
  const aliases: Record<string, string> = {
    'tea tree oil': 'melaleuca alternifolia',
    'green tea extract': 'camellia sinensis',
    'aloe vera': 'aloe',
    отдушка: 'parfum',
    отдушки: 'parfum',
  };
  return allergies.some((a) => {
    const raw = a.trim().toLowerCase();
    const translated = aliases[raw] ?? RU_TO_EN_INGREDIENT[raw];
    // Ask for a recognizable INCI declaration instead of silently clearing an unknown allergy.
    if (/[а-яё]/i.test(raw) && !translated) return true;
    const key = norm(aliases[translated] ?? translated ?? raw);
    if (key.length < 3) return true;
    return (
      allergyExcludes(product, [translated ?? raw]) ||
      names.some((n) => n.includes(key) || key.includes(n))
    );
  });
}

export function rankFaceProducts(
  products: MatchProduct[],
  intent: FaceIntent,
  profile: MatchProfileContext,
  now = Date.now(),
  roleOverride?: FaceRole,
): FaceRanking {
  const out: FaceRanking = {
    eligible: [],
    supporting: [],
    checkOffers: [],
    excluded: { coverage: 0, safety: 0, budget: 0, retailer: 0, offers: 0 },
  };
  const role = roleOverride ?? ROLES[intent.goal];
  const candidates: GoalResult[] = [];
  const reactive = profile.sensitivity === 'high' || intent.reactive === 'yes';
  for (const product of products) {
    const face = product.face;
    if (
      !face ||
      !face.complete ||
      face.role !== role ||
      (intent.category && !product.c.includes(intent.category))
    )
      continue;
    const support = face.support.find((s) => s.goal === intent.goal);
    if (!support) {
      out.excluded.coverage++;
      continue;
    }
    const retinoid = product.ci.some((n) =>
      /\b(retinol|retinal|retinaldehyde|retinyl|tretinoin|adapalene)\b/i.test(n),
    );
    const intensive = face.activeLevel === 'intensive' || retinoid;
    if (
      allergyBlocked(product, profile.allergies) ||
      (profile.pregnancy &&
        (face.pregnancy === 'avoid' || retinoid || face.activeLevel !== 'basic')) ||
      (intensive && (!intent.activeConfirmed || reactive || intent.reactive === 'unknown')) ||
      (reactive && face.activeLevel !== 'basic') ||
      (intent.reactive === 'unknown' && face.activeLevel !== 'basic' && !intent.activeConfirmed)
    ) {
      out.excluded.safety++;
      continue;
    }
    const offers = face.offers.filter(
      (o) => !intent.retailers.length || intent.retailers.includes(o.retailer),
    );
    if (!offers.length) {
      out.excluded.retailer++;
      continue;
    }
    /**
     * Свежесть наблюдения — это пометка на карточке, а не допуск. Жёсткое
     * требование «цена не старше 7 дней» означало, что через неделю после
     * ручной проверки раздел пустеет целиком: именно это и случилось
     * (12 курастных позиций с датами 21.09.2026 против 05.10.2026 давали
     * `eligible = 0`, и подбор отвечал «проверенного варианта нет», а рутина
     * не находила средств на шаги). Саму цену `FaceEvidence` больше не печатает
     * нигде: наблюдённая цена есть у 14 карточек из 1427, и показывать её только
     * им — значит врать про остальные (фидбек 13.10.2026). Здесь она остаётся
     * внутренним признаком: расчёт выгоды и востребованности.
     *
     * Отсутствующего в продаже товара это не касается: «нет в наличии» — факт,
     * а не устаревшая цифра, и рекомендовать его нельзя.
     */
    const available = offers.filter(
      (o) => o.price && o.price.value > 0 && !o.conditions && o.stock?.value !== 'out_of_stock',
    );
    const affordable = available.filter(
      (o) => intent.budget === null || o.price!.value <= intent.budget,
    );
    if (available.length && !affordable.length) {
      out.excluded.budget++;
      continue;
    }
    // Price selection and value calculations always use the same actual package offer.
    const offer = [...affordable].sort(
      (a, b) => a.price!.value - b.price!.value || a.retailer.localeCompare(b.retailer),
    )[0];
    const hasDirect = support.level === 'direct';
    const fit =
      (
        {
          formula: 0.8,
          'documented-dose': 0.9,
          'protection-label': 0.9,
          'product-study': 1,
        } as const
      )[support.basis] * FACE_WEIGHTS.fit;
    const comfortFit =
      intent.comfort === 'unknown' ? 0.6 : face.comfort.includes(intent.comfort) ? 1 : 0.35;
    const tolerance =
      FACE_WEIGHTS.tolerance * (0.6 * comfortFit + 0.4 * (face.activeLevel === 'basic' ? 1 : 0.5));
    const popularity = offer
      ? Math.max(
          ...offers.map((o) => popularityPoints(o, now, retailerPrior(products, o, role, now))),
        )
      : 0;
    const retailer = offer
      ? offer.retailer === 'goldapple'
        ? 5
        : offer.retailer === 'holyshop'
          ? 3
          : 2
      : 0;
    const result: GoalResult = {
      product,
      score: fit + tolerance + popularity + retailer,
      percent: 0,
      matchedMarkers: 0,
      totalSignals: 0,
      matched: [],
      matchedTraits: [],
      matchedConcerns: [],
      face: {
        support,
        offer: offer ?? offers[0],
        status: offer ? (hasDirect ? 'eligible' : 'supporting') : 'check-offer',
        components: { fit, tolerance, value: 0, popularity, retailer },
      },
    };
    if (!offer) {
      out.excluded.offers++;
      out.checkOffers.push(result);
    } else if (!hasDirect) out.supporting.push(result);
    else candidates.push(result);
  }
  // Unit-price comparison is within a role and compatible physical units, never grams vs ml.
  for (const r of candidates) {
    const offer = r.face!.offer!;
    const peers = candidates.filter(
      (x) =>
        x.face!.offer!.package.unit === offer.package.unit &&
        x.face!.components.fit >= r.face!.components.fit,
    );
    const cheapestPack = Math.min(...peers.map((x) => x.face!.offer!.price!.value));
    const cheapestUnit = Math.min(...peers.map((x) => pricePer100(x.face!.offer!)!));
    const value =
      15 * ((0.5 * cheapestPack) / offer.price!.value + (0.5 * cheapestUnit) / pricePer100(offer)!);
    r.face!.components.value = value;
    r.score += value;
  }
  const compare = (a: GoalResult, b: GoalResult) =>
    b.score - a.score || a.product.i.localeCompare(b.product.i);
  out.eligible = candidates.sort(compare);
  if (out.eligible.length === 0 && intent.goal !== 'basic' && !roleOverride) {
    const base = rankFaceProducts(
      products,
      { ...intent, goal: 'basic' },
      profile,
      now,
      'moisturizer',
    );
    for (const r of base.eligible.slice(0, 2)) {
      if (out.supporting.some((s) => s.product.i === r.product.i)) continue;
      out.supporting.push({
        ...r,
        face: {
          ...r.face!,
          status: 'supporting',
          support: {
            ...r.face!.support,
            goal: intent.goal,
            level: 'supporting',
            reason: {
              en: 'Basic moisture support while you refine your selection. This does not directly treat the selected concern.',
              ru: 'Базовое увлажнение, пока вы уточняете подборку. Это средство не решает выбранную задачу напрямую.',
            },
          },
        },
      });
    }
  }
  out.supporting.sort(compare);
  out.checkOffers.sort(compare);
  return out;
}

export function faceIntentFromProfile(profile: {
  personalized?: boolean;
  concerns?: string[];
  skinType?: string;
  sensitivity?: string;
}): FaceIntent {
  const intent = { ...DEFAULT_FACE_INTENT, retailers: [] };
  const goals: Record<string, FaceGoal> = {
    acne: 'breakouts',
    pore_care: 'blackheads',
    hydration: 'dryness',
    dryness: 'dryness',
    sensitive: 'redness',
    barrier: 'redness',
    brightening: 'marks',
    even_tone: 'marks',
    post_acne: 'marks',
    anti_aging: 'lines',
    antiaging: 'lines',
  };
  if (profile.personalized) {
    intent.goal = (profile.concerns ?? []).map((c) => goals[c]).find(Boolean) ?? 'basic';
    if (['dry', 'oily', 'combination'].includes(profile.skinType ?? ''))
      intent.comfort = profile.skinType as FaceIntent['comfort'];
    if (profile.sensitivity === 'high') intent.reactive = 'yes';
  }
  return intent;
}

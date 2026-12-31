import type { GoalResult } from '../../services/match/goalEngine';
import { GOALS } from '../../data/match-goals';
import { fresh } from '../../services/match/curatedCatalog';
import { matchTokenLabel, matchedTokenLabel, matchedTokenLabels } from './matchTokenLabel';

export interface MatchCardInsight {
  reason: string | null;
  nuance: string | null;
  confidence: 'high' | 'medium' | 'low';
  completeness: 'verified' | 'partial' | 'unknown';
  price: number | null;
}

type Translate = (key: string, params?: Record<string, unknown>) => string;

/** Evidence-only presentation model for one Match result card. */
export function buildMatchCardInsight(
  result: GoalResult,
  language: 'ru' | 'en',
  t: Translate,
  displayInci: (inci: string) => string = (inci) => inci,
): MatchCardInsight {
  const product = result.product;
  const completeness =
    product.face?.complete === true ? 'verified' : product.face ? 'partial' : 'unknown';

  const goal = matchTokenLabel(t, language, result.matchedConcerns[0] ?? '');
  const activeToken = result.matched.find((token) => !token.startsWith('hc:'));
  const active = activeToken ? matchedTokenLabel(t, language, activeToken, displayInci) : null;
  const actives = matchedTokenLabels(
    t,
    language,
    [
      ...result.matched.filter((token) => !token.startsWith('hc:')),
      // Поиск по цели сами вещества не перечисляет: берём те её маркеры, что есть в составе.
      ...(GOALS.find(({ id }) => id === result.matchedConcerns[0])?.markers ?? []).filter(
        (marker) => product.ci.includes(marker),
      ),
    ],
    displayInci,
  );
  const supportReason = result.face?.support.reason[language]?.trim() || '';
  const trait = matchTokenLabel(t, language, result.matchedTraits[0] ?? '');

  // Называем вещества: «цель подтверждена» на каждой карточке ничего не объясняет.
  const reason = goal
    ? actives.length > 0
      ? t('match.insight.reasonGoalActives', { goal, actives: actives.join(', ') })
      : t('match.insight.reasonGoal', { goal })
    : active
      ? t('match.insight.reasonActive', { active })
      : supportReason || (trait ? t('match.insight.reasonTrait', { trait }) : null);

  const caveat = product.face?.caveat[language]?.trim() || '';
  const nuance =
    caveat ||
    (completeness === 'partial'
      ? t('match.insight.partialFormula')
      : completeness === 'unknown'
        ? t('match.insight.unknownFormula')
        : result.totalSignals > result.matchedMarkers
          ? t('match.insight.partialMatches')
          : null);

  const confidence = !reason
    ? 'low'
    : completeness === 'unknown'
      ? 'low'
      : completeness === 'verified' && goal
        ? 'high'
        : 'medium';

  const observedPrice = result.face?.offer?.price;
  return {
    reason,
    nuance,
    confidence,
    completeness,
    price: observedPrice && fresh(observedPrice.source, 7, Date.now()) ? observedPrice.value : null,
  };
}

const CALM_TRAITS = ['no-fragrance', 'no-alcohol', 'no-essential-oils'] as const;

/**
 * Explain in one concrete phrase why #1 (`leader`) outranks #2 (`runnerUp`).
 * Returns `null` on a genuine tie instead of fabricating a difference.
 */
export function buildRankAdvantage(
  leader: GoalResult,
  runnerUp: GoalResult | undefined,
  t: Translate,
): string | null {
  if (!runnerUp) return null;

  if (leader.totalSignals > 0 && leader.matchedMarkers > runnerUp.matchedMarkers) {
    return t('match.insight.rankAdvantage.signals', {
      a: leader.matchedMarkers,
      b: runnerUp.matchedMarkers,
    });
  }

  if (leader.product.face?.complete === true && runnerUp.product.face?.complete !== true) {
    return t('match.insight.rankAdvantage.verified');
  }

  const leaderQ = leader.product.q ?? 0;
  const runnerQ = runnerUp.product.q ?? 0;
  if (leaderQ >= 50 && leaderQ - runnerQ >= 4) {
    return t('match.insight.rankAdvantage.quality', {
      a: Math.round(leaderQ),
      b: Math.round(runnerQ),
    });
  }

  if (leader.matchedConcerns.length > runnerUp.matchedConcerns.length) {
    return t('match.insight.rankAdvantage.goals', {
      a: leader.matchedConcerns.length,
      b: runnerUp.matchedConcerns.length,
    });
  }

  const leaderCalm = CALM_TRAITS.filter((tr) => leader.product.tr.includes(tr)).length;
  const runnerCalm = CALM_TRAITS.filter((tr) => runnerUp.product.tr.includes(tr)).length;
  if (leaderCalm > runnerCalm) {
    return t('match.insight.rankAdvantage.calmer');
  }

  const leaderDem = leader.product.dem ?? leader.product.pop ?? 0;
  const runnerDem = runnerUp.product.dem ?? runnerUp.product.pop ?? 0;
  if (leaderDem - runnerDem >= 5) {
    return t('match.insight.rankAdvantage.demand');
  }

  if (leader.percent > runnerUp.percent) {
    return t('match.insight.rankAdvantage.percent', { a: leader.percent, b: runnerUp.percent });
  }

  return null;
}

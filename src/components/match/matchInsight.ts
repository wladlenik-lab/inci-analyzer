import type { GoalResult } from '../../services/match/goalEngine';
import { fresh } from '../../services/match/curatedCatalog';
import { matchTokenLabel, matchedTokenLabel } from './matchTokenLabel';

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
  const supportReason = result.face?.support.reason[language]?.trim() || '';
  const trait = matchTokenLabel(t, language, result.matchedTraits[0] ?? '');

  const reason = goal
    ? t('match.insight.reasonGoal', { goal })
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

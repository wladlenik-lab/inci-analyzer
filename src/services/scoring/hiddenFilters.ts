/**
 * Санскрин без фильтров в списке. На американских упаковках фильтры печатают
 * отдельно («Active ingredients»), и в каталог попадает только основа. Считать по
 * ней балл нельзя: средство с цинком получало бы 2 из 10 за «пустой» состав.
 */
import type { AnalysisResult } from '../../types';
import { isUvFilterIdentity } from '../../data/uvRegistry';
import type { MatchProduct } from '../match/types';

export const filtersMissing = (product: Pick<MatchProduct, 'c' | 'ci'>): boolean =>
  product.c.includes('spf') && !product.ci.some((name) => isUvFilterIdentity(name));

/** Скрыть балл: о защите мы ничего не знаем, об основе судить отдельно нечестно. */
export const withoutScore = (analysis: AnalysisResult): AnalysisResult => ({
  ...analysis,
  scoreWithheld: true,
  withheldBecause: 'uv-filters',
});

export function hiddenFiltersText(
  analysis: Pick<AnalysisResult, 'withheldBecause'>,
  en: boolean,
): { title: string; body: string } | null {
  if (analysis.withheldBecause !== 'uv-filters') return null;
  return en
    ? {
        title: 'The sun filters are missing from our list',
        body: 'Some labels print them separately, under “Active ingredients”, and the catalog has only the base. A score without the filters would be unfair, so we do not show one.',
      }
    : {
        title: 'В списке нет солнечных фильтров',
        body: 'На некоторых упаковках их печатают отдельно, в графе «Active ingredients», и в каталог попала только основа. Балл без фильтров был бы несправедливым, поэтому мы его не ставим.',
      };
}

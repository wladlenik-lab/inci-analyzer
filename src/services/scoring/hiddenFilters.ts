/**
 * Санскрин без фильтров в списке. На американских упаковках фильтры печатают
 * отдельно («Active ingredients»), и источник их легко теряет. Такой список
 * не полный, в каталог он не попадает (scripts/complete-labels.ts).
 */
import { isUvFilterIdentity } from '../../data/uvRegistry';
import type { MatchProduct } from '../match/types';

export const filtersMissing = (product: Pick<MatchProduct, 'c' | 'ci'>): boolean =>
  product.c.includes('spf') && !product.ci.some((name) => isUvFilterIdentity(name));

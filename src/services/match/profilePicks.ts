/**
 * Лента «Для вашей кожи»: лучшие средства с фото из базовых шагов ухода. Ранжирует тот
 * же поиск, что и выдача, поэтому лента и список не могут разойтись.
 */
import type { UserProfile } from '../../types';
import { isAdvisable } from './fitFirst';
import type { GoalResult } from './goalEngine';
import type { MatchDb } from './productDb';
import type { MatchCategoryId } from './productsCompile';
import type { MatchQueryFacets } from './query/parseMatchQuery';
import { searchProducts } from './query/searchProducts';
import { profileGoalForCategory, toMatchProfileContext } from './profileContext';

const STEPS: MatchCategoryId[] = ['cleanser', 'serum', 'cream', 'spf'];
const PER_STEP = 3;

const facetsFor = (category: MatchCategoryId, profile: UserProfile): MatchQueryFacets => ({
  raw: '',
  lang: profile.language === 'en' ? 'en' : 'ru',
  category,
  makeupRemover: false,
  eyeOnly: false,
  goals: profileGoalForCategory(profile, category),
  traits: [],
  ingredients: [],
  textTerms: [],
  pregnancySafe: false,
  explicit: ['category'],
});

export async function profilePicks(db: MatchDb, profile: UserProfile): Promise<GoalResult[]> {
  const context = toMatchProfileContext(profile);
  const brands = new Set<string>();
  const byStep: GoalResult[][] = [];
  for (const category of STEPS) {
    const shelf = (db.byCategory.get(category) ?? []).filter((product) => product.img);
    const picked: GoalResult[] = [];
    for (const result of searchProducts(shelf, facetsFor(category, profile), context, 30).results) {
      const brand = result.product.b.toLowerCase();
      if (brands.has(brand) || !(await isAdvisable(result.product, profile))) continue;
      brands.add(brand);
      picked.push(result);
      if (picked.length === PER_STEP) break;
    }
    byStep.push(picked);
  }
  // По одному с каждого шага: первыми видны разные средства, а не три геля подряд.
  return Array.from({ length: PER_STEP }, (_, i) => byStep.flatMap((step) => step[i] ?? [])).flat();
}

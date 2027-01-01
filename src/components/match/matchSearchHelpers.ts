import type { MatchQueryFacets, ExplicitFacet } from '../../services/match/query/parseMatchQuery';
import { priceClassLabelKey } from '../../services/match/productsCompile';
import { formatRub } from '../../services/match/priceGuide';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { goalLabelKey } from '../../services/match/query/refineQuery';

export interface Chip {
  key: string;
  label: string;
  remove: (f: MatchQueryFacets) => MatchQueryFacets;
}

type TranslateFn = (key: string, params?: Record<string, unknown>) => string;

/** Явный фильтр снят полностью — снимаем и пометку explicit, иначе пилюля осталась бы «строгой» без своего фильтра. */
export const dropExplicit = (f: MatchQueryFacets, key: ExplicitFacet): ExplicitFacet[] =>
  f.explicit.filter((e) => e !== key);

/** Подпись актива в чипе: на русском — словарь подписей, на английском — канонический INCI. */
export const ingredientChipLabel = (language: 'ru' | 'en', inci: string): string =>
  language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;

export function chipsFor(facets: MatchQueryFacets, t: TranslateFn, language: 'ru' | 'en'): Chip[] {
  const out: Chip[] = [];
  if (facets.brand) {
    out.push({
      key: 'brand',
      label: facets.brand,
      remove: (f) => ({ ...f, brand: undefined, brandCompact: undefined }),
    });
  }
  if (facets.origin) {
    out.push({
      key: 'origin',
      label: t(`match.search.origins.${facets.origin}`),
      remove: (f) => ({ ...f, origin: undefined, explicit: dropExplicit(f, 'origin') }),
    });
  }
  if (facets.category) {
    out.push({
      key: 'category',
      label: facets.makeupRemover
        ? `${t(`match.picker.categories.${facets.category}`)} · ${t('match.search.makeupRemover')}`
        : t(`match.picker.categories.${facets.category}`),
      remove: (f) => ({
        ...f,
        category: undefined,
        hairSub: undefined,
        exfoliant: undefined,
        makeupRemover: false,
        explicit: dropExplicit(f, 'category'),
      }),
    });
  }
  if (facets.hairSub) {
    out.push({
      key: 'hairSub',
      label: t(`match.hairSub.${facets.hairSub}`),
      remove: (f) => ({ ...f, hairSub: undefined, explicit: dropExplicit(f, 'hairSub') }),
    });
  }
  if (facets.exfoliant) {
    out.push({
      key: 'exfoliant',
      label: t(`match.exfoliant.${facets.exfoliant}`),
      remove: (f) => ({ ...f, exfoliant: undefined, explicit: dropExplicit(f, 'exfoliant') }),
    });
  }
  if (facets.eyeOnly) {
    out.push({
      key: 'eye',
      label: t('match.filters.eye'),
      remove: (f) => ({ ...f, eyeOnly: false, explicit: dropExplicit(f, 'eyeOnly') }),
    });
  }
  for (const goal of facets.goals) {
    out.push({
      key: `goal:${goal}`,
      label: t(goalLabelKey(goal)),
      remove: (f) => {
        const goals = f.goals.filter((g) => g !== goal);
        return { ...f, goals, explicit: goals.length ? f.explicit : dropExplicit(f, 'goals') };
      },
    });
  }
  for (const ingredient of facets.ingredients) {
    out.push({
      key: `ingredient:${ingredient}`,
      label: ingredientChipLabel(language, ingredient),
      remove: (f) => {
        const ingredients = f.ingredients.filter((i) => i !== ingredient);
        return {
          ...f,
          ingredients,
          explicit: ingredients.length ? f.explicit : dropExplicit(f, 'ingredients'),
        };
      },
    });
  }
  for (const trait of facets.traits) {
    out.push({
      key: `trait:${trait}`,
      label: t(`match.traits.${trait}`),
      remove: (f) => {
        const traits = f.traits.filter((x) => x !== trait);
        return { ...f, traits, explicit: traits.length ? f.explicit : dropExplicit(f, 'traits') };
      },
    });
  }
  if (facets.priceClass !== undefined) {
    out.push({
      key: 'priceClass',
      label:
        facets.statedBudget != null
          ? t('match.budget.upTo', { sum: formatRub(facets.statedBudget) })
          : t(priceClassLabelKey(facets.priceClass)),
      remove: (f) => ({
        ...f,
        priceClass: undefined,
        statedBudget: undefined,
        explicit: dropExplicit(f, 'priceClass'),
      }),
    });
  }
  if (facets.tierHint) {
    out.push({
      key: 'tier',
      label: t(`match.search.tier.${facets.tierHint}`),
      remove: (f) => ({ ...f, tierHint: undefined }),
    });
  }
  if (facets.reactive === 'yes') {
    out.push({
      key: 'reactive',
      label: t('match.quick.reactions.yes'),
      remove: (f) => ({ ...f, reactive: undefined }),
    });
  }
  if (facets.pregnancySafe) {
    out.push({
      key: 'pregnancy',
      label: t('match.search.pregnancySafe'),
      remove: (f) => ({ ...f, pregnancySafe: false }),
    });
  }
  return out;
}

/** Компактный счётчик для ряда над списком («20 из 211»). */
export const compactCounter = (t: TranslateFn, shown: number, total: number): string =>
  total > shown
    ? String(t('match.search.shownCompact', { shown, total }))
    : String(
        t(total === 1 ? 'match.search.resultsCount' : 'match.search.resultsCountMany', {
          count: total,
        }),
      );

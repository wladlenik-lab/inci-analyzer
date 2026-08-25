/**
 * metricExplanations.ts
 *
 * Generates smart, context-aware explanations for each metric shown in SmartMetricsPanel.
 * Instead of generic descriptions, provides specific explanations based on actual ingredients.
 */

import { AnalysisResult, Ingredient } from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { cleanIngredientName } from './productActions';
import { resolveIngredientsByNamesSync } from './ingredientDbService';

function parseDeclaredConcentration(concentration: string): number | null {
  if (!concentration) return null;
  const match = concentration.match(/(\d+[.,]?\d*)\s*%/);
  if (!match) return null;
  return parseFloat(match[1].replace(',', '.'));
}

/**
 * Hydration explanation - based on humectants and moisturizers
 */
export function getHydrationExplanation(analysis: AnalysisResult): string {
  const humectants = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('hydration') ||
      ing.functions.includes('moisturizing') ||
      ing.name.toLowerCase().includes('hyaluronic') ||
      ing.name.toLowerCase().includes('glycerin')
    );
  });

  if (humectants.length === 0) return 'Увлажняющие компоненты не обнаружены';

  const keyIngredients = humectants
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  const concentrations = humectants
    .map((i) => parseDeclaredConcentration(i.concentration))
    .filter((c): c is number => c !== null);

  if (concentrations.length > 0) {
    return `Содержит ${keyIngredients} в концентрации ${concentrations.slice(0, 2).join(', ')}%`;
  }

  return `Содержит увлажняющие компоненты: ${keyIngredients}`;
}

/**
 * Anti-Age explanation - based on retinoids, peptides, vitamin C, acids
 */
export function getAntiAgeExplanation(analysis: AnalysisResult): string {
  const antiAgeIngredients = analysis.ingredients.filter((ing) => {
    const name = ing.name.toLowerCase();
    const db = resolveIngredientsByNamesSync([cleanIngredientName(ing.name)]).get(
      cleanIngredientName(ing.name),
    );
    return (
      ing.functions.includes('anti_aging') ||
      (db && db.functions.includes('anti_aging')) ||
      name.includes('retinol') ||
      name.includes('peptide') ||
      name.includes('ascorbic acid') ||
      name.includes('bakuchiol')
    );
  });

  if (antiAgeIngredients.length === 0) return 'Anti-age компоненты не обнаружены';

  const topActives = antiAgeIngredients
    .slice(0, 3)
    .map((i) => {
      const conc = parseDeclaredConcentration(i.concentration);
      return conc ? `${i.name} (${conc}%)` : i.name;
    })
    .join(', ');

  return `Доказанные anti-age компоненты: ${topActives}`;
}

/**
 * Barrier repair explanation - based on ceramides, peptides, cholesterol
 */
export function getBarrierRepairExplanation(analysis: AnalysisResult): string {
  const barrierIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('barrier_repair') ||
      ing.name.toLowerCase().includes('ceramide') ||
      ing.name.toLowerCase().includes('cholesterol') ||
      ing.name.toLowerCase().includes('fatty acid')
    );
  });

  if (barrierIngredients.length === 0) return 'Компоненты для восстановления барьера не обнаружены';

  const keyIngredients = barrierIngredients
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  return `Содержит компоненты для восстановления барьера: ${keyIngredients}`;
}

/**
 * Brightening explanation - based on vitamin C, niacinamide, arbutin
 */
export function getBrighteningExplanation(analysis: AnalysisResult): string {
  const brighteningIngredients = analysis.ingredients.filter((ing) => {
    const name = ing.name.toLowerCase();
    const db = resolveIngredientsByNamesSync([cleanIngredientName(ing.name)]).get(
      cleanIngredientName(ing.name),
    );
    return (
      ing.functions.includes('brightening') ||
      (db && db.functions.includes('brightening')) ||
      name.includes('niacinamide') ||
      name.includes('ascorbic acid') ||
      name.includes('arbutin') ||
      name.includes('kojic')
    );
  });

  if (brighteningIngredients.length === 0) return 'Осветляющие компоненты не обнаружены';

  const keyIngredients = brighteningIngredients
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  return `Содержит осветляющие компоненты: ${keyIngredients}`;
}

/**
 * Soothing explanation - based on allantoin, bisabolol, centella
 */
export function getSoothingExplanation(analysis: AnalysisResult): string {
  const soothingIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('soothing') ||
      ing.functions.includes('anti_inflammatory') ||
      ing.name.toLowerCase().includes('allantoin') ||
      ing.name.toLowerCase().includes('bisabolol') ||
      ing.name.toLowerCase().includes('centella') ||
      ing.name.toLowerCase().includes('aloe')
    );
  });

  if (soothingIngredients.length === 0) return 'Успокаивающие компоненты не обнаружены';

  const keyIngredients = soothingIngredients
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  return `Содержит успокаивающие компоненты: ${keyIngredients}`;
}

/**
 * Sebum control explanation - based on niacinamide, zinc, salicylic acid
 */
export function getSebumControlExplanation(analysis: AnalysisResult): string {
  const sebumIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('sebum_control') ||
      ing.name.toLowerCase().includes('niacinamide') ||
      ing.name.toLowerCase().includes('zinc') ||
      ing.name.toLowerCase().includes('salicylic')
    );
  });

  if (sebumIngredients.length === 0) return 'Компоненты для контроля жирности не обнаружены';

  const keyIngredients = sebumIngredients
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  return `Содержит компоненты для контроля жирности: ${keyIngredients}`;
}

/**
 * Exfoliation explanation - based on AHA/BHA acids
 */
export function getExfoliationExplanation(analysis: AnalysisResult): string {
  const exfoliants = analysis.ingredients.filter((ing) => {
    const name = ing.name.toLowerCase();
    return (
      ing.functions.includes('exfoliation') ||
      name.includes('salicylic acid') ||
      name.includes('glycolic acid') ||
      name.includes('lactic acid') ||
      name.includes('mandelic acid') ||
      name.includes('retinol') ||
      name.includes('gluconolactone')
    );
  });

  if (exfoliants.length === 0) return 'Отшелушивающие компоненты не обнаружены';

  const keyIngredients = exfoliants
    .slice(0, 3)
    .map((i) => {
      const conc = parseDeclaredConcentration(i.concentration);
      return conc ? `${i.name} (${conc}%)` : i.name;
    })
    .join(', ');

  return `Содержит отшелушивающие компоненты: ${keyIngredients}`;
}

/**
 * Safety explanation - based on bad/warning ingredients
 */
export function getSafetyExplanation(analysis: AnalysisResult): string {
  const badIngredients = analysis.ingredients.filter((i) => i.rating === 'bad');
  const warningIngredients = analysis.ingredients.filter((i) => i.rating === 'warning');

  if (badIngredients.length === 0 && warningIngredients.length === 0) {
    return 'Критичные и сомнительные компоненты не обнаружены';
  }

  if (badIngredients.length > 0) {
    const badNames = badIngredients
      .slice(0, 2)
      .map((i) => i.name)
      .join(', ');
    return `Содержит ${badIngredients.length} критичных компонентов: ${badNames}`;
  }

  const warningNames = warningIngredients
    .slice(0, 2)
    .map((i) => i.name)
    .join(', ');
  return `Содержит ${warningIngredients.length} сомнительных компонентов: ${warningNames}`;
}

/**
 * Comedogenic explanation - based on comedogenic ingredients
 */
export function getComedogenicExplanation(analysis: AnalysisResult): string {
  if (!analysis.comedogenic || analysis.comedogenic.length === 0) {
    return 'Комедогенные компоненты не обнаружены';
  }

  const sorted = [...analysis.comedogenic].sort((a, b) => b.rating - a.rating);
  const comedogenicIngredients = sorted.slice(0, 3);

  const items = comedogenicIngredients.map((c) => `${c.name} (${c.rating}/5)`).join(', ');

  return `Содержит комедогенные компоненты: ${items}`;
}

/**
 * Skin compatibility explanation - based on skin type fit
 */
export function getSkinCompatibilityExplanation(
  analysis: AnalysisResult,
  skinType: string,
): string {
  if (!analysis.skinTypeFit) {
    return 'Данные о совместимости с типом кожи недоступны';
  }

  const skinTypeKey = skinType as keyof typeof analysis.skinTypeFit;
  const fit = analysis.skinTypeFit[skinTypeKey];

  if (!fit || skinTypeKey === 'confidence') return 'Нет данных для вашего типа кожи';

  const scoreFit = fit as import('../types').SkinTypeScore;

  if (scoreFit.rating === 'excellent') {
    return `Идеально подходит для ${skinType} кожи: ${scoreFit.contributors
      .slice(0, 2)
      .map((c: any) => c.ingredient)
      .join(', ')}`;
  }
  if (scoreFit.rating === 'good') {
    return `Хорошо подходит для ${skinType} кожи`;
  }
  if (scoreFit.rating === 'neutral') {
    return `Нейтрально для ${skinType} кожи`;
  }
  if (scoreFit.rating === 'poor') {
    return `Может не подойти для ${skinType} кожи`;
  }
  return `Не рекомендуется для ${skinType} кожи`;
}

/**
 * Anti-Acne explanation - based on salicylic acid, niacinamide, zinc
 */
export function getAntiAcneExplanation(analysis: AnalysisResult): string {
  const antiAcneIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('anti_acne') ||
      ing.functions.includes('antimicrobial') ||
      ing.name.toLowerCase().includes('salicylic') ||
      ing.name.toLowerCase().includes('niacinamide') ||
      ing.name.toLowerCase().includes('zinc') ||
      ing.name.toLowerCase().includes('tea tree') ||
      ing.name.toLowerCase().includes('benzoyl')
    );
  });

  if (antiAcneIngredients.length === 0) return 'Компоненты против акне не обнаружены';

  const keyIngredients = antiAcneIngredients
    .slice(0, 3)
    .map((i) => {
      const conc = parseDeclaredConcentration(i.concentration);
      return conc ? `${i.name} (${conc}%)` : i.name;
    })
    .join(', ');

  return `Содержит компоненты против акне: ${keyIngredients}`;
}

/**
 * Antioxidant explanation - based on vitamin C, E, ferulic acid
 */
export function getAntioxidantExplanation(analysis: AnalysisResult): string {
  const antioxidantIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('antioxidant') ||
      ing.name.toLowerCase().includes('tocopher') ||
      ing.name.toLowerCase().includes('ascorbic') ||
      ing.name.toLowerCase().includes('ferulic') ||
      ing.name.toLowerCase().includes('green tea') ||
      ing.name.toLowerCase().includes('resveratrol')
    );
  });

  if (antioxidantIngredients.length === 0) return 'Антиоксиданты не обнаружены';

  const keyIngredients = antioxidantIngredients
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  return `Содержит антиоксиданты: ${keyIngredients}`;
}

/**
 * Pore care explanation - based on niacinamide, BHA, clay
 */
export function getPoreCareExplanation(analysis: AnalysisResult): string {
  const poreIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('pore_care') ||
      ing.functions.includes('sebum_control') ||
      ing.name.toLowerCase().includes('niacinamide') ||
      ing.name.toLowerCase().includes('salicylic') ||
      ing.name.toLowerCase().includes('clay') ||
      ing.name.toLowerCase().includes('kaolin') ||
      ing.name.toLowerCase().includes('zinc')
    );
  });

  if (poreIngredients.length === 0) return 'Компоненты для сужения пор не обнаружены';

  const keyIngredients = poreIngredients
    .slice(0, 3)
    .map((i) => {
      const conc = parseDeclaredConcentration(i.concentration);
      return conc ? `${i.name} (${conc}%)` : i.name;
    })
    .join(', ');

  return `Содержит компоненты для сужения пор: ${keyIngredients}`;
}

/**
 * Sun Protection explanation - based on UV filters
 */
export function getSunProtectionExplanation(analysis: AnalysisResult): string {
  const uvFilters = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('uv_protection') ||
      ing.name.toLowerCase().includes('tinosorb') ||
      ing.name.toLowerCase().includes('avobenzone') ||
      ing.name.toLowerCase().includes('octocrylene') ||
      ing.name.toLowerCase().includes('zinc oxide') ||
      ing.name.toLowerCase().includes('titanium dioxide') ||
      ing.name.toLowerCase().includes('octinoxate') ||
      ing.name.toLowerCase().includes('homosalate')
    );
  });

  if (uvFilters.length === 0) return 'UV-фильтры не обнаружены';

  const keyFilters = uvFilters
    .slice(0, 3)
    .map((i) => {
      const conc = parseDeclaredConcentration(i.concentration);
      return conc ? `${i.name} (${conc}%)` : i.name;
    })
    .join(', ');

  return `Содержит UV-фильтры: ${keyFilters}`;
}

/**
 * Dandruff Control explanation - based on zinc pyrithione, ketoconazole, selenium sulfide
 */
export function getDandruffControlExplanation(analysis: AnalysisResult): string {
  const antiDandruffIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('dandruff_control') ||
      ing.functions.includes('antifungal') ||
      ing.name.toLowerCase().includes('pyrithione') ||
      ing.name.toLowerCase().includes('ketoconazole') ||
      ing.name.toLowerCase().includes('selenium') ||
      ing.name.toLowerCase().includes('climbazole') ||
      ing.name.toLowerCase().includes('tea tree')
    );
  });

  if (antiDandruffIngredients.length === 0) return 'Компоненты против перхоти не обнаружены';

  const keyIngredients = antiDandruffIngredients
    .slice(0, 3)
    .map((i) => i.name)
    .join(', ');
  return `Содержит компоненты против перхоти: ${keyIngredients}`;
}

/**
 * Strengthening explanation - based on proteins, keratin, amino acids
 */
export function getStrengtheningExplanation(analysis: AnalysisResult): string {
  const strengtheningIngredients = analysis.ingredients.filter((ing) => {
    return (
      ing.functions.includes('strengthening') ||
      ing.name.toLowerCase().includes('keratin') ||
      ing.name.toLowerCase().includes('protein') ||
      ing.name.toLowerCase().includes('amino acid') ||
      ing.name.toLowerCase().includes('collagen') ||
      ing.name.toLowerCase().includes('biotin') ||
      ing.name.toLowerCase().includes('panthenol')
    );
  });

  if (strengtheningIngredients.length === 0) return 'Укрепляющие компоненты не обнаружены';

  const keyIngredients = strengtheningIngredients
    .slice(0, 3)
    .map((i) => {
      const conc = parseDeclaredConcentration(i.concentration);
      return conc ? `${i.name} (${conc}%)` : i.name;
    })
    .join(', ');

  return `Содержит укрепляющие компоненты: ${keyIngredients}`;
}

/**
 * reportBuilder.ts
 * Pure functions for generating structured reports, product profiles, and next-step recommendations.
 * Extracted from localAnalysisService.ts to reduce file size and improve testability.
 */

import {
  Ingredient,
  StructuredReport,
  StructuredReportFinding,
  StructuredReportSkinMatch,
  ProductProfile,
  ProductFlag,
  UserProfile,
} from '../types';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
// `useTranslation` is a pure (language) -> { t } factory, not a React hook;
// aliased so it can be used in these plain report-builder functions.
import { useTranslation as createTranslator } from '../i18n';
import { computeProductActions } from './productActions';
import { normalizeIngredientFunctions } from '../data/ingestRegistry';
import { isPregnancyUnsafeIngredient, isRetinoid } from './retinoids';

import { normalizeIngredientName as cleanNameLocal } from '../data/ingestRegistry';

// ---- Structured report generation ----
export function generateStructuredReport(
  ingredients: Ingredient[],
  productType: string,
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
): StructuredReport {
  const { t } = createTranslator(profile.language);
  const tr = (key: string, params?: Record<string, string | number>): string => {
    const value = t(key, params);
    return typeof value === 'string' ? value : key;
  };

  const findings: StructuredReportFinding[] = [];
  const dbMatches = ingredients.map((i) => dbMap.get(cleanNameLocal(i.name)) ?? null);
  const overallScore = ingredients.length
    ? ingredients.reduce(
        (acc, ing) => acc + (ing.rating === 'good' ? 1 : ing.rating === 'bad' ? -2 : 0),
        0,
      ) / ingredients.length
    : 0;

  // 1. Actives & Findings
  const actives = dbMatches.filter((db) => db && db.category === 'active' && db.rating === 'good');
  if (actives.length > 0) {
    findings.push({
      icon: '✅',
      name: tr('cosmeticBag.reportActivesFound'),
      note: `${actives.map((a) => a!.name).join(', ')}. ${tr('cosmeticBag.reportActivesNote')}`,
    });
  }

  // 2. Conflict Detection (New Expert Logic)
  const conflictsFound: string[] = [];
  for (const db of dbMatches) {
    if (!db || !db.conflicts) continue;
    for (const conflictTarget of db.conflicts) {
      const isConflicting = dbMatches.some(
        (m) =>
          m &&
          (m.name.toLowerCase() === conflictTarget.toLowerCase() ||
            m.aliases?.some((a) => a.toLowerCase() === conflictTarget.toLowerCase())),
      );
      if (isConflicting) {
        const targetName =
          dbMatches.find(
            (m) =>
              m &&
              (m.name.toLowerCase() === conflictTarget.toLowerCase() ||
                m.aliases?.some((a) => a.toLowerCase() === conflictTarget.toLowerCase())),
          )?.name || conflictTarget;

        const conflictPair = [db.name, targetName].sort().join(' + ');
        if (!conflictsFound.includes(conflictPair)) {
          conflictsFound.push(conflictPair);
        }
      }
    }
  }

  if (conflictsFound.length > 0) {
    findings.push({
      icon: '⚠️',
      name: tr('cosmeticBag.reportConflictsFound'),
      note: `${conflictsFound.join(', ')}. ${tr('cosmeticBag.reportConflictsNote')}`,
    });
  }

  const irritants = dbMatches.filter(
    (db) => db && (db.rating === 'bad' || db.category === 'surfactant'),
  );
  if (irritants.length > 0 && overallScore < 0.5) {
    findings.push({
      icon: '❌',
      name: tr('cosmeticBag.reportIrritants'),
      note: `${irritants.map((i) => i!.name).join(', ')}. ${tr('cosmeticBag.reportIrritantsNote')}`,
    });
  }

  const warns = dbMatches.filter((db) => db && db.rating === 'warning');
  if (warns.length > 2 && overallScore < 0.7) {
    findings.push({
      icon: '⚠️',
      name: tr('cosmeticBag.reportWarnings'),
      note: `${warns.map((w) => w!.name).join(', ')}. ${tr('cosmeticBag.reportWarningsNote')}`,
    });
  }

  const marketing = ingredients.filter((i) => i.isMarketing);
  if (marketing.length > 0) {
    findings.push({
      icon: '💡',
      name: tr('cosmeticBag.reportMarketing'),
      note: tr('cosmeticBag.reportMarketingNote', { count: marketing.length }),
    });
  }

  const skinMatch: StructuredReportSkinMatch[] = [];
  const skinTypes: { type: string; concerns: string[]; unwanted: string[] }[] = [
    {
      type: 'cosmeticBag.reportSkinOily',
      concerns: ['sebum_control', 'anti_acne', 'pore_care'],
      unwanted: ['occlusive', 'emollient'],
    },
    {
      type: 'cosmeticBag.reportSkinDry',
      concerns: ['hydration', 'barrier_repair', 'emollient'],
      unwanted: ['exfoliation', 'surfactant', 'alcohol'],
    },
    {
      type: 'cosmeticBag.reportSkinSensitive',
      concerns: ['soothing', 'barrier_repair'],
      unwanted: ['fragrance', 'essential oils', 'alcohol', 'active'],
    },
    {
      type: 'cosmeticBag.reportSkinCombination',
      concerns: ['sebum_control', 'hydration'],
      unwanted: ['occlusive', 'heavy oils'],
    },
    { type: 'cosmeticBag.reportSkinNormal', concerns: ['hydration', 'antioxidant'], unwanted: [] },
  ];

  const allFunctions = ingredients.flatMap((i) => normalizeIngredientFunctions(i.functions));
  for (const st of skinTypes) {
    const typeKey = st.type.split('.').pop()?.replace('reportSkin', '').toLowerCase() || '';

    let matches = st.concerns.filter((c) => allFunctions.includes(c)).length;
    let conflicts = st.unwanted.filter((u) =>
      ingredients.some((i) => i.name.toLowerCase().includes(u) || i.functions.includes(u)),
    ).length;

    // Expert scoring from DB weights (if available)
    let dbWeightedScore = 0;
    let entriesWithWeights = 0;

    for (const db of dbMatches) {
      if (
        db &&
        db.skinTypeFit &&
        db.skinTypeFit[typeKey as keyof typeof db.skinTypeFit] !== undefined
      ) {
        dbWeightedScore += db.skinTypeFit[typeKey as keyof typeof db.skinTypeFit];
        entriesWithWeights++;
      }
    }

    if (entriesWithWeights > 0) {
      const avgWeight = dbWeightedScore / entriesWithWeights;
      if (avgWeight > 0.5) matches += 2;
      if (avgWeight < -0.5) conflicts += 2;
    }

    let verdict: string;
    if (conflicts > 0 && matches === 0) verdict = '❌ cosmeticBag.reportVerdictBad';
    else if (conflicts > 0) verdict = '⚠️ cosmeticBag.reportVerdictAverage';
    else if (matches > 0) verdict = '✅ cosmeticBag.reportVerdictGood';
    else verdict = '⚠️ cosmeticBag.reportVerdictAverage';

    skinMatch.push({
      type: st.type,
      verdict,
      reason: `cosmeticBag.reportSkinVerdict:${matches}:${st.concerns.length}`,
    });
  }

  const goodCount = ingredients.filter((i) => i.rating === 'good').length;
  const badCount = ingredients.filter((i) => i.rating === 'bad').length;
  let conclusion = '';
  if (badCount > 2) {
    conclusion = `cosmeticBag.reportConclusionBad:${badCount}`;
  } else if (goodCount > 3 && badCount === 0) {
    conclusion = `cosmeticBag.reportConclusionGood:${goodCount}`;
  } else if (goodCount > 0) {
    conclusion = `cosmeticBag.reportConclusionAverage:${productType}`;
  } else {
    conclusion = 'cosmeticBag.reportConclusionUnknown';
  }

  return {
    flash_verdict:
      badCount > 2
        ? 'cosmeticBag.reportVerdictBad'
        : goodCount > 3
          ? 'cosmeticBag.reportVerdictGood'
          : 'cosmeticBag.reportVerdictAverage',
    findings: findings.length
      ? findings
      : [
          {
            icon: '💡',
            name: tr('cosmeticBag.reportNoData'),
            note: tr('cosmeticBag.reportNoDataNote'),
          },
        ],
    skin_match: skinMatch,
    conclusion,
  };
}

// ---- Product profile generation ----
export function generateProductProfile(
  ingredients: Ingredient[],
  productType: string,
  dbMap: Map<string, IngredientDBEntry>,
): ProductProfile {
  const dbMatches = ingredients
    .map((i) => dbMap.get(cleanNameLocal(i.name)))
    .filter(Boolean) as IngredientDBEntry[];

  const actions = computeProductActions(ingredients, dbMap, cleanNameLocal);

  const flags: ProductFlag[] = [];
  const badOnes = dbMatches.filter((d) => d.rating === 'bad');
  const warnOnes = dbMatches.filter((d) => d.rating === 'warning');
  const pregnancyUnsafe = ingredients.filter((i) =>
    isPregnancyUnsafeIngredient(i.name, dbMap.get(cleanNameLocal(i.name))),
  );

  if (badOnes.length > 0)
    flags.push({ code: 'IRRITANTS', labelRu: 'cosmeticBag.reportFlagIrritants', tone: 'warning' });
  if (warnOnes.length > 0)
    flags.push({ code: 'WARNINGS', labelRu: 'cosmeticBag.reportFlagWarnings', tone: 'neutral' });
  if (pregnancyUnsafe.length > 0)
    flags.push({ code: 'PREGNANCY', labelRu: 'cosmeticBag.reportFlagPregnancy', tone: 'warning' });
  if (ingredients.filter((i) => i.isMarketing).length > 2)
    flags.push({ code: 'MARKETING', labelRu: 'cosmeticBag.reportFlagMarketing', tone: 'neutral' });
  if (badOnes.length === 0 && warnOnes.length === 0)
    flags.push({ code: 'CLEAN', labelRu: 'cosmeticBag.reportFlagClean', tone: 'positive' });

  const knownWithConc = dbMatches.filter(
    (d) =>
      !d.typicalConcentration.toLowerCase().includes('extract') &&
      !d.typicalConcentration.toLowerCase().includes('trace'),
  ).length;
  const totalKnown = dbMatches.length || 1;

  // Build a descriptive archetype label from detected actions
  const actionLabels = actions.map((a) => a.labelRu);
  const primaryAction = actionLabels[0] || '';
  const archetypeMap: Record<string, string> = {
    serum: primaryAction ? `Сыворотка: ${primaryAction}` : 'Активная сыворотка',
    cream: primaryAction ? `Крем: ${primaryAction}` : 'Увлажняющий крем',
    toner: primaryAction ? `Тонер: ${primaryAction}` : 'Балансирующий тонер',
    spf: 'Солнцезащитное средство',
    mask: primaryAction ? `Маска: ${primaryAction}` : 'Интенсивная маска',
    eye_cream: 'Крем для контура глаз',
    cleanser: 'Очищающее средство',
    exfoliant: 'Отшелушивающее средство',
    essence: primaryAction ? `Эссенция: ${primaryAction}` : 'Активная эссенция',
    retinol: 'Ретинол-средство',
    // Формы, ставшие отдельными типами: без строк сюда архетип показывал бы
    // сырой токен («face_oil: …») в интерфейсе.
    ampoule: primaryAction ? `Ампула: ${primaryAction}` : 'Концентрированная ампула',
    spot_treatment: 'Точечное средство',
    face_oil: primaryAction ? `Масло: ${primaryAction}` : 'Питательное масло для лица',
    pads: primaryAction ? `Пэды: ${primaryAction}` : 'Пэды для лица',
  };
  // Unknown product types must not leak the raw type token (e.g. "universal: ...")
  // into the UI — fall back to the localized primary action or the bare type.
  const archetypeLabel = archetypeMap[productType] || primaryAction || productType;

  return {
    archetype: archetypeLabel,
    archetypeLabelRu: archetypeLabel,
    oneLiner:
      actions.length > 0
        ? `cosmeticBag.reportOneLiner:${actions[0].labelRu}`
        : 'cosmeticBag.reportUniversal',
    actions,
    flags,
    bestFor: profileBasedBestFor(ingredients),
    avoidIf: profileBasedAvoidIf(ingredients, dbMap),
    concentrationConfidence: knownWithConc / totalKnown,
  };
}

function profileBasedBestFor(ingredients: Ingredient[]): string[] {
  const fns = new Set(ingredients.flatMap((i) => normalizeIngredientFunctions(i.functions)));
  const out: string[] = [];
  if (fns.has('anti_acne') || fns.has('sebum_control')) out.push('cosmeticBag.reportBestForOily');
  if (fns.has('hydration') || fns.has('barrier_repair')) out.push('cosmeticBag.reportBestForDry');
  if (fns.has('soothing') || fns.has('anti_inflammatory'))
    out.push('cosmeticBag.reportBestForSensitive');
  if (fns.has('anti_aging') || fns.has('cell_renewal')) out.push('cosmeticBag.reportBestForMature');
  if (fns.has('brightening')) out.push('cosmeticBag.reportBestForPigmentation');
  if (fns.has('uv_protection')) out.push('cosmeticBag.reportBestForAll');
  return out.length ? out : ['cosmeticBag.reportBestForDefault'];
}

function profileBasedAvoidIf(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): string[] {
  const dbMatches = ingredients
    .map((i) => dbMap.get(cleanNameLocal(i.name)))
    .filter(Boolean) as IngredientDBEntry[];
  const out: string[] = [];
  if (
    ingredients.some((i) => isPregnancyUnsafeIngredient(i.name, dbMap.get(cleanNameLocal(i.name))))
  ) {
    out.push('cosmeticBag.reportAvoidPregnancy');
  }
  if (dbMatches.some((d) => d.rating === 'bad' || d.category === 'surfactant'))
    out.push('cosmeticBag.reportAvoidHypersensitive');
  if (dbMatches.some((d) => d.comedogenic && d.comedogenic >= 3))
    out.push('cosmeticBag.reportAvoidAcneProne');
  if (
    ingredients.some(
      (i) =>
        i.name.toLowerCase().includes('essential oil') ||
        i.name.toLowerCase().includes('fragrance'),
    )
  )
    out.push('cosmeticBag.reportAvoidFragrance');
  return out.length ? out : ['cosmeticBag.reportAvoidNone'];
}

// ---- Next steps generation ----
export function generateNextSteps(
  ingredients: Ingredient[],
  productType: string,
  profile: UserProfile,
  dbMap?: Map<string, IngredientDBEntry>,
): string[] {
  const steps: string[] = [];

  // Проверка на ретиноиды с использованием нового модуля
  const hasRetinoid = ingredients.some((i) => {
    const dbEntry = dbMap?.get(cleanNameLocal(i.name));
    return isRetinoid(i.name, dbEntry);
  });
  const hasAcid = ingredients.some(
    (i) =>
      i.name.toLowerCase().includes('acid') &&
      !i.name.toLowerCase().includes('hyaluronic') &&
      !i.name.toLowerCase().includes('amino'),
  );
  const hasSPF = ingredients.some((i) => (i.functions || []).includes('uv_protection'));
  const hasNiacinamide = ingredients.some((i) => i.name.toLowerCase().includes('niacinamide'));

  if (hasRetinoid) {
    steps.push('cosmeticBag.nextStepRetinolEvening');
    steps.push('cosmeticBag.nextStepRetinolSpf');
    steps.push('cosmeticBag.nextStepRetinolFreq');
  }
  if (hasAcid) {
    steps.push('cosmeticBag.nextStepAcidEvening');
    steps.push('cosmeticBag.nextStepAcidRetinol');
  }
  if (productType === 'spf' && !hasSPF) {
    steps.push('cosmeticBag.nextStepSpfNoFilter');
  }
  if (productType === 'cleanser' || productType === 'face-wash' || productType === 'shampoo') {
    steps.push('cosmeticBag.nextStepCleanserWater');
    steps.push('cosmeticBag.nextStepCleanserDry');
  }
  if (hasNiacinamide) {
    steps.push('cosmeticBag.nextStepNiacinamide');
  }
  // Проверка на ретиноиды для беременных с использованием нового модуля
  if (
    profile.pregnancy &&
    ingredients.some((i) => {
      const dbEntry = dbMap?.get(cleanNameLocal(i.name));
      return isRetinoid(i.name, dbEntry);
    })
  ) {
    steps.push('cosmeticBag.nextStepPregnancyRetinol');
  }
  if (steps.length === 0) {
    steps.push('cosmeticBag.nextStepDefault');
  }
  return steps;
}

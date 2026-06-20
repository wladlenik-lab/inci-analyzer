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
  ProductAction,
  ProductActionAxis,
  ProductFlag,
  UserProfile,
} from "../types";
import { IngredientDBEntry } from "../data/ingredientsDatabase";

function cleanNameLocal(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.,;]+$/, "")
    .trim();
}

function getIngredientWeight(position: number): number {
  if (position < 3) return 3;
  if (position < 6) return 2;
  if (position < 10) return 1;
  return 0.3;
}

// ---- Structured report generation ----
export function generateStructuredReport(
  ingredients: Ingredient[],
  productType: string,
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
): StructuredReport {
  const findings: StructuredReportFinding[] = [];
  const dbMatches = ingredients.map((i) => dbMap.get(cleanNameLocal(i.name)) ?? null);
  const overallScore = ingredients.reduce((acc, ing) => acc + (ing.rating === 'good' ? 1 : ing.rating === 'bad' ? -2 : 0), 0) / ingredients.length;


  // 1. Actives & Findings
  const actives = dbMatches.filter((db) => db && db.category === "active" && db.rating === "good");
  if (actives.length > 0) {
    findings.push({
      icon: "✅",
      name: "cosmeticBag.reportActivesFound",
      note: actives.map((a) => a!.name).join(", ") + ". cosmeticBag.reportActivesNote",
    });
  }

  // 2. Conflict Detection (New Expert Logic)
  const conflictsFound: string[] = [];
  for (const db of dbMatches) {
    if (!db || !db.conflicts) continue;
    for (const conflictTarget of db.conflicts) {
      const isConflicting = dbMatches.some(m => 
        m && (m.name.toLowerCase() === conflictTarget.toLowerCase() || 
        m.aliases?.some(a => a.toLowerCase() === conflictTarget.toLowerCase()))
      );
      if (isConflicting) {
        const targetName = dbMatches.find(m => 
          m && (m.name.toLowerCase() === conflictTarget.toLowerCase() || 
          m.aliases?.some(a => a.toLowerCase() === conflictTarget.toLowerCase()))
        )?.name || conflictTarget;
        
        const conflictPair = [db.name, targetName].sort().join(" + ");
        if (!conflictsFound.includes(conflictPair)) {
          conflictsFound.push(conflictPair);
        }
      }
    }
  }

  if (conflictsFound.length > 0) {
    findings.push({
      icon: "⚠️",
      name: "cosmeticBag.reportConflictsFound",
      note: `Обнаружены потенциально несовместимые пары: ${conflictsFound.join(", ")}. Рекомендуется использовать в разное время дня.`
    });
  }

  const irritants = dbMatches.filter((db) => db && (db.rating === "bad" || db.category === "surfactant"));
  if (irritants.length > 0 && overallScore < 0.5) {
    findings.push({
      icon: "❌",
      name: "cosmeticBag.reportIrritants",
      note: irritants.map((i) => i!.name).join(", ") + ". cosmeticBag.reportIrritantsNote",
    });
  }

  const warns = dbMatches.filter((db) => db && db.rating === "warning");
  if (warns.length > 2 && overallScore < 0.7) {
    findings.push({
      icon: "⚠️",
      name: "cosmeticBag.reportWarnings",
      note: warns.map((w) => w!.name).join(", ") + ". cosmeticBag.reportWarningsNote",
    });
  }

  const marketing = ingredients.filter((i) => i.isMarketing);
  if (marketing.length > 0) {
    findings.push({
      icon: "💡",
      name: "cosmeticBag.reportMarketing",
      note: `cosmeticBag.reportMarketingNote:${marketing.length}`,
    });
  }

  const skinMatch: StructuredReportSkinMatch[] = [];
  const skinTypes: { type: string; concerns: string[]; unwanted: string[] }[] = [
    { type: "cosmeticBag.reportSkinOily", concerns: ["sebum_control", "anti_acne", "pore_care"], unwanted: ["occlusive", "emollient"] },
    { type: "cosmeticBag.reportSkinDry", concerns: ["hydration", "barrier_repair", "emollient"], unwanted: ["exfoliation", "surfactant", "alcohol"] },
    { type: "cosmeticBag.reportSkinSensitive", concerns: ["soothing", "barrier_repair"], unwanted: ["fragrance", "essential oils", "alcohol", "active"] },
    { type: "cosmeticBag.reportSkinCombination", concerns: ["sebum_control", "hydration"], unwanted: ["occlusive", "heavy oils"] },
    { type: "cosmeticBag.reportSkinNormal", concerns: ["hydration", "antioxidant"], unwanted: [] },
  ];

  const allFunctions = ingredients.flatMap((i) => i.functions);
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
      if (db && db.skinTypeFit && db.skinTypeFit[typeKey as keyof typeof db.skinTypeFit] !== undefined) {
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
    if (conflicts > 0 && matches === 0) verdict = "❌ cosmeticBag.reportVerdictBad";
    else if (conflicts > 0) verdict = "⚠️ cosmeticBag.reportVerdictAverage";
    else if (matches > 0) verdict = "✅ cosmeticBag.reportVerdictGood";
    else verdict = "⚠️ cosmeticBag.reportVerdictAverage";

    skinMatch.push({ type: st.type, verdict, reason: `cosmeticBag.reportSkinVerdict:${matches}:${st.concerns.length}` });
  }

  const goodCount = ingredients.filter((i) => i.rating === "good").length;
  const badCount = ingredients.filter((i) => i.rating === "bad").length;
  let conclusion = "";
  if (badCount > 2) {
    conclusion = `cosmeticBag.reportConclusionBad:${badCount}`;
  } else if (goodCount > 3 && badCount === 0) {
    conclusion = `cosmeticBag.reportConclusionGood:${goodCount}`;
  } else if (goodCount > 0) {
    conclusion = `cosmeticBag.reportConclusionAverage:${productType}`;
  } else {
    conclusion = "cosmeticBag.reportConclusionUnknown";
  }

  return {
    flash_verdict: badCount > 2 ? "cosmeticBag.reportVerdictBad" : goodCount > 3 ? "cosmeticBag.reportVerdictGood" : "cosmeticBag.reportVerdictAverage",
    findings: findings.length ? findings : [{ icon: "💡", name: "cosmeticBag.reportNoData", note: "cosmeticBag.reportNoDataNote" }],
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

  const actions: ProductAction[] = [];
  const axisMap: Record<string, { labelRu: string; contributors: Set<string>; weight: number }> = {};

  for (const ing of ingredients) {
    const db = dbMap.get(cleanNameLocal(ing.name));
    if (!db) continue;
    const allIngredientFunctions = [...(db.functions || []), ...(db.hairFunctions || [])];
    
    const weight = getIngredientWeight(ing.position);
    
    for (const fn of allIngredientFunctions) {
      const map: Record<string, string> = {
        hydration: "Увлажнение",
        barrier_repair: "Восстановление барьера",
        antioxidant: "Антиоксидантная защита",
        soothing: "Успокоение",
        brightening: "Осветление",
        exfoliation: "Отшелушивание",
        anti_aging: "Анти-эйдж",
        sebum_control: "Контроль жирности",
        uv_protection: "Солнцезащита",
        anti_acne: "Против акне",
        pore_care: "Уход за порами",
        anti_inflammatory: "Противовоспалительное",
        // Hair mapping
        cleansing: "Очищение (волосы)",
        conditioning: "Кондиционирование",
        smoothing: "Разглаживание",
        strengthening: "Укрепление",
        dandruff_control: "Против перхоти",
        scalp_soothing: "Успокоение кожи головы",
        film_forming: "Защитная пленка",
        volume: "Объем",
      };
      if (map[fn]) {
        if (!axisMap[fn]) axisMap[fn] = { labelRu: map[fn], contributors: new Set(), weight: 0 };
        axisMap[fn].contributors.add(db.name);
        axisMap[fn].weight += weight;
      }
    }
  }

  for (const [axis, data] of Object.entries(axisMap)) {
    let strength: ProductAction["strength"] = 0;
    if (data.weight >= 0.8) strength = 1;
    if (data.weight >= 2.5) strength = 2;
    if (data.weight >= 5) strength = 3;
    
    actions.push({
      axis: axis as ProductActionAxis,
      labelRu: data.labelRu,
      strength,
      contributors: Array.from(data.contributors),
    });
  }

  const flags: ProductFlag[] = [];
  const badOnes = dbMatches.filter((d) => d.rating === "bad");
  const warnOnes = dbMatches.filter((d) => d.rating === "warning");
  const pregnancyUnsafe = dbMatches.filter((d) => !d.pregnancySafe);

  if (badOnes.length > 0) flags.push({ code: "IRRITANTS", labelRu: "cosmeticBag.reportFlagIrritants", tone: "warning" });
  if (warnOnes.length > 0) flags.push({ code: "WARNINGS", labelRu: "cosmeticBag.reportFlagWarnings", tone: "neutral" });
  if (pregnancyUnsafe.length > 0) flags.push({ code: "PREGNANCY", labelRu: "cosmeticBag.reportFlagPregnancy", tone: "warning" });
  if (ingredients.filter((i) => i.isMarketing).length > 2)
    flags.push({ code: "MARKETING", labelRu: "cosmeticBag.reportFlagMarketing", tone: "neutral" });
  if (badOnes.length === 0 && warnOnes.length === 0)
    flags.push({ code: "CLEAN", labelRu: "cosmeticBag.reportFlagClean", tone: "positive" });

  const knownWithConc = dbMatches.filter(
    (d) => !d.typicalConcentration.toLowerCase().includes("extract") && !d.typicalConcentration.toLowerCase().includes("trace"),
  ).length;
  const totalKnown = dbMatches.length || 1;

  // Build a descriptive archetype label from detected actions
  const actionLabels = actions.map(a => a.labelRu);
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
  };
  const archetypeLabel = archetypeMap[productType] || (primaryAction ? `${productType}: ${primaryAction}` : productType);

  return {
    archetype: archetypeLabel,
    archetypeLabelRu: archetypeLabel,
    oneLiner: actions.length > 0 ? `cosmeticBag.reportOneLiner:${actions[0].labelRu}` : "cosmeticBag.reportUniversal",
    actions,
    flags,
    bestFor: profileBasedBestFor(ingredients),
    avoidIf: profileBasedAvoidIf(ingredients, dbMap),
    concentrationConfidence: knownWithConc / totalKnown,
  };
}

function profileBasedBestFor(ingredients: Ingredient[]): string[] {
  const fns = new Set(ingredients.flatMap((i) => i.functions));
  const out: string[] = [];
  if (fns.has("anti_acne") || fns.has("sebum_control")) out.push("cosmeticBag.reportBestForOily");
  if (fns.has("hydration") || fns.has("barrier_repair")) out.push("cosmeticBag.reportBestForDry");
  if (fns.has("soothing") || fns.has("anti_inflammatory")) out.push("cosmeticBag.reportBestForSensitive");
  if (fns.has("anti_aging") || fns.has("cell_renewal")) out.push("cosmeticBag.reportBestForMature");
  if (fns.has("brightening")) out.push("cosmeticBag.reportBestForPigmentation");
  if (fns.has("uv_protection")) out.push("cosmeticBag.reportBestForAll");
  return out.length ? out : ["cosmeticBag.reportBestForDefault"];
}

function profileBasedAvoidIf(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): string[] {
  const dbMatches = ingredients
    .map((i) => dbMap.get(cleanNameLocal(i.name)))
    .filter(Boolean) as IngredientDBEntry[];
  const out: string[] = [];
  if (dbMatches.some((d) => !d.pregnancySafe)) out.push("cosmeticBag.reportAvoidPregnancy");
  if (dbMatches.some((d) => d.rating === "bad" || d.category === "surfactant"))
    out.push("cosmeticBag.reportAvoidHypersensitive");
  if (dbMatches.some((d) => d.comedogenic && d.comedogenic >= 3)) out.push("cosmeticBag.reportAvoidAcneProne");
  if (ingredients.some((i) => i.name.toLowerCase().includes("essential oil") || i.name.toLowerCase().includes("fragrance")))
    out.push("cosmeticBag.reportAvoidFragrance");
  return out.length ? out : ["cosmeticBag.reportAvoidNone"];
}

// ---- Next steps generation ----
export function generateNextSteps(ingredients: Ingredient[], productType: string, profile: UserProfile): string[] {
  const steps: string[] = [];
  const hasRetinoid = ingredients.some((i) =>
    i.name.toLowerCase().includes("retinol") ||
    i.name.toLowerCase().includes("tretinoin") ||
    i.name.toLowerCase().includes("adapalene"),
  );
  const hasAcid = ingredients.some(
    (i) => i.name.toLowerCase().includes("acid") && !i.name.toLowerCase().includes("hyaluronic") && !i.name.toLowerCase().includes("amino"),
  );
  const hasSPF = ingredients.some((i) => (i.functions || []).includes("uv_protection"));
  const hasNiacinamide = ingredients.some((i) => i.name.toLowerCase().includes("niacinamide"));

  if (hasRetinoid) {
    steps.push("cosmeticBag.nextStepRetinolEvening");
    steps.push("cosmeticBag.nextStepRetinolSpf");
    steps.push("cosmeticBag.nextStepRetinolFreq");
  }
  if (hasAcid) {
    steps.push("cosmeticBag.nextStepAcidEvening");
    steps.push("cosmeticBag.nextStepAcidRetinol");
  }
  if (productType === "spf" && !hasSPF) {
    steps.push("cosmeticBag.nextStepSpfNoFilter");
  }
  if (productType === "cleanser" || productType === "face-wash" || productType === "shampoo") {
    steps.push("cosmeticBag.nextStepCleanserWater");
    steps.push("cosmeticBag.nextStepCleanserDry");
  }
  if (hasNiacinamide) {
    steps.push("cosmeticBag.nextStepNiacinamide");
  }
  if (profile.pregnancy && ingredients.some((i) => i.name.toLowerCase().includes("retinol"))) {
    steps.push("cosmeticBag.nextStepPregnancyRetinol");
  }
  if (steps.length === 0) {
    steps.push("cosmeticBag.nextStepDefault");
  }
  return steps;
}

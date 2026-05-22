// @ts-nocheck

import {
  AnalysisResult,
  Ingredient,
  AnalysisScale,
  ScoreBreakdownItem,
  StructuredReport,
  StructuredReportFinding,
  StructuredReportSkinMatch,
  ProductProfile,
  ProductAction,
  ProductFlag,
  UserProfile,
  CosmeticBagItem,
  CosmeticBagAnalysis,
  RoutineConflict,
  RoutineSynergy,
  MissingStep,
  RoutineOrderEntry,
} from "../types";
import { INGREDIENTS_DB, IngredientDBEntry, findIngredientByName } from "../data/ingredientsDatabase";

// ---- Normalization helpers ----
function normalizeInci(raw: string): string[] {
  return raw
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 2);
}

function cleanName(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "") // remove parenthetical concentration/notes
    .replace(/\d+[\.,]?\d*\s*%/g, "") // remove percentages
    .replace(/\*/g, "")
    .trim();
}

function matchIngredient(rawName: string): { entry: IngredientDBEntry | null; confidence: number } {
  const cleaned = cleanName(rawName);
  const direct = findIngredientByName(cleaned);
  if (direct) return { entry: direct, confidence: 1 };

  // Try fuzzy words
  const words = cleaned.toLowerCase().split(/\s+/);
  for (const entry of INGREDIENTS_DB) {
    const en = entry.name.toLowerCase();
    if (words.some((w) => en.includes(w))) {
      return { entry, confidence: 0.7 };
    }
    if (entry.aliases) {
      for (const alias of entry.aliases) {
        if (words.some((w) => alias.toLowerCase().includes(w))) {
          return { entry, confidence: 0.6 };
        }
      }
    }
  }
  return { entry: null, confidence: 0 };
}

// ---- Ingredient mapping ----
function buildIngredient(raw: string, position: number): Ingredient {
  const { entry, confidence } = matchIngredient(raw);
  if (!entry || confidence < 0.5) {
    return {
      name: raw.trim(),
      russianName: raw.trim(),
      rating: "unknown",
      functions: [],
      concentration: "",
      isMarketing: false,
      position,
    };
  }

  const isMarketing =
    entry.typicalConcentration.toLowerCase().includes("trace") ||
    entry.category === "additive" ||
    (entry.rating === "warning" && entry.notes.includes("Маркетинг"));

  return {
    name: entry.name,
    russianName: raw.trim(),
    rating: entry.rating,
    functions: entry.functions,
    concentration: entry.typicalConcentration,
    isMarketing,
    position,
  };
}

// ---- Product-type specific scoring weights ----
const PRODUCT_TYPE_EXPECTATIONS: Record<string, { required: string[]; nice: string[]; unwanted: string[] }> = {
  cleanser: {
    required: ["cleansing", "foaming"],
    nice: ["soothing", "hydration", "barrier_repair"],
    unwanted: ["active", "anti_aging", "brightening"], // actives in cleanser are wasted
  },
  "face-wash": {
    required: ["cleansing", "foaming"],
    nice: ["soothing", "hydration"],
    unwanted: ["active", "anti_aging", "brightening"],
  },
  toner: {
    required: ["hydration", "soothing"],
    nice: ["exfoliation", "pore_care", "brightening"],
    unwanted: ["occlusive", "emollient"], // too heavy for toner
  },
  serum: {
    required: ["active"],
    nice: ["anti_aging", "brightening", "anti_acne", "antioxidant", "hydration"],
    unwanted: ["occlusive", "emollient", "thickener"],
  },
  essence: {
    required: ["hydration"],
    nice: ["brightening", "soothing", "active"],
    unwanted: ["occlusive", "emollient"],
  },
  ampoule: {
    required: ["active"],
    nice: ["anti_aging", "brightening", "anti_acne"],
    unwanted: ["occlusive", "emollient", "thickener"],
  },
  cream: {
    required: ["hydration", "barrier_repair", "emollient"],
    nice: ["active", "anti_aging", "soothing"],
    unwanted: ["cleansing", "foaming", "surfactant"],
  },
  "eye-cream": {
    required: ["hydration", "barrier_repair"],
    nice: ["anti_aging", "soothing", "anti_inflammatory"],
    unwanted: ["cleansing", "foaming", "fragrance", "surfactant"],
  },
  mask: {
    required: ["hydration"],
    nice: ["active", "exfoliation", "soothing", "brightening"],
    unwanted: ["cleansing", "foaming"],
  },
  spf: {
    required: ["uv_protection"],
    nice: ["soothing", "antioxidant"],
    unwanted: ["exfoliation", "active", "anti_acne"], // irritating in SPF
  },
  shampoo: {
    required: ["cleansing", "foaming"],
    nice: ["soothing", "hydration"],
    unwanted: ["occlusive", "emollient"], // heavy oils weigh hair down
  },
  conditioner: {
    required: ["conditioning", "detangling"],
    nice: ["repair", "smoothing", "moisturizing"],
    unwanted: ["cleansing", "foaming"],
  },
  "hair-mask": {
    required: ["repair", "moisturizing"],
    nice: ["strengthening", "smoothing", "conditioning"],
    unwanted: ["cleansing", "foaming"],
  },
  "hair-oil": {
    required: ["emollient", "smoothing"],
    nice: ["repair", "strengthening"],
    unwanted: ["cleansing", "foaming"],
  },
  "hair-serum": {
    required: ["growth_stimulation", "strengthening"],
    nice: ["microcirculation", "soothing"],
    unwanted: ["cleansing", "foaming"],
  },
  universal: {
    required: [],
    nice: ["active", "hydration", "barrier_repair"],
    unwanted: ["cleansing", "foaming"], // if not a cleanser
  },
};

function getProductExpectations(productType: string) {
  const key = Object.keys(PRODUCT_TYPE_EXPECTATIONS).find((k) =>
    productType.toLowerCase().includes(k),
  );
  return PRODUCT_TYPE_EXPECTATIONS[key || "universal"];
}

// ---- Scoring ----
function calculateOverallScore(
  ingredients: Ingredient[],
  productType: string,
  profile: UserProfile,
): { score: number; breakdown: ScoreBreakdownItem[] } {
  const expectations = getProductExpectations(productType);
  const breakdown: ScoreBreakdownItem[] = [];

  let score = 50; // baseline

  const goodCount = ingredients.filter((i) => i.rating === "good").length;
  const badCount = ingredients.filter((i) => i.rating === "bad").length;
  const warnCount = ingredients.filter((i) => i.rating === "warning").length;
  const unknownCount = ingredients.filter((i) => i.rating === "unknown").length;
  const total = ingredients.length || 1;

  // Base ingredient quality
  const qualityScore = Math.round(((goodCount - badCount * 2 - warnCount * 0.5) / total) * 40);
  score += qualityScore;
  breakdown.push({
    id: "ingredient_quality",
    title: "Качество состава",
    score: Math.max(0, 20 + qualityScore),
    impact: qualityScore > 0 ? "positive" : qualityScore < 0 ? "negative" : "mixed",
    summary: `Хороших: ${goodCount}, плохих: ${badCount}, спорных: ${warnCount}`,
  });

  // Product-type fit
  let typeFit = 0;
  const allFunctions = ingredients.flatMap((i) => i.functions);
  const hasRequired = expectations.required.filter((r) => allFunctions.includes(r)).length;
  const hasUnwanted = expectations.unwanted.filter((u) => allFunctions.includes(u)).length;
  if (expectations.required.length > 0) {
    typeFit += (hasRequired / expectations.required.length) * 15;
  } else {
    typeFit += 10; // universal gets some baseline
  }
  typeFit -= hasUnwanted * 5;
  score += Math.round(typeFit);
  breakdown.push({
    id: "type_fit",
    title: "Соответствие типу средства",
    score: Math.max(0, Math.round(typeFit)),
    impact: typeFit > 5 ? "positive" : typeFit < 0 ? "negative" : "mixed",
    summary: expectations.required.length
      ? `Ожидаемые функции: ${hasRequired}/${expectations.required.length}`
      : "Универсальный анализ",
  });

  // Safety for profile
  let safety = 0;
  const dbMatches = ingredients.map((i) => {
    const m = matchIngredient(i.name);
    return m.entry;
  });
  if (profile.pregnancy) {
    const unsafePregnancy = dbMatches.filter((e) => e && !e.pregnancySafe).length;
    if (unsafePregnancy > 0) {
      safety -= 15;
      breakdown.push({
        id: "pregnancy_safety",
        title: "Безопасность при беременности",
        score: 0,
        impact: "negative",
        summary: `Найдено ${unsafePregnancy} небезопасных компонента(ов)`,
      });
    } else {
      safety += 5;
      breakdown.push({
        id: "pregnancy_safety",
        title: "Безопасность при беременности",
        score: 5,
        impact: "positive",
        summary: "Все компоненты безопасны",
      });
    }
  }
  if (profile.sensitivity === "high") {
    const irritants = dbMatches.filter(
      (e) =>
        e &&
        (e.rating === "bad" ||
          e.conflicts.length > 0 ||
          e.category === "surfactant" ||
          e.category === "additive"),
    ).length;
    if (irritants > 2) {
      safety -= 10;
      breakdown.push({
        id: "sensitivity",
        title: "Подходит чувствительной коже",
        score: 0,
        impact: "negative",
        summary: `Много потенциальных раздражителей: ${irritants}`,
      });
    } else {
      safety += 5;
      breakdown.push({
        id: "sensitivity",
        title: "Подходит чувствительной коже",
        score: 5,
        impact: "positive",
        summary: "Минимум раздражителей",
      });
    }
  } else {
    breakdown.push({
      id: "sensitivity",
      title: "Подходит чувствительной коже",
      score: 5,
      impact: "neutral",
      summary: "Умеренная чувствительность — стандартная проверка",
    });
    safety += 5;
  }
  score += safety;

  // Transparency
  const knownRatio = (total - unknownCount) / total;
  const transparencyScore = Math.round(knownRatio * 10);
  score += transparencyScore;
  breakdown.push({
    id: "transparency",
    title: "Прозрачность состава",
    score: transparencyScore,
    impact: transparencyScore > 5 ? "positive" : "mixed",
    summary: `Распознано ${Math.round(knownRatio * 100)}% компонентов`,
  });

  score = Math.max(0, Math.min(100, score));
  return { score, breakdown };
}

// ---- Structured report generation ----
function generateStructuredReport(
  ingredients: Ingredient[],
  productType: string,
  profile: UserProfile,
): StructuredReport {
  const findings: StructuredReportFinding[] = [];
  const dbMatches = ingredients.map((i) => ({ ing: i, db: matchIngredient(i.name).entry }));

  // Key actives
  const actives = dbMatches.filter(({ db }) => db && db.category === "active" && db.rating === "good");
  if (actives.length > 0) {
    findings.push({
      icon: "✅",
      name: "Активные компоненты",
      note: actives.map((a) => a.db!.name).join(", ") + ". Действуют на клеточном уровне.",
    });
  }

  // Irritants
  const irritants = dbMatches.filter(
    ({ db }) => db && (db.rating === "bad" || db.category === "surfactant"),
  );
  if (irritants.length > 0) {
    findings.push({
      icon: "❌",
      name: "Потенциальные раздражители",
      note: irritants.map((i) => i.db!.name).join(", ") + ". Могут вызвать реакцию.",
    });
  }

  // Warnings
  const warns = dbMatches.filter(({ db }) => db && db.rating === "warning");
  if (warns.length > 0) {
    findings.push({
      icon: "⚠️",
      name: "Требуют внимания",
      note: warns.map((w) => w.db!.name).join(", ") + ". Используйте с осторожностью.",
    });
  }

  // Marketing doses
  const marketing = ingredients.filter((i) => i.isMarketing);
  if (marketing.length > 0) {
    findings.push({
      icon: "💡",
      name: "Маркетинговые дозы",
      note: `${marketing.length} компонент(ов) в следовых количествах — эффект минимален.`,
    });
  }

  const skinMatch: StructuredReportSkinMatch[] = [];
  const skinTypes: { type: string; concerns: string[]; unwanted: string[] }[] = [
    { type: "Жирная", concerns: ["sebum_control", "anti_acne", "pore_care"], unwanted: ["occlusive", "emollient"] },
    { type: "Сухая", concerns: ["hydration", "barrier_repair", "emollient"], unwanted: ["exfoliation", "surfactant", "alcohol"] },
    { type: "Чувствительная", concerns: ["soothing", "barrier_repair"], unwanted: ["fragrance", "essential oils", "alcohol", "active"] },
    { type: "Комбинированная", concerns: ["sebum_control", "hydration"], unwanted: ["occlusive", "heavy oils"] },
    { type: "Нормальная", concerns: ["hydration", "antioxidant"], unwanted: [] },
  ];

  const allFunctions = ingredients.flatMap((i) => i.functions);
  for (const st of skinTypes) {
    const matches = st.concerns.filter((c) => allFunctions.includes(c)).length;
    const conflicts = st.unwanted.filter((u) =>
      ingredients.some((i) => i.name.toLowerCase().includes(u) || i.functions.includes(u as any)),
    ).length;

    let verdict: string;
    if (conflicts > 0 && matches === 0) verdict = "❌ Риск";
    else if (conflicts > 0) verdict = "⚠️ Осторожно";
    else if (matches > 0) verdict = "✅ Подходит";
    else verdict = "⚠️ Осторожно";

    skinMatch.push({
      type: st.type,
      verdict,
      reason: `${matches} из ${st.concerns.length} потребностей покрыто`,
    });
  }

  // Conclusion
  const goodCount = ingredients.filter((i) => i.rating === "good").length;
  const badCount = ingredients.filter((i) => i.rating === "bad").length;
  let conclusion = "";
  if (badCount > 2) {
    conclusion = `Средство содержит ${badCount} проблемных компонента(ов). Не рекомендуем для регулярного использования.`;
  } else if (goodCount > 3 && badCount === 0) {
    conclusion = `Отличный состав: ${goodCount} полезных компонентов, нет красных флагов. Подходит для большинства типов кожи.`;
  } else if (goodCount > 0) {
    conclusion = `Средний состав: есть полезные компоненты, но есть и моменты на заметку. Соответствует заявленному типу — ${productType}.`;
  } else {
    conclusion = `Состав не распознан полностью. Возможно, это новая или редкая формула.`;
  }

  return {
    flash_verdict: badCount > 2 ? "Плохой состав" : goodCount > 3 ? "Отличный состав" : "Средний состав",
    findings: findings.length ? findings : [{ icon: "💡", name: "Информация недостаточна", note: "Мало распознанных компонентов для детального анализа." }],
    skin_match: skinMatch,
    conclusion,
  };
}

function generateProductProfile(ingredients: Ingredient[], productType: string): ProductProfile {
  const allFunctions = ingredients.flatMap((i) => i.functions);
  const dbMatches = ingredients.map((i) => matchIngredient(i.name).entry).filter(Boolean) as IngredientDBEntry[];

  const actions: ProductAction[] = [];
  const axisMap: Record<string, { labelRu: string; contributors: Set<string> }> = {};

  for (const db of dbMatches) {
    for (const fn of db.functions) {
      const axis = fn as any;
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
      };
      if (map[axis]) {
        if (!axisMap[axis]) axisMap[axis] = { labelRu: map[axis], contributors: new Set() };
        axisMap[axis].contributors.add(db.name);
      }
    }
  }

  for (const [axis, data] of Object.entries(axisMap)) {
    actions.push({
      axis: axis as any,
      labelRu: data.labelRu,
      strength: Math.min(3, data.contributors.size) as any,
      contributors: Array.from(data.contributors),
    });
  }

  const flags: ProductFlag[] = [];
  const badOnes = dbMatches.filter((d) => d.rating === "bad");
  const warnOnes = dbMatches.filter((d) => d.rating === "warning");
  const pregnancyUnsafe = dbMatches.filter((d) => !d.pregnancySafe);

  if (badOnes.length > 0) flags.push({ code: "IRRITANTS", labelRu: "Есть раздражители", tone: "warning" });
  if (warnOnes.length > 0) flags.push({ code: "WARNINGS", labelRu: "Требуют внимания", tone: "neutral" });
  if (pregnancyUnsafe.length > 0) flags.push({ code: "PREGNANCY", labelRu: "Не для беременных", tone: "warning" });
  if (ingredients.filter((i) => i.isMarketing).length > 2)
    flags.push({ code: "MARKETING", labelRu: "Маркетинговые дозы", tone: "neutral" });
  if (badOnes.length === 0 && warnOnes.length === 0)
    flags.push({ code: "CLEAN", labelRu: "Чистый состав", tone: "positive" });

  const knownWithConc = dbMatches.filter((d) => !d.typicalConcentration.toLowerCase().includes("extract") && !d.typicalConcentration.toLowerCase().includes("trace")).length;
  const totalKnown = dbMatches.length || 1;

  return {
    archetype: productType,
    archetypeLabelRu: productType,
    oneLiner: actions.length > 0 ? `Основное действие: ${actions[0].labelRu}` : "Универсальное средство",
    actions,
    flags,
    bestFor: profileBasedBestFor(ingredients),
    avoidIf: profileBasedAvoidIf(ingredients),
    concentrationConfidence: knownWithConc / totalKnown,
  };
}

function profileBasedBestFor(ingredients: Ingredient[]): string[] {
  const fns = new Set(ingredients.flatMap((i) => i.functions));
  const out: string[] = [];
  if (fns.has("anti_acne") || fns.has("sebum_control")) out.push("Жирная / проблемная кожа");
  if (fns.has("hydration") || fns.has("barrier_repair")) out.push("Сухая / обезвоженная кожа");
  if (fns.has("soothing") || fns.has("anti_inflammatory")) out.push("Чувствительная кожа");
  if (fns.has("anti_aging") || fns.has("cell_renewal")) out.push("Зрелая кожа");
  if (fns.has("brightening")) out.push("Кожа с пигментацией");
  if (fns.has("uv_protection")) out.push("Все типы кожи (SPF обязателен)");
  return out.length ? out : ["Все типы кожи"];
}

function profileBasedAvoidIf(ingredients: Ingredient[]): string[] {
  const dbMatches = ingredients.map((i) => matchIngredient(i.name).entry).filter(Boolean) as IngredientDBEntry[];
  const out: string[] = [];
  if (dbMatches.some((d) => !d.pregnancySafe)) out.push("Беременность / кормление");
  if (dbMatches.some((d) => d.rating === "bad" || d.category === "surfactant"))
    out.push("Гиперчувствительная / атопичная кожа");
  if (dbMatches.some((d) => d.comedogenic && d.comedogenic >= 3)) out.push("Акне-предрасположенная кожа");
  if (ingredients.some((i) => i.name.toLowerCase().includes("essential oil") || i.name.toLowerCase().includes("fragrance")))
    out.push("Реакция на ароматизаторы");
  return out.length ? out : ["Нет явных противопоказаний"];
}

// ---- Main export: single product analysis ----
export async function analyzeProductLocally(
  rawComposition: string,
  productType: string,
  productTypeRu: string,
  profile: UserProfile,
): Promise<AnalysisResult> {
  const rawNames = normalizeInci(rawComposition);
  const ingredients: Ingredient[] = rawNames.map((name, idx) => buildIngredient(name, idx));

  const { score, breakdown } = calculateOverallScore(ingredients, productType, profile);
  const structuredReport = generateStructuredReport(ingredients, productType, profile);
  const productProfile = generateProductProfile(ingredients, productType);

  // Conflicts / synergies within the product
  const dbMatches = ingredients.map((i) => matchIngredient(i.name).entry).filter(Boolean) as IngredientDBEntry[];
  const conflicts: string[] = [];
  const synergies: string[] = [];
  const conflictPairs = new Set<string>();
  const synergyPairs = new Set<string>();

  for (let i = 0; i < dbMatches.length; i++) {
    for (let j = i + 1; j < dbMatches.length; j++) {
      const a = dbMatches[i];
      const b = dbMatches[j];
      if (a.conflicts.some((c) => b.name.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(b.name.toLowerCase()))) {
        const pair = [a.name, b.name].sort().join(" + ");
        if (!conflictPairs.has(pair)) {
          conflictPairs.add(pair);
          conflicts.push(`${a.name} + ${b.name}: ${a.name} конфликтует с ${b.name}`);
        }
      }
      if (a.synergies.some((s) => b.name.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(b.name.toLowerCase()))) {
        const pair = [a.name, b.name].sort().join(" + ");
        if (!synergyPairs.has(pair)) {
          synergyPairs.add(pair);
          synergies.push(`${a.name} + ${b.name}: усиление действия`);
        }
      }
    }
  }

  const comedogenic = ingredients
    .map((i) => {
      const db = matchIngredient(i.name).entry;
      return db && db.comedogenic !== null && db.comedogenic > 0
        ? { name: i.name, rating: db.comedogenic, description: `Комедогенность ${db.comedogenic}/5` }
        : null;
    })
    .filter(Boolean) as { name: string; rating: number; description: string }[];

  const warnings: string[] = [];
  if (profile.pregnancy && dbMatches.some((d) => !d.pregnancySafe)) {
    warnings.push("Содержит компоненты, не рекомендуемые при беременности");
  }
  if (profile.sensitivity === "high" && dbMatches.some((d) => d.rating === "bad" || d.category === "surfactant")) {
    warnings.push("Высокий риск раздражения для чувствительной кожи");
  }

  const marketingIngredients = ingredients.filter((i) => i.isMarketing).map((i) => i.name);

  const scales: AnalysisScale[] = [
    { id: "safety", name: "Безопасность", score: Math.max(0, 100 - dbMatches.filter((d) => d.rating === "bad").length * 20), maxScore: 100, inverted: false, description: "Оценка потенциального раздражения" },
    { id: "efficacy", name: "Эффективность", score: Math.min(100, dbMatches.filter((d) => d.category === "active").length * 25), maxScore: 100, inverted: false, description: "Наличие активных компонентов" },
    { id: "quality", name: "Качество базы", score: Math.min(100, dbMatches.filter((d) => d.category === "moisturizer" || d.category === "emulsifier").length * 15), maxScore: 100, inverted: false, description: "Качество вспомогательных компонентов" },
    { id: "transparency", name: "Прозрачность", score: Math.round(((ingredients.length - ingredients.filter((i) => i.rating === "unknown").length) / (ingredients.length || 1)) * 100), maxScore: 100, inverted: false, description: "Доля распознанных ингредиентов" },
  ];

  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    date: new Date().toISOString(),
    productType,
    productTypeRu: productTypeRu || productType,
    rawComposition,
    overallScore: score,
    algorithmVerdict: structuredReport.flash_verdict,
    ingredients,
    scales,
    comedogenic,
    warnings,
    conflicts,
    synergies,
    hasMarketingDoses: marketingIngredients.length > 0,
    marketingIngredients,
    marketingDoseCount: marketingIngredients.length,
    structuredReport,
    scoreBreakdown: breakdown,
    nextSteps: generateNextSteps(ingredients, productType, profile),
    productProfile,
  };
}

function generateNextSteps(ingredients: Ingredient[], productType: string, profile: UserProfile): string[] {
  const steps: string[] = [];
  const hasRetinoid = ingredients.some((i) => i.name.toLowerCase().includes("retinol") || i.name.toLowerCase().includes("tretinoin") || i.name.toLowerCase().includes("adapalene"));
  const hasAcid = ingredients.some((i) => i.name.toLowerCase().includes("acid") && !i.name.toLowerCase().includes("hyaluronic") && !i.name.toLowerCase().includes("amino"));
  const hasSPF = ingredients.some((i) => i.functions.includes("uv_protection"));
  const hasNiacinamide = ingredients.some((i) => i.name.toLowerCase().includes("niacinamide"));

  if (hasRetinoid) {
    steps.push("Используйте только вечером");
    steps.push("Обязательно наносите SPF 30+ утром");
    steps.push("Начинайте 2–3 раза в неделю, постепенно увеличивая частоту");
  }
  if (hasAcid) {
    steps.push("Используйте вечером — кислоты повышают чувствительность к солнцу");
    steps.push("Не смешивайте с ретиноидами в одном уходе");
  }
  if (productType === "spf" && !hasSPF) {
    steps.push("В составе не обнаружено UV-фильтров — средство не защищает от солнца");
  }
  if (productType === "cleanser" || productType === "face-wash" || productType === "shampoo") {
    steps.push("Смывайте тёплой водой, не горячей");
    steps.push("Проверьте, не сухая ли кожа после умывания — сухость = агрессивное средство");
  }
  if (hasNiacinamide) {
    steps.push("Ниацинамид совместим с большинством компонентов — удобный базовый актив");
  }
  if (profile.pregnancy && ingredients.some((i) => i.name.toLowerCase().includes("retinol"))) {
    steps.push("⚠️ Ретиноиды запрещены при беременности — замените на бакучиол или азелаиновую кислоту");
  }
  if (steps.length === 0) {
    steps.push("Включите в рутину последовательно: очищение → увлажнение → SPF (утром)");
  }
  return steps;
}

// ---- Cosmetic bag analysis ----
export function analyzeCosmeticBagLocally(
  items: CosmeticBagItem[],
  profile: UserProfile,
): CosmeticBagAnalysis {
  const allConflicts: RoutineConflict[] = [];
  const allSynergies: RoutineSynergy[] = [];
  const missingSteps: MissingStep[] = [];
  const recommendations: string[] = [];

  // Collect all ingredients from all items
  const itemIngredients = items.map((item) => ({
    item,
    dbEntries: item.ingredients
      .map((i) => matchIngredient(i.name).entry)
      .filter(Boolean) as IngredientDBEntry[],
  }));

  // Check time-of-day conflicts
  const amItems = items.filter((i) => i.timeOfDay === "am" || i.timeOfDay === "both");
  const pmItems = items.filter((i) => i.timeOfDay === "pm" || i.timeOfDay === "both");

  for (const item of amItems) {
    const hasRetinoid = item.ingredients.some(
      (i) =>
        i.name.toLowerCase().includes("retinol") ||
        i.name.toLowerCase().includes("tretinoin") ||
        i.name.toLowerCase().includes("adapalene") ||
        i.name.toLowerCase().includes("tazarotene"),
    );
    if (hasRetinoid) {
      allConflicts.push({
        severity: "critical",
        products: [item.name],
        reason: "Ретиноиды фоточувствительны — нельзя использовать утром",
        recommendation: "Перенесите в вечернюю рутину",
      });
    }
  }

  // Cross-product conflicts
  for (let i = 0; i < itemIngredients.length; i++) {
    for (let j = i + 1; j < itemIngredients.length; j++) {
      const a = itemIngredients[i];
      const b = itemIngredients[j];

      for (const ia of a.dbEntries) {
        for (const ib of b.dbEntries) {
          if (ia.conflicts.some((c) => ib.name.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(ib.name.toLowerCase()))) {
            allConflicts.push({
              severity: "warning",
              products: [a.item.name, b.item.name],
              reason: `${ia.name} конфликтует с ${ib.name}`,
              recommendation: `Не используйте ${a.item.name} и ${b.item.name} в одной рутине. Разнесите на утро/вечер или разные дни.`,
            });
          }
          if (ia.synergies.some((s) => ib.name.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(ib.name.toLowerCase()))) {
            allSynergies.push({
              products: [a.item.name, b.item.name],
              benefit: `Усиление действия ${ia.name} и ${ib.name}`,
              mechanism: "Синергетическое взаимодействие повышает эффективность обоих компонентов.",
            });
          }
        }
      }
    }
  }

  // Missing steps analysis
  const hasCleanser = items.some((i) => i.productType === "cleanser" || i.productType === "face-wash");
  const hasMoisturizer = items.some((i) => i.productType === "cream" || i.productType === "essence");
  const hasSPF = items.some((i) => i.productType === "spf" || i.ingredients.some((ing) => ing.functions.includes("uv_protection")));
  const hasSerum = items.some((i) => i.productType === "serum" || i.productType === "ampoule");

  if (!hasCleanser) {
    missingSteps.push({
      step: "Очищение",
      importance: "critical",
      reason: "Без очищения остальные продукты работают хуже",
      suggestedProducts: ["Мягкая пенка","Гель для умывания"],
    });
  }
  if (!hasMoisturizer) {
    missingSteps.push({
      step: "Увлажнение / Крем",
      importance: "critical",
      reason: "Барьер кожи нуждается в увлажнении",
      suggestedProducts: ["Увлажняющий крем","Эссенция"],
    });
  }
  if (!hasSPF) {
    missingSteps.push({
      step: "SPF (солнцезащита)",
      importance: "critical",
      reason: "Самый эффективный анти-эйдж — SPF каждый день",
      suggestedProducts: ["SPF 30–50"],
    });
  }
  if (!hasSerum) {
    missingSteps.push({
      step: "Сыворотка / Актив",
      importance: "recommended",
      reason: "Для целевого решения проблем кожи",
      suggestedProducts: ["Сыворотка с ниацинамидом","Витамин C"],
    });
  }

  // Routine order
  const amOrder: RoutineOrderEntry[] = [];
  const pmOrder: RoutineOrderEntry[] = [];

  const orderRules: Record<string, number> = {
    cleanser: 1,
    "face-wash": 1,
    toner: 2,
    essence: 3,
    serum: 4,
    ampoule: 4,
    cream: 5,
    "eye-cream": 5,
    mask: 6,
    spf: 7,
  };

  for (const item of items) {
    const step = orderRules[item.productType] || 4;
    const entry: RoutineOrderEntry = { productId: item.id, step, waitTime: step === 4 ? 120 : 60 };
    if (item.timeOfDay === "am" || item.timeOfDay === "both") amOrder.push(entry);
    if (item.timeOfDay === "pm" || item.timeOfDay === "both") pmOrder.push(entry);
  }

  amOrder.sort((a, b) => a.step - b.step);
  pmOrder.sort((a, b) => a.step - b.step);

  // Duplicate actives
  const activeCounts: Record<string, { count: number; products: string[] }> = {};
  for (const { item, dbEntries } of itemIngredients) {
    for (const db of dbEntries) {
      if (db.category === "active") {
        if (!activeCounts[db.name]) activeCounts[db.name] = { count: 0, products: [] };
        activeCounts[db.name].count++;
        activeCounts[db.name].products.push(item.name);
      }
    }
  }
  const duplicateActives = Object.entries(activeCounts)
    .filter(([, v]) => v.count > 1)
    .map(([name, v]) => ({ name, count: v.count, products: v.products }));

  if (duplicateActives.length > 0) {
    recommendations.push(`Дублирующиеся активы: ${duplicateActives.map((d) => d.name).join(", ")}. Рассмотрите чередование, чтобы избежать перегрузки.`);
  }

  // Score calculation
  const conflictPenalty = allConflicts.filter((c) => c.severity === "critical").length * 20 + allConflicts.filter((c) => c.severity === "warning").length * 10;
  const synergyBonus = allSynergies.length * 5;
  const missingPenalty = missingSteps.filter((m) => m.importance === "critical").length * 15;

  let overallScore = Math.max(0, Math.min(100, 70 - conflictPenalty + synergyBonus - missingPenalty));
  let compatibilityScore = Math.max(0, Math.min(100, 100 - conflictPenalty));

  const allFunctions = items.flatMap((i) => i.ingredients.flatMap((ing) => ing.functions));
  const concernsAddressed: string[] = [];
  const concernsMissed: string[] = [];

  const concernMap: Record<string, string[]> = {
    brightening: ["brightening","anti_inflammatory"],
    antiaging: ["anti_aging","cell_renewal","antioxidant"],
    hydration: ["hydration","barrier_repair"],
    acne: ["anti_acne","sebum_control","anti_inflammatory"],
    pore_minimizing: ["pore_care","sebum_control"],
    barrier_repair: ["barrier_repair","hydration"],
    even_tone: ["brightening","anti_inflammatory"],
    soothing: ["soothing","anti_inflammatory"],
    firming: ["anti_aging","firming"],
  };

  for (const [concern, needed] of Object.entries(concernMap)) {
    const has = needed.some((n) => allFunctions.includes(n));
    if (has) concernsAddressed.push(concern);
    else concernsMissed.push(concern);
  }

  const goalCoverage = concernsAddressed.length / (concernsAddressed.length + concernsMissed.length || 1);

  return {
    overallScore,
    compatibilityScore,
    goalCoverage: Math.round(goalCoverage * 100),
    conflicts: allConflicts,
    synergies: allSynergies,
    missingSteps,
    routineOrder: { am: amOrder, pm: pmOrder },
    weeklySchedule: [],
    skinTypeMatch: 80, // simplified
    concernsAddressed,
    concernsMissed,
    items,
    selectedGoal: "hydration" as any,
    goalLabel: "Увлажнение",
    missingActives: missingSteps.map((m) => ({
      name: m.step,
      importance: m.importance,
      reason: m.reason,
    })),
    duplicateActives,
    recommendations,
  };
}

export function parseRawCompositionLocally(rawComposition: string, productType?: string): { ingredients: Ingredient[]; summary: any } {
  const rawNames = normalizeInci(rawComposition);
  const ingredients: Ingredient[] = rawNames.map((name, idx) => buildIngredient(name, idx));
  return {
    ingredients,
    summary: { total: ingredients.length, known: ingredients.filter((i) => i.rating !== "unknown").length },
  };
}

export function compareProductsLocally(
  a: AnalysisResult,
  b: AnalysisResult,
): import("../types").RoutineComparisonResult {
  const conflicts: string[] = [];
  const synergies: string[] = [];
  const aDb = a.ingredients.map((i) => matchIngredient(i.name).entry).filter(Boolean) as IngredientDBEntry[];
  const bDb = b.ingredients.map((i) => matchIngredient(i.name).entry).filter(Boolean) as IngredientDBEntry[];

  for (const ia of aDb) {
    for (const ib of bDb) {
      if (ia.conflicts.some((c) => ib.name.toLowerCase().includes(c.toLowerCase()) || c.toLowerCase().includes(ib.name.toLowerCase()))) {
        conflicts.push(`${ia.name} (в ${a.productTypeRu}) конфликтует с ${ib.name} (в ${b.productTypeRu})`);
      }
      if (ia.synergies.some((s) => ib.name.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(ib.name.toLowerCase()))) {
        synergies.push(`${ia.name} + ${ib.name}: усиление действия`);
      }
    }
  }

  // Time-of-day check
  const hasRetinoidA = a.ingredients.some((i) =>
    i.name.toLowerCase().includes("retinol") ||
    i.name.toLowerCase().includes("tretinoin") ||
    i.name.toLowerCase().includes("adapalene"),
  );
  const hasAcidB = b.ingredients.some((i) =>
    (i.name.toLowerCase().includes("acid") && !i.name.toLowerCase().includes("hyaluronic") && !i.name.toLowerCase().includes("amino")) ||
    i.name.toLowerCase().includes("aha") ||
    i.name.toLowerCase().includes("bha"),
  );
  if (hasRetinoidA && hasAcidB) {
    conflicts.push(`Ретиноид в "${a.productTypeRu}" + кислота в "${b.productTypeRu}": не используйте в одной рутине`);
  }

  const score = Math.max(0, 100 - conflicts.length * 15 + synergies.length * 5);
  let label = "Отличная совместимость";
  if (score < 50) label = "Плохая совместимость";
  else if (score < 80) label = "Средняя совместимость";

  return {
    overallCompatibility: score,
    compatibilityLabel: label,
    conflicts,
    synergies,
    aiConclusion: conflicts.length > 0
      ? `Обнаружены ${conflicts.length} конфликтов между продуктами. Рекомендуется разнести их на разное время суток или чередовать дни.`
      : `Продукты совместимы. ${synergies.length > 0 ? `Обнаружено ${synergies.length} синергий — эффект усилится.` : "Нет явных конфликтов."}`,
    actionPlan: conflicts.length > 0
      ? ["Разнесите продукты на утро/вечер", "Не используйте в один день", "Следите за реакцией кожи"]
      : ["Можно использовать вместе", "Подождите 1–2 минуты между нанесением"],
  };
}

export function analyzeHistoryShelfLocally(items: AnalysisResult[]): import("../types").ShelfAnalysisResult {
  const allIngredients = items.flatMap((it) => it.ingredients);
  const allFunctions = allIngredients.flatMap((i) => i.functions);
  const dbEntries = allIngredients.map((i) => matchIngredient(i.name).entry).filter(Boolean) as IngredientDBEntry[];

  const conflicts: string[] = [];
  const synergies: string[] = [];
  const activeClasses = new Set<string>();

  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const aDb = items[i].ingredients.map((ing) => matchIngredient(ing.name).entry).filter(Boolean) as IngredientDBEntry[];
      const bDb = items[j].ingredients.map((ing) => matchIngredient(ing.name).entry).filter(Boolean) as IngredientDBEntry[];
      for (const ia of aDb) {
        for (const ib of bDb) {
          if (ia.conflicts.some((c) => ib.name.toLowerCase().includes(c.toLowerCase()))) {
            conflicts.push(`${items[i].productTypeRu} + ${items[j].productTypeRu}: ${ia.name} конфликтует с ${ib.name}`);
          }
          if (ia.synergies.some((s) => ib.name.toLowerCase().includes(s.toLowerCase()))) {
            synergies.push(`${items[i].productTypeRu} + ${items[j].productTypeRu}: ${ia.name} + ${ib.name}`);
          }
        }
      }
    }
  }

  for (const db of dbEntries) {
    if (db.category === "active") activeClasses.add(db.name);
  }

  const duplicateActives = Array.from(activeClasses).filter((name) =>
    items.filter((it) => it.ingredients.some((ing) => ing.name === name)).length > 1,
  );

  const missingSteps: string[] = [];
  if (!items.some((i) => i.productType === "cleanser" || i.productType === "face-wash")) missingSteps.push("Очищение");
  if (!items.some((i) => i.productType === "spf")) missingSteps.push("SPF");
  if (!items.some((i) => i.productType === "cream" || i.productType === "essence")) missingSteps.push("Увлажнение");

  return {
    shelfScore: Math.max(0, 100 - conflicts.length * 10 + synergies.length * 5 - missingSteps.length * 10),
    summary: `Анализ полки: ${items.length} средств. ${conflicts.length} конфликтов, ${synergies.length} синергий.`,
    conflicts,
    synergies,
    duplicateActives,
    missingSteps,
    recommendations: [
      ...missingSteps.map((s) => `Добавьте: ${s}`),
      ...duplicateActives.map((a) => `Дублируется ${a} — рассмотрите чередование.`),
    ],
  };
}

export function analyzeShelfLocally(items: CosmeticBagItem[]): import("../types").ShelfAnalysisResult {
  const allFunctions = items.flatMap((i) => i.ingredients.flatMap((ing) => ing.functions));
  const activeClasses = new Set<string>();
  for (const item of items) {
    for (const ing of item.ingredients) {
      const db = matchIngredient(ing.name).entry;
      if (db && db.category === "active") activeClasses.add(db.name);
    }
  }

  const conflicts: string[] = [];
  const synergies: string[] = [];

  // simplified cross-conflict
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i].ingredients.map((ing) => matchIngredient(ing.name).entry).filter(Boolean) as IngredientDBEntry[];
      const b = items[j].ingredients.map((ing) => matchIngredient(ing.name).entry).filter(Boolean) as IngredientDBEntry[];
      for (const ia of a) {
        for (const ib of b) {
          if (ia.conflicts.some((c) => ib.name.toLowerCase().includes(c.toLowerCase()))) {
            conflicts.push(`${items[i].name} + ${items[j].itemName || items[j].name}: ${ia.name} конфликтует с ${ib.name}`);
          }
          if (ia.synergies.some((s) => ib.name.toLowerCase().includes(s.toLowerCase()))) {
            synergies.push(`${items[i].name} + ${items[j].itemName || items[j].name}: ${ia.name} + ${ib.name}`);
          }
        }
      }
    }
  }

  const missingSteps: string[] = [];
  if (!items.some((i) => i.productType === "cleanser" || i.productType === "face-wash")) missingSteps.push("Очищение");
  if (!items.some((i) => i.productType === "spf")) missingSteps.push("SPF");
  if (!items.some((i) => i.productType === "cream" || i.productType === "essence")) missingSteps.push("Увлажнение");

  const duplicateActives = Array.from(activeClasses).filter((a) =>
    items.filter((it) => it.ingredients.some((ing) => ing.name === a)).length > 1,
  );

  return {
    shelfScore: Math.max(0, 100 - conflicts.length * 10 + synergies.length * 5 - missingSteps.length * 10),
    summary: `Анализ косметички: ${items.length} средств. ${conflicts.length} конфликтов, ${synergies.length} синергий.`,
    conflicts,
    synergies,
    duplicateActives,
    missingSteps,
    recommendations: [
      ...missingSteps.map((s) => `Добавьте: ${s}`),
      ...duplicateActives.map((a) => `У вас дублируется ${a} — рассмотрите чередование.`),
    ],
  };
}

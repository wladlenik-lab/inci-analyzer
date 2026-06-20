/**
 * Hair Serum Analyzer — полная реализация.
 *
 * Сыворотки для волос фокусируются на:
 * 1. Активных ингредиентах в высокой концентрации (витамины, пептиды)
 * 2. Стимуляции роста (кофеин, касторовое масло, розмарин)
 * 3. Укреплении луковиц и профилактике выпадения
 * 4. Улучшении микроциркуляции кожи головы
 * 5. Защите от стресса (антизоксиданты)
 */

import { Ingredient, UserProfile } from "../../types";
import { IngredientDBEntry } from "../../data/ingredientsDatabase";
import { DetailedProductAnalysis, RedFlag } from "../../types/productAnalysis";

const genId = () => Math.random().toString(36).substring(2, 15);

export interface HairSerumAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ===== КАТЕГОРИИ АКТИВОВ =====

const GROWTH_ACTIVES = [
  "caffeine", "coffee extract", "castor oil", "ricinus communis oil",
  "rosemary oil", "rosmarinus officinalis leaf oil", "rosemary extract",
  "biotin", "vitamin h", "peptide", "aminexil", "redensyl", "procapil",
  "capixyl", "bacopa monnieri", "gotu kola", "centella asiatica",
  "diaminopyrimidine oxide", "arginine", "pyridoxine"
];

const TREATMENT_ACTIVES = [
  "diaminopyrimidine oxide", "minoxidil", "finasteride", "aminexil"
];

const SCALP_SOOTHING = [
  "aloe vera", "aloe barbadensis", "panthenol", "vitamin b5", "calcium pantothenate",
  "niacinamide", "vitamin b3", "zinc pca", "tea tree oil",
  "melaleuca alternifolia leaf oil", "chamomile", "bisabolol",
  "allantoin", "oat extract", "avena sativa"
];

const DHT_BLOCKERS = [
  "saw palmetto", "serenoa serrulata", "pumpkin seed oil",
  "cucurbita pepo seed oil", "ketoconazole", "zinc"
];

const ANTIOXIDANTS = [
  "vitamin e", "tocopherol", "vitamin c", "ascorbic acid", "ascorbyl glucoside",
  "green tea", "camellia sinensis", "resveratrol", "coenzyme q10",
  "ubiquinone", "ferulic acid", "niacinamide"
];

const PROTEINS = [
  "keratin", "hydrolyzed keratin", "silk protein", "hydrolyzed silk",
  "collagen", "hydrolyzed collagen", "wheat protein", "soy protein",
  "amino acid", "arginine", "lysine", "cysteine"
];

const MOISTURE_AGENTS = [
  "hyaluronic acid", "sodium hyaluronate", "glycerin", "betaine",
  "sodium pca", "urea", "honey", "propane diol", "propylene glycol", "pentylene glycol"
];

const PENETRATION_ENHANCERS = [
  "alcohol", "ethanol", "propanediol", "propylene glycol",
  "lecithin", "phospholipid"
];

const SENSITIZERS = [
  "fragrance", "parfum", "essential oil", "menthol", "peppermint oil",
  "eucalyptus oil", "cinnamon", "limonene", "linalool"
];

// ===== ХЕЛПЕРЫ =====

function n(name: string): string { return name.toLowerCase().trim(); }

function find(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>, catalog: string[]): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const name = n(ing.name);
    if (catalog.some(cat => name.includes(cat))) { found.push(ing.name); continue; }
    const db = dbMap.get(name);
    if (db?.hairFunctions?.some(fn => catalog.some(cat => fn.toLowerCase().includes(cat)))) found.push(ing.name);
  }
  return Array.from(new Set(found));
}

function countScore(found: string[], weight: number): number { return Math.min(100, found.length * weight); }

function analyzePorosityFit(ingredients: Ingredient[], profile: UserProfile, dbMap: Map<string, IngredientDBEntry>) {
  const light = find(ingredients, dbMap, ["water", "aloe", "hyaluronic"]);
  const heavy = find(ingredients, dbMap, ["oil", "butter", "silicone"]);
  let low = 0, med = 0, high = 0;
  if (light.length > heavy.length) low += 2;
  if (heavy.length > light.length) high += 2;
  med = 1;
  return { low, medium: med, high, bestFor: high > low ? "high" : low > high ? "low" : "all" };
}

function determineProductGoal(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>): 'hair_treatment' | 'hair_serum' {
  // Клинические активы по имени (Aminexil, Minoxidil, Finasteride)
  const hasTreatmentByName = ingredients.some(ing => {
    const name = n(ing.name);
    return TREATMENT_ACTIVES.some(t => name.includes(t));
  });

  // Growth-стимуляторы по hairFunctions (пептиды, кофеин, пиридоксин и др.)
  const hasGrowthStimulator = ingredients.some(ing => {
    const db = dbMap.get(n(ing.name));
    return db?.hairFunctions?.some(fn => fn.toLowerCase().includes('growth stimulation'));
  });

  const treatmentCount = find(ingredients, dbMap, TREATMENT_ACTIVES).length;

  // Лечебная ампула/концентрат: клинический актив в концентрированной формуле (< 25 ингредиентов)
  // ИЛИ growth-стимулятор в очень концентрированной формуле (< 20 ингредиентов) — характерно для ампул
  if (hasTreatmentByName && ingredients.length < 25) return 'hair_treatment';
  if (hasGrowthStimulator && ingredients.length < 20) return 'hair_treatment';
  if (treatmentCount >= 1 && ingredients.length < 20) return 'hair_treatment';
  return 'hair_serum';
}

function calculateAdaptiveWeights(goal: 'hair_treatment' | 'hair_serum', hasTreatmentActives: boolean): Record<string, number> {
  if (goal === 'hair_treatment' || hasTreatmentActives) {
    return {
      growth: 0.45,
      scalp: 0.15,
      dht: 0.10,
      antioxidant: 0.10,
      protein: 0.10,
      moisture: 0.10,
    };
  }
  return {
    growth: 0.20,
    scalp: 0.20,
    dht: 0.15,
    antioxidant: 0.15,
    protein: 0.15,
    moisture: 0.15,
  };
}

function detectRedFlags(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>, _profile: UserProfile): RedFlag[] {
  const flags: RedFlag[] = [];

  // 1. Sensitizers / fragrance / allergens — detect by DB category, allergen flag, or name
  const sensitizers = ingredients.filter(ing => {
    const name = n(ing.name);
    const db = dbMap.get(name);
    if (db?.category === 'fragrance' || db?.allergenFlag === true) return true;
    if (SENSITIZERS.some(s => name.includes(s))) return true;
    return false;
  }).map(i => i.name);
  if (sensitizers.length > 0) {
    flags.push({
      id: genId(), type: "warning", severity: "warning",
      message: `Потенциальные раздражители: ${sensitizers.slice(0, 3).join(", ")}.`,
      ingredient: sensitizers[0],
      recommendation: "Протестируйте на небольшом участке кожи головы перед регулярным использованием."
    });
  }

  // 2. Drying alcohols — severity depends on position in formula
  const dryingAlcohols = ingredients.filter(i => {
    const name = n(i.name);
    return name === "alcohol" || name === "ethanol" || name === "denatured alcohol" || name.includes("sd alcohol") || name.includes("alcohol denat");
  });
  if (dryingAlcohols.length > 0) {
    const earlyPosition = dryingAlcohols.some(a => a.position !== undefined && a.position < 5);
    flags.push({
      id: genId(), type: "warning", severity: earlyPosition ? "warning" : "medium",
      message: earlyPosition
        ? `Высокое содержание сушащего спирта (${dryingAlcohols[0].name} на ${dryingAlcohols[0].position !== undefined ? dryingAlcohols[0].position + 1 : 'ранней'} позиции) — может раздражать кожу головы.`
        : "Содержит сушащие спирты — возможно раздражение кожи головы.",
      ingredient: dryingAlcohols[0].name,
      recommendation: earlyPosition
        ? "Используйте не чаще 3 раз в неделю, чередуйте с увлажняющим уходом."
        : "Используйте не чаще 1 раза в день и чередуйте с увлажняющими продуктами."
    });
  }

  // 2b. BHT — спорный антиоксидант/консервант
  const bht = ingredients.find(i => n(i.name) === 'bht');
  if (bht) {
    const bhtPosition = bht.position;
    const isHighConcentration = bhtPosition !== undefined && bhtPosition < 5;
    flags.push({
      id: genId(), type: "warning", severity: isHighConcentration ? "warning" : "medium",
      message: isHighConcentration
        ? `Содержит BHT на ${bhtPosition + 1}-й позиции — высокое содержание синтетического антиоксиданта с потенциальными рисками при длительном использовании.`
        : "Содержит BHT — синтетический антиоксидант с потенциальными рисками при длительном использовании.",
      ingredient: bht.name,
      recommendation: isHighConcentration
        ? "При чувствительной коже головы избегайте ежедневного использования, чередуйте с продуктами без BHT."
        : "При чувствительной коже головы обратите внимание на реакцию."
    });
  }

  // 3. Silicones without water-soluble cleansers
  const silicones = ingredients.filter(i => n(i.name).includes("dimethicone") || n(i.name).includes("amodimethicone") || n(i.name).includes("cyclopentasiloxane"));
  if (silicones.length > 0) {
    flags.push({
      id: genId(), type: "info", severity: "low",
      message: `Содержит силиконы (${silicones.slice(0, 2).map(s => s.name).join(", ")}) — требуется глубокое очищение.`,
      ingredient: silicones[0].name,
      recommendation: "Используйте шампунь с сульфатами или кокамидопропил бетаином для смывания."
    });
  }

  // 4. Mineral oils
  const mineralOils = ingredients.filter(i => n(i.name).includes("mineral oil") || n(i.name).includes("paraffinum liquidum"));
  if (mineralOils.length > 0) {
    flags.push({
      id: genId(), type: "info", severity: "low",
      message: "Содержит минеральные масла — могут утяжелять тонкие волосы.",
      ingredient: mineralOils[0].name,
      recommendation: "Избегайте при тонких или склонных к жирности волосах."
    });
  }

  return flags;
}

function generateVerdict(score: number, growth: string[], scalp: string[], dht: string[], antioxidants: string[], goal?: 'hair_treatment' | 'hair_serum') {
  const isTreatment = goal === 'hair_treatment';
  const category = score >= 75
    ? (isTreatment ? "Клинически эффективное средство против выпадения" : "Премиум сыворотка для роста")
    : score >= 55
      ? (isTreatment ? "Целевое лечебное средство" : "Эффективная укрепляющая сыворотка")
      : (isTreatment ? "Лечебный концентрат базового уровня" : "Базовый уход для кожи головы");
  const oneLiner = isTreatment
    ? "Концентрированное лечебное средство с клинически активными компонентами"
    : growth.length > 0 ? "Сыворотка с активными стимуляторами роста" : antioxidants.length > 0 ? "Антиоксидантная сыворотка для защиты" : "Укрепляющий уход для волос";
  const parts: string[] = [];
  if (growth.length > 0) parts.push(`${growth.length} активных компонентов для стимуляции роста.`);
  if (scalp.length > 0) parts.push(`${scalp.length} успокаивающих ингредиентов.`);
  if (dht.length > 0) parts.push(`${dht.length} DHT-блокаторов.`);
  if (antioxidants.length > 0) parts.push(`${antioxidants.length} антиоксидантов.`);
  return { category, oneLiner, detailedExplanation: parts.join(" ") || (isTreatment ? "Лечебный концентрат для профилактики выпадения волос." : "Базовая сыворотка для поддержания здоровья волос."), bestFor: ["Кожа головы", "Корни волос"], avoidIf: [] };
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeHairSerum(input: HairSerumAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;
  const growth = find(ingredients, dbMap, GROWTH_ACTIVES);
  const soothing = find(ingredients, dbMap, SCALP_SOOTHING);
  const dht = find(ingredients, dbMap, DHT_BLOCKERS);
  const antioxidants = find(ingredients, dbMap, ANTIOXIDANTS);
  const proteins = find(ingredients, dbMap, PROTEINS);
  const moisture = find(ingredients, dbMap, MOISTURE_AGENTS);
  const enhancers = find(ingredients, dbMap, PENETRATION_ENHANCERS);

  const goal = determineProductGoal(ingredients, dbMap);
  const hasTreatmentActives = find(ingredients, dbMap, TREATMENT_ACTIVES).length > 0;
  const isTreatment = goal === 'hair_treatment' || hasTreatmentActives;

  // Для лечебных ампул growth-активы имеют повышенный вес и baseline
  const growthWeight = isTreatment ? 25 : 15;
  const growthBaseline = isTreatment ? 45 : 30;
  const growthScore = Math.min(100, countScore(growth, growthWeight) + growthBaseline);

  const scalpScore = Math.min(100, countScore(soothing, 12) + 30);
  const dhtScore = Math.min(100, countScore(dht, 25) + 15);
  const antioxidantScore = Math.min(100, countScore(antioxidants, 10) + 25);
  const proteinScore = Math.min(100, countScore(proteins, 10) + 20);
  const moistureScore = Math.min(100, countScore(moisture, 10) + 25);

  const weights = calculateAdaptiveWeights(goal, hasTreatmentActives);

  // Базовый взвешенный score
  const baseScore =
    growthScore * weights.growth +
    scalpScore * weights.scalp +
    dhtScore * weights.dht +
    antioxidantScore * weights.antioxidant +
    proteinScore * weights.protein +
    moistureScore * weights.moisture;

  // Бонус за концентрированную лечебную формулу: ампулы оцениваются по эффективности
  // ключевых активов, а не по широте состава
  const treatmentBonus = isTreatment ? 10 : 0;

  const overallScore = Math.min(100, Math.round(baseScore + treatmentBonus));

  const porosityFit = analyzePorosityFit(ingredients, profile, dbMap);
  const redFlags = detectRedFlags(ingredients, dbMap, profile);
  const verdict = generateVerdict(overallScore, growth, soothing, dht, antioxidants, goal);

  return {
    productType: "hair_serum",
    overallScore,
    dimensions: [
      { id: "growth_stimulation", name: "Стимуляция роста", score: growthScore, maxScore: 100, description: growth.length > 0 ? `Активы: ${growth.join(", ")}` : "Без стимуляторов роста", impact: growthScore > 60 ? "positive" : "neutral" },
      { id: "scalp_health", name: "Здоровье кожи головы", score: scalpScore, maxScore: 100, description: soothing.length > 0 ? `Успокаивающие: ${soothing.join(", ")}` : "Без успокаивающих компонентов", impact: scalpScore > 60 ? "positive" : "neutral" },
      { id: "hair_strength", name: "Укрепление", score: proteinScore, maxScore: 100, description: proteins.length > 0 ? `${proteins.length} протеинов/аминокислот` : "Без протеинов", impact: proteinScore > 50 ? "positive" : "neutral" },
      { id: "antioxidant_protection", name: "Антиоксидантная защита", score: antioxidantScore, maxScore: 100, description: antioxidants.length > 0 ? `${antioxidants.length} антиоксидантов` : "Без антиоксидантов", impact: antioxidantScore > 50 ? "positive" : "neutral" },
      { id: "hydration", name: "Увлажнение", score: moistureScore, maxScore: 100, description: moisture.length > 0 ? `${moisture.length} увлажняющих агентов` : "Без увлажнителей", impact: moistureScore > 50 ? "positive" : "neutral" }
    ],
    redFlags,
    typeSpecificProfile: {
      penetrationLevel: { penetratesHair: enhancers.length > 0, sealsOnly: enhancers.length === 0, penetratingOils: [], sealingOils: [], oilsFound: [], siliconesFound: [] },
      porosityFit,
      proteinMoisture: { ratio: proteins.length / Math.max(1, proteins.length + moisture.length), category: proteins.length > moisture.length ? "protein_heavy" : moisture.length > proteins.length * 2 ? "moisture_heavy" : "balanced", risk: "low", proteinIngredients: proteins, moistureIngredients: moisture },
      scalpBenefits: { stimulatesGrowth: growth.length > 0, growthIngredients: growth, dhtBlockers: dht, scalpHealthScore: scalpScore },
      shineAndFrizz: { antiFrizzIngredients: [], shineBoosters: antioxidants, score: antioxidantScore },
      heatProtection: { hasHeatProtection: false, protectants: [], score: 0 }
    },
    verdict,
    nextSteps: [
      "Наносите на кожу головы, а не на длину волос",
      "Массируйте круговыми движениями 2-3 минуты",
      "Используйте ежедневно или через день",
      "Минимум 3 месяца для видимого результата"
    ]
  };
}


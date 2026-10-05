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

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { calculateHeadroomScaledBonus } from '../scoring/calibration';
import {
  buildHairVerdict,
  createHairScenario,
  createHairVerdictList,
  selectHairVerdictScenario,
} from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

const genId = () => Math.random().toString(36).substring(2, 15);

export interface HairSerumAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

type HairSerumMode = 'hair_treatment' | 'hair_serum';

// ===== КАТЕГОРИИ АКТИВОВ =====

const GROWTH_ACTIVES = [
  'caffeine',
  'coffee extract',
  'castor oil',
  'ricinus communis oil',
  'rosemary oil',
  'rosmarinus officinalis leaf oil',
  'rosemary extract',
  'biotin',
  'vitamin h',
  'peptide',
  'aminexil',
  'redensyl',
  'procapil',
  'capixyl',
  'bacopa monnieri',
  'gotu kola',
  'centella asiatica',
  'diaminopyrimidine oxide',
  'arginine',
  'pyridoxine',
];

const TREATMENT_ACTIVES = ['diaminopyrimidine oxide', 'minoxidil', 'finasteride', 'aminexil'];

const CLINICAL_TREATMENT_SIGNATURES = [...TREATMENT_ACTIVES, 'redensyl', 'procapil', 'capixyl'];

const SCALP_SOOTHING = [
  'aloe vera',
  'aloe barbadensis',
  'panthenol',
  'vitamin b5',
  'calcium pantothenate',
  'niacinamide',
  'vitamin b3',
  'zinc pca',
  'tea tree oil',
  'melaleuca alternifolia leaf oil',
  'chamomile',
  'bisabolol',
  'allantoin',
  'oat extract',
  'avena sativa',
];

const DHT_BLOCKERS = [
  'saw palmetto',
  'serenoa serrulata',
  'pumpkin seed oil',
  'cucurbita pepo seed oil',
  'ketoconazole',
  'zinc',
];

const ANTIOXIDANTS = [
  'vitamin e',
  'tocopherol',
  'vitamin c',
  'ascorbic acid',
  'ascorbyl glucoside',
  'green tea',
  'camellia sinensis',
  'resveratrol',
  'coenzyme q10',
  'ubiquinone',
  'ferulic acid',
  'niacinamide',
];

const PROTEINS = [
  'keratin',
  'hydrolyzed keratin',
  'silk protein',
  'hydrolyzed silk',
  'collagen',
  'hydrolyzed collagen',
  'wheat protein',
  'soy protein',
  'amino acid',
  'arginine',
  'lysine',
  'cysteine',
];

const MOISTURE_AGENTS = [
  'hyaluronic acid',
  'sodium hyaluronate',
  'glycerin',
  'betaine',
  'sodium pca',
  'urea',
  'honey',
  'propane diol',
  'propylene glycol',
  'pentylene glycol',
];

const PENETRATION_ENHANCERS = [
  'alcohol',
  'ethanol',
  'propanediol',
  'propylene glycol',
  'lecithin',
  'phospholipid',
];

const SENSITIZERS = [
  'fragrance',
  'parfum',
  'essential oil',
  'menthol',
  'peppermint oil',
  'eucalyptus oil',
  'cinnamon',
  'limonene',
  'linalool',
];

// ===== ХЕЛПЕРЫ =====

function find(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  catalog: string[],
): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const name = normalizeIngredientName(ing.name);
    const db = dbMap.get(name);
    const searchString = (ing.name + ' ' + (db?.aliases?.join(' ') || '')).toLowerCase();
    if (catalog.some((cat) => searchString.includes(cat))) {
      found.push(ing.name);
      continue;
    }
    if (catalog.some((cat) => hasNormalizedFunction(db?.hairFunctions, cat))) found.push(ing.name);
  }
  return Array.from(new Set(found));
}

function analyzePorosityFit(
  ingredients: Ingredient[],
  profile: UserProfile,
  dbMap: Map<string, IngredientDBEntry>,
) {
  const light = find(ingredients, dbMap, ['water', 'aloe', 'hyaluronic']);
  const heavy = find(ingredients, dbMap, ['oil', 'butter', 'silicone']);
  let low = 0,
    med = 0,
    high = 0;
  if (light.length > heavy.length) low += 2;
  if (heavy.length > light.length) high += 2;
  med = 1;
  return { low, medium: med, high, bestFor: high > low ? 'high' : low > high ? 'low' : 'all' };
}

function countClinicalTreatmentSignatures(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): number {
  return find(ingredients, dbMap, CLINICAL_TREATMENT_SIGNATURES).length;
}

function buildDetectedSignalSet(names: string[]): Set<string> {
  return new Set(names.map((name) => normalizeIngredientName(name)));
}

function scoreDetectedSignals(ingredients: Ingredient[], matchedNames: string[]): number {
  const detected = buildDetectedSignalSet(matchedNames);
  let score = 0;

  for (const ingredient of ingredients) {
    if (!detected.has(normalizeIngredientName(ingredient.name))) continue;

    // WHY: режим treatment должен определяться не числом ингредиентов в INCI,
    // а тем, насколько заметно ключевые scalp/growth сигналы стоят в формуле.
    if (ingredient.position < 3) score += 1.8;
    else if (ingredient.position < 6) score += 1.3;
    else if (ingredient.position < 10) score += 0.8;
    else score += 0.45;
  }

  return score;
}

function determineProductGoal(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  growth: string[],
  dht: string[],
  soothing: string[],
  enhancers: string[],
): HairSerumMode {
  const clinicalSignatureCount = countClinicalTreatmentSignatures(ingredients, dbMap);
  const growthEvidence = scoreDetectedSignals(ingredients, growth);
  const dhtEvidence = scoreDetectedSignals(ingredients, dht);
  const scalpEvidence = scoreDetectedSignals(ingredients, soothing);
  const enhancerEvidence = scoreDetectedSignals(ingredients, enhancers);
  const focusedScalpProgram = dhtEvidence > 0 || scalpEvidence > 0 || enhancerEvidence > 0;
  const treatmentEvidence =
    growthEvidence * 1.0 + dhtEvidence * 1.15 + enhancerEvidence * 0.35 + scalpEvidence * 0.35;

  if (clinicalSignatureCount > 0) return 'hair_treatment';
  if (growth.length >= 3 && focusedScalpProgram && treatmentEvidence >= 4.4)
    return 'hair_treatment';
  if (growth.length >= 2 && dht.length > 0 && treatmentEvidence >= 3.8) return 'hair_treatment';
  if (treatmentEvidence >= 5.6 && (dhtEvidence > 0 || enhancerEvidence > 0))
    return 'hair_treatment';

  return 'hair_serum';
}

function buildHairSerumScenarioScores(
  mode: HairSerumMode,
  growth: string[],
  soothing: string[],
  dht: string[],
  antioxidants: string[],
  proteins: string[],
  moisture: string[],
  enhancers: string[],
  clinicalSignatureCount: number,
) {
  const isTreatment = mode === 'hair_treatment';
  const growthScore =
    growth.length === 0
      ? 0
      : Math.min(
          100,
          (isTreatment ? 26 : 18) +
            growth.length * (isTreatment ? 18 : 13) +
            clinicalSignatureCount * 10 +
            (enhancers.length > 0 ? 6 : 0),
        );
  const scalpScore =
    soothing.length === 0
      ? isTreatment
        ? 12
        : 15
      : Math.min(100, 18 + soothing.length * 15 + (isTreatment && enhancers.length > 0 ? 4 : 0));
  const dhtScore =
    dht.length === 0
      ? 0
      : Math.min(100, (isTreatment ? 30 : 20) + dht.length * (isTreatment ? 20 : 15));
  const antioxidantScore =
    antioxidants.length === 0 ? 8 : Math.min(100, 14 + antioxidants.length * 11);
  const proteinScore = proteins.length === 0 ? 8 : Math.min(100, 16 + proteins.length * 11);
  const moistureScore =
    moisture.length === 0
      ? 10
      : Math.min(100, 16 + moisture.length * 11 + (!isTreatment && enhancers.length > 0 ? 4 : 0));

  return {
    growthScore,
    scalpScore,
    dhtScore,
    antioxidantScore,
    proteinScore,
    moistureScore,
  };
}

function detectRedFlags(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // 1. Sensitizers / fragrance / allergens — detect by DB category, allergen flag, or name
  const sensitizers = ingredients
    .filter((ing) => {
      const name = normalizeIngredientName(ing.name);
      const db = dbMap.get(name);
      if (db?.category === 'fragrance' || db?.allergenFlag === true) return true;
      if (SENSITIZERS.some((s) => name.includes(s))) return true;
      return false;
    })
    .map((i) => i.name);
  if (sensitizers.length > 0) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'warning',
      message: `Потенциальные раздражители: ${sensitizers.slice(0, 3).join(', ')}.`,
      ingredient: sensitizers[0],
      recommendation:
        'Протестируйте на небольшом участке кожи головы перед регулярным использованием.',
    });
  }

  // 2. Drying alcohols — severity depends on position in formula
  const dryingAlcohols = ingredients.filter((i) => {
    const name = normalizeIngredientName(i.name);
    return (
      name === 'alcohol' ||
      name === 'ethanol' ||
      name === 'denatured alcohol' ||
      name.includes('sd alcohol') ||
      name.includes('alcohol denat')
    );
  });
  if (dryingAlcohols.length > 0) {
    const earlyPosition = dryingAlcohols.some((a) => a.position !== undefined && a.position < 5);
    flags.push({
      id: genId(),
      type: 'warning',
      severity: earlyPosition ? 'warning' : 'medium',
      message: earlyPosition
        ? `Высокое содержание сушащего спирта (${dryingAlcohols[0].name} на ${dryingAlcohols[0].position !== undefined ? dryingAlcohols[0].position + 1 : 'ранней'} позиции) — может раздражать кожу головы.`
        : 'Содержит сушащие спирты — возможно раздражение кожи головы.',
      ingredient: dryingAlcohols[0].name,
      recommendation: earlyPosition
        ? 'Используйте не чаще 3 раз в неделю, чередуйте с увлажняющим уходом.'
        : 'Используйте не чаще 1 раза в день и чередуйте с увлажняющими продуктами.',
    });
  }

  // 2b. BHT — спорный антиоксидант/консервант
  const bht = ingredients.find((i) => normalizeIngredientName(i.name) === 'bht');
  if (bht) {
    const bhtPosition = bht.position;
    const isHighConcentration = bhtPosition !== undefined && bhtPosition < 5;
    flags.push({
      id: genId(),
      type: 'warning',
      severity: isHighConcentration ? 'warning' : 'medium',
      message: isHighConcentration
        ? `Содержит BHT на ${bhtPosition + 1}-й позиции — высокое содержание синтетического антиоксиданта с потенциальными рисками при длительном использовании.`
        : 'Содержит BHT — синтетический антиоксидант с потенциальными рисками при длительном использовании.',
      ingredient: bht.name,
      recommendation: isHighConcentration
        ? 'При чувствительной коже головы избегайте ежедневного использования, чередуйте с продуктами без BHT.'
        : 'При чувствительной коже головы обратите внимание на реакцию.',
    });
  }

  // 3. Silicones without water-soluble cleansers
  const silicones = ingredients.filter(
    (i) =>
      normalizeIngredientName(i.name).includes('dimethicone') ||
      normalizeIngredientName(i.name).includes('amodimethicone') ||
      normalizeIngredientName(i.name).includes('cyclopentasiloxane'),
  );
  if (silicones.length > 0) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      message: `Содержит силиконы (${silicones
        .slice(0, 2)
        .map((s) => s.name)
        .join(', ')}) — требуется глубокое очищение.`,
      ingredient: silicones[0].name,
      recommendation: 'Используйте шампунь с сульфатами или кокамидопропил бетаином для смывания.',
    });
  }

  // 4. Mineral oils
  const mineralOils = ingredients.filter(
    (i) =>
      normalizeIngredientName(i.name).includes('mineral oil') ||
      normalizeIngredientName(i.name).includes('paraffinum liquidum'),
  );
  if (mineralOils.length > 0) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      message: 'Содержит минеральные масла — могут утяжелять тонкие волосы.',
      ingredient: mineralOils[0].name,
      recommendation: 'Избегайте при тонких или склонных к жирности волосах.',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

function generateVerdict(params: {
  score: number;
  mode: HairSerumMode;
  growth: string[];
  scalp: string[];
  dht: string[];
  antioxidants: string[];
  proteins: string[];
  moisture: string[];
  clinicalSignatureCount: number;
}) {
  const {
    score,
    mode,
    growth,
    scalp,
    dht,
    antioxidants,
    proteins,
    moisture,
    clinicalSignatureCount,
  } = params;

  const isTreatment = mode === 'hair_treatment';
  const strongGrowthSupport = growth.length >= 2 || dht.length > 0;
  const strongScalpSupport = scalp.length >= 2 || moisture.length >= 2;

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(isTreatment && clinicalSignatureCount > 0 && score >= 75, {
        category: 'Сильный курс против выпадения волос',
        oneLiner:
          'Формула делает ставку на реальные anti-hair-loss активы, а не только на общий тонизирующий уход.',
      }),
      createHairScenario(isTreatment && score >= 58, {
        category: 'Поддерживающий scalp-тритмент',
        oneLiner:
          'Это поддерживающий anti-hair-loss уход для кожи головы и корней, но не максимально сильный курс против выпадения.',
      }),
      createHairScenario(isTreatment, {
        category: 'Базовый тритмент для кожи головы',
        oneLiner:
          'Это скорее поддерживающий уход за кожей головы, чем по-настоящему сильный курс против выпадения.',
      }),
      createHairScenario(strongGrowthSupport && score >= 62, {
        category: 'Стимулирующая сыворотка для кожи головы',
        oneLiner:
          'Главная роль формулы — поддержка роста и состояния корней, а не просто косметическое увлажнение.',
      }),
      createHairScenario(strongScalpSupport, {
        category: 'Поддерживающая scalp-сыворотка',
        oneLiner:
          'Формула больше про комфорт кожи головы и базовую поддержку корней, чем про агрессивный growth-эффект.',
      }),
    ],
    {
      category: 'Легкая сыворотка для базового ухода',
      oneLiner:
        'Средство выглядит как мягкий повседневный уход без сильной специализации на росте волос.',
    },
  );

  const parts = createHairVerdictList()
    .addWhen(growth.length > 0, `${growth.length} компонентов работают на стимуляцию роста.`)
    .addWhen(dht.length > 0, `${dht.length} компонента поддерживают anti-DHT направление.`)
    .addWhen(scalp.length > 0, `${scalp.length} ингредиента поддерживают комфорт кожи головы.`)
    .addWhen(moisture.length > 0, `${moisture.length} компонента дают базовое увлажнение.`)
    .addWhen(
      proteins.length > 0,
      `${proteins.length} протеинов/аминокислот поддерживают полотно волос.`,
    )
    .addWhen(
      antioxidants.length > 0,
      `${antioxidants.length} антиоксиданта помогают защитному профилю формулы.`,
    );
  if (isTreatment && clinicalSignatureCount === 0) {
    parts.add(
      'При этом в формуле нет сильной клинической treatment-опоры, поэтому ее не стоит переоценивать как полноценный курс против выпадения.',
    );
  }

  const bestFor = createHairVerdictList('Кожа головы', 'Корни волос')
    .addWhen(isTreatment, 'Курс против выпадения')
    .addWhen(!isTreatment && strongGrowthSupport, 'Поддержка роста')
    .addWhen(strongScalpSupport, 'Комфорт кожи головы');

  const avoidIf = createHairVerdictList()
    .addWhen(
      isTreatment && clinicalSignatureCount === 0,
      'Ожидание максимально сильного anti-hair-loss эффекта без клинических активов',
    )
    .addWhen(!strongGrowthSupport, 'Ожидание выраженной стимуляции роста');

  return buildHairVerdict({
    scenario,
    parts: parts.toArray(),
    fallbackDetailedExplanation: isTreatment
      ? 'Формула ориентирована на уход за кожей головы, но без сильной treatment-опоры.'
      : 'Сыворотка дает мягкую базовую поддержку кожи головы.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Кожа головы', 'Корни волос'],
  });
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

  const clinicalSignatureCount = countClinicalTreatmentSignatures(ingredients, dbMap);
  const goal = determineProductGoal(ingredients, dbMap, growth, dht, soothing, enhancers);
  const isTreatment = goal === 'hair_treatment';
  const { growthScore, scalpScore, dhtScore, antioxidantScore, proteinScore, moistureScore } =
    buildHairSerumScenarioScores(
      goal,
      growth,
      soothing,
      dht,
      antioxidants,
      proteins,
      moisture,
      enhancers,
      clinicalSignatureCount,
    );

  const { overallScore: baseScore, weightsUsed } = calculateScoreFromManifest('hair_serum', goal, [
    { id: 'growth', score: growthScore },
    { id: 'scalp', score: scalpScore },
    { id: 'dht', score: dhtScore },
    { id: 'antioxidant', score: antioxidantScore },
    { id: 'protein', score: proteinScore },
    { id: 'moisture', score: moistureScore },
  ]);

  // Бонус за концентрированную лечебную формулу: ампулы оцениваются по эффективности
  // ключевых активов, а не по широте состава
  const treatmentBonus = isTreatment
    ? calculateHeadroomScaledBonus(baseScore, 6, {
        maxBonus: 5,
        headroomFraction: 0.18,
      })
    : 0;

  const lowEvidenceTreatmentCap =
    isTreatment && clinicalSignatureCount === 0 && dht.length === 0 ? 74 : 100;
  const overallScore = Math.min(100, baseScore + treatmentBonus, lowEvidenceTreatmentCap);

  const porosityFit = analyzePorosityFit(ingredients, profile, dbMap);
  const redFlags = detectRedFlags(ingredients, dbMap, profile);
  const verdict = generateVerdict({
    score: overallScore,
    mode: goal,
    growth,
    scalp: soothing,
    dht,
    antioxidants,
    proteins,
    moisture,
    clinicalSignatureCount,
  });

  return {
    productType: 'hair_serum',
    overallScore,
    safetyCap: lowEvidenceTreatmentCap < 100 ? lowEvidenceTreatmentCap : undefined,
    dimensions: [
      {
        id: 'growth_stimulation',
        name: 'Стимуляция роста',
        score: growthScore,
        maxScore: 100,
        description: growth.length > 0 ? `Активы: ${growth.join(', ')}` : 'Без стимуляторов роста',
        impact: growthScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.growth,
      },
      {
        id: 'scalp_health',
        name: 'Здоровье кожи головы',
        score: scalpScore,
        maxScore: 100,
        description:
          soothing.length > 0
            ? `Успокаивающие: ${soothing.join(', ')}`
            : 'Без успокаивающих компонентов',
        impact: scalpScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.scalp,
      },
      {
        id: 'dht_blockade',
        name: 'Блокирование DHT',
        score: dhtScore,
        maxScore: 100,
        description:
          dht.length > 0 ? `Агенты: ${dht.join(', ')}` : 'Без компонентов с DHT-профилем',
        impact: dhtScore > 50 ? 'positive' : 'neutral',
        // В treatment-режиме на долю DHT приходится 0.18 базового балла.
        // Без этой строки полоски показывали бы только 82% того, что посчитано.
        weight: weightsUsed.dht,
      },
      {
        id: 'hair_strength',
        name: 'Укрепление',
        score: proteinScore,
        maxScore: 100,
        description:
          proteins.length > 0 ? `${proteins.length} протеинов/аминокислот` : 'Без протеинов',
        impact: proteinScore > 50 ? 'positive' : 'neutral',
        weight: weightsUsed.protein,
      },
      {
        id: 'antioxidant_protection',
        name: 'Антиоксидантная защита',
        score: antioxidantScore,
        maxScore: 100,
        description:
          antioxidants.length > 0 ? `${antioxidants.length} антиоксидантов` : 'Без антиоксидантов',
        impact: antioxidantScore > 50 ? 'positive' : 'neutral',
        weight: weightsUsed.antioxidant,
      },
      {
        id: 'hydration',
        name: 'Увлажнение',
        score: moistureScore,
        maxScore: 100,
        description:
          moisture.length > 0 ? `${moisture.length} увлажняющих агентов` : 'Без увлажнителей',
        impact: moistureScore > 50 ? 'positive' : 'neutral',
        weight: weightsUsed.moisture,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      penetrationLevel: {
        penetratesHair: enhancers.length > 0,
        sealsOnly: enhancers.length === 0,
        penetratingOils: [],
        sealingOils: [],
        oilsFound: [],
        siliconesFound: [],
      },
      porosityFit,
      proteinMoisture: {
        ratio: proteins.length / Math.max(1, proteins.length + moisture.length),
        category:
          proteins.length > moisture.length
            ? 'protein_heavy'
            : moisture.length > proteins.length * 2
              ? 'moisture_heavy'
              : 'balanced',
        risk: 'low',
        proteinIngredients: proteins,
        moistureIngredients: moisture,
      },
      scalpBenefits: {
        stimulatesGrowth: growth.length > 0,
        growthIngredients: growth,
        dhtBlockers: dht,
        scalpHealthScore: scalpScore,
      },
      shineAndFrizz: {
        antiFrizzIngredients: [],
        shineBoosters: antioxidants,
        score: antioxidantScore,
      },
      heatProtection: { hasHeatProtection: false, protectants: [], score: 0 },
    },
    verdict,
    nextSteps: [
      'Наносите на кожу головы, а не на длину волос',
      'Массируйте круговыми движениями 2-3 минуты',
      'Используйте ежедневно или через день',
      'Минимум 3 месяца для видимого результата',
    ],
  };
}

/**
 * Hair Mask Analyzer — ПОЛНАЯ РЕАЛИЗАЦИЯ
 *
 * Маски для волос — это интенсивный уход с:
 * 1. Высокой концентрацией увлажняющих агентов (выше чем в кондиционерах)
 * 2. Насыщенными маслами и баттерами (shea, mango, cocoa butter)
 * 3. Протеинами для глубокого восстановления (hydrolyzed keratin, collagen)
 * 4. Ингредиентами для глубокого проникновения
 * 5. Рекомендуемым временем воздействия 10-30 минут
 * 6. Частотой использования 1-2 раза в неделю
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { DetailedProductAnalysis, RedFlag, ProductDimension } from '../../types/productAnalysis';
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

export interface HairMaskAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ==========================================
// КАТЕГОРИИ ИНГРЕДИЕНТОВ ДЛЯ МАСОК
// ==========================================

// Восстанавливающие протеины (высокая концентрация в масках)
const REPAIR_PROTEINS = [
  'hydrolyzed keratin',
  'keratin',
  'hydrolyzed collagen',
  'collagen',
  'hydrolyzed wheat protein',
  'hydrolyzed soy protein',
  'hydrolyzed silk',
  'silk protein',
  'hydrolyzed elastin',
  'amino acids',
  'cysteine',
  'arginine',
  'lysine',
];

// Проникающие масла (проникают в кортекс волоса)
const PENETRATING_OILS = [
  'coconut oil',
  'cocos nucifera oil',
  'babassu oil',
  'orbignya oleifera seed oil',
  'sunflower seed oil',
  'helianthus annuus seed oil',
];

// Уплотняющие/запечатывающие масла (sealing, не проникают)
const SEALING_OILS = [
  'jojoba oil',
  'simmondsia chinensis seed oil',
  'argan oil',
  'moroccan argan oil',
  'sweet almond oil',
  'prunus amygdalus dulcis oil',
  'grapeseed oil',
  'vitis vinifera seed oil',
  'apricot kernel oil',
  'squalane',
];

// Баттеры — максимальное питание для сухих/повреждённых волос
const BUTTERS = [
  'shea butter',
  'butyrospermum parkii butter',
  'mango butter',
  'mangifera indica seed butter',
  'cocoa butter',
  'theobroma cacao butter',
  'cupuacu butter',
  'theobroma grandiflorum seed butter',
  'murumuru butter',
  'astrocaryum murumuru seed butter',
  'tucuma butter',
  'astrocaryum tucuma seed butter',
];

// Увлажняющие агенты высокой концентрации
const DEEP_HUMECTANTS = [
  'glycerin',
  'glycerine',
  'panthenol',
  'pro-vitamin b5',
  'sodium hyaluronate',
  'hyaluronic acid',
  'aloe barbadensis leaf juice',
  'honey',
  'honey extract',
  'agave nectar',
  'betaine',
  'sorbitol',
  'sodium pca',
  'urea',
];

// Ингредиенты для глубокого кондиционирования
const DEEP_CONDITIONERS = [
  'behentrimonium methosulfate',
  'behentrimonium chloride',
  'cetrimonium chloride',
  'stearamidopropyl dimethylamine',
  'guar hydroxypropyltrimonium chloride',
  'polyquaternium-10',
];

// Ceramides — восстановление липидного слоя
const CERAMIDES = [
  'ceramide',
  'ceramide np',
  'ceramide ap',
  'ceramide eop',
  'phytosphingosine',
  'sphingosine',
  'cholesterol',
];

// Витамины для волос
const HAIR_VITAMINS = [
  'panthenol',
  'vitamin e',
  'tocopherol',
  'tocopheryl acetate',
  'vitamin b5',
  'biotin',
  'vitamin h',
  'niacinamide',
];

// Антиоксиданты для защиты
const ANTIOXIDANTS = [
  'green tea extract',
  'camellia sinensis leaf extract',
  'rosemary extract',
  'rosmarinus officinalis leaf extract',
  'vitamin e',
  'tocopherol',
  'grape seed extract',
];

// ==========================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ==========================================

function findByCategory(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  categoryList: string[],
): Array<{ name: string; category: string; dbEntry?: IngredientDBEntry }> {
  const found: Array<{ name: string; category: string; dbEntry?: IngredientDBEntry }> = [];

  for (const ing of ingredients) {
    const normalized = normalizeIngredientName(ing.name);
    const dbEntry = dbMap.get(normalized);
    const searchString = (ing.name + ' ' + (dbEntry?.aliases?.join(' ') || '')).toLowerCase();

    for (const catItem of categoryList) {
      if (searchString.includes(catItem.toLowerCase())) {
        found.push({ name: ing.name, category: catItem, dbEntry });
        break;
      }
    }
  }

  return found;
}

function calculateRepairScore(
  proteins: Array<{ name: string }>,
  ceramides: Array<{ name: string }>,
  aminoAcids: number,
): { score: number; level: 'minimal' | 'moderate' | 'intensive' } {
  let score = 30; // base for masks
  score += proteins.length * 12;
  score += ceramides.length * 15;
  score += aminoAcids * 5;
  score = Math.min(100, score);

  let level: 'minimal' | 'moderate' | 'intensive';
  if (score >= 75) level = 'intensive';
  else if (score >= 50) level = 'moderate';
  else level = 'minimal';

  return { score, level };
}

function calculateDeepConditioningScore(
  humectants: Array<{ name: string }>,
  butters: Array<{ name: string }>,
  penetratingOils: Array<{ name: string }>,
  deepConditioners: Array<{ name: string }>,
): { score: number; hydrationLevel: 'light' | 'medium' | 'deep' | 'intensive' } {
  let score = 35; // higher base for masks
  score += humectants.length * 10;
  score += butters.length * 12;
  score += penetratingOils.length * 8;
  score += deepConditioners.length * 6;
  score = Math.min(100, score);

  let hydrationLevel: 'light' | 'medium' | 'deep' | 'intensive';
  if (score >= 85) hydrationLevel = 'intensive';
  else if (score >= 70) hydrationLevel = 'deep';
  else if (score >= 55) hydrationLevel = 'medium';
  else hydrationLevel = 'light';

  return { score, hydrationLevel };
}

function calculateNourishmentScore(
  butters: Array<{ name: string }>,
  penetratingOils: Array<{ name: string }>,
  sealingOils: Array<{ name: string }>,
  vitamins: Array<{ name: string }>,
): { score: number; richness: 'light' | 'medium' | 'rich' | 'ultra-rich' } {
  let score = 25;
  score += butters.length * 15;
  score += penetratingOils.length * 8;
  score += sealingOils.length * 5;
  score += vitamins.length * 4;
  score = Math.min(100, score);

  let richness: 'light' | 'medium' | 'rich' | 'ultra-rich';
  if (score >= 80) richness = 'ultra-rich';
  else if (score >= 65) richness = 'rich';
  else if (score >= 50) richness = 'medium';
  else richness = 'light';

  return { score, richness };
}

function calculatePorosityFit(
  penetratingOils: number,
  butters: number,
  proteins: number,
  heavyIngredients: boolean,
): { low: number; medium: number; high: number; bestMatch: string } {
  // Low porosity: likes light ingredients, dislikes heavy buildup
  // High porosity: needs heavy oils, butters, proteins to fill gaps

  let low = 0;
  let medium = 0;
  let high = 0;

  // Low porosity scoring
  if (penetratingOils > 0 && butters === 0) low += 1;
  if (!heavyIngredients) low += 1;
  if (proteins > 0 && proteins <= 2) low += 0.5;

  // Medium porosity scoring
  medium = 1; // generally good for all

  // High porosity scoring
  if (butters > 0) high += 2;
  if (penetratingOils > 0) high += 1;
  if (proteins > 1) high += 1;

  const bestMatch = high > low ? 'high' : low > high ? 'low' : 'all';

  return { low, medium, high, bestMatch };
}

function calculateHairTypeCompatibility(
  isUltraRich: boolean,
  hasHeavyButters: boolean,
  proteinCount: number,
): { straight: number; wavy: number; curly: number; coily: number } {
  return {
    // Straight: dislikes ultra-rich formulas, can get weighed down
    straight: isUltraRich || hasHeavyButters ? -1 : 1,

    // Wavy: can handle moderate richness
    wavy: hasHeavyButters ? 0 : 1,

    // Curly: benefits from moisture and protein balance
    curly: hasHeavyButters && proteinCount > 0 ? 1 : hasHeavyButters ? 0.5 : 0,

    // Coily: needs ultra-rich, heavy butters and proteins
    coily: hasHeavyButters || proteinCount > 2 ? 1 : -1,
  };
}

function estimateProcessingTime(
  richness: 'light' | 'medium' | 'rich' | 'ultra-rich',
  hasProteins: boolean,
): { minMinutes: number; maxMinutes: number; optimalMinutes: number; withHeat: boolean } {
  let minMinutes: number;
  let maxMinutes: number;
  let optimalMinutes: number;
  let withHeat: boolean;

  switch (richness) {
    case 'light':
      minMinutes = 5;
      maxMinutes = 15;
      optimalMinutes = 10;
      withHeat = false;
      break;
    case 'medium':
      minMinutes = 10;
      maxMinutes = 20;
      optimalMinutes = 15;
      withHeat = hasProteins; // heat helps protein penetration
      break;
    case 'rich':
      minMinutes = 15;
      maxMinutes = 30;
      optimalMinutes = 20;
      withHeat = true; // heat helps oils penetrate
      break;
    case 'ultra-rich':
      minMinutes = 20;
      maxMinutes = 45;
      optimalMinutes = 30;
      withHeat = true; // definitely use heat
      break;
  }

  return { minMinutes, maxMinutes, optimalMinutes, withHeat };
}

function detectMaskRedFlags(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
  richness: 'light' | 'medium' | 'rich' | 'ultra-rich',
): RedFlag[] {
  const redFlags: RedFlag[] = [];

  // Too rich for fine/thin hair
  if (profile.hairThickness === 'fine' && (richness === 'rich' || richness === 'ultra-rich')) {
    const butters = findByCategory(ingredients, dbMap, BUTTERS);
    redFlags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Слишком насыщенная формула для тонких волос',
      description: `Маска содержит ${butters.length} баттеров и масел, которые могут сильно утяжелять тонкие волосы.`,
      ingredient: butters[0]?.name,
      recommendation:
        'Используйте не чаще 1 раза в неделю, наносите только на кончики, избегайте корней.',
    });
  }

  // Too heavy for low porosity
  if (profile.hairPorosity === 'low') {
    const heavyStuff = [
      ...findByCategory(ingredients, dbMap, BUTTERS),
      ...findByCategory(ingredients, dbMap, SEALING_OILS),
    ];
    if (heavyStuff.length > 3) {
      redFlags.push({
        id: genId(),
        type: 'warning',
        severity: 'medium',
        title: 'Может вызывать накопление на волосах с низкой пористостью',
        description: `Много непроникающих масел и баттеров (${heavyStuff.length}) могут создавать плёнку на волосах с низкой пористостью.`,
        recommendation:
          'Используйте с шампунем глубокой очистки (clarifying) и не чаще 1 раза в неделю.',
      });
    }
  }

  // Too much protein (protein overload risk)
  const proteins = findByCategory(ingredients, dbMap, REPAIR_PROTEINS);
  if (proteins.length > 4) {
    redFlags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Риск протеиновой перегрузки',
      description: `Обнаружено ${proteins.length} протеиновых компонентов. Частое использование может сделать волосы жёсткими.`,
      recommendation:
        'Используйте не чаще 1 раза в неделю и чередуйте с увлажняющими масками без протеинов.',
    });
  }

  // Silicones in mask (can block absorption)
  const silicones = ingredients.filter(
    (i) =>
      i.name.toLowerCase().includes('dimethicone') || i.name.toLowerCase().includes('silicone'),
  );
  if (silicones.length > 0) {
    redFlags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Силиконы могут блокировать проникновение',
      description: `Силиконы (${silicones.map((s) => s.name).join(', ')}) создают защитную плёнку, но могут мешать глубокому проникновению активных ингредиентов.`,
      ingredient: silicones[0]?.name,
      recommendation: 'Для максимального эффекта маски используйте после clarifying шампуня.',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    redFlags.push(...pregnancyFlags);
  }

  return redFlags;
}

function generateMaskVerdict(
  overallScore: number,
  repairScore: number,
  deepConditioningScore: number,
  nourishmentScore: number,
  proteins: Array<{ name: string }>,
  ceramides: Array<{ name: string }>,
  butters: Array<{ name: string }>,
  penetratingOils: Array<{ name: string }>,
  sealingOils: Array<{ name: string }>,
  humectants: Array<{ name: string }>,
  profile: UserProfile,
): ReturnType<typeof buildHairVerdict> {
  const bestFor = createHairVerdictList();
  const avoidIf = createHairVerdictList();
  const hasStrongRepair = repairScore >= 75 && (proteins.length > 0 || ceramides.length > 0);
  const isRichNourishing = nourishmentScore >= 78 && (butters.length > 0 || sealingOils.length > 0);
  const isDeepMoisture = deepConditioningScore >= 78 && humectants.length > 0;

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(hasStrongRepair, {
        category: 'Восстанавливающая маска с repair-опорой',
        oneLiner:
          'Главная сила формулы — поддержка поврежденной длины через протеины и липидное восстановление, а не просто мягкость после смывания.',
      }),
      createHairScenario(isDeepMoisture && !isRichNourishing, {
        category: 'Глубоко увлажняющая маска для сухой длины',
        oneLiner:
          'Формула прежде всего работает на насыщение волос влагой и более эластичное полотно.',
      }),
      createHairScenario(isRichNourishing, {
        category: 'Питательная маска для сухих и пористых волос',
        oneLiner:
          'Основная роль формулы — плотное питание и смягчение длины, а не легкий универсальный уход.',
      }),
      createHairScenario(proteins.length > 0, {
        category: 'Маска с ограниченным repair-фокусом',
        oneLiner:
          'В формуле есть восстанавливающее направление, но она не выглядит максимально сильной mask-реконструкцией.',
      }),
    ],
    {
      category:
        overallScore >= 65
          ? 'Сбалансированная маска для регулярного ухода'
          : 'Базовая маска для поддержания длины',
      oneLiner: 'Это маска для поддерживающего weekly-care без узкой сильной специализации.',
    },
  );

  const parts = createHairVerdictList();
  if (proteins.length > 0) {
    parts.add(
      `Найдено ${proteins.length} восстанавливающих протеинов/аминокислот, которые поддерживают repair-направление.`,
    );
  }
  if (ceramides.length > 0) {
    parts.add(
      `${ceramides.length} керамидов и липидных компонентов помогают восстановительному профилю.`,
    );
  }
  if (butters.length > 0) {
    parts.add(`${butters.length} баттеров дают плотное питание и более тяжелый эмолентный слой.`);
  }
  if (penetratingOils.length > 0 || sealingOils.length > 0) {
    parts.add(
      `${penetratingOils.length + sealingOils.length} масел поддерживают смягчение и защиту длины.`,
    );
  }
  if (humectants.length > 0) {
    parts.add(`${humectants.length} увлажняющих компонентов отвечают за moisture-слой.`);
  }

  if (!hasStrongRepair && proteins.length > 0) {
    parts.add(
      'При этом белковая опора здесь ограниченная, поэтому маску не стоит переоценивать как полноценный интенсивный repair-курс.',
    );
  }
  if (isRichNourishing && proteins.length === 0 && ceramides.length === 0) {
    parts.add(
      'Это важное ограничение: насыщенность по маслам и баттерам не равна реальному восстановлению поврежденных связей.',
    );
  }
  if (profile.hairThickness === 'fine' && butters.length > 2) {
    parts.add('Для тонких волос формула может оказаться тяжеловатой и быстрее съедать объем.');
  }
  if (profile.hairPorosity === 'low' && butters.length > 1) {
    parts.add(
      'Для низкой пористости есть риск пленки и накопления, особенно при частом использовании.',
    );
  }

  bestFor
    .addWhen(hasStrongRepair, 'Поврежденные волосы')
    .addWhen(deepConditioningScore >= 70, 'Глубокое увлажнение длины')
    .addWhen(isRichNourishing, 'Интенсивное питание и смягчение')
    .addWhen(proteins.length > 2 || ceramides.length > 0, 'Поддержка ломких и пористых волос')
    .addWhen(
      profile.hairPorosity === 'high' && (isRichNourishing || hasStrongRepair),
      'Высокая пористость',
    );

  avoidIf
    .addWhen(
      profile.hairThickness === 'fine' && butters.length > 2,
      'Тонкие волосы без риска утяжеления',
    )
    .addWhen(
      profile.hairPorosity === 'low' && butters.length > 1,
      'Низкая пористость с быстрым buildup',
    )
    .addWhen(
      !hasStrongRepair && (proteins.length > 0 || nourishmentScore >= 75),
      'Ожидание полноценного интенсивного repair-эффекта',
    )
    .addWhen(isRichNourishing, 'Ожидание легкой ежедневной маски без насыщенного остаточного слоя');

  return buildHairVerdict({
    scenario,
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Базовая маска для поддерживающего ухода за длиной.',
    detailSuffix: 'Маска предназначена для глубокого ухода 1-2 раза в неделю.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Все типы волос'],
  });
}

function generateMaskNextSteps(
  profile: UserProfile,
  processingTime: {
    minMinutes: number;
    maxMinutes: number;
    optimalMinutes: number;
    withHeat: boolean;
  },
  hydrationLevel: 'light' | 'medium' | 'deep' | 'intensive',
  proteinCount: number,
): string[] {
  const steps: string[] = [
    'Используйте 1-2 раза в неделю (не ежедневно)',
    `Наносите на влажные волосы, избегайте корней`,
  ];

  // Time recommendation
  if (processingTime.withHeat) {
    steps.push(
      `Оставьте на ${processingTime.optimalMinutes} минут под шапочкой и полотенцем или с феном`,
    );
  } else {
    steps.push(`Оставьте на ${processingTime.optimalMinutes} минут под шапочкой`);
  }

  // Additional steps based on hair type
  if (profile.hairType === 'curly' || profile.hairType === 'coily') {
    steps.push('Для кудрявых волос наносите секциями, прокручивая пряди');
  }

  if (proteinCount > 2) {
    steps.push('Чередуйте с увлажняющей маской без протеинов');
  }

  if (hydrationLevel === 'intensive') {
    steps.push('После маски не наносите другие питательные продукты — только лёгкий уход');
  }

  steps.push('Смойте прохладной водой для закрытия кутикулы');

  return steps;
}

// ==========================================
// ОСНОВНАЯ ФУНКЦИЯ АНАЛИЗА
// ==========================================

export function analyzeHairMask(input: HairMaskAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // 1. ДЕТЕКТИРОВАНИЕ КОМПОНЕНТОВ
  const proteins = findByCategory(ingredients, dbMap, REPAIR_PROTEINS);
  const ceramides = findByCategory(ingredients, dbMap, CERAMIDES);
  const penetratingOils = findByCategory(ingredients, dbMap, PENETRATING_OILS);
  const sealingOils = findByCategory(ingredients, dbMap, SEALING_OILS);
  const butters = findByCategory(ingredients, dbMap, BUTTERS);
  const humectants = findByCategory(ingredients, dbMap, DEEP_HUMECTANTS);
  const deepConditioners = findByCategory(ingredients, dbMap, DEEP_CONDITIONERS);
  const vitamins = findByCategory(ingredients, dbMap, HAIR_VITAMINS);
  const antioxidants = findByCategory(ingredients, dbMap, ANTIOXIDANTS);
  const nonSolubleSilicones = findByCategory(ingredients, dbMap, [
    'dimethicone',
    'amodimethicone',
    'cyclomethicone',
  ]);
  const soothingAgents = findByCategory(ingredients, dbMap, [
    'aloe vera',
    'panthenol',
    'allantoin',
    'bisabolol',
  ]);

  // 2. РАСЧЁТ ОЦЕНОК
  const repairAnalysis = calculateRepairScore(proteins, ceramides, 0);
  const conditioningAnalysis = calculateDeepConditioningScore(
    humectants,
    butters,
    penetratingOils,
    deepConditioners,
  );
  const nourishmentAnalysis = calculateNourishmentScore(
    butters,
    penetratingOils,
    sealingOils,
    vitamins,
  );

  // 3. ОБЩАЯ ОЦЕНКА
  const dimensionsList: ProductDimension[] = [
    {
      id: 'conditioning',
      name: 'Глубокое увлажнение',
      score: conditioningAnalysis.score,
      maxScore: 100,
      description: `Уровень: ${conditioningAnalysis.hydrationLevel}. ${humectants.length} увлажняющих агентов.`,
      impact: conditioningAnalysis.score > 70 ? 'positive' : 'neutral',
    },
    {
      id: 'repair',
      name: 'Восстановление',
      score: repairAnalysis.score,
      maxScore: 100,
      description: `${proteins.length} протеинов, ${ceramides.length} керамидов. Уровень: ${repairAnalysis.level}.`,
      impact: repairAnalysis.score > 60 ? 'positive' : 'neutral',
    },
    {
      id: 'nourishment',
      name: 'Питание',
      score: nourishmentAnalysis.score,
      maxScore: 100,
      description: `${butters.length} баттеров, ${penetratingOils.length + sealingOils.length} масел. Насыщенность: ${nourishmentAnalysis.richness}.`,
      impact: nourishmentAnalysis.score > 60 ? 'positive' : 'neutral',
    },
  ];

  const { overallScore: baseScore, weightsUsed } = calculateScoreFromManifest(
    'hair_mask',
    'default',
    [
      { id: 'repair', score: repairAnalysis.score },
      { id: 'conditioning', score: conditioningAnalysis.score },
      { id: 'nourishment', score: nourishmentAnalysis.score },
    ],
  );

  // id измерений и id шкал совпадают, поэтому вес подставляется по имени.
  const scoredDimensions = dimensionsList.map((d) => ({ ...d, weight: weightsUsed[d.id] }));

  const protectionBonus =
    antioxidants.length > 0
      ? calculateHeadroomScaledBonus(baseScore, antioxidants.length * 2, {
          maxBonus: 4,
          headroomFraction: 0.18,
        })
      : 0;
  const overallScore = Math.min(100, baseScore + protectionBonus);

  // 4. СОВМЕСТИМОСТЬ
  const porosityFit = calculatePorosityFit(
    penetratingOils.length,
    butters.length,
    proteins.length,
    butters.length > 1,
  );

  const hairTypeFit = calculateHairTypeCompatibility(
    nourishmentAnalysis.richness === 'ultra-rich',
    butters.length > 1,
    proteins.length,
  );

  // 5. ВРЕМЯ ОБРАБОТКИ
  const processingTime = estimateProcessingTime(nourishmentAnalysis.richness, proteins.length > 0);

  // 6. RED FLAGS
  const redFlags = detectMaskRedFlags(ingredients, dbMap, profile, nourishmentAnalysis.richness);

  // 7. ВЕРДИКТ
  const verdict = generateMaskVerdict(
    overallScore,
    repairAnalysis.score,
    conditioningAnalysis.score,
    nourishmentAnalysis.score,
    proteins,
    ceramides,
    butters,
    penetratingOils,
    sealingOils,
    humectants,
    profile,
  );

  return {
    productType: 'hair_mask',
    overallScore,
    dimensions: [
      ...scoredDimensions,
      {
        id: 'protection',
        name: 'Защита',
        score: Math.min(100, antioxidants.length * 15 + vitamins.length * 8),
        maxScore: 100,
        description: `${antioxidants.length} антиоксидантов, ${vitamins.length} витаминов.`,
        impact: antioxidants.length > 0 ? 'positive' : 'neutral',
        // Антиоксиданты влияют на балл только как небольшой headroom-бонус,
        // отдельного веса у этого измерения нет.
        weight: 0,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      porosityFit,
      hairTypeFit,
      curlCompatibility: {
        compatibleTypes: ['2a', '2b', '2c', '3a', '3b', '3c', '4a', '4b', '4c'],
        score: 85,
      },
      proteinMoisture: {
        ratio: proteins.length / (proteins.length + humectants.length || 1),
        category:
          proteins.length > humectants.length * 0.5
            ? 'protein_heavy'
            : humectants.length > proteins.length * 2
              ? 'moisture_heavy'
              : 'balanced',
        risk: proteins.length > 4 ? 'medium' : 'low',
        proteinIngredients: proteins.map((p) => p.name),
        moistureIngredients: humectants.map((h) => h.name),
      },
      humectantAnalysis: {
        totalHumectantPct: Math.min(10, humectants.length * 2),
        dewPointFit: true,
        riskOfFrizz: humectants.length > 5 ? 'medium' : 'low',
        humectantsFound: humectants.map((h) => h.name),
      },
      buildup: {
        filmFormers: [...nonSolubleSilicones.map((s) => s.name), ...butters.map((b) => b.name)],
        waterSoluble: nonSolubleSilicones.length === 0 && butters.length === 0,
        needClarifying: nonSolubleSilicones.length > 1 || butters.length > 2,
        buildupRisk: nonSolubleSilicones.length > 0 || butters.length > 1 ? 'light' : 'none',
      },
      scalpCompatibility: {
        type: profile.scalpType || 'normal',
        phBalance: true,
        fungalSafe: false,
        irritantsFound: [],
        soothingIngredients: soothingAgents.map((s) => s.name),
        score: soothingAgents.length > 0 ? 80 : 60,
      },
      deepConditioningScore: conditioningAnalysis.score,
      recommendedProcessingTime: `${processingTime.minMinutes}-${processingTime.maxMinutes} минут`,
      richness:
        nourishmentAnalysis.richness === 'ultra-rich' ? 'rich' : nourishmentAnalysis.richness,
      penetration: {
        hasPenetratingOils: penetratingOils.length > 0,
        penetratingOils: penetratingOils.map((o) => o.name),
        hasCeramides: ceramides.length > 0,
        ceramides: ceramides.map((c) => c.name),
      },
      repairLevel:
        repairAnalysis.level === 'minimal'
          ? 'low'
          : repairAnalysis.level === 'moderate'
            ? 'medium'
            : repairAnalysis.level === 'intensive'
              ? 'high'
              : repairAnalysis.level,
    },
    verdict,
    nextSteps: generateMaskNextSteps(
      profile,
      processingTime,
      conditioningAnalysis.hydrationLevel,
      proteins.length,
    ),
  };
}

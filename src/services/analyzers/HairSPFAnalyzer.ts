/**
 * Hair SPF Analyzer — полная реализация.
 *
 * Солнцезащита для волос:
 * 1. Защищает от UV-A (старые волосы, выцветание) и UV-B (повреждение кутикулы)
 * 2. Предотвращает выцветание окрашенных волос
 * 3. Сохраняет влагу (солнце сушит)
 * 4. Часто содержит антиоксиданты и термозащиту
 * 5. Может быть в форме спрея, масла, крема или мусса
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
import { normalizeIngredientName } from '../../data/ingestRegistry';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildHairVerdict, createHairVerdictList } from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

const genId = () => Math.random().toString(36).substring(2, 15);

export interface HairSPFAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

// ===== UV-ФИЛЬТРЫ И ЗАЩИТНЫЕ ИНГРЕДИЕНТЫ =====

/** Химические UV-фильтры для волос */
const UV_FILTERS = [
  'ethylhexyl methoxycinnamate',
  'octinoxate',
  'octyl methoxycinnamate',
  'butyl methoxydibenzoylmethane',
  'avobenzone',
  'octocrylene',
  'ethylhexyl salicylate',
  'octisalate',
  'benzophenone-4',
  'benzophenone-3',
  'oxybenzone',
  'titanium dioxide',
  'zinc oxide',
];

/** Физические/минеральные блокираторы */
const PHYSICAL_UV_BLOCKERS = ['titanium dioxide', 'zinc oxide'];

/** Антиоксиданты для нейтрализации свободных радикалов от UV */
const UV_ANTIOXIDANTS = [
  'vitamin e',
  'tocopherol',
  'tocopheryl acetate',
  'vitamin c',
  'ascorbic acid',
  'ascorbyl palmitate',
  'green tea extract',
  'camellia sinensis',
  'grape seed extract',
  'resveratrol',
  'coenzyme q10',
  'ubiquinone',
];

/** Увлажнители (солнце сушит волосы) */
const MOISTURE_AGENTS = [
  'glycerin',
  'panthenol',
  'aloe vera',
  'sodium hyaluronate',
  'betaine',
  'honey',
  'sorbitol',
];

/** Термозащита (часто идёт вместе с UV-защитой) */
const HEAT_PROTECTANTS = [
  'silicone',
  'dimethicone',
  'cyclomethicone',
  'trimethylsiloxysilicate',
  'vp/va copolymer',
];

/** Ингредиенты для защиты цвета */
const COLOR_PROTECTANTS = [
  'sunflower seed extract',
  'helianthus annuus',
  'polyphenol',
  'quinoa protein',
  'hydrolyzed quinoa',
  'orchid extract',
  'camellia oil',
];

/** Anti-fade / UV-блокираторы специфично для цвета */
const ANTI_FADE_AGENTS = [
  'butyl methoxydibenzoylmethane',
  'avobenzone',
  'ethylhexyl methoxycinnamate',
  'octinoxate',
];

/** Водостойкие агенты */
const WATER_RESISTANT_AGENTS = [
  'dimethicone',
  'trimethylsiloxysilicate',
  'vp/va copolymer',
  'acrylates copolymer',
];

// ===== ХЕЛПЕРЫ =====

function find(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  catalog: string[],
): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const n = normalizeIngredientName(ing.name);
    const dbEntry = dbMap.get(n);
    const searchString = (ing.name + ' ' + (dbEntry?.aliases?.join(' ') || '')).toLowerCase();
    if (catalog.some((cat) => searchString.includes(cat))) {
      found.push(ing.name);
    }
  }
  return Array.from(new Set(found));
}

function analyzeUVProtection(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const chemicalFilters = find(ingredients, dbMap, UV_FILTERS);
  const physicalBlockers = find(ingredients, dbMap, PHYSICAL_UV_BLOCKERS);
  const totalFilters = [...chemicalFilters, ...physicalBlockers];

  const hasBroadSpectrum = chemicalFilters.some(
    (f) => f.includes('avobenzone') || f.includes('benzophenone') || f.includes('zinc oxide'),
  );

  let score = 30;
  score += chemicalFilters.length * 15;
  score += physicalBlockers.length * 20;
  score = Math.min(100, score);

  return { chemicalFilters, physicalBlockers, totalFilters, hasBroadSpectrum, score };
}

function analyzeColorProtection(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const colorProtectants = find(ingredients, dbMap, COLOR_PROTECTANTS);
  const antiFade = find(ingredients, dbMap, ANTI_FADE_AGENTS);

  let score = 25;
  score += colorProtectants.length * 12;
  score += antiFade.length * 15;
  score = Math.min(100, score);

  return { colorProtectants, antiFade, score };
}

function analyzeMoistureRetention(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
) {
  const moisture = find(ingredients, dbMap, MOISTURE_AGENTS);
  const score = Math.min(100, 30 + moisture.length * 12);
  return { moisture, score };
}

function analyzeWaterResistance(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const resistant = find(ingredients, dbMap, WATER_RESISTANT_AGENTS);
  const score = Math.min(100, 20 + resistant.length * 20);
  return { resistant, isWaterResistant: resistant.length > 0, score };
}

function analyzeAntioxidantBoost(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const antioxidants = find(ingredients, dbMap, UV_ANTIOXIDANTS);
  const score = Math.min(100, 25 + antioxidants.length * 10);
  return { antioxidants, score };
}

function analyzeHeatProtection(ingredients: Ingredient[], dbMap: Map<string, IngredientDBEntry>) {
  const protectants = find(ingredients, dbMap, HEAT_PROTECTANTS);
  const score = Math.min(100, 30 + protectants.length * 12);
  return { hasHeatProtection: protectants.length > 0, protectants, score };
}

function detectRedFlags(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
): RedFlag[] {
  const flags: RedFlag[] = [];

  const alcohol = ingredients.filter(
    (i) =>
      normalizeIngredientName(i.name) === 'alcohol' ||
      normalizeIngredientName(i.name) === 'ethanol' ||
      normalizeIngredientName(i.name).includes('sd alcohol'),
  );
  if (alcohol.length > 0) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      message: `Содержит сушащие спирты (${alcohol.map((a) => a.name).join(', ')}). На солнце волосы и так пересушиваются.`,
      ingredient: alcohol[0].name,
      recommendation:
        'Выбирайте формулы без сушащих спиртов или используйте дополнительное увлажнение.',
    });
  }

  const uv = analyzeUVProtection(ingredients, dbMap);
  if (uv.totalFilters.length === 0) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'high',
      message:
        'В составе не обнаружены UV-фильтры. Продукт может не обеспечивать реальную защиту от солнца.',
      ingredient: undefined,
      recommendation:
        'Ищите продукты с указанными UV-фильтрами (avobenzone, octinoxate, zinc oxide).',
    });
  }

  if (!uv.hasBroadSpectrum) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      message: 'UV-фильтры есть, но возможно недостаточно защиты от UV-A (выцветание).',
      ingredient: uv.chemicalFilters[0],
      recommendation: 'Для полной защиты нужны broad-spectrum фильтры (avobenzone, zinc oxide).',
    });
  }

  const silicones = find(ingredients, dbMap, ['dimethicone', 'silicone']);
  if (silicones.length > 2 && profile.hairType === 'coily') {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      message: 'Много силиконов для водостойкости — могут накапливаться на кудрявых волосах.',
      ingredient: silicones[0],
      recommendation: 'Используйте clarifying shampoo 1 раз в неделю.',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

function generateVerdict(
  overallScore: number,
  uv: ReturnType<typeof analyzeUVProtection>,
  color: ReturnType<typeof analyzeColorProtection>,
  moisture: ReturnType<typeof analyzeMoistureRetention>,
  waterRes: ReturnType<typeof analyzeWaterResistance>,
) {
  let category: string;
  if (overallScore >= 85) category = 'Профессиональная UV-защита для волос';
  else if (overallScore >= 70) category = 'Хорошая солнцезащита для волос';
  else if (overallScore >= 55) category = 'Базовая защита от солнца';
  else category = 'Лёгкая защита (требует дополнения)';

  const oneLiner = uv.hasBroadSpectrum
    ? 'Широкоспектральная UV-защита для волос'
    : uv.totalFilters.length > 0
      ? 'UV-защита с фокусом на UV-B'
      : 'Увлажняющий продукт с лёгкой защитой';

  const parts = createHairVerdictList()
    .addWhen(uv.totalFilters.length > 0, `${uv.totalFilters.length} UV-фильтров.`)
    .addWhen(
      uv.physicalBlockers.length > 0,
      `${uv.physicalBlockers.length} минеральных блокираторов.`,
    )
    .addWhen(color.antiFade.length > 0, `${color.antiFade.length} антифейд-агентов.`)
    .addWhen(moisture.moisture.length > 0, `${moisture.moisture.length} увлажняющих компонентов.`)
    .addWhen(waterRes.isWaterResistant, 'Водостойкая формула.');

  const bestFor = createHairVerdictList('Защита от солнца', 'Пляж', 'Плавание')
    .addWhen(color.colorProtectants.length > 0, 'Окрашенные волосы')
    .addWhen(waterRes.isWaterResistant, 'Водостойкость');

  const avoidIf = createHairVerdictList().addWhen(
    !uv.hasBroadSpectrum,
    'Интенсивное UV-A воздействие (возможно выцветание)',
  );

  return buildHairVerdict({
    scenario: { category, oneLiner },
    parts: parts.toArray(),
    fallbackDetailedExplanation:
      'Продукт для базовой защиты волос от воздействия окружающей среды.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Защита от солнца', 'Пляж', 'Плавание'],
  });
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeHairSPF(input: HairSPFAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  const uv = analyzeUVProtection(ingredients, dbMap);
  const color = analyzeColorProtection(ingredients, dbMap);
  const moisture = analyzeMoistureRetention(ingredients, dbMap);
  const waterRes = analyzeWaterResistance(ingredients, dbMap);
  const antioxidant = analyzeAntioxidantBoost(ingredients, dbMap);
  const heat = analyzeHeatProtection(ingredients, dbMap);

  const overallScore = calculateScoreFromManifest('hair_spf', 'default', [
    { id: 'uv', score: uv.score },
    { id: 'color', score: color.score },
    { id: 'moisture', score: moisture.score },
    { id: 'waterResistance', score: waterRes.score },
    { id: 'antioxidant', score: antioxidant.score },
    { id: 'heat', score: heat.score },
  ]).overallScore;

  const redFlags = detectRedFlags(ingredients, dbMap, profile);
  const verdict = generateVerdict(overallScore, uv, color, moisture, waterRes);

  return {
    productType: 'hair_spf',
    overallScore,
    dimensions: [
      {
        id: 'uv_protection',
        name: 'UV-защита',
        score: uv.score,
        maxScore: 100,
        description:
          uv.totalFilters.length > 0
            ? `${uv.totalFilters.length} фильтров (${uv.chemicalFilters.length} химических, ${uv.physicalBlockers.length} физических)`
            : 'UV-фильтры не обнаружены',
        impact: uv.score > 60 ? 'positive' : uv.score > 30 ? 'neutral' : 'negative',
      },
      {
        id: 'color_protection',
        name: 'Защита цвета',
        score: color.score,
        maxScore: 100,
        description:
          color.antiFade.length > 0
            ? `${color.antiFade.length} антифейд-агентов`
            : 'Без специфичных антифейд-компонентов',
        impact: color.score > 60 ? 'positive' : 'neutral',
      },
      {
        id: 'moisture_retention',
        name: 'Удержание влаги',
        score: moisture.score,
        maxScore: 100,
        description:
          moisture.moisture.length > 0
            ? `${moisture.moisture.length} увлажняющих агентов`
            : 'Без увлажнителей',
        impact: moisture.score > 60 ? 'positive' : 'neutral',
      },
      {
        id: 'water_resistance',
        name: 'Водостойкость',
        score: waterRes.score,
        maxScore: 100,
        description: waterRes.isWaterResistant
          ? `Водостойкая формула (${waterRes.resistant.length} агентов)`
          : 'Не водостойкая',
        impact: waterRes.isWaterResistant ? 'positive' : 'neutral',
      },
      {
        id: 'antioxidant_boost',
        name: 'Антиоксидантная поддержка',
        score: antioxidant.score,
        maxScore: 100,
        description:
          antioxidant.antioxidants.length > 0
            ? `${antioxidant.antioxidants.length} антиоксидантов`
            : 'Без антиоксидантной поддержки',
        impact: antioxidant.score > 55 ? 'positive' : 'neutral',
      },
      {
        id: 'heat_protection',
        name: 'Термозащита',
        score: heat.score,
        maxScore: 100,
        description: heat.hasHeatProtection
          ? `${heat.protectants.length} термозащитных агентов`
          : 'Без термозащиты',
        impact: heat.hasHeatProtection ? 'positive' : 'neutral',
      },
    ],
    redFlags,
    typeSpecificProfile: {
      uvProtection: {
        chemicalFilters: uv.chemicalFilters,
        physicalBlockers: uv.physicalBlockers,
        hasBroadSpectrum: uv.hasBroadSpectrum,
        totalFilters: uv.totalFilters.length,
      },
      colorProtection: {
        antiFadeAgents: color.antiFade,
        colorProtectants: color.colorProtectants,
        score: color.score,
      },
      moistureRetention: {
        moistureAgents: moisture.moisture,
        score: moisture.score,
      },
      waterResistance: {
        isWaterResistant: waterRes.isWaterResistant,
        agents: waterRes.resistant,
        score: waterRes.score,
      },
      antioxidantBoost: {
        antioxidants: antioxidant.antioxidants,
        score: antioxidant.score,
      },
      heatProtection: {
        hasHeatProtection: heat.hasHeatProtection,
        protectants: heat.protectants,
        score: heat.score,
      },
    },
    verdict,
    nextSteps: [
      'Наносите за 15-20 минут до выхода на солнце',
      'Распыляйте равномерно по всей длине волос',
      'Обновляйте каждые 2 часа на солнце или после плавания',
      'Сочетайте с шляпой/платком для максимальной защиты',
      'Вечером используйте восстанавливающую маску',
    ],
  };
}

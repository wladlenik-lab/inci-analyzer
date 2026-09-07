/**
 * Styling Analyzer — полная реализация.
 *
 * Средства для укладки (гели, муссы, спреи, воски, пасты, кремы):
 * 1. Сила фиксации — от лёгкой до экстремальной
 * 2. Объём и подъём у корней
 * 3. Текстура (матовая, глянцевая, естественная)
 * 4. Управляемость и разделение прядей
 * 5. Влагоустойчивость (анти-humectants)
 * 6. Смываемость (water-soluble vs требует clarifying)
 * 7. Совместимость с типом волос
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildHairVerdict, createHairVerdictList } from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

export interface StylingAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

const genId = () => Math.random().toString(36).substring(2, 15);

// ===== КАТЕГОРИИ ИНГРЕДИЕНТОВ =====

// Полимеры фиксации
const HOLD_POLYMERS = [
  'pvp',
  'polyvinylpyrrolidone',
  'pva',
  'polyvinyl alcohol',
  'vp/va copolymer',
  'acrylates copolymer',
  'polyquaternium',
  'carbomer',
  'xanthan gum',
  'guar gum',
];

// Объём и подъём
const VOLUMIZERS = [
  'vp/va copolymer',
  'polyimide',
  'silica',
  'corn starch',
  'zea mays starch',
  'tapioca starch',
  'rice starch',
];

// Матовые текстурные агенты (глины, воски, пудры)
const MATTE_AGENTS = [
  'kaolin',
  'clay',
  'bentonite',
  'montmorillonite',
  'beeswax',
  'cera alba',
  'candelilla wax',
  'carnauba wax',
  'microcrystalline wax',
  'ozokerite',
];

// Глянцевые агенты
const SHINE_AGENTS = [
  'dimethicone',
  'cyclopentasiloxane',
  'amodimethicone',
  'glycerin',
  'propylene glycol',
  'mica',
  'silk protein',
];

// Увлажнение/кондиционирование
const CONDITIONING_AGENTS = [
  'panthenol',
  'protein',
  'amino acid',
  'quaternium',
  'behentrimonium',
  'cetrimonium',
  'silicone',
];

// Спирты (сушащие, особенно в спреях)
const DRYING_ALCOHOLS = [
  'alcohol',
  'ethanol',
  'sd alcohol',
  'isopropyl alcohol',
  'denatured alcohol',
];

// Антивлажные / humidity-resistant
const ANTI_HUMECTANTS = ['silicone', 'dimethicone', 'cyclomethicone', 'vp/va copolymer'];

// Моющие/очищающие (для смываемости)
const WASHABLE_AGENTS = ['water', 'aqua', 'alcohol', 'sodium cocoyl isethionate'];

// ===== ХЕЛПЕРЫ =====

function n(name: string): string {
  return name.toLowerCase().trim();
}

function find(ingredients: Ingredient[], catalog: string[]): string[] {
  const found: string[] = [];
  for (const ing of ingredients) {
    const name = n(ing.name);
    if (catalog.some((cat) => name.includes(cat))) found.push(ing.name);
  }
  return Array.from(new Set(found));
}

function _analyzeStylingIngredients(ingredients: Ingredient[]) {
  const holdPolymers = find(ingredients, HOLD_POLYMERS);
  const volumizers = find(ingredients, VOLUMIZERS);
  const matteAgents = find(ingredients, MATTE_AGENTS);
  const shineAgents = find(ingredients, SHINE_AGENTS);
  const conditioning = find(ingredients, CONDITIONING_AGENTS);
  const dryingAlcohols = find(ingredients, DRYING_ALCOHOLS);
  const antiHumectants = find(ingredients, ANTI_HUMECTANTS);

  // Определяем силу фиксации
  let holdLevel: 'light' | 'medium' | 'strong' | 'extreme';
  if (holdPolymers.some((p) => p.includes('acrylates') || p.includes('polyimide'))) {
    holdLevel = 'extreme';
  } else if (
    holdPolymers.length >= 2 ||
    holdPolymers.some((p) => p.includes('pvp') || p.includes('vp/va'))
  ) {
    holdLevel = 'strong';
  } else if (holdPolymers.length === 1) {
    holdLevel = 'medium';
  } else {
    holdLevel = 'light';
  }

  const holdScore = Math.min(
    100,
    25 +
      holdPolymers.length * 15 +
      (holdLevel === 'extreme' ? 30 : holdLevel === 'strong' ? 15 : 0),
  );
  const volumeScore = Math.min(100, 30 + volumizers.length * 15 + matteAgents.length * 5);
  const textureScore = Math.min(
    100,
    30 + matteAgents.length * 10 + shineAgents.length * 8 + conditioning.length * 5,
  );
  const humidityResistance = Math.min(100, 20 + antiHumectants.length * 12);
  const conditioningScore = Math.min(100, 30 + conditioning.length * 8);

  const isWaterSoluble =
    !holdPolymers.some((p) => p.includes('acrylates') || p.includes('polyimide')) &&
    matteAgents.length === 0;

  return {
    holdPolymers,
    volumizers,
    matteAgents,
    shineAgents,
    conditioning,
    dryingAlcohols,
    antiHumectants,
    holdLevel,
    holdScore,
    volumeScore,
    textureScore,
    humidityResistance,
    conditioningScore,
    isWaterSoluble,
  };
}

function detectRedFlags(
  analysis: ReturnType<typeof _analyzeStylingIngredients>,
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (profile.hairType === 'curly' || profile.hairType === 'coily') {
    if (analysis.dryingAlcohols.length > 0 && analysis.conditioning.length === 0) {
      flags.push({
        id: genId(),
        type: 'warning',
        severity: 'medium',
        title: 'Сушащие спирты без увлажняющих компонентов',
        message: `Обнаружены сушащие спирты (${analysis.dryingAlcohols.join(', ')}) без компенсирующего увлажнения.`,
        recommendation:
          'Для кудрявых волос выбирайте формулы без сушащих спиртов или с увлажняющими добавками.',
      });
    }
  }

  if (
    profile.hairThickness === 'fine' &&
    analysis.matteAgents.some((a) => a.includes('wax') || a.includes('cera'))
  ) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'low',
      title: 'Воски могут утяжелять тонкие волосы',
      message: 'Натуральные воски хороши для текстуры, но могут утяжелять тонкие волосы.',
      recommendation: 'Используйте минимальное количество или выбирайте лёгкие пудровые текстуры.',
    });
  }

  if (profile.hairPorosity === 'high' && analysis.holdLevel === 'extreme') {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Сильная фиксация для пористых волос',
      message: 'Экстремальная фиксация может быть слишком жёсткой для высокопористых волос.',
      recommendation: 'Рассмотрите среднюю фиксацию для более естественного движения волос.',
    });
  }

  if (!analysis.isWaterSoluble) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Требуется глубокое очищение для смывания',
      message: 'Продукт содержит водостойкие компоненты (воски/сильные полимеры).',
      recommendation:
        'Используйте clarifying shampoo или шампунь глубокой очистки для полного смывания.',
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
  analysis: ReturnType<typeof _analyzeStylingIngredients>,
  _profile: UserProfile,
) {
  const parts = createHairVerdictList()
    .addWhen(
      analysis.holdPolymers.length > 0,
      `Фиксация: ${analysis.holdLevel} (${analysis.holdPolymers.length} полимеров).`,
    )
    .addWhen(
      analysis.volumizers.length > 0,
      `${analysis.volumizers.length} компонентов для объёма.`,
    )
    .addWhen(analysis.matteAgents.length > 0, `${analysis.matteAgents.length} текстурных агентов.`)
    .addWhen(
      analysis.shineAgents.length > 0,
      `${analysis.shineAgents.length} для глянцевого финиша.`,
    );

  const category =
    analysis.holdLevel === 'extreme'
      ? 'Экстремальный стайлинг'
      : analysis.holdLevel === 'strong'
        ? 'Сильная фиксация'
        : analysis.holdLevel === 'medium'
          ? 'Средняя фиксация'
          : 'Лёгкая фиксация / текстура';

  const oneLiner =
    analysis.matteAgents.length > analysis.shineAgents.length
      ? `Матовый стайлинг с ${analysis.holdLevel} фиксацией`
      : analysis.shineAgents.length > analysis.matteAgents.length
        ? `Глянцевый стайлинг с ${analysis.holdLevel} фиксацией`
        : `Стайлинг с ${analysis.holdLevel} фиксацией`;

  const bestFor = createHairVerdictList('Укладка', 'Фиксация')
    .addWhen(analysis.volumizers.length > 0, 'Объём')
    .addWhen(analysis.matteAgents.length > 0, 'Текстура / матовость')
    .addWhen(analysis.shineAgents.length > 0, 'Глянцевый финиш');

  const avoidIf = createHairVerdictList()
    .addWhen(analysis.holdLevel === 'extreme', 'Мягкие/тонкие волосы (может быть слишком жёстким)')
    .addWhen(!analysis.isWaterSoluble, 'Повседневное использование без clarifying шампуня');

  return buildHairVerdict({
    scenario: { category, oneLiner },
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Базовое средство для укладки волос.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Укладка', 'Фиксация'],
  });
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeStyling(input: StylingAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;
  const analysis = _analyzeStylingIngredients(ingredients);

  const overallScore = calculateScoreFromManifest('styling', 'default', [
    { id: 'hold', score: analysis.holdScore },
    { id: 'volume', score: analysis.volumeScore },
    { id: 'texture', score: analysis.textureScore },
    { id: 'humidityResistance', score: analysis.humidityResistance },
    { id: 'conditioning', score: analysis.conditioningScore },
  ]).overallScore;

  const redFlags = detectRedFlags(analysis, profile, ingredients, dbMap);
  const verdict = generateVerdict(analysis, profile);

  return {
    productType: 'styling',
    overallScore,
    dimensions: [
      {
        id: 'hold',
        name: 'Фиксация',
        score: analysis.holdScore,
        maxScore: 100,
        description:
          analysis.holdPolymers.length > 0
            ? `Полимеры: ${analysis.holdPolymers.join(', ')} (${analysis.holdLevel})`
            : 'Без полимеров фиксации',
        impact: analysis.holdScore > 60 ? 'positive' : 'neutral',
      },
      {
        id: 'volume',
        name: 'Объём',
        score: analysis.volumeScore,
        maxScore: 100,
        description:
          analysis.volumizers.length > 0
            ? `Объём: ${analysis.volumizers.join(', ')}`
            : 'Без объёмных агентов',
        impact: analysis.volumeScore > 60 ? 'positive' : 'neutral',
      },
      {
        id: 'texture',
        name: 'Текстура',
        score: analysis.textureScore,
        maxScore: 100,
        description:
          analysis.matteAgents.length > analysis.shineAgents.length
            ? `${analysis.matteAgents.length} матовых агентов`
            : analysis.shineAgents.length > 0
              ? `${analysis.shineAgents.length} для глянца`
              : 'Нейтральный финиш',
        impact: analysis.textureScore > 60 ? 'positive' : 'neutral',
      },
      {
        id: 'humidity_resistance',
        name: 'Влагоустойчивость',
        score: analysis.humidityResistance,
        maxScore: 100,
        description:
          analysis.antiHumectants.length > 0
            ? `${analysis.antiHumectants.length} анти-влажностных агентов`
            : 'Без защиты от влажности',
        impact: analysis.humidityResistance > 60 ? 'positive' : 'neutral',
      },
      {
        id: 'conditioning',
        name: 'Уход',
        score: analysis.conditioningScore,
        maxScore: 100,
        description:
          analysis.conditioning.length > 0
            ? `${analysis.conditioning.length} ухаживающих компонентов`
            : 'Без ухаживающих добавок',
        impact: analysis.conditioningScore > 50 ? 'positive' : 'neutral',
      },
    ],
    redFlags,
    typeSpecificProfile: {
      holdLevel: analysis.holdLevel,
      finish:
        analysis.matteAgents.length > analysis.shineAgents.length
          ? 'matte'
          : analysis.shineAgents.length > analysis.matteAgents.length
            ? 'shiny'
            : 'natural',
      polymers: analysis.holdPolymers,
      isWaterSoluble: analysis.isWaterSoluble,
      dryingAlcohols: analysis.dryingAlcohols,
      humidityResistance: analysis.humidityResistance,
    },
    verdict,
    nextSteps: [
      'Наносите на сухие или слегка влажные волосы',
      'Для объёма наносите у корней и укладывайте феном',
      'Для кудрявых волос наносите на влажные волосы и скручивайте пряди',
      'Не переборщите — лучше добавить, чем смывать излишки',
      analysis.isWaterSoluble
        ? 'Смывается обычным шампунем'
        : 'Для смывания используйте clarifying shampoo',
    ],
  };
}

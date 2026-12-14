/**
 * Leave-in Analyzer — полная реализация.
 *
 * Leave-in кондиционеры — это лёгкие несмываемые средства:
 * 1. Более лёгкая текстура чем обычный кондиционер
 * 2. Не требуют смывания — остаются на волосах
 * 3. Для ежедневного использования между мытьями
 * 4. Могут быть в спрее, креме или муссе
 * 5. Основная задача — увлажнение, распутывание, термозащита
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
import { WeatherData } from '../../services/hair/weatherService';
import { checkProductWeatherCompatibility } from '../../services/hair/dewPointService';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import {
  buildHairVerdict,
  createHairScenario,
  createHairVerdictList,
  pickHairVerdictCopy,
  selectHairVerdictScenario,
} from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

const genId = () => Math.random().toString(36).substring(2, 15);

export interface LeaveInAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  weatherData?: WeatherData;
}

type LeaveInMode = 'default' | 'humidity_control' | 'thermal_styling' | 'moisture_support';

// ===== КАТЕГОРИИ ИНГРЕДИЕНТОВ =====

const LEAVE_IN_CATIONICS = [
  'behentrimonium methosulfate',
  'behentrimonium chloride',
  'cetrimonium chloride',
  'polyquaternium-7',
  'polyquaternium-10',
  'guar hydroxypropyltrimonium chloride',
];

const LIGHT_SILICONES = [
  'dimethicone',
  'amodimethicone',
  'dimethiconol',
  'cyclopentasiloxane',
  'cyclomethicone',
  'silicone quaternium-16',
];

const HUMECTANTS = [
  'glycerin',
  'panthenol',
  'sodium hyaluronate',
  'aloe',
  'betaine',
  'honey',
  'sorbitol',
  'propylene glycol',
];

const HEAT_PROTECTANTS = [
  'dimethicone',
  'trimethylsiloxysilicate',
  'vp/va copolymer',
  'quaternium-70',
  'silicone quaternium-16',
  'hydrolyzed wheat protein',
  'hydrolyzed silk',
];

const PROTEINS = [
  'hydrolyzed keratin',
  'hydrolyzed wheat protein',
  'hydrolyzed silk',
  'silk protein',
  'amino acids',
];

const SEALING_EMOLLIENTS = [
  'shea butter',
  'butyrospermum parkii',
  'argan oil',
  'argania spinosa',
  'coconut oil',
  'cocos nucifera',
  'jojoba oil',
  'simmondsia chinensis',
  'avocado oil',
  'sunflower seed oil',
];

const ANTISTATIC = ['polyquaternium', 'guar hydroxypropyltrimonium', 'cetrimonium'];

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

function _analyzeLeaveInIngredients(ingredients: Ingredient[]) {
  const cationics = find(ingredients, LEAVE_IN_CATIONICS);
  const silicones = find(ingredients, LIGHT_SILICONES);
  const humectants = find(ingredients, HUMECTANTS);
  const heatProtectants = find(ingredients, HEAT_PROTECTANTS);
  const proteins = find(ingredients, PROTEINS);
  const sealingEmollients = find(ingredients, SEALING_EMOLLIENTS);
  const antistatic = find(ingredients, ANTISTATIC);

  const detanglingScore = Math.min(100, 40 + (cationics.length + silicones.length) * 12);
  const moistureScore = Math.min(100, 35 + humectants.length * 10 + proteins.length * 5);
  const heatProtectionScore = Math.min(100, 30 + heatProtectants.length * 12);
  const antiFrizzScore = Math.min(
    100,
    38 + silicones.length * 10 + antistatic.length * 8 + sealingEmollients.length * 8,
  );
  const lightweightScore = Math.min(
    100,
    70 -
      (silicones.length > 2 ? 15 : 0) -
      (proteins.length > 2 ? 10 : 0) -
      (sealingEmollients.length > 1 ? 8 : 0),
  );

  return {
    cationics,
    silicones,
    humectants,
    heatProtectants,
    proteins,
    sealingEmollients,
    antistatic,
    detanglingScore,
    moistureScore,
    heatProtectionScore,
    antiFrizzScore,
    lightweightScore,
  };
}

function determineLeaveInMode(
  analysis: ReturnType<typeof _analyzeLeaveInIngredients>,
  weatherData?: WeatherData,
): LeaveInMode {
  const explicitWeather = weatherData?.source === 'api';

  if (explicitWeather && weatherData) {
    const category = weatherData.dewPointAnalysis.category;
    if (category === 'very_humid' || category === 'high_humidity') {
      return 'humidity_control';
    }
    if (category === 'very_dry') {
      return 'moisture_support';
    }
  }

  // Режим выбирается по составу, а не по целям из профиля: «темо-защита»
  // считается только если она реально есть в формуле.
  if (analysis.heatProtectants.length >= 1) {
    return 'thermal_styling';
  }

  if (analysis.humectants.length >= 2) {
    return 'moisture_support';
  }

  return 'default';
}

function buildLeaveInScenarioScores(
  analysis: ReturnType<typeof _analyzeLeaveInIngredients>,
  weatherData?: WeatherData,
) {
  const explicitWeather = weatherData?.source === 'api';
  const weatherCompat = weatherData
    ? checkProductWeatherCompatibility(analysis.humectants, weatherData.tempF, weatherData.humidity)
    : null;

  let moistureScore = analysis.moistureScore;
  let antiFrizzScore = analysis.antiFrizzScore;
  let lightweightScore = analysis.lightweightScore;

  if (explicitWeather && weatherData && weatherCompat && !weatherCompat.isCompatible) {
    const category = weatherData.dewPointAnalysis.category;
    const penalty = category === 'very_humid' ? 30 : category === 'very_dry' ? 24 : 12;
    moistureScore = Math.max(20, moistureScore - penalty);
  }

  if (explicitWeather && weatherData) {
    const frizzRisk = weatherData.dewPointAnalysis.frizzRisk;
    if (
      (frizzRisk === 'high' || frizzRisk === 'very_high') &&
      (analysis.silicones.length > 0 || analysis.antistatic.length > 0)
    ) {
      antiFrizzScore = Math.min(100, antiFrizzScore + 10);
    }
    if ((frizzRisk === 'high' || frizzRisk === 'very_high') && analysis.silicones.length > 2) {
      lightweightScore = Math.max(25, lightweightScore - 8);
    }
  }

  return {
    weatherCompat,
    moistureScore,
    antiFrizzScore,
    lightweightScore,
  };
}

function detectRedFlags(
  analysis: ReturnType<typeof _analyzeLeaveInIngredients>,
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  weatherData?: WeatherData,
): RedFlag[] {
  const flags: RedFlag[] = [];
  if (analysis.silicones.length > 2) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'low',
      message: 'Много силиконов — на тонких волосах этот leave-in утяжеляет.',
      ingredient: analysis.silicones[0],
      recommendation: 'Используйте минимальное количество или выбирайте более лёгкую формулу.',
    });
  }
  if (analysis.humectants.length > 3) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      message:
        'Формула богата увлажнителями: во влажную погоду на гладкой длине может давать пушение.',
      recommendation: 'Во влажную погоду используйте меньшее количество средства.',
    });
  }
  // Weather-based dew point warnings
  if (weatherData && analysis.humectants.length > 0) {
    const weatherCompat = checkProductWeatherCompatibility(
      analysis.humectants,
      weatherData.tempF,
      weatherData.humidity,
      profile.language === 'en' ? 'en' : 'ru',
    );
    if (weatherCompat.warnings.length > 0) {
      flags.push({
        id: genId(),
        type: 'warning',
        severity: 'medium',
        message: weatherCompat.warnings[0],
        recommendation: weatherCompat.recommendations[0] || 'Проверьте погоду перед применением.',
      });
    }
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

function generateVerdict(
  analysis: ReturnType<typeof _analyzeLeaveInIngredients>,
  mode: LeaveInMode,
  overallScore: number,
  weatherData?: WeatherData,
  weatherCompat?: { isCompatible: boolean; warnings: string[]; recommendations: string[] } | null,
) {
  const parts = createHairVerdictList()
    .addWhen(
      analysis.cationics.length > 0,
      `${analysis.cationics.length} катионных ПАВ для распутывания.`,
    )
    .addWhen(
      analysis.heatProtectants.length > 0,
      `${analysis.heatProtectants.length} термозащитных агентов.`,
    )
    .addWhen(
      analysis.humectants.length > 0,
      `${analysis.humectants.length} увлажняющих компонентов.`,
    )
    .addWhen(
      analysis.sealingEmollients.length > 0,
      `${analysis.sealingEmollients.length} запечатывающих эмолента помогают сглаживать пушистость.`,
    );

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(mode === 'thermal_styling', {
        category:
          overallScore >= 60 ? 'Leave-in для термоукладки' : 'Leave-in с ограниченной термозащитой',
        oneLiner:
          analysis.heatProtectants.length > 0
            ? 'Формула в первую очередь полезна перед феном и горячими инструментами.'
            : 'Средство может смягчать волосы, но не выглядит сильной опорой именно для термоукладки.',
      }),
      createHairScenario(
        mode === 'humidity_control',
        pickHairVerdictCopy(
          weatherCompat?.isCompatible === false,
          {
            category: 'Leave-in с ограниченной пригодностью для влажной погоды',
            oneLiner:
              'Сейчас формула частично конфликтует с влажной погодой: базовое сглаживание есть, но увлажняющий слой может работать против пользователя.',
          },
          {
            category: 'Анти-фризз leave-in для влажной погоды',
            oneLiner:
              'Формула лучше всего раскрывается как anti-frizz leave-in под влажную погоду.',
          },
        ),
      ),
      createHairScenario(mode === 'moisture_support', {
        category: 'Увлажняющий leave-in для сухого воздуха',
        oneLiner:
          'Основная сила формулы — удержать мягкость и эластичность волос в более сухих условиях.',
      }),
      createHairScenario(analysis.heatProtectants.length > 0, {
        category: 'Увлажняющий leave-in с термозащитой',
        oneLiner:
          'Это универсальный daily leave-in, который одновременно смягчает длину и дает базовую термозащиту.',
      }),
    ],
    {
      category: 'Ежедневный leave-in кондиционер',
      oneLiner:
        'Это повседневный leave-in для мягкости, распутывания и базового контроля состояния длины.',
    },
  );

  if (weatherData?.source === 'api' && weatherCompat?.isCompatible === false) {
    parts.add(
      'Текущая погода снижает полезность сильных humectant-компонентов, поэтому именно сейчас итог будет слабее обычного.',
    );
  }

  const bestFor = createHairVerdictList('Распутывание', 'Ежедневный уход за длиной')
    .addWhen(mode === 'humidity_control', 'Контроль пушистости')
    .addWhen(mode === 'moisture_support', 'Сухой воздух')
    .addWhen(
      mode === 'thermal_styling' || analysis.heatProtectants.length > 0,
      'Укладка с нагревом',
    )
    .addWhen(analysis.sealingEmollients.length > 0, 'Сглаживание длины');

  const avoidIf = createHairVerdictList()
    .addWhen(analysis.heatProtectants.length === 0, 'Ожидание полноценной термозащиты')
    .addWhen(
      weatherData?.source === 'api' && weatherCompat?.isCompatible === false,
      'Очень влажная или экстремально сухая погода без корректировки количества',
    )
    .addWhen(analysis.silicones.length > 2, 'Очень тонкие волосы без дозировки по минимуму');

  return buildHairVerdict({
    scenario,
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Базовый leave-in для ежедневного ухода.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Распутывание', 'Ежедневный уход за длиной'],
  });
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeLeaveIn(input: LeaveInAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile, weatherData } = input;
  const analysis = _analyzeLeaveInIngredients(ingredients);
  const modeId = determineLeaveInMode(analysis, weatherData);
  const scenarioScores = buildLeaveInScenarioScores(analysis, weatherData);

  const { overallScore: weightedScore, weightsUsed } = calculateScoreFromManifest(
    'leave_in',
    modeId,
    [
      { id: 'detangling', score: analysis.detanglingScore },
      { id: 'moisture', score: scenarioScores.moistureScore },
      { id: 'heatProtection', score: analysis.heatProtectionScore },
      { id: 'antiFrizz', score: scenarioScores.antiFrizzScore },
      { id: 'lightweight', score: scenarioScores.lightweightScore },
    ],
  );
  const climatePenalty =
    weatherData?.source === 'api' &&
    scenarioScores.weatherCompat &&
    !scenarioScores.weatherCompat.isCompatible
      ? weatherData.dewPointAnalysis.category === 'very_humid'
        ? 8
        : weatherData.dewPointAnalysis.category === 'very_dry'
          ? 6
          : 4
      : 0;
  const overallScore = Math.max(0, weightedScore - climatePenalty);

  const redFlags = detectRedFlags(analysis, profile, ingredients, dbMap, weatherData);
  const verdict = generateVerdict(
    analysis,
    modeId,
    overallScore,
    weatherData,
    scenarioScores.weatherCompat,
  );

  return {
    productType: 'leave_in',
    overallScore,
    dimensions: [
      {
        id: 'detangling',
        name: 'Распутывание',
        score: analysis.detanglingScore,
        maxScore: 100,
        description:
          analysis.cationics.length > 0
            ? `Катионные ПАВ: ${analysis.cationics.join(', ')}`
            : 'Без катионных ПАВ',
        impact: analysis.detanglingScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.detangling,
      },
      {
        id: 'moisture',
        name: 'Увлажнение',
        score: scenarioScores.moistureScore,
        maxScore: 100,
        description:
          analysis.humectants.length > 0
            ? `${analysis.humectants.join(', ')}${scenarioScores.weatherCompat && !scenarioScores.weatherCompat.isCompatible ? ' — текущая погода ограничивает их пользу' : ''}`
            : 'Без увлажнителей',
        impact: scenarioScores.moistureScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.moisture,
      },
      {
        id: 'heat_protection',
        name: 'Термозащита',
        score: analysis.heatProtectionScore,
        maxScore: 100,
        description:
          analysis.heatProtectants.length > 0
            ? `Защита: ${analysis.heatProtectants.join(', ')}`
            : 'Без термозащиты',
        impact: analysis.heatProtectants.length > 0 ? 'positive' : 'neutral',
        weight: weightsUsed.heatProtection,
      },
      {
        id: 'anti_frizz',
        name: 'Анти-пушистость',
        score: scenarioScores.antiFrizzScore,
        maxScore: 100,
        description:
          analysis.silicones.length > 0
            ? `${analysis.silicones.length} силиконов для гладкости`
            : analysis.sealingEmollients.length > 0
              ? `Запечатывающие эмоленты: ${analysis.sealingEmollients.join(', ')}`
              : 'Без выраженных anti-frizz агентов',
        impact: scenarioScores.antiFrizzScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.antiFrizz,
      },
      {
        id: 'lightweight',
        name: 'Лёгкость',
        score: scenarioScores.lightweightScore,
        maxScore: 100,
        description: 'Насколько продукт лёгкий и не утяжеляет',
        impact: scenarioScores.lightweightScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.lightweight,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      detanglingPower: {
        cationicSurfactants: analysis.cationics,
        silicones: analysis.silicones,
        score: analysis.detanglingScore,
      },
      hairTypeFit: {
        // Совместимость с типами волос считается из лёгкости и slip-базы формулы.
        straight: scenarioScores.lightweightScore >= 60 ? 1 : -1,
        wavy: scenarioScores.lightweightScore >= 50 ? 1 : 0,
        curly: analysis.detanglingScore >= 70 ? 1 : 0,
        coily: analysis.humectants.length > 0 || analysis.proteins.length > 0 ? 1 : 0,
      },
      proteinMoisture: {
        ratio:
          analysis.proteins.length /
          Math.max(1, analysis.proteins.length + analysis.humectants.length),
        category: 'balanced',
        risk: 'low',
        proteinIngredients: analysis.proteins,
        moistureIngredients: analysis.humectants,
      },
      humectantAnalysis: (() => {
        if (weatherData) {
          const compat = checkProductWeatherCompatibility(
            analysis.humectants,
            weatherData.tempF,
            weatherData.humidity,
          );
          return {
            totalHumectantPct: Math.min(15, analysis.humectants.length * 2),
            dewPointFit: compat.warnings.length === 0,
            riskOfFrizz: weatherData.dewPointAnalysis.frizzRisk,
            humectantsFound: analysis.humectants,
            weatherContext: {
              tempF: weatherData.tempF,
              humidity: weatherData.humidity,
              dewPoint: weatherData.dewPoint,
              category: weatherData.dewPointAnalysis.category,
              warnings: compat.warnings,
              recommendations: compat.recommendations,
            },
          };
        }
        return {
          totalHumectantPct: Math.min(15, analysis.humectants.length * 2),
          dewPointFit: true,
          riskOfFrizz: analysis.humectants.length > 4 ? 'medium' : 'low',
          humectantsFound: analysis.humectants,
        };
      })(),
      buildup: {
        filmFormers: analysis.silicones,
        waterSoluble: analysis.silicones.length === 0,
        needClarifying: analysis.silicones.length > 2,
        buildupRisk: analysis.silicones.length > 2 ? 'moderate' : 'light',
      },
      heatProtection: {
        hasHeatProtection: analysis.heatProtectants.length > 0,
        protectorsFound: analysis.heatProtectants,
        score: analysis.heatProtectionScore,
      },
    },
    verdict,
    nextSteps: [
      'Наносите на влажные или сухие волосы',
      'Распределяйте от середины длины к кончикам',
      'Не смывайте — продукт остаётся на волосах',
      'Можно использовать ежедневно между мытьями',
      'Перед термоукладкой дайте впитаться 5 минут',
    ],
  };
}

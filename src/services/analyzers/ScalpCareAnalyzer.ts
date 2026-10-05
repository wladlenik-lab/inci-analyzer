/**
 * Scalp Care Analyzer — полная реализация.
 *
 * Средства для ухода за кожей головы:
 * 1. Успокаивающие — для чувствительной кожи, раздражения
 * 2. Антимикробные — против перхоти, грибка, бактерий
 * 3. Отшелушивающие — для очищения от отмерших клеток
 * 4. Стимулирующие рост — улучшение микроциркуляции
 * 5. pH-баланс — для здоровой микрофлоры
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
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

export interface ScalpCareAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

type ScalpCareMode =
  | 'default'
  | 'anti_dandruff'
  | 'barrier_reset'
  | 'oil_control'
  | 'growth_support';

// ===== КАТЕГОРИИ ИНГРЕДИЕНТОВ =====

const SOOTHING_AGENTS = [
  'aloe vera',
  'aloe barbadensis',
  'bisabolol',
  'allantoin',
  'panthenol',
  'vitamin b5',
  'chamomile',
  'matricaria',
  'oat extract',
  'avena sativa',
  'centella asiatica',
  'gotu kola',
  'green tea',
  'camellia sinensis',
];

const ANTIMICROBIAL_AGENTS = [
  'tea tree oil',
  'melaleuca alternifolia leaf oil',
  'rosemary oil',
  'rosmarinus officinalis',
  'peppermint oil',
  'mentha piperita',
  'eucalyptus oil',
  'eucalyptus globulus',
  'zinc pyrithione',
  'pyrithione zinc',
  'ketoconazole',
  'climbazole',
  'selenium sulfide',
  'salicylic acid',
  'benzoyl peroxide',
];

const EXFOLIATING_AGENTS = [
  'salicylic acid',
  'beta hydroxy acid',
  'bha',
  'glycolic acid',
  'alpha hydroxy acid',
  'aha',
  'lactic acid',
  'citric acid',
  'enzyme',
  'papaya extract',
  'pineapple extract',
  'bromelain',
];

const GROWTH_STIMULANTS = [
  'caffeine',
  'coffee extract',
  'peptide',
  'biotin',
  'vitamin h',
  'rosemary oil',
  'ginger extract',
  'zanthoxylum',
];

const MOISTURIZING_AGENTS = [
  'glycerin',
  'hyaluronic acid',
  'sodium hyaluronate',
  'urea',
  'panthenol',
  'aloe vera',
  'betaine',
];

const IRRITANTS = [
  'sulfate',
  'sodium lauryl sulfate',
  'sls',
  'fragrance',
  'parfum',
  'essential oil',
  'menthol',
  'camphor',
  'eucalyptus',
  'limonene',
  'linalool',
  'cinnamon',
];

const PH_ADJUSTERS = [
  'citric acid',
  'sodium citrate',
  'lactic acid',
  'malic acid',
  'triethanolamine',
];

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

function _analyzeScalpCareIngredients(ingredients: Ingredient[]) {
  const soothing = find(ingredients, SOOTHING_AGENTS);
  const antimicrobial = find(ingredients, ANTIMICROBIAL_AGENTS);
  const exfoliating = find(ingredients, EXFOLIATING_AGENTS);
  const growthStimulants = find(ingredients, GROWTH_STIMULANTS);
  const moisturizing = find(ingredients, MOISTURIZING_AGENTS);
  const irritants = find(ingredients, IRRITANTS);
  const phAdjusters = find(ingredients, PH_ADJUSTERS);

  const soothingScore = soothing.length === 0 ? 18 : Math.min(100, 22 + soothing.length * 16);
  const antimicrobialScore =
    antimicrobial.length === 0 ? 0 : Math.min(100, 30 + antimicrobial.length * 18);
  const exfoliatingScore =
    exfoliating.length === 0 ? 8 : Math.min(100, 24 + exfoliating.length * 18);
  const growthScore =
    growthStimulants.length === 0 ? 0 : Math.min(100, 24 + growthStimulants.length * 16);
  const moisturizingScore =
    moisturizing.length === 0 ? 15 : Math.min(100, 20 + moisturizing.length * 12);

  return {
    soothing,
    antimicrobial,
    exfoliating,
    growthStimulants,
    moisturizing,
    irritants,
    phAdjusters,
    soothingScore,
    antimicrobialScore,
    exfoliatingScore,
    growthScore,
    moisturizingScore,
  };
}

function determineScalpCareMode(
  analysis: ReturnType<typeof _analyzeScalpCareIngredients>,
  profile: UserProfile,
): ScalpCareMode {
  const concerns = profile.hairConcerns || [];

  if (
    profile.scalpType === 'dandruff' ||
    concerns.includes('dandruff') ||
    analysis.antimicrobial.length >= 2
  ) {
    return 'anti_dandruff';
  }
  if (profile.scalpType === 'sensitive' || profile.scalpType === 'dry') {
    return 'barrier_reset';
  }
  if (concerns.includes('growth') || analysis.growthStimulants.length >= 2) {
    return 'growth_support';
  }
  if (
    profile.scalpType === 'oily' ||
    concerns.includes('oiliness') ||
    analysis.exfoliating.length >= 2
  ) {
    return 'oil_control';
  }

  return 'default';
}

function detectRedFlags(
  analysis: ReturnType<typeof _analyzeScalpCareIngredients>,
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  if (profile.scalpType === 'sensitive' && analysis.irritants.length > 0) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      message: `Потенциальные раздражители для чувствительной кожи: ${analysis.irritants.slice(0, 3).join(', ')}.`,
      ingredient: analysis.irritants[0],
      recommendation:
        'Если кожа чувствительная, выбирайте формулы без парфюма, ментола и сульфатов.',
    });
  }

  if (profile.scalpType === 'dry' && analysis.exfoliating.length > 2) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'low',
      message: 'Много отшелушивающих кислот — может усилить сухость кожи головы.',
      ingredient: analysis.exfoliating[0],
      recommendation: 'Используйте не чаще 1 раза в неделю и сочетайте с увлажняющими средствами.',
    });
  }

  if (profile.scalpType === 'oily' && analysis.moisturizing.length > 3) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      message: 'Много увлажняющих компонентов для жирной кожи — может утяжелять.',
      recommendation: 'Для жирной кожи головы выбирайте более лёгкие, не комедогенные формулы.',
    });
  }

  if (analysis.antimicrobial.length === 0 && profile.scalpType === 'dandruff') {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'high',
      message:
        'Для перхоти рекомендуются антимикробные/противогрибковые компоненты (цинк, кетоконазол, салициловая кислота).',
      recommendation: 'Выбирайте средства с pyrithione zinc, ketoconazole или tea tree oil.',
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
  analysis: ReturnType<typeof _analyzeScalpCareIngredients>,
  profile: UserProfile,
  mode: ScalpCareMode,
  _overallScore: number,
) {
  const parts = createHairVerdictList()
    .addWhen(
      analysis.soothing.length > 0,
      `${analysis.soothing.length} успокаивающих ингредиентов.`,
    )
    .addWhen(
      analysis.antimicrobial.length > 0,
      `${analysis.antimicrobial.length} антимикробных агентов.`,
    )
    .addWhen(
      analysis.exfoliating.length > 0,
      `${analysis.exfoliating.length} отшелушивающих компонентов.`,
    )
    .addWhen(
      analysis.growthStimulants.length > 0,
      `${analysis.growthStimulants.length} стимуляторов роста.`,
    );

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(
        mode === 'anti_dandruff',
        pickHairVerdictCopy(
          analysis.antimicrobial.length > 0,
          {
            category: 'Anti-dandruff уход для кожи головы',
            oneLiner:
              'Главная сила формулы — антимикробная и противогрибковая поддержка кожи головы.',
          },
          {
            category: 'Успокаивающий уход, но не полноценный anti-dandruff продукт',
            oneLiner:
              'Формула может смягчать кожу головы, но без антимикробной опоры ее нельзя честно считать сильным средством против перхоти.',
          },
        ),
      ),
      createHairScenario(
        mode === 'barrier_reset',
        pickHairVerdictCopy(
          analysis.soothing.length > 0,
          {
            category: 'Успокаивающий barrier-reset уход',
            oneLiner:
              'Формула ориентирована на снижение дискомфорта и восстановление более спокойного состояния кожи головы.',
          },
          {
            category: 'Успокаивающий barrier-reset уход',
            oneLiner: 'Средство заявляет мягкий сценарий, но не показывает сильной soothing-опоры.',
          },
        ),
      ),
      createHairScenario(
        mode === 'oil_control',
        pickHairVerdictCopy(
          analysis.exfoliating.length > 0 || analysis.antimicrobial.length > 0,
          {
            category: 'Очищающий scalp-care для контроля себума',
            oneLiner:
              'Формула больше про очищение, обновление и контроль жирности, чем про мягкий barrier-care.',
          },
          {
            category: 'Очищающий scalp-care для контроля себума',
            oneLiner:
              'Это легкий scalp-care для жирной кожи головы, но без сильной очищающей специализации.',
          },
        ),
      ),
      createHairScenario(
        mode === 'growth_support',
        pickHairVerdictCopy(
          analysis.growthStimulants.length > 0,
          {
            category: 'Поддерживающий growth-care для кожи головы',
            oneLiner:
              'Основная роль формулы — поддержка среды кожи головы под рост, а не только успокоение.',
          },
          {
            category: 'Scalp-care с ограниченной growth-поддержкой',
            oneLiner:
              'Средство может улучшать комфорт кожи головы, но не выглядит сильной формулой именно под рост волос.',
          },
        ),
      ),
    ],
    {
      category: 'Базовый уход за кожей головы',
      oneLiner:
        'Формула поддерживает общее состояние кожи головы, но без узкой выраженной специализации.',
    },
  );

  if (mode === 'anti_dandruff' && analysis.antimicrobial.length === 0) {
    parts.add(
      'При сценарии перхоти это ключевое ограничение: успокаивающий уход здесь не заменяет антимикробную терапевтическую опору.',
    );
  }
  if (mode === 'barrier_reset' && analysis.irritants.length > 0) {
    parts.add(
      'При этом присутствуют потенциальные раздражители, поэтому мягкость сценария ограничена.',
    );
  }

  const bestFor = createHairVerdictList('Здоровье кожи головы')
    .addWhen(mode === 'anti_dandruff' && analysis.antimicrobial.length > 0, 'Перхоть')
    .addWhen(mode === 'barrier_reset' || analysis.soothing.length > 0, 'Чувствительная кожа головы')
    .addWhen(
      mode === 'oil_control' || analysis.exfoliating.length > 0,
      'Контроль жирности и buildup',
    )
    .addWhen(mode === 'growth_support' && analysis.growthStimulants.length > 0, 'Поддержка роста')
    .addWhen(analysis.moisturizing.length > 0, 'Поддержка гидратации кожи головы');

  const avoidIf = createHairVerdictList()
    .addWhen(
      analysis.irritants.length > 2,
      'Чувствительная кожа головы с низкой переносимостью раздражителей',
    )
    .addWhen(
      mode === 'anti_dandruff' && analysis.antimicrobial.length === 0,
      'Ожидание выраженного anti-dandruff эффекта',
    )
    .addWhen(
      mode === 'growth_support' && analysis.growthStimulants.length === 0,
      'Ожидание заметной стимуляции роста',
    );

  return buildHairVerdict({
    scenario,
    parts: parts.toArray(),
    fallbackDetailedExplanation: `Базовый уход для поддержания здоровья кожи головы${profile.scalpType ? ` (${profile.scalpType})` : ''}.`,
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Здоровье кожи головы'],
  });
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeScalpCare(input: ScalpCareAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;
  const analysis = _analyzeScalpCareIngredients(ingredients);
  const modeId = determineScalpCareMode(analysis, profile);
  const { overallScore: weightedScore, weightsUsed } = calculateScoreFromManifest(
    'scalp_care',
    modeId,
    [
      { id: 'soothing', score: analysis.soothingScore },
      { id: 'antimicrobial', score: analysis.antimicrobialScore },
      { id: 'exfoliating', score: analysis.exfoliatingScore },
      { id: 'growth', score: analysis.growthScore },
      { id: 'moisturizing', score: analysis.moisturizingScore },
    ],
  );

  const scenarioCap =
    modeId === 'anti_dandruff' && analysis.antimicrobial.length === 0
      ? 48
      : modeId === 'growth_support' && analysis.growthStimulants.length === 0
        ? 52
        : modeId === 'barrier_reset' && analysis.soothing.length === 0
          ? 55
          : 100;
  const overallScore = Math.min(weightedScore, scenarioCap);

  const redFlags = detectRedFlags(analysis, profile, ingredients, dbMap);
  const verdict = generateVerdict(analysis, profile, modeId, overallScore);

  return {
    productType: 'scalp_care',
    overallScore,
    safetyCap: scenarioCap < 100 ? scenarioCap : undefined,
    dimensions: [
      {
        id: 'scalp_soothing',
        name: 'Успокоение кожи',
        score: analysis.soothingScore,
        maxScore: 100,
        description:
          analysis.soothing.length > 0
            ? `Успокаивающие: ${analysis.soothing.join(', ')}`
            : 'Без успокаивающих компонентов',
        impact: analysis.soothingScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.soothing,
      },
      {
        id: 'antimicrobial',
        name: 'Антимикробный эффект',
        score: analysis.antimicrobialScore,
        maxScore: 100,
        description:
          analysis.antimicrobial.length > 0
            ? `Антимикробные: ${analysis.antimicrobial.join(', ')}`
            : 'Без антимикробных агентов',
        impact: analysis.antimicrobialScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.antimicrobial,
      },
      {
        id: 'exfoliation',
        name: 'Отшелушивание',
        score: analysis.exfoliatingScore,
        maxScore: 100,
        description:
          analysis.exfoliating.length > 0
            ? `Отшелушивающие: ${analysis.exfoliating.join(', ')}`
            : 'Без отшелушивания',
        impact: analysis.exfoliatingScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.exfoliating,
      },
      {
        id: 'growth_stimulation',
        name: 'Стимуляция роста',
        score: analysis.growthScore,
        maxScore: 100,
        description:
          analysis.growthStimulants.length > 0
            ? `Стимуляторы: ${analysis.growthStimulants.join(', ')}`
            : 'Без стимуляторов роста',
        impact: analysis.growthScore > 60 ? 'positive' : 'neutral',
        weight: weightsUsed.growth,
      },
      {
        id: 'moisturizing',
        name: 'Увлажнение',
        score: analysis.moisturizingScore,
        maxScore: 100,
        description:
          analysis.moisturizing.length > 0
            ? `Увлажнители: ${analysis.moisturizing.join(', ')}`
            : 'Без увлажнителей',
        impact: analysis.moisturizingScore > 50 ? 'positive' : 'neutral',
        weight: weightsUsed.moisturizing,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      scalpCompatibility: {
        type: profile.scalpType || 'normal',
        phBalance: analysis.phAdjusters.length > 0,
        fungalSafe: analysis.antimicrobial.some(
          (a) => a.includes('zinc') || a.includes('ketoconazole') || a.includes('tea tree'),
        ),
        irritantsFound: analysis.irritants,
        soothingIngredients: analysis.soothing,
        score: analysis.soothingScore,
      },
      porosityFit: { low: 0, medium: 0, high: 0 },
      curlCompatibility: {
        compatibleTypes: ['2a', '2b', '2c', '3a', '3b', '3c', '4a', '4b', '4c'],
        score: 90,
      },
      proteinMoisture: {
        ratio: 0.3,
        category: 'balanced',
        risk: 'low',
        proteinIngredients: [],
        moistureIngredients: analysis.moisturizing,
      },
      humectantAnalysis: {
        totalHumectantPct: Math.min(10, analysis.moisturizing.length * 2),
        dewPointFit: true,
        riskOfFrizz: 'low',
        humectantsFound: analysis.moisturizing,
      },
      buildup: { filmFormers: [], waterSoluble: true, needClarifying: false, buildupRisk: 'none' },
      deepConditioningScore: 60,
    },
    verdict,
    nextSteps: [
      'Наносите непосредственно на кожу головы, а не на волосы',
      'Массируйте круговыми движениями 2-3 минуты',
      'Оставьте на 5-10 минут перед смыванием (если требуется)',
      'Используйте 1-3 раза в неделю в зависимости от состояния',
      'Для максимального эффекта используйте регулярно 4-6 недель',
    ],
  };
}

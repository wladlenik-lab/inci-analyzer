/**
 * Scalp Scrub Analyzer — полная реализация.
 *
 * Скрабы для кожи головы:
 * 1. Физические абразивы (соль, сахар, семена, жожоба бусины)
 * 2. Химические эксфолианты (кислоты, ферменты)
 * 3. Глубокое очищение от себума и dead skin cells
 * 4. Стимуляция микроциркуляции
 * 5. Важен баланс: не слишком агрессивный, но эффективный
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { DetailedProductAnalysis, RedFlag } from '../../types/productAnalysis';
import { calculateScoreFromManifest } from '../scoring/scoringEngine';
import { buildHairVerdict, createHairVerdictList } from './hairVerdictBuilder';
import { checkPregnancySafety } from './pregnancySafety';

export interface ScalpScrubAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
}

const genId = () => Math.random().toString(36).substring(2, 15);

// ===== КАТЕГОРИИ ИНГРЕДИЕНТОВ =====

const PHYSICAL_ABRASIVES = [
  'salt',
  'sea salt',
  'sodium chloride',
  'sugar',
  'sucrose',
  'jojoba esters',
  'jojoba beads',
  'apricot seed powder',
  'prunus armeniaca seed powder',
  'walnut shell powder',
  'juglans regia shell powder',
  'bamboo powder',
  'bambusa vulgaris',
  'pumice',
  'volcanic ash',
  'charcoal powder',
  'charcoal',
  'activated charcoal',
];

const CHEMICAL_EXFOLIANTS = [
  'salicylic acid',
  'beta hydroxy acid',
  'bha',
  'glycolic acid',
  'alpha hydroxy acid',
  'aha',
  'lactic acid',
  'citric acid',
  'enzyme',
  'papain',
  'bromelain',
];

const CLEANSING_SURFACTANTS = [
  'sodium cocoyl isethionate',
  'coco-glucoside',
  'decyl glucoside',
  'lauryl glucoside',
  'sodium lauroyl sarcosinate',
  'cocamidopropyl betaine',
];

const SOOTHING_AGENTS = [
  'aloe vera',
  'aloe barbadensis',
  'bisabolol',
  'allantoin',
  'panthenol',
  'oat extract',
  'centella asiatica',
  'green tea',
];

const MOISTURIZING_AGENTS = ['glycerin', 'panthenol', 'hyaluronic acid', 'betaine', 'aloe vera'];

const IRRITANTS = [
  'sodium lauryl sulfate',
  'sls',
  'sles',
  'fragrance',
  'parfum',
  'menthol',
  'camphor',
  'peppermint oil',
  'eucalyptus oil',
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

function analyzeScrub(ingredients: Ingredient[]) {
  const physicalAbrasives = find(ingredients, PHYSICAL_ABRASIVES);
  const chemicalExfoliants = find(ingredients, CHEMICAL_EXFOLIANTS);
  const cleansingSurfactants = find(ingredients, CLEANSING_SURFACTANTS);
  const soothing = find(ingredients, SOOTHING_AGENTS);
  const moisturizing = find(ingredients, MOISTURIZING_AGENTS);
  const irritants = find(ingredients, IRRITANTS);

  const exfoliationScore = Math.min(
    100,
    30 + physicalAbrasives.length * 15 + chemicalExfoliants.length * 20,
  );
  const cleansingScore = Math.min(100, 30 + cleansingSurfactants.length * 15);
  const soothingScore = Math.min(100, 25 + soothing.length * 12);
  const moisturizingScore = Math.min(100, 25 + moisturizing.length * 10);

  const harshnessLevel = physicalAbrasives.some(
    (a) => a.includes('walnut') || a.includes('apricot seed'),
  )
    ? 'high'
    : physicalAbrasives.length > 0
      ? 'medium'
      : chemicalExfoliants.length > 0
        ? 'low'
        : 'none';

  return {
    physicalAbrasives,
    chemicalExfoliants,
    cleansingSurfactants,
    soothing,
    moisturizing,
    irritants,
    exfoliationScore,
    cleansingScore,
    soothingScore,
    moisturizingScore,
    harshnessLevel,
  };
}

function detectRedFlags(
  analysis: ReturnType<typeof analyzeScrub>,
  profile: UserProfile,
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): RedFlag[] {
  const flags: RedFlag[] = [];

  // Агрессивность абразива — свойство формулы: предупреждаем для чувствительной
  // кожи головы вообще, а не «для вас» по данным профиля.
  if (analysis.harshnessLevel === 'high') {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'high',
      title: 'Слишком агрессивный абразив для чувствительной кожи',
      message: `Обнаружены грубые абразивы (${analysis.physicalAbrasives.join(', ')}) которые могут повредить чувствительную кожу головы.`,
      recommendation:
        'Для чувствительной кожи выбирайте скрабы с мягкими жожоба бусинами или химическими эксфолиантами.',
    });
  }

  if (analysis.chemicalExfoliants.some((e) => e.includes('salicylic acid'))) {
    flags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Салициловая кислота может раздражать чувствительную кожу',
      message:
        'Салициловая кислота эффективна, но при чувствительной коже используйте с осторожностью.',
      recommendation: 'Начинайте с низкой концентрации и используйте не чаще 1 раза в неделю.',
    });
  }

  if (analysis.irritants.length > 1) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Потенциальные раздражители в составе',
      message: `Обнаружены раздражители: ${analysis.irritants.join(', ')}.`,
      recommendation: 'Избегайте если кожа головы раздражена или есть дерматит.',
    });
  }

  if (analysis.physicalAbrasives.length === 0 && analysis.chemicalExfoliants.length === 0) {
    flags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Нет явных эксфолиантов',
      message:
        'В составе не обнаружены физические или химические эксфолианты — возможно, это не скраб, а обычное очищающее средство.',
      recommendation: 'Для эффективного отшелушивания нужны абразивы или кислоты.',
    });
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    flags.push(...pregnancyFlags);
  }

  return flags;
}

function generateVerdict(analysis: ReturnType<typeof analyzeScrub>) {
  const parts = createHairVerdictList()
    .addWhen(
      analysis.physicalAbrasives.length > 0,
      `${analysis.physicalAbrasives.length} физических абразивов.`,
    )
    .addWhen(
      analysis.chemicalExfoliants.length > 0,
      `${analysis.chemicalExfoliants.length} химических эксфолиантов.`,
    )
    .addWhen(
      analysis.cleansingSurfactants.length > 0,
      `${analysis.cleansingSurfactants.length} моющих ПАВ.`,
    );

  const category =
    analysis.harshnessLevel === 'high'
      ? 'Интенсивный скраб для кожи головы'
      : 'Мягкий скраб для кожи головы';
  const oneLiner =
    analysis.chemicalExfoliants.length > 0 && analysis.physicalAbrasives.length > 0
      ? 'Комбинированный физико-химический пилинг для кожи головы'
      : analysis.chemicalExfoliants.length > 0
        ? 'Химический пилинг для кожи головы'
        : 'Физический скраб для кожи головы';

  const bestFor = createHairVerdictList('Глубокое очищение', 'Отшелушивание')
    .addWhen(
      analysis.chemicalExfoliants.some((e) => e.includes('salicylic')),
      'Жирная кожа / перхоть',
    )
    .addWhen(analysis.soothing.length > 0, 'Успокоение после скрабинга');

  const avoidIf = createHairVerdictList('Открытые раны', 'Сильное раздражение').addWhen(
    analysis.harshnessLevel === 'high',
    'Чувствительная кожа',
  );

  return buildHairVerdict({
    scenario: { category, oneLiner },
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Скраб для глубокого очищения кожи головы.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Глубокое очищение', 'Отшелушивание'],
  });
}

// ===== ОСНОВНАЯ ФУНКЦИЯ =====

export function analyzeScalpScrub(input: ScalpScrubAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;
  const analysis = analyzeScrub(ingredients);

  const { overallScore, weightsUsed } = calculateScoreFromManifest('scalp_scrub', 'default', [
    { id: 'exfoliation', score: analysis.exfoliationScore },
    { id: 'cleansing', score: analysis.cleansingScore },
    { id: 'soothing', score: analysis.soothingScore },
    { id: 'moisturizing', score: analysis.moisturizingScore },
  ]);

  const redFlags = detectRedFlags(analysis, profile, ingredients, dbMap);
  const verdict = generateVerdict(analysis);

  return {
    productType: 'scalp_scrub',
    overallScore,
    dimensions: [
      {
        id: 'exfoliation',
        name: 'Эксфолиация',
        score: analysis.exfoliationScore,
        maxScore: 100,
        description:
          analysis.physicalAbrasives.length > 0 || analysis.chemicalExfoliants.length > 0
            ? `${analysis.physicalAbrasives.length} физических + ${analysis.chemicalExfoliants.length} химических эксфолиантов`
            : 'Эксфолианты не обнаружены',
        impact: analysis.exfoliationScore > 50 ? 'positive' : 'negative',
        weight: weightsUsed.exfoliation,
      },
      {
        id: 'cleansing',
        name: 'Очищение',
        score: analysis.cleansingScore,
        maxScore: 100,
        description:
          analysis.cleansingSurfactants.length > 0
            ? `ПАВ: ${analysis.cleansingSurfactants.join(', ')}`
            : 'Без моющих ПАВ',
        impact: analysis.cleansingScore > 50 ? 'positive' : 'neutral',
        weight: weightsUsed.cleansing,
      },
      {
        id: 'soothing',
        name: 'Успокоение',
        score: analysis.soothingScore,
        maxScore: 100,
        description:
          analysis.soothing.length > 0
            ? `Успокаивающие: ${analysis.soothing.join(', ')}`
            : 'Без успокаивающих компонентов',
        impact: analysis.soothingScore > 50 ? 'positive' : 'neutral',
        weight: weightsUsed.soothing,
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
      {
        id: 'gentleness',
        name: 'Мягкость',
        score:
          analysis.harshnessLevel === 'high'
            ? 30
            : analysis.harshnessLevel === 'medium'
              ? 60
              : analysis.harshnessLevel === 'low'
                ? 80
                : 50,
        maxScore: 100,
        description:
          analysis.harshnessLevel === 'high'
            ? 'Высокая абразивность — осторожно'
            : analysis.harshnessLevel === 'medium'
              ? 'Средняя абразивность'
              : 'Мягкое отшелушивание',
        impact: analysis.harshnessLevel === 'high' ? 'warning' : 'neutral',
        // Показываем абразивность как предостережение, но в базовый балл она
        // не входит — вес нулевой, чтобы полоски честно складывались в 100 %.
        weight: 0,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      surfactantMildness: {
        sulfates: [],
        mildSurfactants: analysis.cleansingSurfactants,
        score: analysis.cleansingScore,
      },
      scalpCompatibility: {
        // Скраб — средство на очищение; целевого типа скальпа из профиля не берём.
        type: 'unknown',
        phBalance: true,
        fungalSafe: analysis.chemicalExfoliants.some((e) => e.includes('salicylic')),
        irritantsFound: analysis.irritants,
        soothingIngredients: analysis.soothing,
        score: analysis.soothingScore,
      },
      clarifyingPower: {
        isClarifying:
          analysis.cleansingSurfactants.length > 0 || analysis.chemicalExfoliants.length > 0,
        removesBuildup: true,
        tooStripping:
          analysis.harshnessLevel === 'high' && analysis.cleansingSurfactants.length > 2,
        score: analysis.exfoliationScore,
      },
      curlFriendly: {
        sulfateFree: analysis.cleansingSurfactants.every((s) => !s.includes('sulfate')),
        siliconeFree: true,
        approvedFor: ['curly', 'coily', 'wavy'],
        score: 70,
      },
    },
    verdict,
    nextSteps: [
      'Используйте 1 раз в неделю (максимум 2 раза)',
      'Наносите на влажную кожу головы перед мытьём волос',
      'Массируйте мягкими круговыми движениями 2-3 минуты без сильного давления',
      'Тщательно смойте и нанесите кондиционер на длину',
      'Избегайте при раздражении, ранах или дерматите',
    ],
  };
}

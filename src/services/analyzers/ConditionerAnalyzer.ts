/**
 * Conditioner Analyzer — ПОЛНАЯ РЕАЛИЗАЦИЯ Phase 7
 *
 * Реальная логика анализа кондиционера:
 * 1. Детектирование катионных ПАВ (behentrimonium, cetrimonium chloride)
 * 2. Анализ силиконов (water-soluble vs non-soluble)
 * 3. Увлажнители (глицерин, пантенол, гиалуроновая кислота)
 * 4. Протеины и кератин для восстановления
 * 5. Масла и эмоленты (лёгкие vs тяжёлые)
 * 6. Humectants для влаги
 * 7. РН-баланс (кислотные кондиционеры)
 * 8. Совместимость формулы с типами волос (из состава, не из профиля)
 * 9. Protein-moisture баланс
 * 10. Buildup риск от силиконов и масел
 */

import { Ingredient, UserProfile } from '../../types';
import { IngredientDBEntry } from '../../data/ingredientsDatabase';
import { normalizeIngredientName, hasNormalizedFunction } from '../../data/ingestRegistry';
import { DetailedProductAnalysis, ProductVerdict, RedFlag } from '../../types/productAnalysis';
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

// ==========================================
// INPUT TYPE
// ==========================================

export interface ConditionerAnalysisInput {
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  profile: UserProfile;
  productName?: string;
  weatherData?: WeatherData;
}

// ==========================================
// КАТЕГОРИИ ИНГРЕДИЕНТОВ ДЛЯ КОНДИЦИОНЕРОВ (Fallback)
// ==========================================

/** @deprecated Используйте dbEntry.hairFunctions.includes('conditioning') */
const CATIONIC_SURFACTANTS = [
  'behentrimonium methosulfate',
  'behentrimonium chloride',
  'cetrimonium chloride',
  'cetrimonium bromide',
  'stearamidopropyl dimethylamine',
  'behenamidopropyl dimethylamine',
  'distearyldimonium chloride',
  'dicetyldimonium chloride',
  'guar hydroxypropyltrimonium chloride',
  'polyquaternium-7',
  'polyquaternium-10',
  'polyquaternium-67',
  'polyquaternium-70',
  'centrimonium chloride',
  'lauryl dimethylamine oxide',
];

/** @deprecated Используйте dbEntry.category === 'silicone' && dbEntry.waterSoluble === true */
const WATER_SOLUBLE_SILICONES = [
  'dimethicone copolyol',
  'peg-12 dimethicone',
  'peg-modified dimethicone',
  'peg-8 dimethicone',
  'peg-40 hydrogenated castor oil',
  'dimethicone peg-8',
  'bis-peg/ppg-16/16 peg/ppg-16/16 dimethicone',
  'peg-7 amodimethicone',
  'amodimethicone', // amodimethicone technically evaporates
];

/** @deprecated Используйте dbEntry.category === 'silicone' && dbEntry.waterSoluble === false */
const NON_SOLUBLE_SILICONES = [
  'dimethicone',
  'dimethiconol',
  'cyclopentasiloxane',
  'cyclohexasiloxane',
  'cyclomethicone',
  'phenyl trimethicone',
  'trimethylsilylamodimethicone',
  'trimethylsiloxyphenyl dimethicone',
  'cetearyl methicone',
  'stearyl dimethicone',
  'behenoxy dimethicone',
];

/** @deprecated Используйте dbEntry.category === 'humectant' */
const HUMECTANTS = [
  'glycerin',
  'glycerine',
  'glycerol',
  'panthenol',
  'pro-vitamin b5',
  'sodium hyaluronate',
  'hyaluronic acid',
  'aloe barbadensis leaf juice',
  'aloe vera',
  'betaine',
  'sorbitol',
  'propylene glycol',
  'butylene glycol',
  'honey',
  'honey extract',
  'agave nectar',
  'glucose',
  'fructose',
  'pca',
  'sodium pca',
  'urea',
  'hydrolyzed silk',
  'pathenol',
];

/** @deprecated Используйте dbEntry.category === 'protein' или 'amino_acid' */
const PROTEINS = [
  'hydrolyzed keratin',
  'keratin',
  'hydrolyzed collagen',
  'collagen',
  'hydrolyzed wheat protein',
  'hydrolyzed soy protein',
  'wheat protein',
  'soy protein',
  'hydrolyzed silk',
  'silk protein',
  'hydrolyzed elastin',
  'oat protein',
  'rice protein',
  'quinoa protein',
  'amino acids',
  'hydrolyzed vegetable protein',
  'hydrolyzed rice protein',
];

/** @deprecated Список-заглушка для лёгких масел; дальше — category 'emollient' + вес базы из формулы */
const LIGHT_OILS = [
  'argan oil',
  'moroccan argan oil',
  'jojoba oil',
  'simmondsia chinensis seed oil',
  'grapeseed oil',
  'vitis vinifera seed oil',
  'apricot kernel oil',
  'sweet almond oil',
  'prunus amygdalus dulcis oil',
  'rosehip oil',
  'squalane',
  'squalene',
  'sunflower seed oil',
  'helianthus annuus seed oil',
  'safflower seed oil',
  'carthamus tinctorius seed oil',
  'camellia oil',
  'camellia japonica seed oil',
  'tea seed oil',
];

/** @deprecated Список-заглушка для плотных масел; дальше — category 'emollient' + buildup-сигналы силиконов */
const HEAVY_OILS = [
  'coconut oil',
  'cocos nucifera oil',
  'shea butter',
  'butyrospermum parkii butter',
  'mango butter',
  'mangifera indica seed butter',
  'cocoa butter',
  'theobroma cacao butter',
  'castor oil',
  'ricinus communis oil',
  'olive oil',
  'olea europaea fruit oil',
  'avocado oil',
  'persea gratissima oil',
  'macadamia oil',
  'macadamia ternifolia seed oil',
  'neem oil',
  'brazil nut oil',
  'bertholletia excelsa seed oil',
];

/** @deprecated Используйте dbEntry.category === 'emollient' */
const MEDIUM_OILS = [
  'babassu oil',
  'orbignya oleifera seed oil',
  'andiroba oil',
  'carapa guianensis seed oil',
  'murumuru butter',
  'astrocaryum murumuru seed butter',
  'tucuma butter',
  'astrocaryum tucuma seed butter',
  'cupuacu butter',
  'theobroma grandiflorum seed butter',
];

/** @deprecated Используйте dbEntry.category === 'emollient' */
const EMOLLIENTS = [
  'cetyl alcohol',
  'stearyl alcohol',
  'cetearyl alcohol',
  'behenyl alcohol',
  'isopropyl myristate',
  'isopropyl palmitate',
  'caprylic/capric triglyceride',
  'cetyl esters',
  'myristyl myristate',
];

/** @deprecated Используйте dbEntry.category === 'buffering_agent' */
const PH_ADJUSTERS = [
  'citric acid',
  'lactic acid',
  'malic acid',
  'tartaric acid',
  'ascorbic acid',
  'vinegar',
  'apple cider vinegar',
];

/** @deprecated Используйте dbEntry.category === 'additive' && dbEntry.rating === 'warning' */
const DRYING_ALCOHOLS = [
  'sd alcohol',
  'alcohol denat',
  'denatured alcohol',
  'isopropyl alcohol',
  'ethyl alcohol',
];

/** @deprecated Используйте dbEntry.category === 'emollient' */
const FATTY_ALCOHOLS = [
  'cetyl alcohol',
  'stearyl alcohol',
  'cetearyl alcohol',
  'behenyl alcohol',
  'myristyl alcohol',
  'lauryl alcohol',
];

// ==========================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
// ==========================================

/** Поиск ингредиентов по категории */
function findIngredientsByCategory(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  categoryList: string[],
  dbCategory?: string,
  hairFunction?: string,
): Array<{ name: string; category: string; dbEntry?: IngredientDBEntry }> {
  const found: Array<{ name: string; category: string; dbEntry?: IngredientDBEntry }> = [];

  for (const ing of ingredients) {
    const normalizedName = normalizeIngredientName(ing.name);
    const dbEntry = dbMap.get(normalizedName);

    // 1. Check by DB Category
    if (dbCategory && dbEntry?.category === dbCategory) {
      found.push({ name: ing.name, category: dbCategory, dbEntry });
      continue;
    }

    // 2. Check by DB Hair Function
    if (hairFunction && hasNormalizedFunction(dbEntry?.hairFunctions, hairFunction)) {
      found.push({ name: ing.name, category: hairFunction, dbEntry });
      continue;
    }

    // 3. Specific checks for proteins/amino acids
    if (
      dbCategory === 'protein' &&
      (dbEntry?.category === 'protein' || dbEntry?.category === 'amino_acid')
    ) {
      found.push({ name: ing.name, category: 'protein', dbEntry });
      continue;
    }

    // 4. Check by name match (fallback)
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

/** Определение типа силикона */
function getSiliconeType(
  name: string,
  dbEntry?: IngredientDBEntry,
): 'water_soluble' | 'non_soluble' | 'none' {
  if (dbEntry?.category === 'silicone') {
    return dbEntry.waterSoluble ? 'water_soluble' : 'non_soluble';
  }

  const lower = name.toLowerCase();
  if (WATER_SOLUBLE_SILICONES.some((s) => lower.includes(s.toLowerCase()))) {
    return 'water_soluble';
  }
  if (NON_SOLUBLE_SILICONES.some((s) => lower.includes(s.toLowerCase()))) {
    return 'non_soluble';
  }
  return 'none';
}

/** Подсчёт силиконов по типу */
function analyzeSilicones(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
): {
  waterSoluble: string[];
  nonSoluble: string[];
  total: number;
  score: number;
  risk: 'low' | 'medium' | 'high';
} {
  const waterSoluble: string[] = [];
  const nonSoluble: string[] = [];

  for (const ing of ingredients) {
    const dbEntry = dbMap.get(normalizeIngredientName(ing.name));
    const type = getSiliconeType(ing.name, dbEntry);
    if (type === 'water_soluble') waterSoluble.push(ing.name);
    if (type === 'non_soluble') nonSoluble.push(ing.name);
  }

  const total = waterSoluble.length + nonSoluble.length;

  // Score calculation
  let score = 70; // base
  let risk: 'low' | 'medium' | 'high' = 'low';

  if (total === 0) {
    score = 75; // no silicones is neutral/good for some
    risk = 'low';
  } else if (waterSoluble.length > 0 && nonSoluble.length === 0) {
    score = 90; // only water-soluble is best
    risk = 'low';
  } else if (nonSoluble.length <= 2) {
    score = 70; // moderate
    risk = 'medium';
  } else {
    score = 50; // many non-soluble
    risk = 'high';
  }

  return { waterSoluble, nonSoluble, total, score, risk };
}

/** Анализ спиртов */
function analyzeAlcohols(ingredients: Ingredient[]): {
  hasDrying: boolean;
  hasFatty: boolean;
  dryingNames: string[];
  fattyNames: string[];
} {
  const drying: string[] = [];
  const fatty: string[] = [];

  for (const ing of ingredients) {
    const lower = ing.name.toLowerCase();
    if (DRYING_ALCOHOLS.some((da) => lower.includes(da.toLowerCase()))) {
      drying.push(ing.name);
    }
    if (FATTY_ALCOHOLS.some((fa) => lower.includes(fa.toLowerCase()))) {
      fatty.push(ing.name);
    }
  }

  return {
    hasDrying: drying.length > 0,
    hasFatty: fatty.length > 0,
    dryingNames: drying,
    fattyNames: fatty,
  };
}

/** Protein-moisture баланс */
function calculateProteinMoistureBalance(
  proteinCount: number,
  humectantCount: number,
  proteinIngredients: string[],
  moistureIngredients: string[],
): {
  ratio: number;
  category: 'protein_heavy' | 'moisture_heavy' | 'balanced';
  risk: 'low' | 'medium' | 'high';
  proteinIngredients: string[];
  moistureIngredients: string[];
} {
  if (proteinCount === 0 && humectantCount === 0) {
    return {
      ratio: 0,
      category: 'balanced',
      risk: 'medium',
      proteinIngredients,
      moistureIngredients,
    };
  }

  const total = proteinCount + humectantCount;
  const ratio = proteinCount / total;

  let category: 'protein_heavy' | 'moisture_heavy' | 'balanced';
  let risk: 'low' | 'medium' | 'high';

  if (ratio > 0.6) {
    category = 'protein_heavy';
    risk = 'medium';
  } else if (ratio < 0.25) {
    category = 'moisture_heavy';
    risk = 'low';
  } else {
    category = 'balanced';
    risk = 'low';
  }

  return { ratio, category, risk, proteinIngredients, moistureIngredients };
}

/** Совместимость с типом волос */
function calculateHairTypeFit(
  hasHeavySilicones: boolean,
  hasHeavyOils: boolean,
  hasProteins: boolean,
  isLightweight: boolean,
): { straight: number; wavy: number; curly: number; coily: number } {
  return {
    // Straight: dislikes heavy buildup, needs light conditioning
    straight: hasHeavySilicones || hasHeavyOils ? -1 : isLightweight ? 1 : 0,

    // Wavy: balanced, can handle moderate conditioning
    wavy: hasHeavySilicones && !isLightweight ? 0 : 1,

    // Curly: benefits from slip and moisture
    curly: hasHeavySilicones ? 0 : hasProteins || hasHeavyOils ? 1 : 0,

    // Coily: needs maximum moisture and slip
    coily: hasHeavyOils || hasProteins ? 1 : isLightweight ? -1 : 0,
  };
}

// ==========================================
// ФУНКЦИИ ГЕНЕРАЦИИ ВЕРДИКТА И RED FLAGS
// ==========================================

/** Детектирование проблем (red flags) */
function detectRedFlags(
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
  profile: UserProfile,
  weatherData?: WeatherData,
): RedFlag[] {
  const redFlags: RedFlag[] = [];

  // Формульные факты без привязки к профилю: плотная база утяжеляет тонкие
  // волосы и накапливается на длине — это свойство состава, а не «ваш тип».
  const heavySilicones = findIngredientsByCategory(ingredients, dbMap, NON_SOLUBLE_SILICONES);
  if (heavySilicones.length > 0) {
    redFlags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Тяжёлые нерастворимые силиконы',
      description: `Обнаружены нерастворимые силиконы (${heavySilicones.map((s) => s.name).join(', ')}) — на тонких волосах они быстрее утяжеляют, а с промывкой требуют clarifying-шага.`,
      ingredient: heavySilicones[0]?.name,
      recommendation:
        'Для частого мытья и тонких волос легче формулы с водорастворимыми силиконами или без них.',
    });
  }

  const heavyOilsForBuildup = findIngredientsByCategory(ingredients, dbMap, HEAVY_OILS);
  if (heavyOilsForBuildup.length > 0) {
    redFlags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Плотная масляная база',
      description: `Масла (${heavyOilsForBuildup.map((o) => o.name).join(', ')}) дают питание, но смываются не полностью — при частом использовании накапливаются на длине.`,
      ingredient: heavyOilsForBuildup[0]?.name,
      recommendation:
        'Держите количество минимальным и периодически используйте clarifying-шампунь.',
    });
  }

  // Проверка на высокое содержание протеинов
  const proteins = findIngredientsByCategory(ingredients, dbMap, PROTEINS);
  if (proteins.length > 3) {
    redFlags.push({
      id: genId(),
      type: 'info',
      severity: 'low',
      title: 'Высокое содержание протеинов',
      description: `Обнаружено ${proteins.length} протеиновых ингредиентов. При частом использовании может вызвать протеиновую перегрузку.`,
      recommendation: 'Чередуйте с увлажняющими кондиционерами без протеинов.',
    });
  }

  // Проверка на сушащие спирты
  const alcoholAnalysis = analyzeAlcohols(ingredients);
  if (alcoholAnalysis.hasDrying) {
    redFlags.push({
      id: genId(),
      type: 'warning',
      severity: 'high',
      title: 'Сушащие спирты',
      description: `Кондиционер содержит сушащие спирты (${alcoholAnalysis.dryingNames.join(', ')}) которые противоречат его назначанию.`,
      ingredient: alcoholAnalysis.dryingNames[0],
      recommendation:
        'Избегайте кондиционеров с сушащими спиртами. Используйте продукты с жирными спиртами.',
    });
  }

  // Проверка на отсутствие катионных ПАВ
  const cationics = findIngredientsByCategory(ingredients, dbMap, CATIONIC_SURFACTANTS);
  if (cationics.length === 0) {
    redFlags.push({
      id: genId(),
      type: 'warning',
      severity: 'medium',
      title: 'Отсутствуют катионные ПАВ',
      description: 'В кондиционере не обнаружены основные кондиционирующие агенты.',
      recommendation:
        'Этот продукт может работать как лёгкий кондиционер, но не как глубоко кондиционирующее средство.',
    });
  }

  // Weather-based dew point warnings
  if (weatherData) {
    const humectantNames = findIngredientsByCategory(ingredients, dbMap, HUMECTANTS).map(
      (h) => h.name,
    );
    const weatherCompat = checkProductWeatherCompatibility(
      humectantNames,
      weatherData.tempF,
      weatherData.humidity,
      profile.language === 'en' ? 'en' : 'ru',
    );

    if (weatherCompat.warnings.length > 0) {
      redFlags.push({
        id: genId(),
        type: 'warning',
        severity: 'medium',
        title: 'Условия влажности и humectants',
        description: weatherCompat.warnings[0],
        recommendation: weatherCompat.recommendations[0] || 'Проверьте погоду перед применением.',
      });
    }
  }

  // Pregnancy safety
  if (profile.pregnancy) {
    const pregnancyFlags = checkPregnancySafety({ ingredients, profile, dbMap });
    redFlags.push(...pregnancyFlags);
  }

  return redFlags;
}

/** Генерация вердикта на основе анализа */
function generateVerdict(
  overallScore: number,
  detanglingScore: number,
  moistureScore: number,
  nourishmentScore: number,
  repairScore: number,
  cationicSurfactants: Array<{ name: string }>,
  humectants: Array<{ name: string }>,
  allSilicones: Array<{ name: string }>,
  nonSolubleSilicones: Array<{ name: string }>,
  allOils: Array<{ name: string }>,
  heavyOils: Array<{ name: string }>,
  proteins: Array<{ name: string }>,
  proteinMoistureCategory: 'protein_heavy' | 'moisture_heavy' | 'balanced',
  hairTypeFit: { straight: number; wavy: number; curly: number; coily: number },
  weatherData?: WeatherData,
): ProductVerdict {
  const weatherCompat = weatherData
    ? checkProductWeatherCompatibility(
        humectants.map((h) => h.name),
        weatherData.tempF,
        weatherData.humidity,
      )
    : null;
  const hasWeatherMismatch = Boolean(weatherData && weatherCompat && !weatherCompat.isCompatible);
  const hasHeavyBuildupRisk = nonSolubleSilicones.length > 0 || heavyOils.length > 0;

  const bestFor = createHairVerdictList();
  const avoidIf = createHairVerdictList();

  const scenario = selectHairVerdictScenario(
    [
      createHairScenario(repairScore >= 75 && proteins.length > 0, {
        category: 'Восстанавливающий кондиционер с протеиновой опорой',
        oneLiner:
          'Главная сила формулы — поддержка поврежденной длины и уплотнение полотна, а не просто базовое смягчение.',
      }),
      createHairScenario(
        moistureScore >= 78 && proteinMoistureCategory === 'moisture_heavy',
        pickHairVerdictCopy(
          hasWeatherMismatch,
          {
            category: 'Увлажняющий кондиционер с климатическим ограничением',
            oneLiner:
              'Формула действительно увлажняющая, но текущая влажность может ослабить ожидаемый anti-frizz результат.',
          },
          {
            category: 'Увлажняющий кондиционер для сухой длины',
            oneLiner:
              'Основная роль формулы — дать сухой длине влагу, мягкость и более эластичное полотно.',
          },
        ),
      ),
      createHairScenario(detanglingScore >= 80 && cationicSurfactants.length > 0, {
        category:
          allSilicones.length > 0
            ? 'Сглаживающий кондиционер для распутывания'
            : 'Кондиционер для распутывания и мягкости',
        oneLiner:
          'Формула сильнее всего раскрывается на slip, сглаживании и облегчении расчесывания.',
      }),
      createHairScenario(nourishmentScore >= 75 && allOils.length > 0, {
        category: 'Питательный кондиционер для сухой и пористой длины',
        oneLiner:
          'Формула больше про питание и смягчение сухой длины, чем про легкий универсальный daily-conditioner.',
      }),
      createHairScenario(proteins.length > 0, {
        category: 'Кондиционер с ограниченным repair-фокусом',
        oneLiner:
          'В формуле есть восстанавливающий вектор, но она не выглядит максимально сильным реконструирующим кондиционером.',
      }),
    ],
    {
      category:
        overallScore >= 70
          ? 'Сбалансированный кондиционер для регулярного ухода'
          : 'Базовый кондиционер для ежедневного ухода',
      oneLiner:
        'Формула дает базовое кондиционирование и мягкость без узкой выраженной специализации.',
    },
  );

  const parts = createHairVerdictList();
  if (cationicSurfactants.length > 0) {
    parts.add(`Содержит ${cationicSurfactants.length} катионных ПАВ для распутывания.`);
  } else {
    parts.add(
      'Для кондиционера это важное ограничение: выраженной кондиционирующей базы почти нет, поэтому сильного slip-эффекта ждать не стоит.',
    );
  }
  if (humectants.length > 0) {
    parts.add(`${humectants.length} увлажняющих компонента(ов) формируют moisture-слой.`);
  }
  if (allSilicones.length > 0) {
    parts.add(`${allSilicones.length} силикон(а/ов) работают на гладкость и анти-фризз эффект.`);
  }
  if (allOils.length > 0) {
    parts.add(`${allOils.length} масел поддерживают питание и смягчение длины.`);
  }
  if (proteins.length > 0) {
    parts.add(`${proteins.length} протеиновых компонента(ов) дают repair-направление.`);
  }

  if (repairScore < 75 && proteins.length > 0) {
    parts.add(
      'При этом белковая опора здесь умеренная, поэтому кондиционер не стоит переоценивать как полноценный интенсивный реконструктор.',
    );
  }
  if (hasWeatherMismatch) {
    parts.add(
      'Текущая погода частично конфликтует с humectant-профилем формулы, поэтому сейчас сглаживание и контроль пушистости будут слабее ожидаемого.',
    );
  }
  // Ограничения и «кому подойдёт» — из совместимости формулы с типами волос,
  // а не из профиля пользователя.
  if (hasHeavyBuildupRisk && hairTypeFit.straight < 0) {
    parts.add(
      'Для прямых и тонких волос формула может оказаться тяжеловатой по ощущению и объему.',
    );
  }
  if (hasHeavyBuildupRisk && hairTypeFit.coily > 0) {
    parts.add('Для спиральной и сильно сухой длины эта плотная база, наоборот, в тему.');
  }

  bestFor
    .addWhen(detanglingScore >= 75, 'Легкое расчесывание и slip')
    .addWhen(moistureScore >= 70, 'Сухая и обезвоженная длина')
    .addWhen(repairScore >= 75, 'Поврежденные волосы')
    .addWhen(allOils.length > 0 && nourishmentScore >= 70, 'Смягчение и питание длины')
    .addWhen(hairTypeFit.curly > 0, 'Кудрявые и спиральные волосы')
    .addWhen(hairTypeFit.straight > 0, 'Прямые волосы без утяжеления');

  avoidIf
    .addWhen(
      hasHeavyBuildupRisk && hairTypeFit.straight < 0,
      'Тонкие прямые волосы без аккуратной дозировки',
    )
    .addWhen(nonSolubleSilicones.length > 0, 'Строгий CG-метод')
    .addWhen(
      proteins.length > 0 && repairScore < 75,
      'Ожидание полноценного интенсивного repair-эффекта',
    )
    .addWhen(
      hasWeatherMismatch,
      'Очень влажная или очень сухая погода без корректировки количества средства',
    );

  return buildHairVerdict({
    scenario,
    parts: parts.toArray(),
    fallbackDetailedExplanation: 'Базовая формула кондиционера.',
    bestFor: bestFor.toArray(),
    avoidIf: avoidIf.toArray(),
    defaultBestFor: ['Все типы волос'],
  });
}

/** Генерация рекомендаций по использованию */
function generateNextSteps(
  proteinMoistureCategory: 'protein_heavy' | 'moisture_heavy' | 'balanced' | 'unknown',
  hasOils: boolean,
): string[] {
  const steps: string[] = ['Наносите на влажные волосы после шампуня', 'Оставьте на 2-3 минуты'];

  if (hasOils) {
    steps.push('Избегайте нанесения на корни (особенно при жирной коже головы)');
  }

  if (proteinMoistureCategory === 'protein_heavy') {
    steps.push('Используйте 1-2 раза в неделю для протеинового ухода');
    steps.push('Чередуйте с увлажняющими кондиционерами без протеинов');
  } else if (proteinMoistureCategory === 'moisture_heavy') {
    steps.push('Можно использовать чаще для поддержания влажности');
  }

  steps.push('На кудрявой длине удобнее техника "squish to condish"');

  steps.push('Тщательно смойте тёплой водой');

  return steps;
}

// Alias functions for compatibility
const calculateSiliconeScore = analyzeSilicones;
const analyzeProteinMoistureBalance = (
  ingredients: Ingredient[],
  dbMap: Map<string, IngredientDBEntry>,
) => {
  const proteins = findIngredientsByCategory(ingredients, dbMap, PROTEINS);
  const humectants = findIngredientsByCategory(ingredients, dbMap, HUMECTANTS);
  return calculateProteinMoistureBalance(
    proteins.length,
    humectants.length,
    proteins.map((p) => p.name),
    humectants.map((h) => h.name),
  );
};

// ==========================================
// ОСНОВНАЯ ФУНКЦИЯ АНАЛИЗА
// ==========================================

export function analyzeConditioner(input: ConditionerAnalysisInput): DetailedProductAnalysis {
  const { ingredients, dbMap, profile } = input;

  // 1. ДЕТЕКТИРОВАНИЕ КЛЮЧЕВЫХ КОМПОНЕНТОВ
  const cationicSurfactants = findIngredientsByCategory(
    ingredients,
    dbMap,
    CATIONIC_SURFACTANTS,
    'surfactant',
    'conditioning',
  );
  const waterSolubleSilicones = findIngredientsByCategory(
    ingredients,
    dbMap,
    WATER_SOLUBLE_SILICONES,
  ).filter((i) => i.dbEntry?.waterSoluble);
  const nonSolubleSilicones = findIngredientsByCategory(
    ingredients,
    dbMap,
    NON_SOLUBLE_SILICONES,
  ).filter((i) => !i.dbEntry?.waterSoluble);
  const allSilicones = findIngredientsByCategory(
    ingredients,
    dbMap,
    [...WATER_SOLUBLE_SILICONES, ...NON_SOLUBLE_SILICONES],
    'silicone',
  );
  const humectants = findIngredientsByCategory(ingredients, dbMap, HUMECTANTS, 'humectant');
  const proteins = findIngredientsByCategory(ingredients, dbMap, PROTEINS, 'protein');
  const heavyOils = findIngredientsByCategory(ingredients, dbMap, HEAVY_OILS);
  const allOils = findIngredientsByCategory(
    ingredients,
    dbMap,
    [...LIGHT_OILS, ...MEDIUM_OILS, ...HEAVY_OILS],
    'emollient',
  );
  const emollients = findIngredientsByCategory(ingredients, dbMap, EMOLLIENTS, 'emollient');
  const phAdjusters = findIngredientsByCategory(
    ingredients,
    dbMap,
    PH_ADJUSTERS,
    'buffering_agent',
  );

  // 2. РАСЧЁТ ОЦЕНОК ПО ПАРАМЕТРАМ

  // Распутывание (зависит от катионных ПАВ и силиконов)
  const detanglingScore = Math.min(
    100,
    cationicSurfactants.length * 15 + allSilicones.length * 8 + emollients.length * 5 + 40, // base score
  );

  // Увлажнение (зависит от humectants и водорастворимых компонентов)
  const moistureScore = Math.min(
    100,
    humectants.length * 12 +
      waterSolubleSilicones.length * 5 +
      phAdjusters.length * 8 + // acidic helps cuticle close
      35, // base score
  );

  // Питание (зависит от масел и emollients)
  const nourishmentScore = Math.min(
    100,
    allOils.length * 10 + heavyOils.length * 8 + emollients.length * 6 + proteins.length * 5 + 30, // base score
  );

  // Восстановление (зависит от протеинов и кислотного pH)
  const repairScore = Math.min(
    100,
    proteins.length * 15 + phAdjusters.length * 10 + 40, // base score
  );

  // CG-friendly (Curly Girl метод - без силиконов, без сульфатов)
  const cgFriendlyScore =
    nonSolubleSilicones.length === 0 ? 95 : waterSolubleSilicones.length > 0 ? 70 : 40;

  // 3. АНАЛИЗ СИЛИКОНОВ
  const siliconeAnalysis = calculateSiliconeScore(ingredients, dbMap);

  // 4. PROTEIN-MOISTURE БАЛАНС
  const proteinMoistureAnalysis = analyzeProteinMoistureBalance(ingredients, dbMap);

  // 5. СОВМЕСТИМОСТЬ С ТИПОМ ВОЛОС (свойство формулы, не профиля)
  const hairTypeFit = calculateHairTypeFit(
    nonSolubleSilicones.length > 0,
    heavyOils.length > 0,
    proteins.length > 0,
    heavyOils.length === 0 && allOils.length > 0,
  );

  // 6. RED FLAGS
  const redFlags = detectRedFlags(ingredients, dbMap, profile, input.weatherData);

  // 7. ОБЩАЯ ОЦЕНКА (взвешенное среднее)
  const { overallScore, weightsUsed } = calculateScoreFromManifest('conditioner', 'default', [
    { id: 'detangling', score: detanglingScore },
    { id: 'moisture', score: moistureScore },
    { id: 'nourishment', score: nourishmentScore },
    { id: 'repair', score: repairScore },
    { id: 'siliconeBalance', score: siliconeAnalysis.score },
  ]);

  // 8. ГЕНЕРАЦИЯ ВЕРДИКТА
  const verdict = generateVerdict(
    overallScore,
    detanglingScore,
    moistureScore,
    nourishmentScore,
    repairScore,
    cationicSurfactants,
    humectants,
    allSilicones,
    nonSolubleSilicones,
    allOils,
    heavyOils,
    proteins,
    proteinMoistureAnalysis.category,
    hairTypeFit,
    input.weatherData,
  );

  return {
    productType: 'conditioner',
    overallScore,
    dimensions: [
      {
        id: 'detangling',
        name: 'Распутывание',
        score: Math.round(detanglingScore),
        maxScore: 100,
        description:
          cationicSurfactants.length > 0
            ? `Катионные ПАВ: ${cationicSurfactants.map((c) => c.name).join(', ')}`
            : 'Слабое распутывание без катионных ПАВ',
        impact: detanglingScore > 70 ? 'positive' : detanglingScore > 50 ? 'neutral' : 'negative',
        weight: weightsUsed.detangling,
      },
      {
        id: 'moisture',
        name: 'Увлажнение',
        score: Math.round(moistureScore),
        maxScore: 100,
        description:
          humectants.length > 0
            ? `Увлажнители: ${humectants
                .slice(0, 3)
                .map((h) => h.name)
                .join(', ')}${humectants.length > 3 ? '...' : ''}`
            : 'Ограниченное увлажнение',
        impact: moistureScore > 70 ? 'positive' : moistureScore > 50 ? 'neutral' : 'negative',
        weight: weightsUsed.moisture,
      },
      {
        id: 'nourishment',
        name: 'Питание',
        score: Math.round(nourishmentScore),
        maxScore: 100,
        description:
          allOils.length > 0
            ? `${allOils.length} масел, ${emollients.length} эмолентов`
            : 'Лёгкое питание без масел',
        impact: nourishmentScore > 70 ? 'positive' : 'neutral',
        weight: weightsUsed.nourishment,
      },
      {
        id: 'repair',
        name: 'Восстановление',
        score: Math.round(repairScore),
        maxScore: 100,
        description:
          proteins.length > 0
            ? `Протеины: ${proteins.map((p) => p.name).join(', ')}`
            : 'Без протеинов - чистое увлажнение',
        impact: proteins.length > 0 ? 'positive' : 'neutral',
        weight: weightsUsed.repair,
      },
      {
        id: 'silicone_balance',
        name: 'Баланс силиконов',
        score: Math.round(siliconeAnalysis.score),
        maxScore: 100,
        description:
          siliconeAnalysis.total === 0
            ? 'Без силиконов'
            : `${siliconeAnalysis.waterSoluble.length} водорастворимых, ${siliconeAnalysis.nonSoluble.length} нерастворимых`,
        impact:
          siliconeAnalysis.risk === 'low'
            ? 'positive'
            : siliconeAnalysis.risk === 'medium'
              ? 'neutral'
              : 'negative',
        // 15 % базового балла кондиционера давали силиконы, но отдельной
        // полоски не было — пользователь видел только 85 % посчитанного.
        weight: weightsUsed.siliconeBalance,
      },
      {
        id: 'cg_friendly',
        name: 'CG-friendly',
        score: cgFriendlyScore,
        maxScore: 100,
        description:
          nonSolubleSilicones.length === 0
            ? 'Без нерастворимых силиконов - идеально для Curly Girl'
            : `Содержит ${nonSolubleSilicones.length} нерастворимых силиконов`,
        impact: cgFriendlyScore > 80 ? 'positive' : cgFriendlyScore > 50 ? 'neutral' : 'negative',
        // Бытовая проверка метода Curly Girl: показываем как контекст, в балл
        // она не входит (за силиконы отвечает silicone_balance).
        weight: 0,
      },
    ],
    redFlags,
    typeSpecificProfile: {
      // Детали распутывания
      detanglingPower: {
        cationicSurfactants: cationicSurfactants.map((c) => c.name),
        silicones: allSilicones.map((s) => s.name),
        score: Math.round(detanglingScore),
      },

      // Совместимость с типом волос
      hairTypeFit,

      // Protein-moisture баланс
      proteinMoisture: proteinMoistureAnalysis,

      // Humectant анализ с реальным dew point
      humectantAnalysis: (() => {
        const humectantNames = humectants.map((h) => h.name);
        if (input.weatherData) {
          const compat = checkProductWeatherCompatibility(
            humectantNames,
            input.weatherData.tempF,
            input.weatherData.humidity,
          );
          return {
            totalHumectantPct: Math.min(15, humectants.length * 2),
            dewPointFit: compat.warnings.length === 0,
            riskOfFrizz: input.weatherData.dewPointAnalysis.frizzRisk,
            humectantsFound: humectantNames,
            weatherContext: {
              tempF: input.weatherData.tempF,
              humidity: input.weatherData.humidity,
              dewPoint: input.weatherData.dewPoint,
              category: input.weatherData.dewPointAnalysis.category,
              warnings: compat.warnings,
              recommendations: compat.recommendations,
            },
          };
        }
        return {
          totalHumectantPct: Math.min(15, humectants.length * 2),
          dewPointFit: true,
          riskOfFrizz: humectants.length > 5 ? 'medium' : 'low',
          humectantsFound: humectantNames,
        };
      })(),

      // Buildup риск
      buildup: {
        filmFormers: [...nonSolubleSilicones.map((s) => s.name), ...heavyOils.map((o) => o.name)],
        waterSoluble: nonSolubleSilicones.length === 0 && heavyOils.length === 0,
        needClarifying: nonSolubleSilicones.length > 2 || heavyOils.length > 2,
        buildupRisk:
          nonSolubleSilicones.length > 1 || heavyOils.length > 2
            ? 'heavy'
            : nonSolubleSilicones.length > 0 || heavyOils.length > 0
              ? 'light'
              : 'none',
      },

      // Тепловая защита (редко в кондиционерах, но возможна)
      heatProtection: {
        hasHeatProtection: false,
        protectorsFound: [],
        score: 0,
      },
    },
    verdict,
    nextSteps: generateNextSteps(proteinMoistureAnalysis.category, allOils.length > 0),
  };
}
